/**
 * BYOK（Bring Your Own Key）AI 設定：只存在瀏覽器 localStorage 的獨立 key，與人物、報告、分享連結完全分開。
 * API Key 只會出現在 HTTP Header，不進 Prompt、不進匯出檔、不印 log。
 */
export type ProviderId = 'gemini' | 'openrouter' | 'openai' | 'anthropic' | 'custom'
export type WireFormat = 'gemini' | 'openai' | 'anthropic'

export interface ProviderInfo {
  id: ProviderId
  label: string
  format: WireFormat
  baseUrl: string
  models: string[]
  keyRequired: boolean
  recommended?: string
  note: string
  /** 設定頁模型選單的顯示名稱、標籤與一句說明；沒列到的模型直接顯示 ID */
  modelInfo?: Record<string, ModelInfo>
}

export interface ModelInfo {
  label: string
  tag: string
  hint: string
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    format: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    keyRequired: true,
    recommended: '新手推薦',
    note: '原生支援瀏覽器直連，到 Google AI Studio 申請 Key 即可使用。',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    format: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: ['anthropic/claude-sonnet-4', 'google/gemini-2.5-pro', 'openai/gpt-4.1'],
    keyRequired: true,
    recommended: '想用 Claude 首推',
    note: '原生支援瀏覽器直連；一把 Key 可用 Claude、GPT、Gemini。',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    format: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    models: ['gpt-4.1', 'gpt-4.1-mini'],
    keyRequired: true,
    note: '支援瀏覽器直連。',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude',
    format: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    // Fable 放末位；models[0] 仍為預設
    models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
    modelInfo: {
      'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5', tag: '日常首選', hint: '品質與費用平衡，本命與大運深解夠用' },
      'claude-opus-5-5': { label: 'Claude Opus 5.5', tag: '進階深解', hint: '推理更細，適合較複雜的盤' },
      'claude-haiku-5-5': { label: 'Claude Haiku 5.5', tag: '快看・最省', hint: '速度最快、額度用最少，適合先看個大概' },
      'claude-fable-5-2': { label: 'Claude Fable 5.2', tag: '最高階', hint: '適合流年逐月深解與特殊格局覆核；費用與等待時間較高' },
    },
    keyRequired: true,
    note: '瀏覽器直連需官方標頭 anthropic-dangerous-direct-browser-access（本站已自動附上），部分公司網路或瀏覽器擴充仍可能阻擋。若直連遇 CORS 阻擋，建議改選 OpenRouter，或使用一鍵複製 Prompt 貼到 Claude 網頁版。',
  },
  custom: {
    id: 'custom',
    label: '自訂 OpenAI-compatible',
    format: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    models: [],
    keyRequired: false,
    note: '本機 Ollama 需開啟 OLLAMA_ORIGINS=* 才允許瀏覽器連線；LM Studio 或自建代理請確認已開放 CORS。',
  },
}

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[]

export interface AiConfig {
  provider: ProviderId
  model: string
  /** 只有自訂端點會用到 */
  baseUrl: string
  apiKey: string
  /** 解盤請求的輸出上限（思考型模型的思考 token 也計入） */
  maxTokens: number
  /** Anthropic 5.x 的 output_config.effort；其他 provider 不送 */
  thinkingEffort: ThinkingEffort
}

export const MAX_TOKENS_DEFAULT = 16384
export const MAX_TOKENS_MIN = 512
export const MAX_TOKENS_MAX = 128000
export const MAX_TOKENS_PRESETS = [2048, 4096, 8192, 16384, 32768, 65536] as const

export const THINKING_EFFORTS = ['low', 'medium', 'high'] as const
export type ThinkingEffort = (typeof THINKING_EFFORTS)[number]
export const THINKING_EFFORT_DEFAULT: ThinkingEffort = 'medium'

export const normalizeThinkingEffort = (v: unknown): ThinkingEffort =>
  THINKING_EFFORTS.includes(v as ThinkingEffort) ? (v as ThinkingEffort) : THINKING_EFFORT_DEFAULT

/** 數字或數字字串取整並夾在 512–128000；其他（缺漏、空白、NaN）回預設 16384 */
export function normalizeMaxTokens(v: unknown): number {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v
  if (typeof n !== 'number' || !Number.isFinite(n)) return MAX_TOKENS_DEFAULT
  return Math.min(MAX_TOKENS_MAX, Math.max(MAX_TOKENS_MIN, Math.round(n)))
}

/** 自訂輸入的提示；合法或空白回 null */
export function maxTokensHint(text: string): string | null {
  if (!text.trim()) return null
  const n = Number(text)
  if (!Number.isFinite(n)) return `請輸入數字；空白會使用預設 ${MAX_TOKENS_DEFAULT}`
  if (n < MAX_TOKENS_MIN || n > MAX_TOKENS_MAX) return `範圍為 ${MAX_TOKENS_MIN}–${MAX_TOKENS_MAX}，儲存時會調整為 ${normalizeMaxTokens(n)}`
  if (!Number.isInteger(n)) return `需為整數，儲存時會取整為 ${normalizeMaxTokens(n)}`
  return null
}

export const AI_CONFIG_KEY = 'bazi.ai.config.v1'
const FIELD_MAX = 300

export const defaultConfig = (provider: ProviderId = 'gemini'): AiConfig => ({
  provider,
  model: PROVIDERS[provider].models[0] ?? '',
  baseUrl: provider === 'custom' ? PROVIDERS.custom.baseUrl : '',
  apiKey: '',
  maxTokens: MAX_TOKENS_DEFAULT,
  thinkingEffort: THINKING_EFFORT_DEFAULT,
})

/** 已退役（2026-06-15）的 Anthropic 模型，讀取存檔時換成預設 */
const RETIRED_ANTHROPIC = new Set(['claude-sonnet-4-20250514', 'claude-opus-4-20250514'])

const clean = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, FIELD_MAX) : '')

/** 逐欄驗證；壞資料一律回預設，不拋例外 */
export function normalizeConfig(raw: unknown): AiConfig {
  if (!raw || typeof raw !== 'object') return defaultConfig()
  const r = raw as Record<string, unknown>
  const provider = PROVIDER_IDS.includes(r.provider as ProviderId) ? (r.provider as ProviderId) : 'gemini'
  const base = defaultConfig(provider)
  const model = clean(r.model)
  return {
    provider,
    model: !model || (provider === 'anthropic' && RETIRED_ANTHROPIC.has(model)) ? base.model : model,
    baseUrl: provider === 'custom' ? clean(r.baseUrl) || base.baseUrl : '',
    apiKey: clean(r.apiKey),
    maxTokens: normalizeMaxTokens(r.maxTokens),
    thinkingEffort: normalizeThinkingEffort(r.thinkingEffort),
  }
}

/** 自訂端點只接受 http(s)，去掉結尾斜線 */
export function normalizeBaseUrl(url: string): string | null {
  try {
    const u = new URL(url.trim())
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return u.href.replace(/\/+$/, '')
  } catch {
    return null
  }
}

export function configIssue(c: AiConfig): string | null {
  if (PROVIDERS[c.provider].keyRequired && !c.apiKey) return '請先貼上 API Key'
  if (!c.model) return '請選擇或輸入模型 ID'
  if (c.provider === 'custom' && !normalizeBaseUrl(c.baseUrl)) return 'Base URL 格式不正確（需以 http:// 或 https:// 開頭）'
  return null
}

export const isReady = (c: AiConfig) => configIssue(c) === null

/** 狀態燈旁的模型短名：去掉 provider 前綴與日期尾碼 */
export function modelShortName(model: string): string {
  return model.split('/').pop()!.replace(/-\d{8}$/, '')
}

/* ───────────── localStorage（獨立 namespace） ───────────── */

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadConfig(storage = defaultStorage()): AiConfig {
  try {
    const s = storage?.getItem(AI_CONFIG_KEY)
    return normalizeConfig(s ? JSON.parse(s) : null)
  } catch {
    return defaultConfig()
  }
}

export function saveConfig(c: AiConfig, storage = defaultStorage()): AiConfig {
  const n = normalizeConfig(c)
  try {
    storage?.setItem(AI_CONFIG_KEY, JSON.stringify(n))
  } catch {
    // 無痕模式等無法寫入：只留在記憶體
  }
  return n
}

/** 一鍵清除 Key：保留 Provider 與模型，Key 從本機刪除 */
export function clearKey(c: AiConfig, storage = defaultStorage()): AiConfig {
  return saveConfig({ ...c, apiKey: '' }, storage)
}

/* ───────────── 全站共用的設定狀態 ───────────── */

let current: AiConfig | null = null
const listeners = new Set<() => void>()
const clearKeyHooks = new Set<() => void>()

export const aiConfigStore = {
  get(): AiConfig {
    return (current ??= loadConfig())
  },
  set(c: AiConfig) {
    current = saveConfig(c)
    listeners.forEach((l) => l())
  },
  clearKey() {
    current = clearKey(aiConfigStore.get())
    clearKeyHooks.forEach((h) => h())
    listeners.forEach((l) => l())
  },
  /** 清除 Key 時要做的事（aiReading 註冊中止所有背景解盤，避免循環相依） */
  onClearKey(h: () => void) {
    clearKeyHooks.add(h)
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => void listeners.delete(l)
  },
}
