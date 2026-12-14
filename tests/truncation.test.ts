/**
 * IA_SPEC §3.8、§6 D-2、AC-10：截斷輸出防污染快取。
 * 三種格式（Anthropic max_tokens／Gemini MAX_TOKENS／OpenAI 相容 length）都標記 truncated，
 * 狀態機進 truncated、快取 0 筆、半截文字留在畫面；put 再擋一次；匯出 .md 註明不完整。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createReadingController, resetActiveJobsForTests, type ReadingTarget } from '../src/lib/aiReading'
import { streamChat, type StreamOptions } from '../src/lib/llmClient'
import { createReadingCache, memoryBackend } from '../src/lib/llmCache'
import { defaultConfig, type AiConfig, type ProviderId } from '../src/lib/llmConfig'
import { readingMarkdown } from '../src/lib/readingExport'

const enc = new TextEncoder()
const sse = (data: unknown, event?: string) => `${event ? `event: ${event}\n` : ''}data: ${JSON.stringify(data)}\n\n`

const FORMATS: { provider: ProviderId; reason: string; chunks: string[] }[] = [
  {
    provider: 'anthropic',
    reason: 'max_tokens',
    chunks: [
      sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '## 一\n半篇' } }, 'content_block_delta'),
      sse({ type: 'message_delta', delta: { stop_reason: 'max_tokens' } }, 'message_delta'),
      sse({ type: 'message_stop' }, 'message_stop'),
    ],
  },
  { provider: 'gemini', reason: 'MAX_TOKENS', chunks: [sse({ candidates: [{ content: { parts: [{ text: '## 一\n半篇' }] }, finishReason: 'MAX_TOKENS' }] })] },
  { provider: 'openai', reason: 'length', chunks: [sse({ choices: [{ delta: { content: '## 一\n半篇' }, finish_reason: 'length' }] }), 'data: [DONE]\n\n'] },
]

const fetchOf = (chunks: string[]) =>
  vi.fn(async () => new Response(new ReadableStream<Uint8Array>({ start: (c) => (chunks.forEach((ch) => c.enqueue(enc.encode(ch))), c.close()) }), { status: 200 })) as unknown as typeof fetch

const cfgOf = (provider: ProviderId): AiConfig => ({ ...defaultConfig(provider), apiKey: 'sk-test-only' })
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => resetActiveJobsForTests())
afterEach(() => resetActiveJobsForTests())

describe.each(FORMATS)('$provider：finishReason=$reason', ({ provider, chunks }) => {
  it('streamChat 回傳 truncated:true，正文保留', async () => {
    const res = await streamChat(cfgOf(provider), { system: 's', user: 'u', maxTokens: 100 }, { fetchImpl: fetchOf(chunks) })
    expect(res).toEqual({ text: '## 一\n半篇', truncated: true })
  })

  it('狀態機進 truncated、半截文字留在畫面、快取 0 筆、saved=false', async () => {
    const backend = memoryBackend()
    const cache = createReadingCache(backend)
    const stream = (c: AiConfig, r: Parameters<typeof streamChat>[1], o: StreamOptions = {}) => streamChat(c, r, { ...o, fetchImpl: fetchOf(chunks) })
    const ctrl = createReadingController({ cache, stream })
    const t: ReadingTarget = { key: `K-${provider}`, scope: 'single:x', slot: 'liunian:2026@乙酉2023', config: cfgOf(provider), request: { mode: 'single', kind: 'liunian', slot: 'liunian:2026@乙酉2023', system: 's', user: 'u', maxTokens: 1500, minOutputTokens: 32768 } }
    ctrl.setTarget(t)
    await flush()
    ctrl.generate()
    for (let i = 0; i < 5; i++) await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'truncated', text: '## 一\n半篇', meta: { saved: false, fromCache: false } })
    expect(await backend.list()).toHaveLength(0)
    expect(await cache.get(t.key)).toBeNull()
    // 重新掛載不會讀到殘篇
    const again = createReadingController({ cache, stream })
    again.setTarget(t)
    for (let i = 0; i < 3; i++) await flush()
    expect(again.getState()).toMatchObject({ phase: 'idle', text: '' })
  })
})

describe('正常結束不受影響', () => {
  it('end_turn／STOP／stop：truncated:false 並寫快取', async () => {
    const res = await streamChat(cfgOf('openai'), { system: 's', user: 'u', maxTokens: 100 }, { fetchImpl: fetchOf([sse({ choices: [{ delta: { content: '全文' }, finish_reason: 'stop' }] }), 'data: [DONE]\n\n']) })
    expect(res).toEqual({ text: '全文', truncated: false })
  })
})

describe('llmCache.put 拒收截斷（雙重防護）', () => {
  it('truncated:true 回 false 且 0 筆；一般寫入不帶 truncated 欄位', async () => {
    const backend = memoryBackend()
    const cache = createReadingCache(backend)
    const e = { key: 'k', scope: 's', slot: 'natal', text: '半篇', provider: 'anthropic' as const, model: 'm', createdAt: 1 }
    expect(await cache.put({ ...e, truncated: true })).toBe(false)
    expect(await backend.list()).toHaveLength(0)
    expect(await cache.put({ ...e, truncated: false })).toBe(true)
    expect((await backend.list())[0]).not.toHaveProperty('truncated')
  })
})

describe('匯出 .md 標註不完整', () => {
  it('truncated 時標題下加一行提示；正常結果沒有', () => {
    const r = { names: ['小安'], provider: 'anthropic' as const, model: 'm', createdAt: 0, text: '半篇' }
    const md = readingMarkdown({ ...r, truncated: true })
    expect(md.split('\n').slice(0, 3)).toEqual(['# 八字解盤：小安', '', '> 本篇輸出被截斷，內容不完整'])
    expect(readingMarkdown(r)).not.toContain('截斷')
  })
})
