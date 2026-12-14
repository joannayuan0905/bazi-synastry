/**
 * 瀏覽器直連 LLM：fetch + ReadableStream 串流，統一解析 OpenAI 相容（OpenRouter、Ollama）、Gemini、Anthropic 三種 SSE。
 * 只有收到結束訊號（[DONE]／finishReason／message_stop）才算完整；錯誤一律轉成台灣繁中的 LlmError。
 */
import { MAX_TOKENS_MAX, PROVIDERS, configIssue, normalizeBaseUrl, normalizeMaxTokens, normalizeThinkingEffort, type AiConfig, type ProviderId, type WireFormat } from './llmConfig'

export interface ChatRequest {
  system: string
  user: string
  maxTokens: number
  /** 單人三區深解的輸出下限（IA_SPEC §3.7 方案甲）；自訂端點不套用，雙人不帶 */
  minOutputTokens?: number
}

export type LlmErrorKind = 'config' | 'auth' | 'rate' | 'endpoint' | 'bad-request' | 'server' | 'network' | 'timeout' | 'incomplete' | 'empty' | 'provider' | 'aborted'

export const ERROR_TEXT: Record<LlmErrorKind, string> = {
  config: 'AI 設定不完整，請先到「AI 設定」完成設定',
  auth: 'API Key 無效或權限不足，請檢查後重試',
  rate: '已達 API 頻率或額度上限，請稍後再試或更換模型',
  endpoint: '找不到端點或模型，請確認 Base URL 與模型 ID',
  'bad-request': '請求被拒絕，請確認模型 ID 是否正確、是否支援串流',
  server: 'AI 服務暫時異常，請稍後再試',
  network: '無法連線到 AI 服務（常見於網路中斷或端點不允許瀏覽器直連），請檢查網路後重試，或直接使用一鍵複製 Prompt',
  timeout: '等候回應逾時（超過 10 分鐘沒有收到任何資料），請檢查網路後重試，或換個模型、調低思考強度再試',
  incomplete: '連線中斷，回應不完整，未儲存快取',
  empty: '模型沒有回傳任何內容，請換個模型再試',
  provider: 'AI 服務回報錯誤',
  aborted: '生成已中斷，未儲存快取',
}

/** fetch 失敗（斷網／CORS）時依 provider 給建議：只有 Anthropic 提改用 OpenRouter */
export function networkText(provider: ProviderId): string {
  if (provider === 'anthropic')
    return '瀏覽器無法直連 Anthropic（常見於 CORS 限制或網路中斷）；直連需 anthropic-dangerous-direct-browser-access 標頭（已自動附上），若仍被阻擋建議改用 OpenRouter，或直接使用一鍵複製 Prompt'
  if (provider === 'custom')
    return '無法連線到自訂端點（常見於網路中斷、端點未啟動或未開放 CORS）；請確認 Base URL 可連線，本機 Ollama 需設定 OLLAMA_ORIGINS=*，或直接使用一鍵複製 Prompt'
  return `無法連線到 ${PROVIDERS[provider].label}（常見於網路中斷，或公司網路、瀏覽器擴充阻擋），請檢查網路後重試，或直接使用一鍵複製 Prompt`
}

export class LlmError extends Error {
  readonly kind: LlmErrorKind
  readonly status?: number
  /** 服務端回的原因（已遮蔽 Key），可顯示在小字 */
  readonly detail?: string
  constructor(kind: LlmErrorKind, opts: { status?: number; detail?: string; message?: string } = {}) {
    super(opts.message ?? ERROR_TEXT[kind])
    this.name = 'LlmError'
    this.kind = kind
    this.status = opts.status
    this.detail = opts.detail
  }
}

export function kindForStatus(status: number, body = ''): LlmErrorKind {
  if (status === 401 || status === 403) return 'auth'
  if (status === 429) return 'rate'
  // Gemini 的無效 Key 回 400
  if (status === 400 && /api[ _-]?key/i.test(body)) return 'auth'
  if (status === 404) return 'endpoint'
  if (status >= 500) return 'server'
  return 'bad-request'
}

/** 遮蔽字串裡出現的 Key */
export function redact(text: string, apiKey: string): string {
  return apiKey.length >= 4 ? text.split(apiKey).join('***') : text
}

function errorMessageOf(body: string): string {
  try {
    const j = JSON.parse(body) as unknown
    const e = Array.isArray(j) ? (j[0] as { error?: unknown })?.error : (j as { error?: unknown })?.error
    if (typeof e === 'string') return e
    if (e && typeof (e as { message?: unknown }).message === 'string') return (e as { message: string }).message
  } catch {
    // 不是 JSON：用原文
  }
  return body
}

const DETAIL_MAX = 200

async function httpError(res: Response, apiKey: string): Promise<LlmError> {
  const body = await res.text().catch(() => '')
  const detail = redact(errorMessageOf(body), apiKey).replace(/\s+/g, ' ').trim().slice(0, DETAIL_MAX)
  return new LlmError(kindForStatus(res.status, body), { status: res.status, detail: detail || undefined })
}

/* ───────────── HTTP 請求 ───────────── */

export interface HttpRequest {
  url: string
  init: { method: 'POST'; headers: Record<string, string>; body: string }
}

/** 沒有使用者設定時，思考型模型（思考 token 計入輸出上限）解盤至少給這麼多 */
const THINKING_MIN_TOKENS = 16384

/** Anthropic 5.x（Adaptive Thinking 常駐）：帶使用者設定的 effort */
const isAnthropic5 = (model: string) => /^claude-[a-z]+-5(-|$)/.test(model)

const baseOf = (cfg: AiConfig) => (cfg.provider === 'custom' ? normalizeBaseUrl(cfg.baseUrl) ?? '' : PROVIDERS[cfg.provider].baseUrl)

/**
 * 輸出上限：測試連線用 req 的小值；解盤以使用者設定為準，沒有設定時思考型模型才補到 THINKING_MIN_TOKENS。
 * 單人三區帶 minOutputTokens 時再拉到至少該下限（上限 MAX_TOKENS_MAX）；自訂端點完全照使用者設定。
 */
function outputLimit(cfg: AiConfig, req: ChatRequest, thinks: boolean, test?: boolean): number {
  if (test) return req.maxTokens
  const user = cfg.maxTokens != null ? normalizeMaxTokens(cfg.maxTokens) : thinks ? Math.max(req.maxTokens, THINKING_MIN_TOKENS) : req.maxTokens
  if (cfg.provider === 'custom' || !req.minOutputTokens) return user
  return Math.min(MAX_TOKENS_MAX, Math.max(user, req.minOutputTokens))
}

export function buildHttpRequest(cfg: AiConfig, req: ChatRequest, opts: { test?: boolean } = {}): HttpRequest {
  const format = PROVIDERS[cfg.provider].format
  const base = baseOf(cfg)
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (format === 'gemini') {
    const model = cfg.model.replace(/^models\//, '')
    headers['x-goog-api-key'] = cfg.apiKey
    // 2.5 Pro 無法關閉思考，思考 token 計入上限
    const generationConfig: Record<string, unknown> = { maxOutputTokens: outputLimit(cfg, req, /^gemini-2\.5-pro/.test(model), opts.test) }
    // 2.5 Flash 的思考 token 也算在上限內，關掉避免正文被截斷
    if (/^gemini-2\.5-flash/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 }
    return {
      url: `${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
      init: {
        method: 'POST',
        headers,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: [{ role: 'user', parts: [{ text: req.user }] }],
          generationConfig,
        }),
      },
    }
  }
  if (format === 'anthropic') {
    headers['x-api-key'] = cfg.apiKey
    headers['anthropic-version'] = '2023-06-01'
    headers['anthropic-dangerous-direct-browser-access'] = 'true'
    return {
      url: `${base}/v1/messages`,
      init: {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: outputLimit(cfg, req, true, opts.test),
          ...(isAnthropic5(cfg.model) && { output_config: { effort: normalizeThinkingEffort(cfg.thinkingEffort) } }),
          system: req.system,
          messages: [{ role: 'user', content: req.user }],
          stream: true,
        }),
      },
    }
  }
  if (cfg.apiKey) headers.authorization = `Bearer ${cfg.apiKey}`
  // OpenAI 新模型只認 max_completion_tokens；OpenRouter、Ollama 等相容端點用 max_tokens
  const maxTokens = outputLimit(cfg, req, false, opts.test)
  const limit = cfg.provider === 'openai' ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens }
  return {
    url: `${base}/chat/completions`,
    init: {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
        stream: true,
        ...limit,
      }),
    },
  }
}

/* ───────────── SSE ───────────── */

export interface SseEvent {
  event: string
  data: string
}

/** 逐塊餵入文字，遇到空行就送出一個事件；跨塊斷行（含 \r\n 被切開）都能處理 */
export function createSseParser(onEvent: (e: SseEvent) => void) {
  let buf = ''
  let event = ''
  let data: string[] = []
  const line = (l: string) => {
    if (l === '') {
      if (data.length) onEvent({ event: event || 'message', data: data.join('\n') })
      event = ''
      data = []
      return
    }
    if (l.startsWith(':')) return
    const i = l.indexOf(':')
    const field = i < 0 ? l : l.slice(0, i)
    const value = i < 0 ? '' : l.slice(i + 1).replace(/^ /, '')
    if (field === 'data') data.push(value)
    else if (field === 'event') event = value
  }
  return {
    push(chunk: string) {
      buf += chunk
      for (;;) {
        const m = /\r\n|\r|\n/.exec(buf)
        if (!m) break
        // 結尾單獨的 \r 可能是 \r\n 的前半，等下一塊
        if (m[0] === '\r' && m.index === buf.length - 1) break
        line(buf.slice(0, m.index))
        buf = buf.slice(m.index + m[0].length)
      }
    },
    end() {
      if (buf) line(buf.replace(/\r$/, ''))
      buf = ''
      line('')
    },
  }
}

export interface StreamDelta {
  text?: string
  /** 收到任一種結束訊號 */
  done?: boolean
  finishReason?: string
  error?: string
}

type Json = Record<string, unknown>

function parseJson(data: string): Json | null {
  try {
    const j = JSON.parse(data) as unknown
    return j && typeof j === 'object' ? (j as Json) : null
  } catch {
    return null
  }
}

const errText = (e: unknown) => (typeof e === 'string' ? e : typeof (e as Json)?.message === 'string' ? ((e as Json).message as string) : '服務回報錯誤')

export function interpretEvent(format: WireFormat, ev: SseEvent): StreamDelta {
  if (format === 'openai' && ev.data.trim() === '[DONE]') return { done: true }
  const j = parseJson(ev.data)
  if (!j) return {}
  if (j.error) return { error: errText(j.error) }
  if (format === 'anthropic') {
    const delta = j.delta as Json | undefined
    if (j.type === 'content_block_delta' && delta?.type === 'text_delta') return { text: String(delta.text ?? '') }
    if (j.type === 'message_delta' && typeof delta?.stop_reason === 'string') return { finishReason: delta.stop_reason }
    if (j.type === 'message_stop') return { done: true }
    return {}
  }
  if (format === 'gemini') {
    const cand = (j.candidates as Json[] | undefined)?.[0]
    const parts = ((cand?.content as Json | undefined)?.parts as Json[] | undefined) ?? []
    const text = parts.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text as string).join('')
    const reason = typeof cand?.finishReason === 'string' ? cand.finishReason : undefined
    const blocked = (j.promptFeedback as Json | undefined)?.blockReason
    if (blocked) return { error: `內容被拒絕（${String(blocked)}）` }
    return { ...(text && { text }), ...(reason && { finishReason: reason, done: true }) }
  }
  const choice = (j.choices as Json[] | undefined)?.[0]
  const text = (choice?.delta as Json | undefined)?.content
  const reason = choice?.finish_reason
  return { ...(typeof text === 'string' && text && { text }), ...(typeof reason === 'string' && { finishReason: reason, done: true }) }
}

/* ───────────── 串流呼叫 ───────────── */

/** 思考型模型（Fable／Opus 等）可能好幾分鐘才吐第一個字，且期間不一定有 ping：首包與串流中閒置都容許 10 分鐘 */
export const IDLE_TIMEOUT_MS = 600_000
export const TEST_TIMEOUT_MS = 10_000

export interface StreamOptions {
  signal?: AbortSignal
  onText?: (full: string, delta: string) => void
  idleTimeoutMs?: number
  fetchImpl?: typeof fetch
}

export interface StreamResult {
  text: string
  /** 正常結束但因達輸出上限被截斷（max_tokens／MAX_TOKENS／length）：內容不完整，不得寫入快取 */
  truncated?: boolean
}

export const THINKING_EXHAUSTED = '模型思考耗盡輸出上限，未產出正文（已超出 max_tokens）'
/** 各格式「達輸出上限」的 finishReason */
const TRUNCATED = new Set(['max_tokens', 'MAX_TOKENS', 'length'])

/**
 * IDLE_TIMEOUT_MS 內沒收到任何資料就逾時：送出後、收到回應標頭、收到任何位元組（含思考、ping、keepalive 註解）都重新計時。
 * 正常結束才 resolve；被中止、斷線、沒有結束訊號一律拋 LlmError。
 */
export async function streamChat(cfg: AiConfig, req: ChatRequest, opts: StreamOptions = {}): Promise<StreamResult> {
  if (configIssue(cfg)) throw new LlmError('config', { detail: configIssue(cfg)! })
  const { url, init } = buildHttpRequest(cfg, req)
  const format = PROVIDERS[cfg.provider].format
  const ctrl = new AbortController()
  const onAbort = () => ctrl.abort()
  if (opts.signal?.aborted) throw new LlmError('aborted')
  opts.signal?.addEventListener('abort', onAbort)
  let timedOut = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      timedOut = true
      ctrl.abort()
    }, opts.idleTimeoutMs ?? IDLE_TIMEOUT_MS)
  }
  let text = ''
  let finished = false
  let providerError: string | null = null
  let finishReason: string | undefined
  const parser = createSseParser((ev) => {
    const d = interpretEvent(format, ev)
    if (d.error) providerError ??= d.error
    if (d.finishReason) finishReason = d.finishReason
    if (d.done) finished = true
    if (d.text) {
      text += d.text
      opts.onText?.(text, d.text)
    }
  })
  arm()
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, { ...init, signal: ctrl.signal })
    arm()
    if (!res.ok) throw await httpError(res, cfg.apiKey)
    if (!res.body) throw new LlmError('incomplete')
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      arm()
      parser.push(decoder.decode(value, { stream: true }))
      if (providerError) {
        await reader.cancel().catch(() => {})
        break
      }
    }
    parser.push(decoder.decode())
    parser.end()
    if (providerError) throw new LlmError('provider', { detail: redact(providerError, cfg.apiKey).slice(0, DETAIL_MAX) })
    if (!finished) throw new LlmError('incomplete')
    if (!text.trim()) {
      const detail = `finishReason=${finishReason ?? 'none'}`
      if (finishReason && TRUNCATED.has(finishReason)) throw new LlmError('empty', { message: THINKING_EXHAUSTED, detail })
      throw new LlmError('empty', { detail })
    }
    return { text, truncated: !!finishReason && TRUNCATED.has(finishReason) }
  } catch (e) {
    if (opts.signal?.aborted) throw new LlmError('aborted')
    if (timedOut) throw new LlmError('timeout')
    if (e instanceof LlmError) throw e
    throw new LlmError('network', { message: networkText(cfg.provider) })
  } finally {
    clearTimeout(timer)
    opts.signal?.removeEventListener('abort', onAbort)
  }
}

/** 測試連線：送最小請求，只看 HTTP 狀態，不讀完內容（思考模型可能只回思考內容，仍算成功） */
export async function testConnection(cfg: AiConfig, opts: { fetchImpl?: typeof fetch; timeoutMs?: number; now?: () => number } = {}): Promise<{ latencyMs: number }> {
  if (configIssue(cfg)) throw new LlmError('config', { detail: configIssue(cfg)! })
  const now = opts.now ?? (() => performance.now())
  const maxTokens = PROVIDERS[cfg.provider].format === 'anthropic' ? 16 : 8
  const { url, init } = buildHttpRequest(cfg, { system: '只回覆 OK', user: 'OK', maxTokens }, { test: true })
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? TEST_TIMEOUT_MS)
  const start = now()
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, { ...init, signal: ctrl.signal })
    if (!res.ok) throw await httpError(res, cfg.apiKey)
    await res.body?.cancel().catch(() => {})
    return { latencyMs: Math.round(now() - start) }
  } catch (e) {
    if (ctrl.signal.aborted) throw new LlmError('timeout', { detail: '10 秒內沒有回應' })
    if (e instanceof LlmError) throw e
    throw new LlmError('network', { message: networkText(cfg.provider) })
  } finally {
    clearTimeout(timer)
  }
}

/* ───────────── in-flight lock ───────────── */

/**
 * 每張 AI 卡片一個：同時只允許一個請求（防連點）；結束後可立即再發。
 * 每次 begin 產生新的 AbortController 與遞增 id；寫入畫面或快取前用 isCurrent(id) 確認沒被取代。
 */
export function createRequestGate() {
  let seq = 0
  let active: { id: number; ctrl: AbortController } | null = null
  return {
    begin(): { id: number; signal: AbortSignal } | null {
      if (active) return null
      active = { id: ++seq, ctrl: new AbortController() }
      return { id: active.id, signal: active.ctrl.signal }
    },
    end(id: number) {
      if (active?.id === id) active = null
    },
    abort() {
      active?.ctrl.abort()
      active = null
    },
    isCurrent: (id: number) => active?.id === id,
    get busy() {
      return active !== null
    },
  }
}

export type RequestGate = ReturnType<typeof createRequestGate>
