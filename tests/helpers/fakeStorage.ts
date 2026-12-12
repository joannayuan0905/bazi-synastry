/**
 * 測試用的極簡 IndexedDB 與 localStorage（只實作 src/lib/idb.ts、people.ts、llmCache.ts 用到的部分）。
 * 資料以 structuredClone 存放，模擬真實瀏覽器的序列化行為；重新 import 模組（vi.resetModules）就等於重整頁面。
 */
type Store = Map<unknown, unknown>

export function createFakeIndexedDB() {
  const dbs = new Map<string, { version: number; stores: Map<string, Store> }>()
  const indexedDB = {
    open(name: string, version: number) {
      const req: Record<string, unknown> & { onupgradeneeded?: () => void; onsuccess?: () => void } = {}
      setTimeout(() => {
        let rec = dbs.get(name)
        const upgrade = !rec || rec.version < version
        if (!rec) {
          rec = { version, stores: new Map() }
          dbs.set(name, rec)
        }
        const r = rec
        req.result = {
          objectStoreNames: { contains: (s: string) => r.stores.has(s) },
          createObjectStore: (s: string) => r.stores.set(s, new Map()),
          close() {},
          onversionchange: null,
          transaction(store: string) {
            const map = r.stores.get(store)
            if (!map) throw new Error(`NotFoundError: ${store}`)
            const tx: { oncomplete?: () => void; onerror?: () => void; onabort?: () => void; error: null; objectStore: () => unknown } = {
              error: null,
              objectStore: () => ({
                get: (key: unknown) => ({ result: structuredClone(map.get(key)) }),
                put: (value: unknown, key: unknown) => {
                  map.set(key, structuredClone(value))
                  return { result: key }
                },
                delete: (key: unknown) => {
                  map.delete(key)
                  return { result: undefined }
                },
                getAll: () => ({ result: [...map.values()].map((v) => structuredClone(v)) }),
              }),
            }
            setTimeout(() => tx.oncomplete?.(), 0)
            return tx
          },
        }
        if (upgrade) {
          r.version = version
          req.onupgradeneeded?.()
        }
        req.onsuccess?.()
      }, 0)
      return req
    },
  }
  return { indexedDB, dbs }
}

export function createFakeLocalStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
    dump: () => Object.fromEntries(m),
  }
}
