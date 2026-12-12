import { CITY_PRESETS, type Gender, type ZiMode, type BirthInput } from './bazi'
import { KV_STORE, withStore } from './idb'
import { BIRTH_YEAR_ERROR, BIRTH_YEAR_RANGE, NAME_MAX_LEN } from './rules'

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

/**
 * 單人命盤的畫面 key：人物 id ＋所有會影響排盤的出生欄位。
 * 編輯人物（例如切到「時辰不明」）後 key 一定改變，整個命盤畫面重新掛載，不會殘留上一版的展開狀態或分數。
 */
export function personViewKey(p: Pick<Person, 'id' | 'date' | 'time' | 'timeUnknown' | 'gender' | 'cityId' | 'longitude' | 'tzOffset' | 'useTrueSolar' | 'ziMode'>): string {
  return [p.id, p.date, p.timeUnknown ? 'notime' : p.time, p.gender, p.cityId, p.longitude, p.tzOffset, p.useTrueSolar ? 'solar' : 'clock', p.ziMode].join('|')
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
const BACKUP_KEY = 'people-backup'
const LS_KEY = 'bazi-synastry:people'
const LS_BACKUP_KEY = 'bazi-synastry:people-backup'
const SEEDED_KEY = 'bazi-synastry:seeded'
/** 最多保留幾份損壞資料的備份 */
const MAX_BACKUPS = 5

const idbGet = <T,>(key: string) => withStore<T | undefined>(KV_STORE, 'readonly', (st) => st.get(key) as IDBRequest<T | undefined>)
const idbSet = (key: string, value: unknown) => withStore(KV_STORE, 'readwrite', (st) => st.put(value, key))

export type StorageKind = 'indexeddb' | 'localstorage' | 'memory'

/**
 * 載入時發現的資料問題：
 * - corrupt：整份讀不出來（JSON 壞掉、不是陣列）。原資料原封不動，另存一份備份，畫面當作沒有人物。
 * - repaired：部分人物補了 id、去掉重複 id 或略過非物件項目。原資料另存備份後，寫回修好的版本。
 */
export type LoadIssue = 'corrupt' | 'repaired'

export interface LoadResult {
  people: Person[]
  storage: StorageKind
  issue?: LoadIssue
}

export interface BackupEntry {
  at: number
  raw: unknown
}

/**
 * 把儲存的原始值整理成人物清單（純函式）：
 * - 非陣列 → null（整份損壞）
 * - 非物件項目略過；缺 id（或 id 不是非空字串）補新 id；重複 id 只保留第一筆
 */
export function sanitizeStored(raw: unknown): { people: Person[]; repaired: boolean } | null {
  if (!Array.isArray(raw)) return null
  const seen = new Set<string>()
  const people: Person[] = []
  let repaired = false
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      repaired = true
      continue
    }
    const p = normalizePerson(item as Partial<Person>)
    if (p.id !== (item as { id?: unknown }).id) repaired = true
    if (seen.has(p.id)) {
      repaired = true
      continue
    }
    seen.add(p.id)
    people.push(p)
  }
  return { people: singleSelf(people), repaired }
}

/** 追加一份備份（與最近一份相同就不重複存）；回傳是否成功 */
async function backupRaw(storage: StorageKind, raw: unknown): Promise<boolean> {
  const append = (list: unknown): BackupEntry[] | null => {
    const prev = Array.isArray(list) ? (list as BackupEntry[]) : []
    const last = prev[prev.length - 1]
    if (last && JSON.stringify(last.raw) === JSON.stringify(raw)) return null
    return [...prev, { at: Date.now(), raw }].slice(-MAX_BACKUPS)
  }
  if (storage === 'indexeddb') {
    try {
      const next = append(await idbGet<BackupEntry[]>(BACKUP_KEY))
      if (next) await idbSet(BACKUP_KEY, next)
      return true
    } catch {
      /* 退回 localStorage */
    }
  }
  try {
    let prev: unknown = null
    try {
      prev = JSON.parse(localStorage.getItem(LS_BACKUP_KEY) ?? 'null')
    } catch {
      /* 備份本身壞了：從頭開始 */
    }
    const next = append(prev)
    if (next) localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}

/** 讀出損壞資料的備份（最新的在最後） */
export async function loadBackups(): Promise<BackupEntry[]> {
  try {
    const v = await idbGet<BackupEntry[]>(BACKUP_KEY)
    if (Array.isArray(v)) return v
  } catch {
    /* 沒有 IndexedDB */
  }
  try {
    const v = JSON.parse(localStorage.getItem(LS_BACKUP_KEY) ?? 'null') as unknown
    return Array.isArray(v) ? (v as BackupEntry[]) : []
  } catch {
    return []
  }
}

/**
 * 載入人物清單。原則：載入失敗時絕不寫回空陣列或範例，壞資料原封不動並另存備份。
 * 只有「部分修復」且備份成功時，才把修好的清單寫回（讓補上的 id 在重整後保持一致）。
 */
export async function loadPeople(): Promise<LoadResult> {
  let raw: unknown
  let storage: StorageKind = 'indexeddb'
  try {
    raw = await idbGet<unknown>(KEY)
  } catch {
    storage = 'localstorage'
    let s: string | null = null
    try {
      s = localStorage.getItem(LS_KEY)
    } catch {
      storage = 'memory'
    }
    if (s !== null) {
      try {
        raw = JSON.parse(s)
      } catch {
        // JSON 損毀：備份原字串（原 key 也不動），當作沒有人物
        await backupRaw(storage, s)
        return { people: [], storage, issue: 'corrupt' }
      }
    }
  }

  if (raw !== undefined && raw !== null) {
    const clean = sanitizeStored(raw)
    if (!clean) {
      await backupRaw(storage, raw)
      return { people: [], storage, issue: 'corrupt' }
    }
    if (clean.repaired) {
      if (await backupRaw(storage, raw)) await savePeople(clean.people, storage)
      return { people: clean.people, storage, issue: 'repaired' }
    }
    return { people: clean.people, storage }
  }

  let seeded = false
  try {
    seeded = localStorage.getItem(SEEDED_KEY) === '1'
  } catch {
    /* 無 localStorage 時視為首次開啟 */
  }
  if (!seeded) {
    try {
      localStorage.setItem(SEEDED_KEY, '1')
    } catch {
      /* ignore */
    }
    // 首次開啟：儲存位置確定是空的，直接存下範例人物（App 不會寫回剛載入的清單）
    await savePeople(SAMPLE_PEOPLE, storage)
    return { people: SAMPLE_PEOPLE, storage }
  }
  return { people: [], storage }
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

/** 姓名：trim 後截到 NAME_MAX_LEN 字（以字元計，emoji 不會被切半） */
export const cleanName = (name: unknown): string => [...String(name ?? '').trim()].slice(0, NAME_MAX_LEN).join('').trim()

/** 出生日期是否為合法日期，且年份在 BIRTH_YEAR_RANGE 內 */
export function isSupportedBirthDate(date: unknown): boolean {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const [y, m, d] = date.split('-').map(Number)
  if (y < BIRTH_YEAR_RANGE.min || y > BIRTH_YEAR_RANGE.max) return false
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

/** 新增／編輯表單驗證：回傳錯誤訊息，通過時回傳空字串 */
export function validatePersonForm(p: Pick<Person, 'name' | 'date' | 'time' | 'timeUnknown'>): string {
  if (!cleanName(p.name)) return '請輸入暱稱'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return '請輸入完整的出生日期'
  if (!isSupportedBirthDate(p.date)) {
    const year = Number(p.date.slice(0, 4))
    return year < BIRTH_YEAR_RANGE.min || year > BIRTH_YEAR_RANGE.max ? BIRTH_YEAR_ERROR : '請輸入完整的出生日期'
  }
  if (!p.timeUnknown && !/^\d{2}:\d{2}$/.test(p.time)) return '請輸入出生時間，或勾選「時辰不明」'
  return ''
}

/** 年份是否超出 1900–2100（日期格式完整時才判斷，打字中途不跳錯） */
export function birthYearIssue(date: string): string {
  const m = /^(\d{4,})-\d{2}-\d{2}$/.exec(date)
  if (!m) return ''
  const y = Number(m[1])
  return y < BIRTH_YEAR_RANGE.min || y > BIRTH_YEAR_RANGE.max ? BIRTH_YEAR_ERROR : ''
}

/** 驗證錯誤對應的欄位：按儲存失敗時捲過去並聚焦 */
export function fieldForError(err: string): string | null {
  if (!err) return null
  if (err.includes('暱稱')) return 'pd-name'
  if (err.includes('時間')) return 'pd-time'
  return 'pd-date'
}

export const YEAR_FIX_HINT = `出生年份需在 ${BIRTH_YEAR_RANGE.min}–${BIRTH_YEAR_RANGE.max} 之間，修正後就會顯示預覽四柱。`

export interface ImportResult {
  people: Person[]
  /** 出生日期不合法或超出 1900–2100 而略過的筆數 */
  skipped: number
}

export function parseImport(text: string): ImportResult {
  const data = JSON.parse(text) as unknown
  const list = Array.isArray(data) ? data : (data as { people?: unknown } | null)?.people
  if (!Array.isArray(list)) throw new Error('找不到人物清單')
  let skipped = 0
  const people: Person[] = []
  for (const raw of list) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Person>
    const name = cleanName(r.name)
    if (!name || !r.date) throw new Error('人物資料缺少暱稱或日期')
    if (!isSupportedBirthDate(r.date)) {
      skipped++
      continue
    }
    people.push(normalizePerson({ ...r, name }))
  }
  if (!people.length && skipped) throw new Error(`沒有可匯入的人物（${BIRTH_YEAR_ERROR}）`)
  return { people, skipped }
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
    id: typeof r.id === 'string' && r.id.trim() ? r.id : newId(),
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

/**
 * 從 JSON 備份匯入（§5 UI-1、§7 RV-4）：
 * - 順序以檔案為準：檔案內的人依檔案順序排在最前面，同 id 以檔案內容覆蓋（含範例人物 id）
 * - 檔案中重複的 id 只取第一筆（與 DS-2 一致）
 * - 檔案中沒有的現有人物接在後面，彼此維持原相對順序，不刪除
 * - 已有本人時，匯入資料的本人標記一律忽略
 */
export function mergeImport(cur: Person[], incoming: Person[]): Person[] {
  const keepSelf = findSelf(cur)
  const fromFile = new Map<string, Person>()
  for (const p of incoming) if (!fromFile.has(p.id)) fromFile.set(p.id, p)
  const merged = [...fromFile.values(), ...cur.filter((p) => !fromFile.has(p.id))]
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

/* ───────────── v1.2.1：首次新增與引導 ───────────── */

/**
 * 儲存人物後的勾選狀態（純函式）：
 * - 編輯：勾選不變。
 * - 新增第一位真實人物（清單裡原本只有範例或是空的）：只勾這個人 → 直接看他的單人命盤，不跟範例配成合盤。
 * - 其他新增：接在原本勾選的後面（沿用舊行為）。
 */
export function selectionAfterSave(before: Person[], selected: string[], saved: Person, isNew: boolean): string[] {
  if (!isNew) return selected
  const firstReal = !saved.sample && !before.some((p) => !p.sample)
  return firstReal ? [saved.id] : [...selected.filter((id) => id !== saved.id), saved.id]
}

export interface OnboardingHint {
  /** 正在看的人還不是本人、清單裡也還沒有本人 → 提示「設為本人」 */
  setSelf: boolean
  /** 清單裡還有範例人物 → 提示一鍵清掉 */
  clearSamples: boolean
}

/** 單人命盤上方的新手引導；看的是範例人物、或兩件事都已完成、或使用者按過「知道了」就不顯示 */
export function onboardingHint(people: Person[], viewingId: string | null, dismissed: boolean): OnboardingHint | null {
  if (dismissed || !viewingId) return null
  const viewing = people.find((p) => p.id === viewingId)
  if (!viewing || viewing.sample) return null
  const hint = { setSelf: !people.some((p) => p.isSelf), clearSamples: people.some((p) => p.sample) }
  return hint.setSelf || hint.clearSamples ? hint : null
}
