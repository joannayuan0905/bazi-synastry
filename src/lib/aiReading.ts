/**
 * AI 解盤卡片的狀態機（不依賴 React，方便單元測試）。
 * - 生成是 module-level 背景任務：每個 cacheKey 一個 job，換對象／換分頁／換視角／卸載都不中止
 * - setTarget／dispose 只把畫面從舊 key 的 job 解除、改讀新 key 自己的狀態，不會串字
 * - 只有完整生成（streamChat resolve 且未截斷）才寫快取，就算當下沒有卡片掛載；停止、錯誤只留在畫面
 * - 快取寫入的真實結果記在 meta.saved，兩層都寫失敗時畫面提示使用者自行保存
 * - 沒有精確 key 的快取時，顯示同 scope＋同視角最新的一筆（換模型／進階設定不隱藏舊解盤）；進行中的 job 永遠優先
 * - 清除 Key 中止生成中的 job：target 變 null 後仍停在 stopped，直到下一次 setTarget
 * - 停止鈕與生成鈕同位置：job 開始後 STOP_COOLDOWN_MS 內的停止一律忽略，手動停止後 STOP_COOLDOWN_MS 內的生成也一律忽略，避免連點來回觸發
 */
import { LlmError, streamChat, type LlmErrorKind } from './llmClient'
import { readingCache, type ReadingCache } from './llmCache'
import { aiConfigStore, type AiConfig, type ProviderId } from './llmConfig'
import type { PromptRequest } from './prompt'
import type { LensId } from './relationshipLens'

export interface ReadingTarget {
  key: string
  scope: string
  lens?: LensId
  /** 單人三區的篇別；雙人為 undefined */
  slot?: string
  config: AiConfig
  request: PromptRequest
}

export type ReadingPhase = 'idle' | 'checking' | 'streaming' | 'done' | 'truncated' | 'stopped' | 'error'

export interface ReadingState {
  phase: ReadingPhase
  key: string | null
  text: string
  /** 串流中且已過停止冷卻期 */
  stopReady?: boolean
  /** saved：完整生成後是否真的存進本機快取（寫入中為 undefined） */
  /** fallback：精確 key 未命中，顯示的是同篇較早（或舊模型）的結果 */
  meta?: { provider: ProviderId; model: string; createdAt: number; fromCache: boolean; saved?: boolean; fallback?: boolean }
  error?: { kind: LlmErrorKind; message: string; detail?: string }
}

export interface ControllerDeps {
  cache?: ReadingCache
  stream?: typeof streamChat
  now?: () => number
}

export const STOP_COOLDOWN_MS = 400

const IDLE: ReadingState = { phase: 'idle', key: null, text: '' }

/* ───────────── 背景任務 ───────────── */

interface ActiveJob {
  key: string
  scope: string
  lens?: LensId
  slot?: string
  ctrl: AbortController
  text: string
  startedAt: number
  status: 'streaming' | 'done' | 'truncated' | 'error' | 'aborted'
  stopReady: boolean
  cooldown: ReturnType<typeof setTimeout>
  error?: ReadingState['error']
  saved?: boolean
  /** 生成中被「清除 API Key」中止 */
  keyCleared?: boolean
  meta: { provider: ProviderId; model: string; createdAt: number }
  subscribers: Set<() => void>
}

/** 每個 cacheKey 同時最多一個 job（同 key 的 in-flight lock）；不同 key 可並行 */
const jobs = new Map<string, ActiveJob>()

const notify = (job: ActiveJob) => job.subscribers.forEach((l) => l())

/** 停止／錯誤／截斷的 job 被畫面讀到後就從 Map 移除，切走再回來改讀快取 */
function settle(job: ActiveJob) {
  if ((job.status === 'error' || job.status === 'aborted' || job.status === 'truncated') && job.subscribers.size > 0 && jobs.get(job.key) === job) jobs.delete(job.key)
}

function abortJob(job: ActiveJob) {
  if (job.status !== 'streaming') return
  job.status = 'aborted'
  clearTimeout(job.cooldown)
  job.ctrl.abort()
  notify(job)
  settle(job)
}

/** 中止所有進行中的 job（清除 API Key 時呼叫） */
export function abortAllActiveJobs() {
  jobs.forEach((job) => {
    job.keyCleared = job.status === 'streaming'
    abortJob(job)
  })
}

aiConfigStore.onClearKey(abortAllActiveJobs)

export function resetActiveJobsForTests() {
  jobs.forEach((job) => {
    job.subscribers.clear()
    abortJob(job)
  })
  jobs.clear()
}

function startJob(t: ReadingTarget, cache: ReadingCache, stream: typeof streamChat, now: () => number): ActiveJob {
  const startedAt = now()
  const job: ActiveJob = {
    key: t.key,
    scope: t.scope,
    lens: t.lens,
    slot: t.slot,
    ctrl: new AbortController(),
    text: '',
    startedAt,
    status: 'streaming',
    stopReady: false,
    cooldown: setTimeout(() => {
      job.stopReady = true
      notify(job)
    }, STOP_COOLDOWN_MS),
    meta: { provider: t.config.provider, model: t.config.model, createdAt: startedAt },
    subscribers: new Set(),
  }
  jobs.set(t.key, job)
  void stream(t.config, t.request, {
    signal: job.ctrl.signal,
    onText: (full) => {
      if (job.status !== 'streaming') return
      job.text = full
      notify(job)
    },
  }).then(
    (res) => {
      if (job.status !== 'streaming') return
      clearTimeout(job.cooldown)
      if (res.truncated) {
        // 截斷的半篇留在畫面可複製／下載，但一律不寫快取
        job.status = 'truncated'
        job.text = res.text
        job.saved = false
        job.meta.createdAt = now()
        notify(job)
        settle(job)
        return
      }
      job.status = 'done'
      job.text = res.text
      job.meta.createdAt = now()
      notify(job)
      void cache.put({ key: job.key, scope: job.scope, lens: job.lens, slot: job.slot, text: res.text, ...job.meta }).then((ok) => {
        job.saved = ok
        notify(job)
        if (ok && jobs.get(job.key) === job) jobs.delete(job.key)
      })
    },
    (e: unknown) => {
      if (job.status !== 'streaming') return
      clearTimeout(job.cooldown)
      const err = e instanceof LlmError ? e : new LlmError('network')
      job.status = 'error'
      job.error = { kind: err.kind, message: err.message, detail: err.detail }
      notify(job)
      settle(job)
    },
  )
  return job
}

const PHASE: Record<ActiveJob['status'], ReadingPhase> = { streaming: 'streaming', done: 'done', truncated: 'truncated', error: 'error', aborted: 'stopped' }

const fromJob = (job: ActiveJob): ReadingState => ({
  phase: PHASE[job.status],
  key: job.key,
  text: job.text,
  ...(job.status === 'streaming' && { stopReady: job.stopReady }),
  meta: { ...job.meta, fromCache: false, saved: job.saved },
  ...(job.error && { error: job.error }),
})

/* ───────────── 卡片 view ───────────── */

export function createReadingController(deps: ControllerDeps = {}) {
  const cache = deps.cache ?? readingCache
  const stream = deps.stream ?? streamChat
  const now = deps.now ?? (() => Date.now())
  let target: ReadingTarget | null = null
  let state: ReadingState = IDLE
  let job: ActiveJob | null = null
  let stoppedAt = -Infinity
  const listeners = new Set<() => void>()
  const set = (s: ReadingState) => {
    state = s
    listeners.forEach((l) => l())
  }
  const isTarget = (key: string) => target?.key === key
  const onJob = () => job && set(fromJob(job))

  const attach = (j: ActiveJob) => {
    detach()
    job = j
    j.subscribers.add(onJob)
    set(fromJob(j))
    settle(j)
  }
  const detach = () => {
    job?.subscribers.delete(onJob)
    job = null
  }
  const streamingJob = () => {
    const j = target && jobs.get(target.key)
    return j?.status === 'streaming' ? j : null
  }

  return {
    getState: () => state,
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    get busy() {
      return streamingJob() !== null
    },

    setTarget(t: ReadingTarget | null) {
      if (t && target?.key === t.key) {
        target = t
        return
      }
      const keyCleared = !t && job?.keyCleared
      detach()
      target = t
      if (!t) return set(keyCleared ? state : IDLE)
      const running = jobs.get(t.key)
      if (running) return attach(running)
      set({ phase: 'checking', key: t.key, text: '' })
      void cache
        .get(t.key)
        .then((hit) => hit ?? cache.getLatest(t.scope, t.lens, t.slot))
        .then((hit) => {
          if (!isTarget(t.key) || state.phase !== 'checking') return
          set(
            hit
              ? {
                  phase: 'done',
                  key: t.key,
                  text: hit.text,
                  meta: { provider: hit.provider, model: hit.model, createdAt: hit.createdAt, fromCache: true, saved: true, ...(hit.key !== t.key && { fallback: true }) },
                }
              : { phase: 'idle', key: t.key, text: '' },
          )
        })
    },

    /** 回傳是否真的發出請求（同 key 進行中、手動停止後冷卻期內不會） */
    generate(): boolean {
      if (!target || streamingJob() || now() - stoppedAt < STOP_COOLDOWN_MS) return false
      attach(startJob(target, cache, stream, now))
      return true
    },

    /** 停止生成：只中止目前 key 的 job，半截文字留在畫面、標示未儲存；開始後冷卻期內忽略 */
    stop() {
      const j = streamingJob()
      if (!j || now() - j.startedAt < STOP_COOLDOWN_MS) return
      stoppedAt = now()
      abortJob(j)
    },

    async clearScope(): Promise<number> {
      const t = target
      if (!t || [...jobs.values()].some((j) => j.scope === t.scope && j.status === 'streaming')) return 0
      const n = await cache.clearScope(t.scope)
      jobs.forEach((j) => j.scope === t.scope && jobs.delete(j.key))
      if (isTarget(t.key)) {
        detach()
        set({ phase: 'idle', key: t.key, text: '' })
      }
      return n
    },

    /** 只清目前這一篇（同 scope＋同 slot）；同一篇有生成中的 job 時拒絕 */
    async clearSlot(): Promise<number> {
      const t = target
      if (!t || t.slot === undefined) return 0
      const slot = t.slot
      const same = (j: ActiveJob) => j.scope === t.scope && j.slot === slot
      if ([...jobs.values()].some((j) => same(j) && j.status === 'streaming')) return 0
      const n = await cache.clearSlot(t.scope, slot)
      jobs.forEach((j) => same(j) && jobs.delete(j.key))
      if (isTarget(t.key)) {
        detach()
        set({ phase: 'idle', key: t.key, text: '' })
      }
      return n
    },

    dispose() {
      detach()
      target = null
    },
  }
}
