import { CITY_PRESETS, type Gender, type ZiMode, type BirthInput } from './bazi'
import { KV_STORE, withStore } from './idb'

/** 標籤是自由字串；這四個是預設選項 */
export type Tag = string
export const TAG_PRESETS: Tag[] = ['家人', '朋友', '同事', '伴侶']
export const TAG_MAX_LEN = 12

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
  /** 使用者本人（盲測 QR 的預設對象）；整份清單最多一人 */
  isSelf?: boolean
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
    taiwan: CITY_PRESETS.some((c) => c.id === p.cityId && c.taiwan),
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

const KEY = 'people'
const LS_KEY = 'bazi-synastry:people'
const SEEDED_KEY = 'bazi-synastry:seeded'

const idbGet = <T,>(key: string) => withStore<T | undefined>(KV_STORE, 'readonly', (st) => st.get(key) as IDBRequest<T | undefined>)
const idbSet = (key: string, value: unknown) => withStore(KV_STORE, 'readwrite', (st) => st.put(value, key))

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
  // 舊資料遷移：缺 tags、tags 不是陣列等，一律正規化
  if (stored) stored = Array.isArray(stored) ? singleSelf(stored.flatMap((p) => (p && typeof p === 'object' && p.id ? [normalizePerson(p)] : []))) : undefined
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
    return normalizePerson(r)
  })
}

/* ───────────── 正規化與標籤 ───────────── */

/** 清理標籤：去空白、去重、限制長度與數量 */
export function cleanTags(raw: unknown): Tag[] {
  if (!Array.isArray(raw)) return []
  const out: Tag[] = []
  for (const t of raw) {
    if (typeof t !== 'string') continue
    const v = t.trim().slice(0, TAG_MAX_LEN)
    if (v && !out.includes(v)) out.push(v)
  }
  return out.slice(0, 8)
}

/** 任何來源（舊版儲存、匯入、分享）的人物資料都經過這裡，缺欄位補預設值 */
export function normalizePerson(r: Partial<Person>): Person {
  return {
    id: r.id ?? newId(),
    name: String(r.name ?? ''),
    gender: r.gender === 'male' ? 'male' : 'female',
    date: String(r.date ?? ''),
    time: r.time ?? '',
    timeUnknown: Boolean(r.timeUnknown) || !r.time,
    cityId: r.cityId ?? 'custom',
    longitude: Number(r.longitude ?? 120),
    tzOffset: Number(r.tzOffset ?? 8),
    useTrueSolar: Boolean(r.useTrueSolar),
    ziMode: r.ziMode === 'midnight00' ? 'midnight00' : 'late23',
    tags: cleanTags(r.tags),
    note: r.note ?? '',
    sample: Boolean(r.sample),
    ...(r.isSelf === true ? { isSelf: true } : {}),
    createdAt: Number(r.createdAt ?? Date.now()),
  }
}

/** 側欄篩選用的標籤清單：預設標籤在前（不論是否有人使用），其後是自訂標籤（依使用次數） */
export function allTags(people: Pick<Person, 'tags'>[]): Tag[] {
  const count = new Map<Tag, number>()
  for (const p of people) for (const t of p.tags) count.set(t, (count.get(t) ?? 0) + 1)
  const custom = [...count.keys()].filter((t) => !TAG_PRESETS.includes(t)).sort((a, b) => count.get(b)! - count.get(a)! || a.localeCompare(b, 'zh-Hant'))
  return [...TAG_PRESETS, ...custom]
}

/**
 * 依名字／標籤搜尋與標籤篩選人物：
 * - query：名字或任一標籤包含此字串（不分大小寫，前後空白忽略）
 * - tags：有選任何標籤時，人物需至少帶有其中一個（OR）
 */
export function filterPeople<T extends Pick<Person, 'name' | 'tags'>>(people: T[], query: string, tags: Tag[]): T[] {
  const q = query.trim().toLowerCase()
  return people.filter((p) => {
    if (tags.length && !p.tags.some((t) => tags.includes(t))) return false
    if (!q) return true
    return p.name.toLowerCase().includes(q) || p.tags.some((t) => t.toLowerCase().includes(q))
  })
}

/** 同一人判定：名字＋出生資料相同（用於分享匯入去重） */
export const personKey = (p: Pick<Person, 'name' | 'date' | 'time' | 'timeUnknown' | 'gender'>) =>
  [p.name.trim(), p.gender, p.date, p.timeUnknown ? '' : p.time].join('|')

/** 把 incoming 加進 list，依 personKey 去重；回傳新清單與實際新增的人 */
export function mergePeople(list: Person[], incoming: Person[]): { people: Person[]; added: Person[]; existing: Person[] } {
  const keys = new Map(list.map((p) => [personKey(p), p]))
  const added: Person[] = []
  const existing: Person[] = []
  for (const p of incoming) {
    const k = personKey(p)
    const hit = keys.get(k)
    if (hit) existing.push(hit)
    else {
      const { isSelf: _ignored, ...rest } = p
      const np = { ...rest, id: newId(), sample: false, createdAt: Date.now() }
      keys.set(k, np)
      added.push(np)
    }
  }
  return { people: [...list, ...added], added, existing }
}

/* ───────────── 本人標記 ───────────── */

const withoutSelf = (p: Person): Person => {
  if (!p.isSelf) return p
  const { isSelf: _drop, ...rest } = p
  return rest
}

/** 把 id 設為本人（其他人一律清掉）；id 為 null 則清空本人。找不到 id 時等同清空 */
export function setSelf(people: Person[], id: string | null): Person[] {
  return people.map((p) => (p.id === id ? { ...p, isSelf: true } : withoutSelf(p)))
}

/** 保證最多一位本人：保留第一位 isSelf，其餘清掉 */
export function singleSelf(people: Person[]): Person[] {
  const first = people.find((p) => p.isSelf)
  return first ? setSelf(people, first.id) : people
}

export const findSelf = (people: Person[]): Person | null => people.find((p) => p.isSelf) ?? null

/** 從 JSON 備份匯入：已有本人時，匯入資料的本人標記一律忽略 */
export function mergeImport(cur: Person[], incoming: Person[]): Person[] {
  const keepSelf = findSelf(cur)
  const map = new Map(cur.map((p) => [p.id, p]))
  for (const p of incoming) map.set(p.id, p)
  const merged = [...map.values()]
  return keepSelf ? setSelf(merged, keepSelf.id) : singleSelf(merged)
}

export type BlindQrTarget = { kind: 'self'; person: Person } | { kind: 'need-self'; candidates: Person[] }

/**
 * 「我的盲測 QR」要用誰：只用標記為本人的那位，不再拿畫面上第一個人頂替（避免誤用別人命盤）。
 * 沒有本人時，回傳目前檢視中、且在自己清單裡的人當作「設為本人」的候選。
 */
export function blindQrTarget(people: Person[], viewingIds: string[]): BlindQrTarget {
  const self = findSelf(people)
  if (self) return { kind: 'self', person: self }
  const candidates = viewingIds.flatMap((id) => people.filter((p) => p.id === id)).slice(0, 3)
  return { kind: 'need-self', candidates }
}

/* ───────────── 排序：陣列順序就是排序（不新增欄位、不升 DB 版本） ───────────── */

/** 把 fromId 移到 toId 的位置（往下拖放在 toId 之後、往上拖放在 toId 之前）；任一 id 不存在時原樣回傳 */
export function movePerson<T extends { id: string }>(list: T[], fromId: string, toId: string): T[] {
  const from = list.findIndex((p) => p.id === fromId)
  const to = list.findIndex((p) => p.id === toId)
  if (from < 0 || to < 0 || from === to) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/** 新增或更新：已存在的 id 原位覆蓋，新的人放最後 */
export function upsertPerson(list: Person[], p: Person): Person[] {
  return list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p]
}
