/**
 * 一張 AI 解盤卡片的狀態機（不依賴 React，方便單元測試）。
 * - 換對象／換視角／換模型：setTarget 立即中止舊請求，畫面清空後再讀快取
 * - 串流文字與快取寫入前，雙重確認 requestId 仍是目前請求、cacheKey 仍是目前對象
 * - 只有完整生成（streamChat resolve）才寫快取；停止、錯誤只留在畫面
 * - 停止鈕與生成鈕同位置：開始後 STOP_COOLDOWN_MS 內的停止一律忽略，避免雙擊把剛送出的請求取消
 */
import { LlmError, createRequestGate, streamChat, type LlmErrorKind, type RequestGate } from './llmClient'
import { readingCache, type CachedReading, type ReadingCache } from './llmCache'
import type { AiConfig, ProviderId } from './llmConfig'
import type { PromptRequest } from './prompt'

export interface ReadingTarget {
  key: string
  scope: string
  config: AiConfig
  request: PromptRequest
}

export type ReadingPhase = 'idle' | 'checking' | 'streaming' | 'done' | 'stopped' | 'error'

export interface ReadingState {
  phase: ReadingPhase
  key: string | null
  text: string
  /** 串流中且已過停止冷卻期 */
  stopReady?: boolean
  meta?: { provider: ProviderId; model: string; createdAt: number; fromCache: boolean }
  error?: { kind: LlmErrorKind; message: string; detail?: string }
}

export interface ControllerDeps {
  cache?: ReadingCache
  stream?: typeof streamChat
  gate?: RequestGate
  now?: () => number
}

export const STOP_COOLDOWN_MS = 400

const IDLE: ReadingState = { phase: 'idle', key: null, text: '' }

export function createReadingController(deps: ControllerDeps = {}) {
  const cache = deps.cache ?? readingCache
  const stream = deps.stream ?? streamChat
  const gate = deps.gate ?? createRequestGate()
  const now = deps.now ?? (() => Date.now())
  let target: ReadingTarget | null = null
  let state: ReadingState = IDLE
  let startedAt = 0
  const listeners = new Set<() => void>()
  const set = (s: ReadingState) => {
    state = s
    listeners.forEach((l) => l())
  }
  const isTarget = (key: string) => target?.key === key

  const fromEntry = (e: CachedReading, fromCache: boolean): ReadingState => ({
    phase: 'done',
    key: e.key,
    text: e.text,
    meta: { provider: e.provider, model: e.model, createdAt: e.createdAt, fromCache },
  })

  return {
    getState: () => state,
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    get busy() {
      return gate.busy
    },

    setTarget(t: ReadingTarget | null) {
      if (t && target?.key === t.key) {
        target = t
        return
      }
      gate.abort()
      target = t
      if (!t) return set(IDLE)
      set({ phase: 'checking', key: t.key, text: '' })
      void cache.get(t.key).then((hit) => {
        if (!isTarget(t.key) || state.phase !== 'checking') return
        set(hit ? fromEntry(hit, true) : { phase: 'idle', key: t.key, text: '' })
      })
    },

    /** 回傳是否真的發出請求（進行中不會） */
    generate(): boolean {
      const t = target
      if (!t) return false
      const g = gate.begin()
      if (!g) return false
      const current = () => gate.isCurrent(g.id) && isTarget(t.key)
      startedAt = now()
      set({ phase: 'streaming', key: t.key, text: '', meta: { provider: t.config.provider, model: t.config.model, createdAt: startedAt, fromCache: false } })
      setTimeout(() => {
        if (current()) set({ ...state, stopReady: true })
      }, STOP_COOLDOWN_MS)
      void stream(t.config, t.request, {
        signal: g.signal,
        onText: (full) => {
          if (current()) set({ ...state, text: full })
        },
      }).then(
        (res) => {
          if (!current()) return
          gate.end(g.id)
          const entry: CachedReading = { key: t.key, scope: t.scope, text: res.text, provider: t.config.provider, model: t.config.model, createdAt: now() }
          set(fromEntry(entry, false))
          void cache.put(entry)
        },
        (e: unknown) => {
          if (!current()) return
          gate.end(g.id)
          const err = e instanceof LlmError ? e : new LlmError('network')
          set({ ...state, phase: 'error', error: { kind: err.kind, message: err.message, detail: err.detail } })
        },
      )
      return true
    },

    /** 停止生成：半截文字留在畫面、標示未儲存；冷卻期內忽略 */
    stop() {
      if (!gate.busy || now() - startedAt < STOP_COOLDOWN_MS) return
      gate.abort()
      set({ ...state, phase: 'stopped' })
    },

    async clearScope(): Promise<number> {
      const t = target
      if (!t || gate.busy) return 0
      const n = await cache.clearScope(t.scope)
      if (isTarget(t.key)) set({ phase: 'idle', key: t.key, text: '' })
      return n
    },

    dispose() {
      gate.abort()
      target = null
    },
  }
}
