/**
 * LLM_SPEC §4.4、§6 D-2／D-3／R-1：三種 SSE 串流、錯誤分類（台灣繁中）、逾時、中止、in-flight lock、max_tokens 上限。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ERROR_TEXT,
  LlmError,
  buildHttpRequest,
  createRequestGate,
  createSseParser,
  interpretEvent,
  kindForStatus,
  networkText,
  redact,
  streamChat,
  testConnection,
  THINKING_EXHAUSTED,
  type SseEvent,
} from '../src/lib/llmClient'
import { PROVIDERS, defaultConfig, type AiConfig, type ProviderId } from '../src/lib/llmConfig'

const KEY = 'sk-test-secret-999'
const cfg = (provider: ProviderId, over: Partial<AiConfig> = {}): AiConfig => ({ ...defaultConfig(provider), apiKey: KEY, ...over })
const REQ = { system: 'SYS', user: 'USER', maxTokens: 1500 }
/** 舊流程：設定裡沒有使用者的 maxTokens */
const legacy = (c: AiConfig) => ({ ...c, maxTokens: undefined }) as unknown as AiConfig
const bodyOf = (c: AiConfig, req = REQ) => JSON.parse(buildHttpRequest(c, req).init.body)

const enc = new TextEncoder()
type Init = RequestInit & { headers: Record<string, string>; body: string; signal: AbortSignal }

/** 模擬 fetch：依序吐出 chunks；hold 時不關閉串流（模擬持續生成）；abort 時像瀏覽器一樣讓 read() 失敗 */
function mockFetch(chunks: string[], opts: { status?: number; hold?: boolean; body?: string } = {}) {
  const calls: { url: string; init: Init }[] = []
  let ctrl!: ReadableStreamDefaultController<Uint8Array>
  const fetchImpl = vi.fn(async (url: string, init: Init) => {
    calls.push({ url, init })
    if (opts.status && opts.status >= 400) return new Response(opts.body ?? '', { status: opts.status })
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        ctrl = c
        for (const ch of chunks) c.enqueue(enc.encode(ch))
        if (!opts.hold) c.close()
      },
    })
    init.signal.addEventListener('abort', () => ctrl.error(new DOMException('The operation was aborted.', 'AbortError')))
    return new Response(body, { status: 200 })
  })
  return {
    fetchImpl: fetchImpl as unknown as typeof fetch,
    calls,
    push: (s: string) => ctrl.enqueue(enc.encode(s)),
    fail: (e: Error) => ctrl.error(e),
  }
}

const sse = (data: unknown, event?: string) => `${event ? `event: ${event}\n` : ''}data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`
const openaiChunk = (text: string, finish: string | null = null) => sse({ choices: [{ delta: { content: text }, finish_reason: finish }] })
const geminiChunk = (text: string, finishReason?: string) => sse({ candidates: [{ content: { parts: [{ text }] }, ...(finishReason && { finishReason }) }] })
const anthropicDelta = (text: string) => sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }, 'content_block_delta')

const consoleSpies: ReturnType<typeof vi.spyOn>[] = []
beforeEach(() => {
  for (const m of ['log', 'error', 'warn', 'info', 'debug'] as const) consoleSpies.push(vi.spyOn(console, m))
})
afterEach(() => {
  // 整個 client 不得有任何 console 輸出（Key 不可能經由 log 外洩）
  for (const s of consoleSpies) expect(s).not.toHaveBeenCalled()
  consoleSpies.length = 0
  vi.restoreAllMocks()
})

describe('HTTP 請求格式', () => {
  it('Gemini：streamGenerateContent?alt=sse、x-goog-api-key、maxOutputTokens', () => {
    const { url, init } = buildHttpRequest(cfg('gemini', { maxTokens: 1500 }), REQ)
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse')
    expect(init.headers['x-goog-api-key']).toBe(KEY)
    const body = JSON.parse(init.body)
    expect(body.generationConfig.maxOutputTokens).toBe(1500)
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 })
    expect(body.systemInstruction.parts[0].text).toBe('SYS')
    expect(body.contents[0].parts[0].text).toBe('USER')
    expect(JSON.parse(buildHttpRequest(cfg('gemini', { model: 'gemini-2.5-pro' }), REQ).init.body).generationConfig.thinkingConfig).toBeUndefined()
  })
  it('OpenRouter／OpenAI：chat/completions、Bearer、stream、token 上限', () => {
    const or = buildHttpRequest(cfg('openrouter', { maxTokens: 1500 }), REQ)
    expect(or.url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(or.init.headers.authorization).toBe(`Bearer ${KEY}`)
    expect(JSON.parse(or.init.body)).toMatchObject({ model: 'anthropic/claude-sonnet-4', stream: true, max_tokens: 1500 })
    const oa = buildHttpRequest(cfg('openai', { maxTokens: 1500 }), REQ)
    expect(oa.url).toBe('https://api.openai.com/v1/chat/completions')
    expect(JSON.parse(oa.init.body)).toMatchObject({ stream: true, max_completion_tokens: 1500 })
    expect(JSON.parse(oa.init.body).messages).toEqual([
      { role: 'system', content: 'SYS' },
      { role: 'user', content: 'USER' },
    ])
  })
  it('Anthropic：/v1/messages、官方瀏覽器直連標頭、max_tokens', () => {
    const { url, init } = buildHttpRequest(cfg('anthropic'), { ...REQ, maxTokens: 1800 })
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.headers['x-api-key']).toBe(KEY)
    expect(init.headers['anthropic-version']).toBe('2023-06-01')
    expect(init.headers['anthropic-dangerous-direct-browser-access']).toBe('true')
    expect(JSON.parse(init.body)).toMatchObject({ model: 'claude-sonnet-5-5', max_tokens: 16384, system: 'SYS', stream: true })
  })
  it('Anthropic 預設設定：max_tokens 16384；5.x 帶 effort medium，其他自訂模型不帶', () => {
    for (const model of ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2', 'claude-sonnet-5']) {
      const body = bodyOf(cfg('anthropic', { model }))
      expect(body.max_tokens).toBe(16384)
      expect(body.output_config).toEqual({ effort: 'medium' })
    }
    for (const model of ['claude-sonnet-4-6', 'claude-haiku-4-5', 'claude-3-5-sonnet-latest']) {
      const body = bodyOf(cfg('anthropic', { model }))
      expect(body.max_tokens).toBe(16384)
      expect(body).not.toHaveProperty('output_config')
    }
  })
  it('Anthropic 5.x 串流請求帶使用者的 effort（low／medium／high）；非 5.x 不帶 output_config', () => {
    for (const thinkingEffort of ['low', 'medium', 'high'] as const) {
      for (const model of ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']) {
        expect(bodyOf(cfg('anthropic', { model, thinkingEffort })).output_config).toEqual({ effort: thinkingEffort })
      }
      for (const model of ['claude-sonnet-4-6', 'claude-3-5-sonnet-latest']) expect(bodyOf(cfg('anthropic', { model, thinkingEffort }))).not.toHaveProperty('output_config')
      for (const p of ['gemini', 'openai', 'openrouter', 'custom'] as const) expect(bodyOf(cfg(p, { thinkingEffort }))).not.toHaveProperty('output_config')
    }
    expect(bodyOf({ ...cfg('anthropic'), thinkingEffort: 'turbo' } as unknown as AiConfig).output_config).toEqual({ effort: 'medium' })
  })
  it('使用者設定的 maxTokens 原值送出（6 個快速預設與 100000，含比 16384 小的值），不被思考下限拉高', () => {
    for (const maxTokens of [2048, 4096, 8192, 16384, 32768, 65536, 100000]) {
      expect(bodyOf(cfg('anthropic', { maxTokens })).max_tokens).toBe(maxTokens)
      expect(bodyOf(cfg('gemini', { model: 'gemini-2.5-pro', maxTokens })).generationConfig.maxOutputTokens).toBe(maxTokens)
      expect(bodyOf(cfg('gemini', { maxTokens })).generationConfig.maxOutputTokens).toBe(maxTokens)
      expect(bodyOf(cfg('openai', { maxTokens })).max_completion_tokens).toBe(maxTokens)
      expect(bodyOf(cfg('openrouter', { maxTokens })).max_tokens).toBe(maxTokens)
      expect(bodyOf(cfg('custom', { model: 'llama3.1', maxTokens })).max_tokens).toBe(maxTokens)
    }
  })
  it('使用者設定不受 prompt 的 maxTokens 影響；超範圍的值送出前夾在 512–128000', () => {
    expect(bodyOf(cfg('anthropic', { maxTokens: 4096 }), { ...REQ, maxTokens: 20000 }).max_tokens).toBe(4096)
    expect(bodyOf(cfg('anthropic', { maxTokens: 100 })).max_tokens).toBe(512)
    expect(bodyOf(cfg('openai', { maxTokens: 999999 })).max_completion_tokens).toBe(128000)
    expect(bodyOf(cfg('anthropic', { maxTokens: 128000 })).max_tokens).toBe(128000)
  })
  it('沒有使用者設定（舊流程）：思考模型 fallback 16384，其他模型沿用 request 上限', () => {
    expect(bodyOf(legacy(cfg('anthropic'))).max_tokens).toBe(16384)
    expect(bodyOf(legacy(cfg('anthropic')), { ...REQ, maxTokens: 20000 }).max_tokens).toBe(20000)
    expect(bodyOf(legacy(cfg('gemini', { model: 'gemini-2.5-pro' }))).generationConfig.maxOutputTokens).toBe(16384)
    expect(bodyOf(legacy(cfg('gemini'))).generationConfig.maxOutputTokens).toBe(1500)
    expect(bodyOf(legacy(cfg('openai'))).max_completion_tokens).toBe(1500)
    expect(bodyOf(legacy(cfg('openrouter'))).max_tokens).toBe(1500)
  })
  it('自訂端點：用使用者的 Base URL；沒填 Key 就不送 Authorization', () => {
    const c = { ...defaultConfig('custom'), model: 'llama3.1', baseUrl: 'http://localhost:11434/v1/' }
    const { url, init } = buildHttpRequest(c, REQ)
    expect(url).toBe('http://localhost:11434/v1/chat/completions')
    expect(init.headers.authorization).toBeUndefined()
    expect(JSON.parse(init.body).max_tokens).toBe(16384)
  })
})

describe('SSE parser', () => {
  const collect = (chunks: string[]) => {
    const out: SseEvent[] = []
    const p = createSseParser((e) => out.push(e))
    for (const c of chunks) p.push(c)
    p.end()
    return out
  }
  it('跨塊切斷的行、事件、多行 data 都能組回', () => {
    const ev = collect(['event: a\nda', 'ta: 1\ndata: 2\n', '\ndata: x', 'y\n\n'])
    expect(ev).toEqual([
      { event: 'a', data: '1\n2' },
      { event: 'message', data: 'xy' },
    ])
  })
  it('\\r\\n 被切在兩塊之間不會多出空事件或丟失 event 名稱', () => {
    expect(collect(['event: message_stop\r', '\ndata: {}\r\n\r', '\n'])).toEqual([{ event: 'message_stop', data: '{}' }])
  })
  it('註解行（OpenRouter keep-alive）忽略；最後沒有空行也會送出', () => {
    expect(collect([': OPENROUTER PROCESSING\n\n', 'data: end'])).toEqual([{ event: 'message', data: 'end' }])
  })
  it('逐字元餵入結果相同', () => {
    const s = `${openaiChunk('你好')}${sse('[DONE]')}`
    expect(collect([...s])).toEqual(collect([s]))
  })
})

describe('三種串流格式的事件解讀', () => {
  it('OpenAI 相容：delta.content、finish_reason、[DONE]', () => {
    expect(interpretEvent('openai', { event: 'message', data: JSON.stringify({ choices: [{ delta: { content: '甲' } }] }) })).toEqual({ text: '甲' })
    expect(interpretEvent('openai', { event: 'message', data: JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) })).toEqual({ finishReason: 'stop', done: true })
    expect(interpretEvent('openai', { event: 'message', data: '[DONE]' })).toEqual({ done: true })
    expect(interpretEvent('openai', { event: 'message', data: JSON.stringify({ error: { message: 'quota' } }) })).toEqual({ error: 'quota' })
  })
  it('Gemini：parts 文字（略過思考內容）、finishReason、被拒絕', () => {
    const data = JSON.stringify({ candidates: [{ content: { parts: [{ text: '想', thought: true }, { text: '乙' }] }, finishReason: 'STOP' }] })
    expect(interpretEvent('gemini', { event: 'message', data })).toEqual({ text: '乙', finishReason: 'STOP', done: true })
    expect(interpretEvent('gemini', { event: 'message', data: JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }) }).error).toContain('SAFETY')
  })
  it('Anthropic：content_block_delta、message_delta stop_reason、message_stop、error', () => {
    expect(interpretEvent('anthropic', { event: 'x', data: JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: '丙' } }) })).toEqual({ text: '丙' })
    expect(interpretEvent('anthropic', { event: 'x', data: JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) })).toEqual({ finishReason: 'end_turn' })
    expect(interpretEvent('anthropic', { event: 'x', data: JSON.stringify({ type: 'message_stop' }) })).toEqual({ done: true })
    expect(interpretEvent('anthropic', { event: 'x', data: JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }) })).toEqual({ error: 'Overloaded' })
    expect(interpretEvent('anthropic', { event: 'ping', data: JSON.stringify({ type: 'ping' }) })).toEqual({})
  })
  it('非 JSON 的雜訊不會拋例外', () => {
    expect(interpretEvent('gemini', { event: 'message', data: 'garbage' })).toEqual({})
  })
})

describe('streamChat：逐段輸出與結束訊號', () => {
  const cases: [ProviderId, string[]][] = [
    ['openrouter', [openaiChunk('## 一'), openaiChunk('\n段落'), openaiChunk('', 'stop'), sse('[DONE]')]],
    ['gemini', [geminiChunk('## 一'), geminiChunk('\n段落', 'STOP')]],
    [
      'anthropic',
      [
        sse({ type: 'message_start', message: {} }, 'message_start'),
        anthropicDelta('## 一'),
        anthropicDelta('\n段落'),
        sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }, 'message_delta'),
        sse({ type: 'message_stop' }, 'message_stop'),
      ],
    ],
  ]
  for (const [provider, chunks] of cases)
    it(`${provider}：逐段回呼、完整結束才 resolve`, async () => {
      const { fetchImpl, calls } = mockFetch(chunks)
      const seen: string[] = []
      const res = await streamChat(cfg(provider), REQ, { fetchImpl, onText: (full) => seen.push(full) })
      expect(res.text).toBe('## 一\n段落')
      expect(seen).toEqual(['## 一', '## 一\n段落'])
      expect(calls).toHaveLength(1)
    })

  it('串流結束但沒有結束訊號（斷線）：拋 incomplete，不當成完整結果', async () => {
    const { fetchImpl } = mockFetch([openaiChunk('寫到一半')])
    await expect(streamChat(cfg('openai'), REQ, { fetchImpl })).rejects.toMatchObject({ kind: 'incomplete', message: ERROR_TEXT.incomplete })
  })
  it('有結束訊號但沒有內容：拋 empty，detail 註明未收到 finishReason', async () => {
    const { fetchImpl } = mockFetch([sse('[DONE]')])
    await expect(streamChat(cfg('openai'), REQ, { fetchImpl })).rejects.toMatchObject({ kind: 'empty', message: ERROR_TEXT.empty, detail: 'finishReason=none' })
  })
  it('Anthropic 思考吃光 max_tokens（stop_reason max_tokens、正文 0 字）：拋思考耗盡訊息', async () => {
    const { fetchImpl } = mockFetch([
      sse({ type: 'message_start', message: {} }, 'message_start'),
      sse({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } }, 'content_block_start'),
      sse({ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'x' } }, 'content_block_delta'),
      sse({ type: 'message_delta', delta: { stop_reason: 'max_tokens' } }, 'message_delta'),
      sse({ type: 'message_stop' }, 'message_stop'),
    ])
    const err = (await streamChat(cfg('anthropic'), REQ, { fetchImpl }).catch((e) => e)) as LlmError
    expect(err).toMatchObject({ kind: 'empty', message: '模型思考耗盡輸出上限，未產出正文（已超出 max_tokens）' })
    expect(err.message).toBe(THINKING_EXHAUSTED)
    expect(err.detail).toContain('max_tokens')
  })
  it('Gemini MAX_TOKENS、OpenAI length 且無正文：同樣拋思考耗盡訊息', async () => {
    for (const [provider, chunks, reason] of [
      ['gemini', [sse({ candidates: [{ content: { parts: [{ text: '想', thought: true }] }, finishReason: 'MAX_TOKENS' }] })], 'MAX_TOKENS'],
      ['openai', [openaiChunk('', 'length'), sse('[DONE]')], 'length'],
    ] as const) {
      const { fetchImpl } = mockFetch([...chunks])
      const err = (await streamChat(cfg(provider, provider === 'gemini' ? { model: 'gemini-2.5-pro' } : {}), REQ, { fetchImpl }).catch((e) => e)) as LlmError
      expect(err).toMatchObject({ kind: 'empty', message: THINKING_EXHAUSTED })
      expect(err.detail).toContain(reason)
    }
  })
  it('其他原因的空回傳：維持原訊息，detail 帶 finishReason', async () => {
    const { fetchImpl } = mockFetch([sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }, 'message_delta'), sse({ type: 'message_stop' }, 'message_stop')])
    await expect(streamChat(cfg('anthropic'), REQ, { fetchImpl })).rejects.toMatchObject({ kind: 'empty', message: ERROR_TEXT.empty, detail: 'finishReason=end_turn' })
  })
  it('有正文時即使 max_tokens 截斷也照常回傳（並標記 truncated，IA_SPEC §3.8）', async () => {
    const { fetchImpl } = mockFetch([anthropicDelta('正文'), sse({ type: 'message_delta', delta: { stop_reason: 'max_tokens' } }, 'message_delta'), sse({ type: 'message_stop' }, 'message_stop')])
    await expect(streamChat(cfg('anthropic'), REQ, { fetchImpl })).resolves.toEqual({ text: '正文', truncated: true })
  })
  it('串流中途收到服務錯誤事件：拋 provider 並帶原因（遮蔽 Key）', async () => {
    const { fetchImpl } = mockFetch([anthropicDelta('a'), sse({ type: 'error', error: { message: `bad key ${KEY}` } }, 'error')])
    const err = (await streamChat(cfg('anthropic'), REQ, { fetchImpl }).catch((e) => e)) as LlmError
    expect(err.kind).toBe('provider')
    expect(err.detail).toBe('bad key ***')
  })
  it('設定不完整不發請求', async () => {
    const { fetchImpl, calls } = mockFetch([])
    await expect(streamChat(defaultConfig('gemini'), REQ, { fetchImpl })).rejects.toMatchObject({ kind: 'config' })
    expect(calls).toHaveLength(0)
  })
})

describe('錯誤分類與台灣繁中引導（D-2）', () => {
  it('狀態碼對應', () => {
    expect(kindForStatus(401)).toBe('auth')
    expect(kindForStatus(403)).toBe('auth')
    expect(kindForStatus(429)).toBe('rate')
    expect(kindForStatus(404)).toBe('endpoint')
    expect(kindForStatus(400, '{"error":{"message":"API key not valid. Please pass a valid API key."}}')).toBe('auth')
    expect(kindForStatus(400, '{"error":{"message":"model not found"}}')).toBe('bad-request')
    expect(kindForStatus(503)).toBe('server')
  })
  it('文案符合規格', () => {
    expect(ERROR_TEXT.auth).toBe('API Key 無效或權限不足，請檢查後重試')
    expect(ERROR_TEXT.rate).toBe('已達 API 頻率或額度上限，請稍後再試或更換模型')
    expect(ERROR_TEXT.network).not.toContain('Anthropic')
  })
  for (const [status, kind] of [
    [401, 'auth'],
    [429, 'rate'],
    [404, 'endpoint'],
    [500, 'server'],
  ] as const)
    it(`HTTP ${status} → ${kind}，帶服務端原因且遮蔽 Key`, async () => {
      const { fetchImpl } = mockFetch([], { status, body: JSON.stringify({ error: { message: `Incorrect API key provided: ${KEY}` } }) })
      const err = (await streamChat(cfg('openai'), REQ, { fetchImpl }).catch((e) => e)) as LlmError
      expect(err).toBeInstanceOf(LlmError)
      expect(err.kind).toBe(kind)
      expect(err.status).toBe(status)
      expect(err.message).toBe(ERROR_TEXT[kind])
      expect(err.detail).toBe('Incorrect API key provided: ***')
      expect(`${err.message}${err.detail}`).not.toContain(KEY)
    })
  describe('fetch 拋 TypeError（CORS／斷網）→ network，訊息依 provider 區分', () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    const anthropicOnly = /Anthropic|改用 OpenRouter|anthropic-dangerous-direct-browser-access/
    it('Anthropic：CORS 說明含直連標頭名稱、建議改用 OpenRouter', async () => {
      for (const p of [streamChat(cfg('anthropic'), REQ, { fetchImpl }), testConnection(cfg('anthropic'), { fetchImpl })]) {
        const err = (await p.catch((e) => e)) as LlmError
        expect(err).toMatchObject({ kind: 'network', message: networkText('anthropic') })
        expect(err.message).toContain('anthropic-dangerous-direct-browser-access')
        expect(err.message).toContain('改用 OpenRouter')
      }
    })
    for (const id of ['gemini', 'openrouter', 'openai'] as const)
      it(`${id}：一般網路提示，不出現 Anthropic 專屬建議（串流與測試連線一致）`, async () => {
        for (const p of [streamChat(cfg(id), REQ, { fetchImpl }), testConnection(cfg(id), { fetchImpl })]) {
          const err = (await p.catch((e) => e)) as LlmError
          expect(err).toMatchObject({ kind: 'network', message: networkText(id) })
          expect(err.message).toContain(PROVIDERS[id].label)
          expect(err.message).toContain('網路')
          expect(err.message).not.toMatch(anthropicOnly)
        }
      })
    it('自訂端點：提示端點與 OLLAMA_ORIGINS，不出現 Anthropic 專屬建議', async () => {
      const c = cfg('custom', { model: 'llama3.1' })
      for (const p of [streamChat(c, REQ, { fetchImpl }), testConnection(c, { fetchImpl })]) {
        const err = (await p.catch((e) => e)) as LlmError
        expect(err).toMatchObject({ kind: 'network', message: networkText('custom') })
        expect(err.message).toContain('OLLAMA_ORIGINS')
        expect(err.message).toContain('Base URL')
        expect(err.message).not.toMatch(anthropicOnly)
      }
    })
  })
  it('串流讀到一半斷網 → network', async () => {
    const { fetchImpl, fail } = mockFetch([openaiChunk('一')], { hold: true })
    const seen: string[] = []
    const p = streamChat(cfg('openai'), REQ, { fetchImpl, onText: (t) => seen.push(t) })
    await vi.waitFor(() => expect(seen).toEqual(['一']))
    fail(new TypeError('network error'))
    await expect(p).rejects.toMatchObject({ kind: 'network' })
  })
  it('等不到回應 → 逾時（timeout），不會無限轉圈', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init: Init) => new Promise<Response>((_, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))),
    ) as unknown as typeof fetch
    await expect(streamChat(cfg('gemini'), REQ, { fetchImpl, idleTimeoutMs: 20 })).rejects.toMatchObject({ kind: 'timeout' })
  })
  it('串流開始後停住超過閒置時間 → 逾時', async () => {
    const { fetchImpl } = mockFetch([geminiChunk('開頭')], { hold: true })
    await expect(streamChat(cfg('gemini'), REQ, { fetchImpl, idleTimeoutMs: 20 })).rejects.toMatchObject({ kind: 'timeout' })
  })
  it('redact：短字串不處理，長 Key 全部遮蔽', () => {
    expect(redact(`a ${KEY} b ${KEY}`, KEY)).toBe('a *** b ***')
    expect(redact('abc', '')).toBe('abc')
  })
})

describe('中止（停止生成／切換對象）', () => {
  it('外部 signal abort：立即拋 aborted，回呼不再收到文字', async () => {
    const { fetchImpl, push } = mockFetch([openaiChunk('一')], { hold: true })
    const ctrl = new AbortController()
    const seen: string[] = []
    const p = streamChat(cfg('openai'), REQ, { fetchImpl, signal: ctrl.signal, onText: (t) => seen.push(t) })
    await vi.waitFor(() => expect(seen).toEqual(['一']))
    ctrl.abort()
    await expect(p).rejects.toMatchObject({ kind: 'aborted' })
    expect(() => push(openaiChunk('二'))).toThrow()
    expect(seen).toEqual(['一'])
  })
  it('已中止的 signal 不發請求', async () => {
    const { fetchImpl, calls } = mockFetch([])
    const ctrl = new AbortController()
    ctrl.abort()
    await expect(streamChat(cfg('openai'), REQ, { fetchImpl, signal: ctrl.signal })).rejects.toMatchObject({ kind: 'aborted' })
    expect(calls).toHaveLength(0)
  })
})

describe('測試連線', () => {
  it('送 max 8 token 的最小請求，回報延遲', async () => {
    const { fetchImpl, calls } = mockFetch([geminiChunk('OK', 'STOP')])
    let t = 1000
    const res = await testConnection(cfg('gemini'), { fetchImpl, now: () => (t += 120) })
    expect(res.latencyMs).toBe(120)
    expect(JSON.parse(calls[0].init.body).generationConfig.maxOutputTokens).toBe(8)
  })
  it('Gemini 2.5 Pro 測試連線也維持 8，不套思考下限', async () => {
    const { fetchImpl, calls } = mockFetch([geminiChunk('OK', 'STOP')])
    await testConnection(cfg('gemini', { model: 'gemini-2.5-pro' }), { fetchImpl })
    expect(JSON.parse(calls[0].init.body).generationConfig.maxOutputTokens).toBe(8)
  })
  it('Anthropic 5.5：max_tokens 很小、帶 effort medium；HTTP 200 只有思考內容也算成功', async () => {
    for (const model of ['claude-sonnet-5-5', 'claude-opus-5-5']) {
      const { fetchImpl, calls } = mockFetch([
        sse({ type: 'message_start', message: {} }, 'message_start'),
        sse({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } }, 'content_block_start'),
        sse({ type: 'message_delta', delta: { stop_reason: 'max_tokens' } }, 'message_delta'),
        sse({ type: 'message_stop' }, 'message_stop'),
      ])
      await expect(testConnection(cfg('anthropic', { model }), { fetchImpl })).resolves.toHaveProperty('latencyMs')
      const body = JSON.parse(calls[0].init.body)
      expect(body.max_tokens).toBe(16)
      expect(body.output_config).toEqual({ effort: 'medium' })
    }
  })
  it('5.x 測試連線帶使用者 effort，max_tokens 仍是 16', async () => {
    for (const thinkingEffort of ['low', 'high'] as const) {
      const { fetchImpl, calls } = mockFetch([])
      await testConnection(cfg('anthropic', { thinkingEffort, maxTokens: 65536 }), { fetchImpl })
      expect(JSON.parse(calls[0].init.body)).toMatchObject({ max_tokens: 16, output_config: { effort: thinkingEffort } })
    }
  })
  it('不受使用者 maxTokens 影響：Anthropic 16、Gemini 8', async () => {
    for (const maxTokens of [2048, 32768, 128000]) {
      const a = mockFetch([])
      await testConnection(cfg('anthropic', { maxTokens }), { fetchImpl: a.fetchImpl })
      expect(JSON.parse(a.calls[0].init.body).max_tokens).toBe(16)
      for (const model of ['gemini-2.5-flash', 'gemini-2.5-pro']) {
        const g = mockFetch([])
        await testConnection(cfg('gemini', { model, maxTokens }), { fetchImpl: g.fetchImpl })
        expect(JSON.parse(g.calls[0].init.body).generationConfig.maxOutputTokens).toBe(8)
      }
      const o = mockFetch([])
      await testConnection(cfg('openai', { maxTokens }), { fetchImpl: o.fetchImpl })
      expect(JSON.parse(o.calls[0].init.body).max_completion_tokens).toBe(8)
    }
  })
  it('401 回報具體原因', async () => {
    const { fetchImpl } = mockFetch([], { status: 401 })
    await expect(testConnection(cfg('openrouter'), { fetchImpl })).rejects.toMatchObject({ kind: 'auth' })
  })
  it('端點沒回應 → 逾時', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init: Init) => new Promise<Response>((_, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))),
    ) as unknown as typeof fetch
    await expect(testConnection(cfg('custom', { model: 'm' }), { fetchImpl, timeoutMs: 20 })).rejects.toMatchObject({ kind: 'timeout' })
  })
})

describe('in-flight lock（D-3）', () => {
  it('進行中不能再開；結束後可立即再開', () => {
    const g = createRequestGate()
    const a = g.begin()
    expect(a).not.toBeNull()
    expect(g.busy).toBe(true)
    for (let i = 0; i < 4; i++) expect(g.begin()).toBeNull()
    g.end(a!.id)
    const b = g.begin()
    expect(b!.id).toBe(a!.id + 1)
  })
  it('abort：中止 signal、釋放鎖，舊 id 不再是目前請求', () => {
    const g = createRequestGate()
    const a = g.begin()!
    g.abort()
    expect(a.signal.aborted).toBe(true)
    expect(g.isCurrent(a.id)).toBe(false)
    const b = g.begin()!
    expect(g.isCurrent(b.id)).toBe(true)
    g.end(a.id)
    expect(g.isCurrent(b.id)).toBe(true)
  })
})

/* ───────────── IA_SPEC §3.7 方案甲：單人三區輸出下限（AC-10、R-6） ───────────── */

describe('max_tokens 下限（方案甲）', () => {
  const kindReq = (min: number) => ({ ...REQ, minOutputTokens: min })
  const natal = kindReq(16384)
  const liunian = kindReq(32768)

  it('使用者設 2048：Anthropic／Gemini／OpenAI／OpenRouter 依 kind 拉到 16,384／32,768', () => {
    const c = { maxTokens: 2048 }
    expect(bodyOf(cfg('anthropic', c), natal).max_tokens).toBe(16384)
    expect(bodyOf(cfg('anthropic', c), liunian).max_tokens).toBe(32768)
    expect(bodyOf(cfg('anthropic', { ...c, model: 'claude-fable-5-2' }), liunian).max_tokens).toBe(32768)
    expect(bodyOf(cfg('gemini', c), natal).generationConfig.maxOutputTokens).toBe(16384)
    expect(bodyOf(cfg('gemini', c), liunian).generationConfig.maxOutputTokens).toBe(32768)
    expect(bodyOf(cfg('openai', c), natal).max_completion_tokens).toBe(16384)
    expect(bodyOf(cfg('openai', c), liunian).max_completion_tokens).toBe(32768)
    expect(bodyOf(cfg('openrouter', c), liunian).max_tokens).toBe(32768)
  })
  it('使用者設定高於下限：照使用者設定；上限 128,000', () => {
    expect(bodyOf(cfg('anthropic', { maxTokens: 65536 }), liunian).max_tokens).toBe(65536)
    expect(bodyOf(cfg('anthropic', { maxTokens: 128000 }), liunian).max_tokens).toBe(128000)
    expect(bodyOf(cfg('anthropic', { maxTokens: 2048 }), kindReq(999999)).max_tokens).toBe(128000)
  })
  it('自訂端點（custom）不拉高，完全照使用者設定', () => {
    expect(bodyOf(cfg('custom', { model: 'llama3.1', maxTokens: 2048 }), liunian).max_tokens).toBe(2048)
  })
  it('雙人請求（不帶 minOutputTokens）行為不變', () => {
    expect(bodyOf(cfg('anthropic', { maxTokens: 2048 })).max_tokens).toBe(2048)
    expect(bodyOf(cfg('openai', { maxTokens: 2048 }), { ...REQ, maxTokens: 1800 }).max_completion_tokens).toBe(2048)
  })
  it('沒有使用者設定（舊設定）時也套下限', () => {
    expect(bodyOf(legacy(cfg('openai')), liunian).max_completion_tokens).toBe(32768)
    expect(bodyOf(legacy(cfg('openai')), REQ).max_completion_tokens).toBe(1500)
  })
  it('測試連線不受下限影響', () => {
    expect(JSON.parse(buildHttpRequest(cfg('anthropic', { maxTokens: 2048 }), { ...liunian, maxTokens: 16 }, { test: true }).init.body).max_tokens).toBe(16)
  })
})
