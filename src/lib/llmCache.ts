/**
 * AI 解盤本機快取（IndexedDB）：同命盤＋同視角＋同模型＋同 Prompt 版本直接讀快取，不重複扣費。
 * 只寫入完整生成的結果；讀寫失敗（無痕模式、配額）一律當作沒有快取，不影響畫面。
 */
import type { Chart } from './bazi'
import { AI_STORE, withStore } from './idb'
import type { ProviderId } from './llmConfig'
import { chartData } from './llmPayload'
import { PROMPT_VERSION, type PromptRequest } from './prompt'
import type { LensId } from './relationshipLens'

export interface CachedReading {
  key: string
  /** 同一張命盤（或同一組人）的所有快取共用，用來「清除本盤快取」 */
  scope: string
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

export function readingScope(mode: PromptRequest['mode'], charts: Chart[]): string {
  return `${mode}:${chartFingerprint(charts)}`
}

export function readingKey(p: { scope: string; lens?: LensId; provider: ProviderId; model: string; request: PromptRequest }): string {
  return [PROMPT_VERSION, p.scope, p.lens ?? '-', p.provider, p.model, stableHash(`${p.request.system}\n${p.request.user}`)].join('|')
}

export const idbBackend: CacheBackend = {
  get: (key) => withStore<CachedReading | undefined>(AI_STORE, 'readonly', (s) => s.get(key)),
  put: (entry) => withStore(AI_STORE, 'readwrite', (s) => s.put(entry, entry.key)).then(() => undefined),
  delete: (key) => withStore(AI_STORE, 'readwrite', (s) => s.delete(key)).then(() => undefined),
  list: () => withStore<CachedReading[]>(AI_STORE, 'readonly', (s) => s.getAll()),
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

const isReading = (x: unknown): x is CachedReading =>
  !!x && typeof x === 'object' && typeof (x as CachedReading).text === 'string' && typeof (x as CachedReading).key === 'string'

export function createReadingCache(backend: CacheBackend = idbBackend) {
  return {
    async get(key: string): Promise<CachedReading | null> {
      try {
        const e = await backend.get(key)
        return isReading(e) && e.text.trim() ? e : null
      } catch {
        return null
      }
    },
    /** 只接受非空的完整結果；回傳是否寫入成功 */
    async put(entry: CachedReading): Promise<boolean> {
      if (!entry.text.trim()) return false
      try {
        await backend.put(entry)
        return true
      } catch {
        return false
      }
    },
    async clearScope(scope: string): Promise<number> {
      try {
        const hits = (await backend.list()).filter((e) => isReading(e) && e.scope === scope)
        for (const e of hits) await backend.delete(e.key)
        return hits.length
      } catch {
        return 0
      }
    },
  }
}

export type ReadingCache = ReturnType<typeof createReadingCache>

export const readingCache = createReadingCache()
