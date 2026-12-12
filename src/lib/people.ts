import type { Gender, ZiMode, BirthInput } from './bazi'

export type Tag = '家人' | '同事' | '朋友'
export const TAGS: Tag[] = ['家人', '同事', '朋友']

export interface Person {
  id: string
  name: string
  gender: Gender
  date: string
  time: string
  timeUnknown: boolean
  cityId: string
  longitude: number
  tzOffset: number
  useTrueSolar: boolean
  ziMode: ZiMode
  tags: Tag[]
  note: string
  sample?: boolean
  createdAt: number
}

export function toBirthInput(p: Person): BirthInput {
  return {
    date: p.date,
    time: p.time,
    timeUnknown: p.timeUnknown,
    gender: p.gender,
    longitude: p.longitude,
    tzOffset: p.tzOffset,
    useTrueSolar: p.useTrueSolar,
    ziMode: p.ziMode,
  }
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export const SAMPLE_PEOPLE: Person[] = [
  {
    id: 'sample-1', name: '範例・小安', gender: 'female', date: '1992-05-12', time: '08:30', timeUnknown: false,
    cityId: 'taipei', longitude: 121.56, tzOffset: 8, useTrueSolar: true, ziMode: 'late23',
    tags: ['朋友'], note: '範例人物，可一鍵刪除', sample: true, createdAt: 1,
  },
  {
    id: 'sample-2', name: '範例・阿哲', gender: 'male', date: '1990-11-03', time: '23:20', timeUnknown: false,
    cityId: 'kaohsiung', longitude: 120.3, tzOffset: 8, useTrueSolar: false, ziMode: 'late23',
    tags: ['同事'], note: '晚子時出生，可切換子時派別比較', sample: true, createdAt: 2,
  },
  {
    id: 'sample-3', name: '範例・美玲', gender: 'female', date: '1988-08-20', time: '', timeUnknown: true,
    cityId: 'hongkong', longitude: 114.17, tzOffset: 8, useTrueSolar: false, ziMode: 'late23',
    tags: ['家人'], note: '時辰不明，只排三柱', sample: true, createdAt: 3,
  },
]

/* ───────────── 儲存：IndexedDB，失敗退回 localStorage ───────────── */

const DB_NAME = 'bazi-synastry'
const STORE = 'kv'
const KEY = 'people'
const LS_KEY = 'bazi-synastry:people'
const SEEDED_KEY = 'bazi-synastry:seeded'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'))
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key)
    req.onsuccess = () => resolve(req.result as T | undefined)
    req.onerror = () => reject(req.error)
  })
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export type StorageKind = 'indexeddb' | 'localstorage' | 'memory'

export async function loadPeople(): Promise<{ people: Person[]; storage: StorageKind }> {
  let stored: Person[] | undefined
  let storage: StorageKind = 'indexeddb'
  try {
    stored = await idbGet<Person[]>(KEY)
  } catch {
    storage = 'localstorage'
    try {
      const s = localStorage.getItem(LS_KEY)
      stored = s ? (JSON.parse(s) as Person[]) : undefined
    } catch {
      storage = 'memory'
    }
  }
  let seeded = false
  try {
    seeded = localStorage.getItem(SEEDED_KEY) === '1'
  } catch {
    /* 無 localStorage 時視為首次開啟 */
  }
  if (!stored && !seeded) {
    try {
      localStorage.setItem(SEEDED_KEY, '1')
    } catch {
      /* ignore */
    }
    return { people: SAMPLE_PEOPLE, storage }
  }
  return { people: stored ?? [], storage }
}

export async function savePeople(people: Person[], storage: StorageKind): Promise<void> {
  if (storage === 'indexeddb') {
    try {
      await idbSet(KEY, people)
      return
    } catch {
      /* 退回 localStorage */
    }
  }
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(people))
  } catch {
    /* memory only */
  }
}

/* ───────────── JSON 匯出／匯入 ───────────── */

export function exportJson(people: Person[]): string {
  return JSON.stringify({ app: 'bazi-synastry', version: 1, exportedAt: new Date().toISOString(), people }, null, 2)
}

export function parseImport(text: string): Person[] {
  const data = JSON.parse(text) as unknown
  const list = Array.isArray(data) ? data : (data as { people?: unknown }).people
  if (!Array.isArray(list)) throw new Error('找不到人物清單')
  return list.map((raw) => {
    const r = raw as Partial<Person>
    if (!r.name || !r.date) throw new Error('人物資料缺少暱稱或日期')
    return {
      id: r.id ?? newId(),
      name: String(r.name),
      gender: r.gender === 'male' ? 'male' : 'female',
      date: String(r.date),
      time: r.time ?? '',
      timeUnknown: Boolean(r.timeUnknown) || !r.time,
      cityId: r.cityId ?? 'custom',
      longitude: Number(r.longitude ?? 120),
      tzOffset: Number(r.tzOffset ?? 8),
      useTrueSolar: Boolean(r.useTrueSolar),
      ziMode: r.ziMode === 'midnight00' ? 'midnight00' : 'late23',
      tags: Array.isArray(r.tags) ? (r.tags.filter((t) => TAGS.includes(t as Tag)) as Tag[]) : [],
      note: r.note ?? '',
      sample: Boolean(r.sample),
      createdAt: Number(r.createdAt ?? Date.now()),
    }
  })
}
