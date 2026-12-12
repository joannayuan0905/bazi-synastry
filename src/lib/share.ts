/**
 * 免後端分享連結：把人物出生資料＋檢視模式＋流年年份編進 URL hash。
 *   #s=<base64url(UTF-8 JSON)>
 * JSON 使用精簡鍵並帶版本號 v，解碼時逐欄驗證，任何不合法的輸入都回傳錯誤而不拋例外。
 */
import { cleanName, normalizePerson, type Person } from './people'
import { BIRTH_YEAR_RANGE } from './rules'

export type ViewMode = 'single' | 'pair' | 'liunian' | 'group'

export interface ShareState {
  mode: ViewMode
  year: number
  people: Person[]
}

export const SHARE_VERSION = 1
export const SHARE_PARAM = 's'
export const SHARE_MAX_PEOPLE = 12

const MODE_CODE: Record<ViewMode, string> = { single: 's', pair: 'p', liunian: 'l', group: 'g' }
const CODE_MODE: Record<string, ViewMode> = { s: 'single', p: 'pair', l: 'liunian', g: 'group' }

/** 線上格式（精簡鍵） */
interface WirePerson {
  n: string
  g: 'm' | 'f'
  d: string
  t?: string
  c?: string
  lo: number
  tz: number
  ts?: 1
  z?: 1
}
interface WireState {
  v: number
  m: string
  y: number
  p: WirePerson[]
}

/* ───────────── UTF-8 安全的 base64url ───────────── */

export function base64UrlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function base64UrlDecode(s: string): string {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('含有非 base64url 字元')
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

/* ───────────── 編碼 ───────────── */

export function modeFor(count: number, liunian: boolean): ViewMode {
  if (count <= 1) return 'single'
  if (count === 2) return liunian ? 'liunian' : 'pair'
  return 'group'
}

export function encodeShare(state: ShareState): string {
  const wire: WireState = {
    v: SHARE_VERSION,
    m: MODE_CODE[state.mode],
    y: state.year,
    p: state.people.map((p) => {
      const w: WirePerson = { n: p.name, g: p.gender === 'male' ? 'm' : 'f', d: p.date, lo: round(p.longitude), tz: p.tzOffset }
      if (!p.timeUnknown && p.time) w.t = p.time
      if (p.cityId && p.cityId !== 'custom') w.c = p.cityId
      if (p.useTrueSolar) w.ts = 1
      if (p.ziMode === 'midnight00') w.z = 1
      return w
    }),
  }
  return base64UrlEncode(JSON.stringify(wire))
}

const round = (n: number) => Math.round(n * 100) / 100

/** 產生完整分享網址（保留目前 pathname / search，只換 hash） */
export function buildShareUrl(state: ShareState, base: string): string {
  const u = base.split('#')[0]
  return `${u}#${SHARE_PARAM}=${encodeShare(state)}`
}

/* ───────────── 解碼與驗證 ───────────── */

export type DecodeResult = { ok: true; state: ShareState } | { ok: false; error: string }

const fail = (error: string): DecodeResult => ({ ok: false, error })

function validDate(d: unknown): d is string {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false
  const [y, m, day] = d.split('-').map(Number)
  if (y < BIRTH_YEAR_RANGE.min || y > BIRTH_YEAR_RANGE.max) return false
  const dt = new Date(Date.UTC(y, m - 1, day))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === day
}

function validTime(t: unknown): t is string {
  if (typeof t !== 'string' || !/^\d{2}:\d{2}$/.test(t)) return false
  const [h, m] = t.split(':').map(Number)
  return h < 24 && m < 60
}

const isNum = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi

export function decodeShare(payload: string): DecodeResult {
  let raw: unknown
  try {
    raw = JSON.parse(base64UrlDecode(payload))
  } catch {
    return fail('分享連結格式錯誤，無法解析')
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('分享資料格式錯誤')
  const w = raw as Partial<WireState>
  if (w.v !== SHARE_VERSION) return fail(`不支援的分享連結版本（${String(w.v)}）`)
  const mode = typeof w.m === 'string' ? CODE_MODE[w.m] : undefined
  if (!mode) return fail('分享資料缺少檢視模式')
  if (!isNum(w.y, 1901, 2099) || !Number.isInteger(w.y)) return fail('分享資料的年份不合法')
  if (!Array.isArray(w.p) || w.p.length === 0) return fail('分享資料沒有人物')
  if (w.p.length > SHARE_MAX_PEOPLE) return fail(`分享人數超過 ${SHARE_MAX_PEOPLE} 人`)
  const need = mode === 'single' ? [1, 1] : mode === 'group' ? [3, SHARE_MAX_PEOPLE] : [2, 2]
  if (w.p.length < need[0] || w.p.length > need[1]) return fail('分享資料的人數與模式不符')

  const people: Person[] = []
  for (const [i, x] of w.p.entries()) {
    if (!x || typeof x !== 'object') return fail(`第 ${i + 1} 位人物資料錯誤`)
    const name = typeof x.n === 'string' ? cleanName(x.n) : ''
    if (!name) return fail(`第 ${i + 1} 位人物缺少名字`)
    if (x.g !== 'm' && x.g !== 'f') return fail(`${name} 的性別資料錯誤`)
    if (!validDate(x.d)) return fail(`${name} 的出生日期不合法`)
    if (x.t !== undefined && !validTime(x.t)) return fail(`${name} 的出生時間不合法`)
    if (!isNum(x.lo, -180, 180) || !isNum(x.tz, -12, 14)) return fail(`${name} 的出生地資料錯誤`)
    if (x.c !== undefined && (typeof x.c !== 'string' || !/^[a-z0-9-]{1,32}$/.test(x.c))) return fail(`${name} 的城市代碼錯誤`)
    people.push(
      normalizePerson({
        id: `shared-${i}`,
        name,
        gender: x.g === 'm' ? 'male' : 'female',
        date: x.d,
        time: x.t ?? '',
        timeUnknown: x.t === undefined,
        cityId: x.c ?? 'custom',
        longitude: x.lo,
        tzOffset: x.tz,
        useTrueSolar: x.ts === 1,
        ziMode: x.z === 1 ? 'midnight00' : 'late23',
        tags: [],
        note: '',
        createdAt: 0,
      }),
    )
  }
  return { ok: true, state: { mode, year: w.y, people } }
}

/** 從 location.hash 取出分享資料；沒有分享參數時回傳 null */
export function parseShareHash(hash: string): DecodeResult | null {
  const h = hash.replace(/^#/, '')
  if (!h) return null
  const params = new URLSearchParams(h)
  const payload = params.get(SHARE_PARAM)
  if (payload === null) return null
  return decodeShare(payload)
}

/* ───────────── 盲測 QR 連結 ───────────── */

/**
 * 盲測落地頁：#blind=<與分享連結相同的單人編碼>。
 * 遮罩模式：連結內仍是可還原的出生資料，只是畫面上不顯示。
 */
export const BLIND_PARAM = 'blind'

export function buildBlindUrl(owner: Person, base: string): string {
  return `${base.split('#')[0]}#${BLIND_PARAM}=${encodeShare({ mode: 'single', year: new Date().getFullYear(), people: [owner] })}`
}

export type BlindLink = { ok: true; owner: Person } | { ok: false; error: string }

export function parseBlindHash(hash: string): BlindLink | null {
  const payload = new URLSearchParams(hash.replace(/^#/, '')).get(BLIND_PARAM)
  if (payload === null) return null
  const res = decodeShare(payload)
  if (!res.ok) return { ok: false, error: res.error }
  if (res.state.mode !== 'single') return { ok: false, error: '盲測連結格式錯誤' }
  return { ok: true, owner: res.state.people[0] }
}
