/**
 * AI 解盤本機快取：IndexedDB 為主、localStorage（bazi.ai.cache.v1）備援，兩層同時寫入、讀取時 IDB 優先。
 * 同命盤＋同視角＋同模型＋同 Prompt 版本直接讀快取，不重複扣費；沒有時退回同命盤同視角最新的一筆（換模型不隱藏舊解盤）。
 * 只寫入完整生成的結果；put 回傳是否真的存進任一層，兩層都失敗由畫面提示使用者自行保存。
 */
import type { Chart } from './bazi'
import { AI_STORE, withStore } from './idb'
import type { ProviderId } from './llmConfig'
import { chartData, natalChartData } from './llmPayload'
import { PROMPT_VERSION, type PromptRequest } from './prompt'
import type { LensId } from './relationshipLens'

export interface CachedReading {
  key: string
  /** 同一張命盤（或同一組人）的所有快取共用，用來「清除本盤快取」 */
  scope: string
  /** 雙人視角；單人為 undefined。與 scope 合起來是「同一張卡片」，換模型時用來找舊解盤 */
  lens?: LensId
  /** 單人三區的篇別（natal／dayun:…／liunian:…）；雙人為 undefined */
  slot?: string
  text: string
  provider: ProviderId
  model: string
  createdAt: number
}

export interface CacheBackend {
  get(key: string): Promise<CachedReading | undefined>
  put(entry: CachedReading): Promise<void>
  delete(key: string): Promise<void>
  list(): Promise<CachedReading[]>
}

/** cyrb53：同步、確定性的 53-bit 摘要，兩個 seed 合併成 28 字 hex 降低碰撞 */
function cyrb53(str: string, seed: number): string {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

export const stableHash = (s: string) => cyrb53(s, 1) + cyrb53(s, 2)

/** 命盤指紋：由排盤結果（四柱、五行、喜用、大運、當年流年）算出，生辰改了就換 */
export const chartFingerprint = (charts: Chart[]) => stableHash(JSON.stringify(charts.map(chartData)))

/**
 * 單人本命指紋：只看本命資料，不含當年流年與目前大運（跨年、換大運都不讓三區快取失效）。
 * 雙人 chartFingerprint 不動。
 * 序列化時保留 `currentStep: null`：與 v1.1 前的指紋值相同，既有三區快取的 scope 不變。
 */
export function natalFingerprint(c: Chart): string {
  const d = natalChartData(c)
  return stableHash(JSON.stringify({ ...d, luck: { ...d.luck, currentStep: null } }))
}

/** 單人三區共用的 scope */
export const singleScope = (c: Chart) => `single:${natalFingerprint(c)}`

export function readingScope(mode: PromptRequest['mode'], charts: Chart[]): string {
  return `${mode}:${chartFingerprint(charts)}`
}

export function readingKey(p: { scope: string; lens?: LensId; slot?: string; provider: ProviderId; model: string; request: PromptRequest }): string {
  return [PROMPT_VERSION, p.scope, p.lens ?? '-', p.slot ?? '-', p.provider, p.model, stableHash(`${p.request.system}\n${p.request.user}`)].join('|')
}

export const idbBackend: CacheBackend = {
  get: (key) => withStore<CachedReading | undefined>(AI_STORE, 'readonly', (s) => s.get(key)),
  put: (entry) => withStore(AI_STORE, 'readwrite', (s) => s.put(entry, entry.key)).then(() => undefined),
  delete: (key) => withStore(AI_STORE, 'readwrite', (s) => s.delete(key)).then(() => undefined),
  list: () => withStore<CachedReading[]>(AI_STORE, 'readonly', (s) => s.getAll()),
}

export const AI_CACHE_KEY = 'bazi.ai.cache.v1'
export const LS_MAX_ENTRIES = 30
/** 以 UTF-16 計（瀏覽器 localStorage 配額的計法），約 1.5MB */
export const LS_MAX_BYTES = 1_500_000

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const isQuota = (e: unknown) => e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED')

/** localStorage 備援：單一 key 存最新寫入在前的陣列，超過筆數或大小、或遇配額錯誤就淘汰最舊的 */
export function localBackend(storage: () => KeyValueStorage = () => localStorage): CacheBackend {
  /** 壞資料當作空的，下次寫入直接覆蓋 */
  const read = (): CachedReading[] => {
    try {
      const v = JSON.parse(storage().getItem(AI_CACHE_KEY) ?? '[]') as unknown
      return Array.isArray(v) ? v.filter(isReading) : []
    } catch {
      return []
    }
  }
  const write = (list: CachedReading[]) => {
    let rest = list.slice(0, LS_MAX_ENTRIES)
    while (rest.length > 1 && JSON.stringify(rest).length * 2 > LS_MAX_BYTES) rest = rest.slice(0, -1)
    for (;;) {
      try {
        if (rest.length) storage().setItem(AI_CACHE_KEY, JSON.stringify(rest))
        else storage().removeItem(AI_CACHE_KEY)
        return
      } catch (e) {
        if (!isQuota(e) || rest.length <= 1) throw e
        rest = rest.slice(0, -1)
      }
    }
  }
  return {
    get: async (key) => read().find((e) => e.key === key),
    put: async (entry) => write([{ ...entry }, ...read().filter((e) => e.key !== entry.key)]),
    delete: async (key) => write(read().filter((e) => e.key !== key)),
    list: async () => read(),
  }
}

export function memoryBackend(): CacheBackend {
  const m = new Map<string, CachedReading>()
  return {
    get: async (key) => m.get(key),
    put: async (e) => void m.set(e.key, { ...e }),
    delete: async (key) => void m.delete(key),
    list: async () => [...m.values()],
  }
}

function isReading(x: unknown): x is CachedReading {
  const e = x as CachedReading
  return !!e && typeof e === 'object' && typeof e.text === 'string' && !!e.text.trim() && typeof e.key === 'string'
}

/** 依序傳入的各層：讀取時前面的優先、寫入時每層都寫；不傳就是 IndexedDB＋localStorage */
export function createReadingCache(...given: CacheBackend[]) {
  const layers = given.length ? given : [idbBackend, localBackend()]
  const listAll = async () => (await Promise.all(layers.map((l) => l.list().catch(() => [])))).flat().filter(isReading)
  return {
    async get(key: string): Promise<CachedReading | null> {
      for (const l of layers) {
        const e = await l.get(key).catch(() => undefined)
        if (isReading(e)) return e
      }
      return null
    },
    /** 同 scope＋同視角＋同篇別最新的一筆，不論 provider／模型／進階設定 */
    async getLatest(scope: string, lens?: LensId, slot?: string): Promise<CachedReading | null> {
      const hits = (await listAll()).filter((e) => e.scope === scope && e.lens === lens && e.slot === slot)
      return hits.reduce<CachedReading | null>((best, e) => (!best || e.createdAt > best.createdAt ? e : best), null)
    },
    /** 只接受非空的完整結果；截斷的半篇一律拒收（雙重防護）。回傳是否真的寫進任一層 */
    async put(input: CachedReading & { truncated?: boolean }): Promise<boolean> {
      const { truncated, ...entry } = input
      if (truncated === true || !entry.text.trim()) return false
      const results = await Promise.allSettled(layers.map((l) => l.put(entry)))
      return results.some((r) => r.status === 'fulfilled')
    },
    async clearScope(scope: string): Promise<number> {
      const keys = new Set((await listAll()).filter((e) => e.scope === scope).map((e) => e.key))
      for (const key of keys) await Promise.allSettled(layers.map((l) => l.delete(key)))
      return keys.size
    },
    /** 只清同 scope 的同一篇（單人三區「清除這篇解盤」） */
    async clearSlot(scope: string, slot: string): Promise<number> {
      const keys = new Set((await listAll()).filter((e) => e.scope === scope && e.slot === slot).map((e) => e.key))
      for (const key of keys) await Promise.allSettled(layers.map((l) => l.delete(key)))
      return keys.size
    },
  }
}

export type ReadingCache = ReturnType<typeof createReadingCache>

export const readingCache = createReadingCache()
