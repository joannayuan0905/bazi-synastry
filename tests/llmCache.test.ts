/**
 * LLM_SPEC §4.4、§6 H-1／R-1／D-3：IndexedDB 快取 key 穩定性、只寫完整結果、清除本盤快取；
 * 卡片狀態機：快取秒出、停止／錯誤不寫快取、連點只發 1 次、停止 400ms 冷卻、完成後可立即重新生成、切換對象不串字。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computeChart, type BirthInput } from '../src/lib/bazi'
import { STOP_COOLDOWN_MS, createReadingController, type ReadingTarget } from '../src/lib/aiReading'
import { LlmError, streamChat, type StreamOptions, type StreamResult } from '../src/lib/llmClient'
import { chartFingerprint, createReadingCache, memoryBackend, readingKey, readingScope, stableHash, type CacheBackend, type CachedReading } from '../src/lib/llmCache'
import { defaultConfig, type AiConfig } from '../src/lib/llmConfig'
import { PROMPT_VERSION, pairRequest, singleRequest } from '../src/lib/prompt'
import { analyzePair } from '../src/lib/synastry'
import { createFakeIndexedDB } from './helpers/fakeStorage'

const now = new Date('2026-06-01')
const base: BirthInput = { date: '1992-05-12', time: '08:30', timeUnknown: false, gender: 'female', longitude: 121.56, tzOffset: 8, useTrueSolar: true, ziMode: 'late23' }
const ref = (id: string, over: Partial<BirthInput> = {}) => ({ id, name: id, chart: computeChart({ ...base, ...over }, now) })
const a = ref('小安')
const b = ref('阿哲', { date: '1990-11-03', gender: 'male' })
const cfg: AiConfig = { ...defaultConfig('openrouter'), apiKey: 'sk-test-secret-999' }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('快取 key', () => {
  const req = singleRequest(a)
  const scope = readingScope('single', [a.chart])
  const key = (over: Partial<Parameters<typeof readingKey>[0]> = {}) => readingKey({ scope, provider: 'openrouter', model: 'm1', request: req, ...over })

  it('同命盤同模型同版本：重新排盤後 key 完全相同', () => {
    const again = ref('小安')
    expect(readingScope('single', [again.chart])).toBe(scope)
    expect(readingKey({ scope: readingScope('single', [again.chart]), provider: 'openrouter', model: 'm1', request: singleRequest(again) })).toBe(key())
    expect(key().startsWith(`${PROMPT_VERSION}|single:`)).toBe(true)
  })
  it('生辰、視角、Provider、模型、Prompt 內容任一改變，key 就不同', () => {
    const keys = new Set([
      key(),
      key({ model: 'm2' }),
      key({ provider: 'gemini' }),
      key({ lens: 'partner' }),
      key({ request: singleRequest({ ...a, name: '改名' }) }),
      readingKey({ scope: readingScope('single', [ref('x', { time: '10:30' }).chart]), provider: 'openrouter', model: 'm1', request: req }),
    ])
    expect(keys.size).toBe(6)
  })
  it('雙人 4 視角各自一個 key，共用同一個 scope', () => {
    const r = analyzePair(a, b)
    const s = readingScope('pair', [a.chart, b.chart])
    const ks = (['partner', 'coworker', 'business', 'kin'] as const).map((lens) => readingKey({ scope: s, lens, provider: 'gemini', model: 'g', request: pairRequest(r, lens) }))
    expect(new Set(ks).size).toBe(4)
    for (const k of ks) expect(k).toContain(s)
  })
  it('key 不含 API Key；指紋與摘要確定', () => {
    expect(key()).not.toContain(cfg.apiKey)
    expect(stableHash('abc')).toBe(stableHash('abc'))
    expect(stableHash('abc')).not.toBe(stableHash('abd'))
    expect(stableHash('abc')).toMatch(/^[0-9a-f]{28}$/)
    expect(chartFingerprint([a.chart])).toBe(chartFingerprint([ref('y').chart]))
  })
})

const entry = (over: Partial<CachedReading> = {}): CachedReading => ({ key: 'k1', scope: 's1', text: '## 一\n內容', provider: 'gemini', model: 'g', createdAt: 1, ...over })

describe('ReadingCache', () => {
  it('只寫入非空內容；讀回同一份', async () => {
    const c = createReadingCache(memoryBackend())
    expect(await c.put(entry({ text: '   ' }))).toBe(false)
    expect(await c.get('k1')).toBeNull()
    expect(await c.put(entry())).toBe(true)
    expect(await c.get('k1')).toEqual(entry())
  })
  it('重新生成：同 key 覆蓋舊快取', async () => {
    const c = createReadingCache(memoryBackend())
    await c.put(entry({ text: '舊' }))
    await c.put(entry({ text: '新', createdAt: 2 }))
    expect((await c.get('k1'))?.text).toBe('新')
  })
  it('清除本盤快取：只刪同 scope 的所有視角與模型', async () => {
    const c = createReadingCache(memoryBackend())
    await c.put(entry({ key: 'a1', scope: 'A' }))
    await c.put(entry({ key: 'a2', scope: 'A' }))
    await c.put(entry({ key: 'b1', scope: 'B' }))
    expect(await c.clearScope('A')).toBe(2)
    expect(await c.get('a1')).toBeNull()
    expect(await c.get('b1')).not.toBeNull()
  })
  it('後端壞掉（無痕模式、配額）：當作沒有快取，不拋例外', async () => {
    const broken: CacheBackend = {
      get: () => Promise.reject(new Error('x')),
      put: () => Promise.reject(new Error('x')),
      delete: () => Promise.reject(new Error('x')),
      list: () => Promise.reject(new Error('x')),
    }
    const c = createReadingCache(broken)
    expect(await c.get('k')).toBeNull()
    expect(await c.put(entry())).toBe(false)
    expect(await c.clearScope('s')).toBe(0)
  })
  it('IndexedDB：寫入 ai store、重整頁面後讀回、清除本盤', async () => {
    const { indexedDB, dbs } = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', indexedDB)
    const m1 = await import('../src/lib/llmCache')
    await m1.readingCache.put(entry({ key: 'x', scope: 'S' }))
    await m1.readingCache.put(entry({ key: 'y', scope: 'T' }))
    expect(dbs.get('bazi-synastry')?.stores.get('ai')?.size).toBe(2)
    expect(dbs.get('bazi-synastry')?.version).toBe(3)
    vi.resetModules()
    const m2 = await import('../src/lib/llmCache')
    expect((await m2.readingCache.get('x'))?.scope).toBe('S')
    expect(await m2.readingCache.clearScope('S')).toBe(1)
    expect(await m2.readingCache.get('x')).toBeNull()
    expect(await m2.readingCache.get('y')).not.toBeNull()
  })
  it('沒有 IndexedDB：讀寫都安靜失敗', async () => {
    vi.stubGlobal('indexedDB', undefined)
    const m = await import('../src/lib/llmCache')
    expect(await m.readingCache.put(entry())).toBe(false)
    expect(await m.readingCache.get('k1')).toBeNull()
  })
})

/* ───────────── 卡片狀態機 ───────────── */

interface Pending {
  opts: StreamOptions
  resolve: (r: StreamResult) => void
  reject: (e: unknown) => void
}

/** 可手動推進的假串流：記錄每次呼叫，abort 時照真實行為拋 aborted */
function fakeStream() {
  const calls: Pending[] = []
  const stream = vi.fn((_c: AiConfig, _r: unknown, opts: StreamOptions = {}) => {
    return new Promise<StreamResult>((resolve, reject) => {
      calls.push({ opts, resolve, reject })
      opts.signal?.addEventListener('abort', () => reject(new LlmError('aborted')))
    })
  })
  return { stream, calls }
}

const target = (key: string, scope = 'S'): ReadingTarget => ({ key, scope, config: cfg, request: singleRequest(a) })
const flush = () => new Promise((r) => setTimeout(r, 0))

function setup() {
  const backend = memoryBackend()
  const cache = createReadingCache(backend)
  const { stream, calls } = fakeStream()
  let t = 0
  const clock = { advance: (ms: number) => (t += ms) }
  const ctrl = createReadingController({ cache, stream: stream as never, now: () => 5000 + t })
  return { ctrl, cache, backend, stream, calls, clock }
}

describe('卡片狀態機', () => {
  it('快取命中：直接顯示（標示快取），0 次 API 請求', async () => {
    const { ctrl, cache, stream } = setup()
    await cache.put(entry({ key: 'K', text: '快取內容', model: 'claude', provider: 'openrouter', createdAt: 42 }))
    ctrl.setTarget(target('K'))
    expect(ctrl.getState().phase).toBe('checking')
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'done', text: '快取內容', meta: { fromCache: true, model: 'claude', createdAt: 42 } })
    expect(stream).not.toHaveBeenCalled()
  })
  it('完整生成：逐段更新畫面，完成後寫入快取', async () => {
    const { ctrl, cache, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    expect(ctrl.generate()).toBe(true)
    expect(ctrl.getState().phase).toBe('streaming')
    calls[0].opts.onText?.('## 一', '## 一')
    expect(ctrl.getState().text).toBe('## 一')
    expect(await cache.get('K')).toBeNull()
    calls[0].resolve({ text: '## 一\n完整' })
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'done', text: '## 一\n完整', meta: { fromCache: false } })
    expect((await cache.get('K'))?.text).toBe('## 一\n完整')
  })
  it('連點 5 次只發 1 次請求（in-flight lock）', async () => {
    const { ctrl, stream } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    const sent = Array.from({ length: 5 }, () => ctrl.generate())
    expect(sent).toEqual([true, false, false, false, false])
    expect(stream).toHaveBeenCalledTimes(1)
  })
  it('雙擊／鍵盤重複觸發：生成後 400ms 內的停止一律忽略，請求照常完成', async () => {
    const { ctrl, cache, calls, clock, stream } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    expect(ctrl.generate()).toBe(true)
    ctrl.stop()
    ctrl.generate()
    ctrl.stop()
    clock.advance(STOP_COOLDOWN_MS - 1)
    ctrl.stop()
    expect(calls[0].opts.signal?.aborted).toBe(false)
    expect(ctrl.getState()).toMatchObject({ phase: 'streaming' })
    expect(ctrl.getState().stopReady).toBeFalsy()
    expect(stream).toHaveBeenCalledTimes(1)
    calls[0].resolve({ text: '完整' })
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'done', text: '完整' })
    expect((await cache.get('K'))?.text).toBe('完整')
  })
  it('400ms 後刻意停止：立即中止；冷卻結束時停止鈕轉為可按', async () => {
    vi.useFakeTimers()
    try {
      const { ctrl, calls, clock } = setup()
      ctrl.setTarget(target('K'))
      await vi.runAllTimersAsync()
      ctrl.generate()
      expect(ctrl.getState().stopReady).toBeFalsy()
      vi.advanceTimersByTime(STOP_COOLDOWN_MS)
      clock.advance(STOP_COOLDOWN_MS)
      expect(ctrl.getState()).toMatchObject({ phase: 'streaming', stopReady: true })
      ctrl.stop()
      expect(calls[0].opts.signal?.aborted).toBe(true)
      expect(ctrl.getState().phase).toBe('stopped')
    } finally {
      vi.useRealTimers()
    }
  })
  it('停止生成：半截文字留在畫面、標示中斷、絕不寫快取；重整後讀不到殘文', async () => {
    const { ctrl, cache, calls, backend, clock } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    calls[0].opts.onText?.('寫到 30%', '寫到 30%')
    clock.advance(STOP_COOLDOWN_MS)
    ctrl.stop()
    expect(calls[0].opts.signal?.aborted).toBe(true)
    expect(ctrl.getState()).toMatchObject({ phase: 'stopped', text: '寫到 30%' })
    await flush()
    expect(await cache.get('K')).toBeNull()
    expect(await backend.list()).toEqual([])
    const reload = createReadingController({ cache, stream: vi.fn() as never })
    reload.setTarget(target('K'))
    await flush()
    expect(reload.getState()).toMatchObject({ phase: 'idle', text: '' })
  })
  it('錯誤（401／429／斷線）：顯示對應訊息、可重試、不寫快取', async () => {
    const { ctrl, cache, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    calls[0].reject(new LlmError('rate', { status: 429 }))
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'error', error: { kind: 'rate', message: '已達 API 頻率或額度上限，請稍後再試或更換模型' } })
    expect(await cache.get('K')).toBeNull()
    expect(ctrl.busy).toBe(false)
    expect(ctrl.generate()).toBe(true)
  })
  it('完成後立即按重新生成：送出新請求，完成後覆蓋舊快取', async () => {
    const { ctrl, cache, calls, stream } = setup()
    await cache.put(entry({ key: 'K', text: '舊' }))
    ctrl.setTarget(target('K'))
    await flush()
    expect(ctrl.getState().text).toBe('舊')
    expect(ctrl.generate()).toBe(true)
    calls[0].resolve({ text: '新一版' })
    await flush()
    expect(ctrl.getState().phase).toBe('done')
    expect(ctrl.generate()).toBe(true)
    expect(ctrl.generate()).toBe(false)
    expect(stream).toHaveBeenCalledTimes(2)
    calls[1].resolve({ text: '再一版' })
    await flush()
    expect((await cache.get('K'))?.text).toBe('再一版')
  })
  it('串流中切換到另一人：舊請求立即中止，新畫面乾淨，舊文字不寫進任何快取', async () => {
    const { ctrl, cache, calls, backend } = setup()
    ctrl.setTarget(target('A', 'SA'))
    await flush()
    ctrl.generate()
    calls[0].opts.onText?.('A 的解讀', 'A 的解讀')
    ctrl.setTarget(target('B', 'SB'))
    expect(calls[0].opts.signal?.aborted).toBe(true)
    expect(ctrl.getState()).toMatchObject({ key: 'B', text: '' })
    // 舊請求就算晚到也不能寫入畫面或快取
    calls[0].opts.onText?.('A 的解讀還在跑', '還在跑')
    calls[0].resolve({ text: 'A 的完整解讀' })
    await flush()
    expect(ctrl.getState()).toMatchObject({ key: 'B', phase: 'idle', text: '' })
    expect(await backend.list()).toEqual([])
    expect(await cache.get('A')).toBeNull()
  })
  it('切換後立刻在新對象生成：只寫新對象的 key', async () => {
    const { ctrl, cache, calls } = setup()
    ctrl.setTarget(target('A'))
    await flush()
    ctrl.generate()
    ctrl.setTarget(target('B'))
    await flush()
    expect(ctrl.generate()).toBe(true)
    calls[1].resolve({ text: 'B 的解讀' })
    calls[0].resolve({ text: 'A 的解讀' })
    await flush()
    expect(ctrl.getState()).toMatchObject({ key: 'B', text: 'B 的解讀' })
    expect((await cache.get('B'))?.text).toBe('B 的解讀')
    expect(await cache.get('A')).toBeNull()
  })
  it('同 key 只換 config（例如重新貼 Key）：不中止、不清畫面', async () => {
    const { ctrl, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    ctrl.setTarget({ ...target('K'), config: { ...cfg, apiKey: 'other' } })
    expect(calls[0].opts.signal?.aborted).toBe(false)
    expect(ctrl.getState().phase).toBe('streaming')
  })
  it('卸載（dispose）：中止進行中的請求', async () => {
    const { ctrl, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    ctrl.dispose()
    expect(calls[0].opts.signal?.aborted).toBe(true)
  })
  it('清除本盤快取：回到未生成狀態；生成中不可清', async () => {
    const { ctrl, cache, calls } = setup()
    await cache.put(entry({ key: 'K', scope: 'S' }))
    await cache.put(entry({ key: 'K2', scope: 'S' }))
    ctrl.setTarget(target('K', 'S'))
    await flush()
    expect(await ctrl.clearScope()).toBe(2)
    expect(ctrl.getState()).toMatchObject({ phase: 'idle', text: '' })
    ctrl.generate()
    expect(await ctrl.clearScope()).toBe(0)
    calls[0].resolve({ text: 'x' })
  })
})

describe('解盤請求的輸出上限來自使用者設定', () => {
  it('controller 送出的 max_tokens 是 config.maxTokens，不是 prompt 的 1500', async () => {
    for (const maxTokens of [4096, 16384, 32768]) {
      const bodies: { max_tokens: number; system: string }[] = []
      const fetchImpl = vi.fn(async (_url: string, init: { body: string }) => {
        bodies.push(JSON.parse(init.body))
        const sse = ['{"type":"content_block_delta","delta":{"type":"text_delta","text":"正文"}}', '{"type":"message_stop"}'].map((d) => `data: ${d}\n\n`).join('')
        return new Response(sse)
      }) as unknown as typeof fetch
      const ctrl = createReadingController({ cache: createReadingCache(memoryBackend()), stream: (c, r, o) => streamChat(c, r, { ...o, fetchImpl }) })
      const request = singleRequest(a)
      ctrl.setTarget({ key: `K${maxTokens}`, scope: 'S', request, config: { ...defaultConfig('anthropic'), apiKey: 'k', maxTokens } })
      await flush()
      ctrl.generate()
      await vi.waitFor(() => expect(ctrl.getState().phase).toBe('done'))
      expect(request.maxTokens).toBe(1500)
      expect(bodies[0].max_tokens).toBe(maxTokens)
      expect(bodies[0].system).toBe(request.system)
    }
  })
})
