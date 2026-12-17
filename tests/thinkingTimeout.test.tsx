/**
 * 思考型模型首字前的長時間等待：任何位元組（思考、ping、keepalive 註解、回應標頭）都重置閒置計時；
 * 門檻 10 分鐘（含首包）；等待中顯示「模型思考中…」與已等待秒數，停止鈕可中止思考階段。
 */
import type { ReactElement, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AiReadingSlotView, NatalResult, type AiReadingSlotViewProps } from '../src/components/AiReadingSlot'
import { Status } from '../src/components/AiReadingCard'
import { STOP_COOLDOWN_MS, createReadingController, resetActiveJobsForTests, type ReadingState } from '../src/lib/aiReading'
import { computeChart } from '../src/lib/bazi'
import { ERROR_TEXT, IDLE_TIMEOUT_MS, streamChat } from '../src/lib/llmClient'
import { createReadingCache, memoryBackend } from '../src/lib/llmCache'
import { defaultConfig, type AiConfig, type ProviderId } from '../src/lib/llmConfig'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { natalRequest } from '../src/lib/prompt'

const enc = new TextEncoder()
const MIN = 60_000
const cfg = (provider: ProviderId): AiConfig => ({ ...defaultConfig(provider), apiKey: 'sk-test-only', ...(provider === 'custom' && { baseUrl: 'http://localhost:11434/v1', model: 'm' }) })
const REQ = { system: 'SYS', user: 'USER', maxTokens: 1500 }
const p = SAMPLE_PEOPLE[0]
const request = natalRequest({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), new Date('2026-06-01')) })

/** 手動控制的 fetch：headers() 回應標頭、push() 吐位元組、end() 結束；abort 時像瀏覽器一樣讓 fetch／read() 失敗 */
function manualFetch() {
  let respond!: (r: Response) => void
  let fail!: (e: unknown) => void
  let body!: ReadableStreamDefaultController<Uint8Array>
  let signal!: AbortSignal
  const fetchImpl = vi.fn((_url: string, init: RequestInit) => {
    signal = init.signal!
    signal.addEventListener('abort', () => {
      const e = new DOMException('aborted', 'AbortError')
      fail(e)
      body?.error(e)
    })
    return new Promise<Response>((res, rej) => {
      respond = res
      fail = rej
    })
  }) as unknown as typeof fetch
  return {
    fetchImpl,
    get signal() {
      return signal
    },
    headers: () => respond(new Response(new ReadableStream<Uint8Array>({ start: (c) => void (body = c) }), { status: 200 })),
    push: (s: string) => body.enqueue(enc.encode(s)),
    end: () => body.close(),
  }
}

const sse = (data: unknown, event?: string) => `${event ? `event: ${event}\n` : ''}data: ${JSON.stringify(data)}\n\n`

/** 各 provider「正文前」會送的事件，以及正文＋結束訊號 */
const SCRIPT: Record<ProviderId, { thinking: string[]; answer: string }> = {
  anthropic: {
    thinking: [
      sse({ type: 'message_start', message: {} }, 'message_start'),
      sse({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } }, 'content_block_start'),
      sse({ type: 'ping' }, 'ping'),
      sse({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: '' } }, 'content_block_delta'),
    ],
    answer:
      sse({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: '本命解讀' } }, 'content_block_delta') +
      sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }, 'message_delta') +
      sse({ type: 'message_stop' }, 'message_stop'),
  },
  openai: {
    thinking: [sse({ choices: [{ delta: { role: 'assistant', content: '' }, finish_reason: null }] }), sse({ choices: [{ delta: { reasoning_content: '…' }, finish_reason: null }] })],
    answer: sse({ choices: [{ delta: { content: '本命解讀' }, finish_reason: 'stop' }] }) + 'data: [DONE]\n\n',
  },
  openrouter: {
    thinking: [': OPENROUTER PROCESSING\n\n', sse({ choices: [{ delta: { reasoning: '…', content: '' }, finish_reason: null }] })],
    answer: sse({ choices: [{ delta: { content: '本命解讀' }, finish_reason: 'stop' }] }) + 'data: [DONE]\n\n',
  },
  custom: {
    thinking: [': keepalive\n\n', sse({ choices: [{ delta: { reasoning_content: '…' }, finish_reason: null }] })],
    answer: sse({ choices: [{ delta: { content: '本命解讀' }, finish_reason: 'stop' }] }) + 'data: [DONE]\n\n',
  },
  gemini: {
    thinking: [sse({ candidates: [{ content: { parts: [{ text: '思考摘要', thought: true }] } }] })],
    answer: sse({ candidates: [{ content: { parts: [{ text: '本命解讀' }] }, finishReason: 'STOP' }] }),
  },
}
const PROVIDERS_ALL = Object.keys(SCRIPT) as ProviderId[]

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-15T10:00:00Z'))
})
afterEach(() => {
  resetActiveJobsForTests()
  vi.useRealTimers()
})

describe('閒置逾時門檻', () => {
  it('至少 10 分鐘，錯誤訊息不再寫 30 秒', () => {
    expect(IDLE_TIMEOUT_MS).toBeGreaterThanOrEqual(600_000)
    expect(ERROR_TEXT.timeout).not.toContain('30 秒')
    expect(ERROR_TEXT.timeout).toContain('10 分鐘')
  })

  it.each(PROVIDERS_ALL)('%s：首包 8 分鐘才到、正文前每 9 分鐘一個思考／ping 事件（共約 35 分鐘），不逾時且正常完成', async (provider) => {
    const f = manualFetch()
    const texts: string[] = []
    const run = streamChat(cfg(provider), REQ, { fetchImpl: f.fetchImpl, onText: (t) => texts.push(t) })
    await vi.advanceTimersByTimeAsync(8 * MIN)
    f.headers()
    for (const ev of SCRIPT[provider].thinking) {
      await vi.advanceTimersByTimeAsync(9 * MIN)
      f.push(ev)
    }
    await vi.advanceTimersByTimeAsync(9 * MIN)
    expect(texts).toEqual([])
    f.push(SCRIPT[provider].answer)
    f.end()
    await expect(run).resolves.toEqual({ text: '本命解讀', truncated: false })
    expect(f.signal.aborted).toBe(false)
  })

  it('完全沒有回應標頭，超過門檻才逾時', async () => {
    const f = manualFetch()
    const run = streamChat(cfg('anthropic'), REQ, { fetchImpl: f.fetchImpl })
    const settled = vi.fn()
    run.catch(settled)
    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS - 1000)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    await expect(run).rejects.toMatchObject({ kind: 'timeout', message: ERROR_TEXT.timeout })
  })

  it('收到標頭後完全沒有任何位元組，超過門檻逾時', async () => {
    const f = manualFetch()
    const run = streamChat(cfg('openai'), REQ, { fetchImpl: f.fetchImpl })
    const settled = vi.fn()
    run.catch(settled)
    await vi.advanceTimersByTimeAsync(5 * MIN)
    f.headers()
    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS - 1000)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    await expect(run).rejects.toMatchObject({ kind: 'timeout' })
  })
})

describe('卡片：長時間思考後完成寫快取；無回應逾時顯示友善錯誤', () => {
  const setup = () => {
    const f = manualFetch()
    const cache = createReadingCache(memoryBackend())
    const ctrl = createReadingController({ cache, stream: (c, r, o) => streamChat(c, r, { ...o, fetchImpl: f.fetchImpl }) })
    ctrl.setTarget({ key: 'K', scope: 'S', slot: 'natal', config: cfg('anthropic'), request })
    return { f, cache, ctrl }
  }

  it('Anthropic 思考 7 分鐘（期間只有 thinking／ping）→ 完成並寫入快取', async () => {
    const { f, cache, ctrl } = setup()
    await vi.advanceTimersByTimeAsync(0)
    expect(ctrl.generate()).toBe(true)
    await vi.advanceTimersByTimeAsync(30_000)
    f.headers()
    for (let i = 0; i < 13; i++) {
      await vi.advanceTimersByTimeAsync(30_000)
      f.push(SCRIPT.anthropic.thinking[i % SCRIPT.anthropic.thinking.length])
      expect(ctrl.getState()).toMatchObject({ phase: 'streaming', text: '' })
    }
    f.push(SCRIPT.anthropic.answer)
    f.end()
    await vi.advanceTimersByTimeAsync(0)
    expect(ctrl.getState()).toMatchObject({ phase: 'done', text: '本命解讀' })
    expect((await cache.get('K'))?.text).toBe('本命解讀')
  })

  it('沒有任何事件超過門檻 → error 狀態帶友善訊息、不寫快取', async () => {
    const { cache, ctrl } = setup()
    await vi.advanceTimersByTimeAsync(0)
    ctrl.generate()
    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS)
    expect(ctrl.getState()).toMatchObject({ phase: 'error', error: { kind: 'timeout', message: ERROR_TEXT.timeout } })
    expect(await cache.get('K')).toBeNull()
    const h = renderToStaticMarkup(<Status s={ctrl.getState()} onRetry={() => {}} />)
    expect(h).toContain('超過 10 分鐘')
    expect(h).not.toContain('30 秒')
  })
})

describe('等待畫面：模型思考中…＋已等待秒數＋停止鈕', () => {
  const noop = () => {}
  const thinking = (waitedMs: number): ReadingState => ({
    phase: 'streaming',
    key: 'K',
    text: '',
    stopReady: true,
    meta: { provider: 'anthropic', model: 'claude-fable-5-2', createdAt: Date.now() - waitedMs, fromCache: false },
  })
  const props = (state: ReadingState, onStop = noop): AiReadingSlotViewProps => ({
    kind: 'natal',
    scopeLabel: '一生',
    targetLabel: '本命',
    names: ['小安'],
    request,
    scope: 'S',
    slot: 'natal',
    size: 'lg',
    variant: 'solid',
    ready: true,
    config: cfg('anthropic'),
    state,
    open: true,
    onToggle: noop,
    onGenerate: noop,
    onStop,
    onClear: noop,
    onSettings: noop,
    children: (s) => <NatalResult s={s} />,
  })
  /** 不需 DOM：直接展開 AiReadingSlotView 的元素樹找 data-testid */
  const findById = (node: ReactNode, id: string): ReactElement<{ onClick?: () => void; disabled?: boolean }> | null => {
    if (Array.isArray(node)) {
      for (const n of node) {
        const hit = findById(n, id)
        if (hit) return hit
      }
      return null
    }
    if (!node || typeof node !== 'object' || !('props' in node)) return null
    const el = node as ReactElement<Record<string, unknown>>
    if (el.props['data-testid'] === id) return el as never
    return findById(el.props.children as ReactNode, id)
  }

  it('渲染思考中、已等待秒數，停止鈕可按；秒數隨時間增加（超過一分鐘顯示分秒）', () => {
    const h = renderToStaticMarkup(<AiReadingSlotView {...props(thinking(7_000))} />)
    expect(h).toContain('模型思考中…')
    expect(h).toContain('已等待 7 秒')
    expect(h).toMatch(/<button[^>]*data-testid="ai-stop"(?![^>]*disabled)[^>]*>/)
    expect(renderToStaticMarkup(<Status s={thinking(65_000)} onRetry={noop} />)).toContain('已等待 1 分 05 秒')
    expect(renderToStaticMarkup(<Status s={{ ...thinking(65_000), text: '正文' }} onRetry={noop} />)).not.toContain('模型思考中')
  })

  it('等待滿 60 分鐘改用小時顯示', () => {
    const waited = (sec: number) => renderToStaticMarkup(<Status s={thinking(sec * 1000)} onRetry={noop} />)
    expect(waited(3599)).toContain('已等待 59 分 59 秒')
    expect(waited(3600)).toContain('已等待 1 小時<')
    expect(waited(3600 + 5 * 60 + 30)).toContain('已等待 1 小時 05 分<')
    expect(waited(7200)).toContain('已等待 2 小時<')
    expect(waited(7200 + 59 * 60 + 59)).toContain('已等待 2 小時 59 分<')
  })

  it('思考階段（尚無正文）按停止 → abort 請求、狀態 stopped、不寫快取', async () => {
    const f = manualFetch()
    const cache = createReadingCache(memoryBackend())
    const ctrl = createReadingController({ cache, stream: (c, r, o) => streamChat(c, r, { ...o, fetchImpl: f.fetchImpl }) })
    ctrl.setTarget({ key: 'K', scope: 'S', slot: 'natal', config: cfg('anthropic'), request })
    await vi.advanceTimersByTimeAsync(0)
    ctrl.generate()
    f.headers()
    f.push(SCRIPT.anthropic.thinking[0])
    await vi.advanceTimersByTimeAsync(STOP_COOLDOWN_MS + 5 * MIN)
    const state = ctrl.getState()
    expect(state).toMatchObject({ phase: 'streaming', text: '', stopReady: true })
    const stop = findById(AiReadingSlotView(props(state, () => ctrl.stop())), 'ai-stop')
    expect(stop?.props.disabled).toBe(false)
    stop?.props.onClick?.()
    expect(f.signal.aborted).toBe(true)
    expect(ctrl.getState().phase).toBe('stopped')
    await vi.advanceTimersByTimeAsync(0)
    expect(await cache.get('K')).toBeNull()
  })

  it('思考階段按停止後 400ms 內點生成不送新請求，冷卻過後可以', async () => {
    const f = manualFetch()
    const ctrl = createReadingController({ cache: createReadingCache(memoryBackend()), stream: (c, r, o) => streamChat(c, r, { ...o, fetchImpl: f.fetchImpl }) })
    ctrl.setTarget({ key: 'K', scope: 'S', slot: 'natal', config: cfg('anthropic'), request })
    await vi.advanceTimersByTimeAsync(0)
    ctrl.generate()
    await vi.advanceTimersByTimeAsync(STOP_COOLDOWN_MS)
    ctrl.stop()
    expect(ctrl.getState()).toMatchObject({ phase: 'stopped', text: '' })
    const click = () => findById(AiReadingSlotView({ ...props(ctrl.getState()), onGenerate: () => ctrl.generate() }), 'ai-generate')?.props.onClick?.()
    click()
    await vi.advanceTimersByTimeAsync(STOP_COOLDOWN_MS - 1)
    click()
    expect(f.fetchImpl).toHaveBeenCalledTimes(1)
    expect(ctrl.getState().phase).toBe('stopped')
    await vi.advanceTimersByTimeAsync(1)
    click()
    expect(f.fetchImpl).toHaveBeenCalledTimes(2)
    expect(ctrl.getState().phase).toBe('streaming')
  })
})
