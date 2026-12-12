/**
 * 合盤方向 A：每個關係視角自己的契合度、一句結論、五行互補速查與相處重點（純函式，只讀既有 PairResult，不重跑 analyzePair）。
 */
import type { PillarKey } from './bazi'
import { ELEMENT_FLAVOR } from './explanations'
import { ELEMENT_BLINDSPOT, ELEMENT_OVERLOAD, LENS_ENDING, LENS_GOOD, LENS_QUICK, LENS_TAG, LENS_WATCH, RESONANCE_TEXT, type GoodKind, type WatchKind } from './lensCopy'
import { pairSignals, relationshipLens, type LensBasis, type LensBlock, type LensId, type Palace, type PairSignals } from './relationshipLens'
import { CATEGORY_CAPS, SCORE_BASELINE, TEN_GOD_GROUP, type WuXing } from './rules'
import type { PairResult, ScoreItem } from './synastry'

interface LensWeight {
  /** 干支關係依兩方柱位取平均權重 */
  pillar: Record<PillarKey, number>
  /** 日主互看，依十神類別 */
  dayMaster: (tg: string) => number
  favor: number
  complement: number
  lack: number
  /** 合（正分）與沖刑害（負分）的整體放大 */
  harmony: number
  friction: number
}

/**
 * 伴侶：日柱（日干、日支）與五行／喜用互補最重；同事：日主十神互動與月柱（做事方式）最重；
 * 生意合夥：財官類十神、劫財分財、五行互補與同缺、沖的風險加重；家人朋友：年柱與整體和諧（合加重、沖減輕）。
 */
export const LENS_WEIGHTS: Record<LensId, LensWeight> = {
  partner: { pillar: { year: 0.6, month: 0.8, day: 1.8, time: 0.9 }, dayMaster: () => 1.3, favor: 1.4, complement: 1.4, lack: 1, harmony: 1, friction: 1.1 },
  coworker: { pillar: { year: 0.6, month: 1.8, day: 0.9, time: 0.8 }, dayMaster: () => 1.6, favor: 0.8, complement: 1, lack: 1.2, harmony: 1, friction: 1 },
  business: {
    pillar: { year: 0.9, month: 1.4, day: 1, time: 0.7 },
    dayMaster: (tg) => (tg === '劫財' ? 2 : TEN_GOD_GROUP[tg] === '財' || TEN_GOD_GROUP[tg] === '官殺' ? 1.6 : 1),
    favor: 1.5,
    complement: 1.6,
    lack: 1.6,
    harmony: 0.8,
    friction: 1.4,
  },
  kin: {
    pillar: { year: 1.8, month: 1, day: 0.9, time: 0.7 },
    dayMaster: (tg) => (TEN_GOD_GROUP[tg] === '印' || TEN_GOD_GROUP[tg] === '比劫' ? 1.3 : 0.8),
    favor: 1,
    complement: 1,
    lack: 0.8,
    harmony: 1.3,
    friction: 0.8,
  },
}

function itemWeight(w: LensWeight, it: ScoreItem): number {
  if (it.kind === 'tengod') return w.dayMaster(it.detail ?? '')
  if (it.kind === 'favor') return w.favor
  if (it.kind === 'complement') return w.complement
  if (it.kind === 'lack') return w.lack
  const pos = it.pillars ? (w.pillar[it.pillars[0]] + w.pillar[it.pillars[1]]) / 2 : 1
  return pos * (it.points > 0 ? w.harmony : w.friction)
}

/** 單一視角的契合度：既有明細逐條乘權重，類別上限跟著權重縮放 */
export function lensScore(r: PairResult, lens: LensId): number {
  const w = LENS_WEIGHTS[lens]
  const byCat = new Map<string, { sum: number; maxW: number }>()
  for (const it of r.items) {
    if (it.kind === 'cap') continue
    const k = itemWeight(w, it)
    const c = byCat.get(it.category) ?? { sum: 0, maxW: 0 }
    byCat.set(it.category, { sum: c.sum + it.points * k, maxW: Math.max(c.maxW, k) })
  }
  let total = SCORE_BASELINE
  for (const [cat, { sum, maxW }] of byCat) {
    const cap = CATEGORY_CAPS[cat]
    total += cap === undefined ? sum : Math.max(-cap * maxW, Math.min(cap * maxW, sum))
  }
  return Math.max(0, Math.min(100, Math.round(total)))
}

export interface QuickItem {
  giver: string
  receiver: string
  element: WuXing
  role: '用神' | '喜神' | null
  text: string
}

export interface LensView {
  lens: LensId
  score: number
  tag: string
  conclusion: string
  /** 五行互補速查：誰補誰（最多 3 條） */
  quick: QuickItem[]
  /** 相處重點左欄：你們合拍的地方 */
  highlights: LensBlock[]
  /** 相處重點右欄：最容易踩到的點 */
  focus: LensBlock
  focusTip: string
  /** 互動摩擦與避雷 */
  frictions: LensBlock[]
  /** 互動摩擦與避雷：忌神、同質過載、共同盲區的補充提醒 */
  cautions: string[]
  /** 五行與十神對照：本視角的命理依據 */
  basis: LensBasis[]
  notes: string[]
}

const FRICTION_KEYS: Record<LensId, string[]> = {
  partner: ['partner.conflict', 'partner.yield'],
  coworker: ['coworker.pitfall', 'coworker.talk'],
  business: ['business.breakup', 'business.money'],
  kin: ['kin.boundary', 'kin.frequency'],
}
const LENS_PALACES: Record<LensId, Palace[]> = { partner: ['spouse'], coworker: ['career'], business: ['career', 'family'], kin: ['family'] }
const GOOD_ORDER: Record<LensId, ('complement' | 'harmony' | 'structure')[]> = {
  partner: ['complement', 'harmony', 'structure'],
  coworker: ['structure'],
  business: ['complement', 'structure'],
  kin: ['harmony', 'complement', 'structure'],
}

function goodKind(s: PairSignals, lens: LensId): GoodKind {
  for (const k of GOOD_ORDER[lens]) {
    if (k === 'complement' && (s.favor.good.length || s.complements.length)) return 'complement'
    if (k === 'harmony' && s.tone === 'harmony') return 'harmony'
  }
  const st = s.dm.structure
  return st === 'peer' ? 'peer' : st === 'aGeneratesB' || st === 'bGeneratesA' ? 'generate' : 'control'
}

function watchKind(s: PairSignals, lens: LensId): WatchKind {
  if (s.relations.some((x) => LENS_PALACES[lens].includes(x.palace) && x.points < 0)) return 'clash'
  if (s.dm.ab === '劫財') return 'jieCai'
  if (s.favor.ji.length) return 'ji'
  if (s.tone === 'tension') return 'tension'
  if (s.sharedLack.length || s.bothStrong.length) return 'lack'
  return 'none'
}

const viewCache = new WeakMap<PairResult, Partial<Record<LensId, LensView>>>()

export function lensView(r: PairResult, lens: LensId): LensView {
  const c = viewCache.get(r) ?? {}
  if (c[lens]) return c[lens]!
  const s = pairSignals(r)
  const res = relationshipLens(r, lens)
  const g = goodKind(s, lens)
  const n = s.names
  const quick: QuickItem[] = [
    ...s.favor.good.map((f) => ({ giver: n[f.giver], receiver: n[f.receiver], element: f.element, role: f.role as '用神' | '喜神' })),
    ...s.complements.filter((x) => !s.favor.good.some((f) => f.element === x.element && f.giver === x.giver)).map((x) => ({ giver: n[x.giver], receiver: n[x.receiver], element: x.element, role: null })),
  ]
    .slice(0, 3)
    .map((q) => ({ ...q, text: LENS_QUICK[lens](q.giver, q.receiver, q.element, ELEMENT_FLAVOR[q.element]) }))
  const keys = FRICTION_KEYS[lens]
  const pick = (k: string) => res.blocks.find((b) => b.key === k)!
  const focus = keys.map(pick).find((b) => b.tone === 'watch') ?? pick(keys[0])
  const wk = watchKind(s, lens)
  const seen = new Set<string>()
  const out: LensView = {
    lens,
    score: lensScore(r, lens),
    tag: LENS_TAG[g],
    conclusion: `${LENS_GOOD[lens][g]}；${LENS_WATCH[lens][wk]}，${LENS_ENDING[lens]}。`,
    quick,
    highlights: res.blocks.filter((b) => b !== focus),
    focus,
    focusTip: focus.tip ?? `${LENS_WATCH[lens][wk]}。`,
    frictions: res.blocks.filter((b) => keys.includes(b.key) || b.tone === 'watch'),
    cautions: [
      ...s.favor.ji.map((f) => RESONANCE_TEXT.ji(n[f.giver], n[f.receiver], f.element)),
      ...s.bothStrong.map((el) => ELEMENT_OVERLOAD[el]),
      ...s.sharedLack.map((el) => ELEMENT_BLINDSPOT[el]),
    ],
    basis: res.blocks.flatMap((b) => b.basis).filter((b) => (seen.has(b.term) ? false : (seen.add(b.term), true))),
    notes: res.notes,
  }
  c[lens] = out
  viewCache.set(r, c)
  return out
}

/** 不分關係的干支統計（折疊列用）：幾合幾沖 */
export function relationCounts(r: PairResult): { combo: number; clash: number } {
  const list = r.items.filter((i) => i.kind !== 'cap')
  return { combo: list.filter((i) => i.kind === 'combo').length, clash: list.filter((i) => i.kind === 'clash').length }
}
