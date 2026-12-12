/**
 * 共用的 IndexedDB 開啟器：人物（kv）、已存報告（reports）與 AI 解盤快取（ai）放在同一個 DB。
 * 版本 2 新增 reports store、版本 3 新增 ai store；所有模組必須用同一版本號開啟，否則會 VersionError。
 */
export const DB_NAME = 'bazi-synastry'
export const DB_VERSION = 3
export const KV_STORE = 'kv'
export const REPORTS_STORE = 'reports'
export const AI_STORE = 'ai'

let pending: Promise<IDBDatabase> | null = null

export function openDb(): Promise<IDBDatabase> {
  if (pending) return pending
  pending = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'))
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(KV_STORE)) db.createObjectStore(KV_STORE)
      if (!db.objectStoreNames.contains(REPORTS_STORE)) db.createObjectStore(REPORTS_STORE, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(AI_STORE)) db.createObjectStore(AI_STORE)
    }
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => {
        db.close()
        pending = null
      }
      resolve(db)
    }
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('indexedDB blocked'))
  }).catch((e) => {
    pending = null
    throw e
  })
  return pending
}

/** 把單一 IDBRequest 包成 Promise */
export function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/** 在單一 store 上跑一個交易，交易完成才 resolve */
export async function withStore<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const req = fn(tx.objectStore(store))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}
