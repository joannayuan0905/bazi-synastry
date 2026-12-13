/**
 * 流年／流月動態合盤。
 * 流年以立春為界；流月以「節」為界（立春寅月起，至隔年小寒丑月止），
 * 干支與交節時刻都取自 lunar-typescript（北京時間）。
 */
import { Solar } from 'lunar-typescript'
import { GAN_WUXING, PILLAR_LABEL, ZHI_WUXING, tenGod, type Chart, type PillarKey } from './bazi'
import { branchRelations, mergeRelations, stemRelations, type Relation } from './relations'
import { SINGLE_MONTH_TONE, TRANSIT_TONE, TRANSIT_WEIGHTS as TW, YEAR_RANGE, type WuXing } from './rules'
import { HIDDEN, analyzeStrength, type FavorRole } from './strength'
import type { PersonRef } from './synastry'
import { proseName } from './utils'

export interface GanZhi {
  gan: string
  zhi: string
  ganZhi: string
}

/** lunar-typescript 節氣表的鍵（簡體）與繁體顯示名稱；最後一個「小寒」取隔年（XIAO_HAN） */
const JIE_KEYS: [string, string][] = [
  ['立春', '立春'], ['惊蛰', '驚蟄'], ['清明', '清明'], ['立夏', '立夏'], ['芒种', '芒種'], ['小暑', '小暑'],
  ['立秋', '立秋'], ['白露', '白露'], ['寒露', '寒露'], ['立冬', '立冬'], ['大雪', '大雪'], ['XIAO_HAN', '小寒'],
]

export interface LiuYue extends GanZhi {
  /** 1 = 寅月 … 12 = 丑月 */
  index: number
  /** 起始的節，例如「驚蟄」 */
  jie: string
  /** 交節時刻（北京時間）YYYY-MM-DD HH:mm:ss */
  start: string
  /** 下一個節的交節時刻（本月結束） */
  end: string
}

export function assertYear(year: number) {
  if (!Number.isInteger(year) || year < YEAR_RANGE.min || year > YEAR_RANGE.max)
    throw new Error(`年份需介於 ${YEAR_RANGE.min}–${YEAR_RANGE.max}`)
}

/** 流年干支（立春後的干支年） */
export function liuNianGanZhi(year: number): GanZhi {
  assertYear(year)
  const gz = Solar.fromYmd(year, 6, 1).getLunar().getYearInGanZhiExact()
  return { gan: gz[0], zhi: gz[1], ganZhi: gz }
}

/** 該流年的 12 個節氣月 */
export function liuYueList(year: number): LiuYue[] {
  assertYear(year)
  // 6/1 所在的農曆年節氣表涵蓋當年立春到隔年立春（LI_CHUN）
  const table = Solar.fromYmd(year, 6, 1).getLunar().getJieQiTable()
  const starts = JIE_KEYS.map(([k]) => table[k])
  const nextLiChun = table['LI_CHUN']
  return JIE_KEYS.map(([, name], i) => {
    const s = starts[i]
    const e = i < 11 ? starts[i + 1] : nextLiChun
    const mid = Solar.fromJulianDay((s.getJulianDay() + e.getJulianDay()) / 2)
    const gz = mid.getLunar().getMonthInGanZhiExact()
    return { index: i + 1, jie: name, start: s.toYmdHms(), end: e.toYmdHms(), gan: gz[0], zhi: gz[1], ganZhi: gz }
  })
}

/* ───────────── 個人 × 流年／流月 ───────────── */

export interface TransitHit {
  relation: Relation
  /** 命局被引動的柱 */
  target: PillarKey
  part: '干' | '支'
  /** 日支（夫妻宮）或月柱 → 特別標出 */
  focus: '夫妻宮' | '月柱' | null
  points: number
  /** 例如「流年午 × 日支子」 */
  where: string
  /** 例如「流年午 × 日支子：午子沖」 */
  text: string
}

export interface FavorHit {
  part: '干' | '支'
  element: WuXing
  role: FavorRole
  points: number
}

export interface PersonTransit {
  name: string
  /** 流年（月）天干對日主的十神 */
  ganTenGod: string
  /** 流年（月）地支本氣對日主的十神 */
  zhiTenGod: string
  hits: TransitHit[]
  favor: FavorHit[]
  score: number
}

const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) * 10) / 10

export function personTransit(p: PersonRef, gz: GanZhi, kind: '流年' | '流月'): PersonTransit {
  const c: Chart = p.chart
  const hits: TransitHit[] = []
  for (const pl of c.pillars) {
    const focus = pl.key === 'day' ? '夫妻宮' : pl.key === 'month' ? '月柱' : null
    for (const rel of stemRelations(gz.gan, pl.gan)) {
      const pts = pl.key === 'day' ? TW.dayStem[rel.type] ?? 0 : pl.key === 'month' ? TW.monthStem[rel.type] ?? 0 : 0
      const where = `${kind}${gz.gan} × ${PILLAR_LABEL[pl.key].replace('柱', '')}干${pl.gan}`
      hits.push({ relation: rel, target: pl.key, part: '干', focus: pl.key === 'month' ? '月柱' : null, points: pts, where, text: `${where}：${rel.label}` })
    }
    const table = pl.key === 'day' ? TW.dayBranch : pl.key === 'month' ? TW.monthBranch : {}
    const m = mergeRelations(branchRelations(gz.zhi, pl.zhi), (r) => table[r.type] ?? 0)
    if (m) {
      const where = `${kind}${gz.zhi} × ${PILLAR_LABEL[pl.key].replace('柱', '')}支${pl.zhi}`
      hits.push({ relation: m.relation, target: pl.key, part: '支', focus, points: m.points, where, text: `${where}：${m.relation.label}` })
    }
  }
  const st = analyzeStrength(c)
  const favor: FavorHit[] = [
    { part: '干', element: GAN_WUXING[gz.gan] },
    { part: '支', element: ZHI_WUXING[gz.zhi] },
  ].map((f) => ({ ...(f as { part: '干' | '支'; element: WuXing }), role: st.roles[f.element], points: TW.favor[st.roles[f.element]] }))
  return {
    name: proseName(p.name),
    ganTenGod: tenGod(c.dayMaster, gz.gan),
    zhiTenGod: tenGod(c.dayMaster, HIDDEN[gz.zhi][0]),
    hits,
    favor,
    score: sum([...hits.map((h) => h.points), ...favor.map((f) => f.points)]),
  }
}

export type Tone = 'harmony' | 'steady' | 'tension'
export const toneOf = (score: number): Tone =>
  score >= TRANSIT_TONE.harmony ? 'harmony' : score <= TRANSIT_TONE.tension ? 'tension' : 'steady'
export const TONE_LABEL: Record<Tone, string> = { harmony: '和諧', steady: '平穩', tension: '緊張' }

export interface PairMonth extends LiuYue {
  a: PersonTransit
  b: PersonTransit
  score: number
  tone: Tone
}

export interface PairYear {
  year: number
  gz: GanZhi
  a: PersonTransit
  b: PersonTransit
  score: number
  tone: Tone
  months: PairMonth[]
}

export function analyzePairYear(a: PersonRef, b: PersonRef, year: number): PairYear {
  const gz = liuNianGanZhi(year)
  const ta = personTransit(a, gz, '流年')
  const tb = personTransit(b, gz, '流年')
  const months = liuYueList(year).map((m) => {
    const ma = personTransit(a, m, '流月')
    const mb = personTransit(b, m, '流月')
    const score = sum([ma.score, mb.score])
    return { ...m, a: ma, b: mb, score, tone: toneOf(score) }
  })
  const score = sum([ta.score, tb.score])
  return { year, gz, a: ta, b: tb, score, tone: toneOf(score), months }
}

/* ───────────── 單人 × 流年／流月（IA_SPEC §3.3；只組合既有函式，不改計分） ───────────── */

/** 節氣表支援範圍內（1901–2099）才回 true；不拋例外 */
export const inYearRange = (y: number) => Number.isInteger(y) && y >= YEAR_RANGE.min && y <= YEAR_RANGE.max

export interface SingleMonth extends LiuYue {
  transit: PersonTransit
  score: number
  tone: Tone
}

export interface SingleYear {
  year: number
  gz: GanZhi
  transit: PersonTransit
  score: number
  tone: Tone
  months: SingleMonth[]
}

export const singleToneOf = (score: number): Tone =>
  score >= SINGLE_MONTH_TONE.harmony ? 'harmony' : score <= SINGLE_MONTH_TONE.tension ? 'tension' : 'steady'
export const SINGLE_TONE_LABEL: Record<Tone, string> = { harmony: '順', steady: '平', tension: '壓' }

/** 單人流年＋12 流月；超出 YEAR_RANGE 回 null，不呼叫節氣表、不拋例外 */
export function analyzeSingleYear(p: PersonRef, year: number): SingleYear | null {
  if (!inYearRange(year)) return null
  const gz = liuNianGanZhi(year)
  const transit = personTransit(p, gz, '流年')
  const months = liuYueList(year).map((m) => {
    const t = personTransit(p, m, '流月')
    return { ...m, transit: t, score: t.score, tone: singleToneOf(t.score) }
  })
  return { year, gz, transit, score: transit.score, tone: singleToneOf(transit.score), months }
}

/** 交節時刻（北京時間字串）→ 毫秒 */
const jieMs = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16), +s.slice(17, 19)) - 8 * 3600000

/** now（毫秒）落在哪個流月；不在這一年回 undefined */
export function liuYueAt<T extends LiuYue>(months: T[], now: number): T | undefined {
  return months.find((m) => jieMs(m.start) <= now && now < jieMs(m.end))
}

/** 月份簡短日期：03/05 */
export const md = (ymdhms: string) => `${ymdhms.slice(5, 7)}/${ymdhms.slice(8, 10)}`

/** 例如「甲午月（06/05–07/07）」 */
export const liuYueTitle = (m: LiuYue) => `${m.ganZhi}月（${md(m.start)}–${md(m.end)}）`
