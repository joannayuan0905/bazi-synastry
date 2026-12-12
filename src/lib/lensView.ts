/**
 * 合盤方向 A：每個關係視角自己的契合度、一句結論、五行互補速查與相處重點（純函式，只讀既有 PairResult，不重跑 analyzePair）。
 */
import type { PillarKey } from './bazi'
import { ELEMENT_FLAVOR } from './explanations'
import {
  ELEMENT_HABIT,
  FRICTION,
  FRICTION_BLINDSPOT,
  FRICTION_BLINDSPOT_TITLE,
  FRICTION_FALLBACK,
  FRICTION_OVERLOAD,
  FRICTION_OVERLOAD_TITLE,
  LENS_ENDING,
  LENS_GOOD,
  LENS_GOOD_ONEWAY,
  LENS_QUICK,
  LENS_SCENE,
  LENS_TAG,
  LENS_WATCH,
  QUICK_MIRROR,
  QUICK_NONE,
  type FrictionLine,
  type GoodKind,
  type WatchKind,
} from './lensCopy'
import { pairSignals, relationshipLens, type LensBasis, type LensBlock, type LensId, type Palace, type PairSignals, type Side } from './relationshipLens'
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

/** 速查箭頭的方向：雙向互補／單向／沒有誰補誰 */
export type QuickDirection = 'mutual' | 'oneway' | 'none'

export interface LensView {
  lens: LensId
  score: number
  tag: string
  conclusion: string
  /** 五行互補速查：誰補誰（最多 3 條；兩個方向都有時兩邊至少各留 1 條） */
  quick: QuickItem[]
  quickDirection: QuickDirection
  /** 速查沒有項目時的說明 */
  quickEmpty: string
  /** 相處重點左欄：你們合拍的地方 */
  highlights: LensBlock[]
  /** 相處重點右欄：最容易踩到的點 */
  focus: LensBlock
  focusTip: string
  /** 互動摩擦與避雷：情境＋避雷做法，句子與相處重點零重複 */
  frictions: LensBlock[]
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
const MAX_QUICK = 3
const MAX_FRICTIONS = 4
const MIN_FRICTIONS = 2

function goodKind(s: PairSignals, lens: LensId, dir: QuickDirection): GoodKind {
  if (s.mirror) return 'mirror'
  for (const k of GOOD_ORDER[lens]) {
    if (k === 'complement' && dir !== 'none') return dir === 'mutual' ? 'complement' : 'oneway'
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

type RawQuick = Omit<QuickItem, 'text' | 'giver' | 'receiver'> & { giver: Side; receiver: Side }

/** 取前 3 條；若兩個方向都有、但前 3 條只剩一個方向，把最後一條換成另一個方向的第一條，讓箭頭如實反映雙向 */
function pickQuick(all: RawQuick[]): RawQuick[] {
  const top = all.slice(0, MAX_QUICK)
  if (new Set(top.map((q) => q.giver)).size < 2) {
    const missing = all.find((q) => q.giver !== top[0]?.giver)
    if (missing) top.splice(Math.min(top.length, MAX_QUICK) - 1, 1, missing)
  }
  return top
}

function directionOf(q: { giver: Side }[]): QuickDirection {
  const givers = new Set(q.map((x) => x.giver))
  return givers.size === 2 ? 'mutual' : givers.size === 1 ? 'oneway' : 'none'
}

/** 互動摩擦與避雷：依命盤訊號挑情境，句子全部來自 FRICTION_* 表，避免和相處重點逐字重複 */
function frictionLines(s: PairSignals, lens: LensId): (FrictionLine & { key: string })[] {
  const n = s.names
  const out: (FrictionLine & { key: string })[] = []
  const add = (key: string, line: FrictionLine | null) => {
    if (line && !out.some((x) => x.key === key)) out.push({ key, ...line })
  }
  const rel = s.relations.find((x) => LENS_PALACES[lens].includes(x.palace) && x.points < 0) ?? s.relations.find((x) => x.points < 0)
  if (rel) {
    if (rel.rule === 'clash') add('clash', FRICTION.clash(LENS_SCENE[lens]))
    else if (rel.rule === 'punish') add('punish', FRICTION.punish(rel.punish ?? '自刑'))
    else if (rel.rule === 'harm') add('harm', FRICTION.harm())
    else if (rel.rule === 'stemClash') add('stemClash', FRICTION.stemClash())
  }
  const { ab, ba } = s.dm
  const seeing = (tg: string): Side | null => (ab === tg ? 'a' : ba === tg ? 'b' : null)
  if (ab === '劫財') add('jieCai', FRICTION.jieCai(lens))
  const sg = seeing('傷官')
  if (sg) add('shangGuan', FRICTION.shangGuan(n[sg], n[sg === 'a' ? 'b' : 'a']))
  const sk = seeing('七殺')
  if (sk) add('qiSha', FRICTION.qiSha(n[sk], n[sk === 'a' ? 'b' : 'a']))
  const pc = seeing('偏財')
  if (pc) add('pianCai', FRICTION.pianCai(n[pc], n[pc === 'a' ? 'b' : 'a']))
  const ji = s.favor.ji[0]
  // 同盤時兩人互為彼此，單向的「誰累到誰」不成立，改由同質過載說明
  if (ji && !s.mirror) add('ji', FRICTION.ji(n[ji.giver], n[ji.receiver], ELEMENT_HABIT[ji.element]))
  const st = s.strength.stronger
  if (st) add('gap', FRICTION.gap(n[st], n[st === 'a' ? 'b' : 'a']))
  const over = s.bothStrong[0]
  if (over) add('overload', { title: FRICTION_OVERLOAD_TITLE, ...FRICTION_OVERLOAD[over] })
  const lack = s.sharedLack[0]
  if (lack) add('blindspot', { title: FRICTION_BLINDSPOT_TITLE, ...FRICTION_BLINDSPOT[lack] })
  if (s.tone === 'tension') add('tension', FRICTION.tension())
  return out
}

const viewCache = new WeakMap<PairResult, Partial<Record<LensId, LensView>>>()

export function lensView(r: PairResult, lens: LensId): LensView {
  const c = viewCache.get(r) ?? {}
  if (c[lens]) return c[lens]!
  const s = pairSignals(r)
  const res = relationshipLens(r, lens)
  const n = s.names
  const rawQuick: RawQuick[] = s.mirror
    ? []
    : pickQuick([
        ...s.favor.good.map((f) => ({ giver: f.giver, receiver: f.receiver, element: f.element, role: f.role as '用神' | '喜神' })),
        ...s.complements.filter((x) => !s.favor.good.some((f) => f.element === x.element && f.giver === x.giver)).map((x) => ({ giver: x.giver, receiver: x.receiver, element: x.element, role: null })),
      ])
  const quickDirection = directionOf(rawQuick)
  const quick: QuickItem[] = rawQuick.map((q) => ({ ...q, giver: n[q.giver], receiver: n[q.receiver], text: LENS_QUICK[lens](n[q.giver], n[q.receiver], q.element, ELEMENT_FLAVOR[q.element]) }))
  const g = goodKind(s, lens, quickDirection)
  const good = g === 'oneway' ? LENS_GOOD_ONEWAY[lens](n[rawQuick[0].giver], n[rawQuick[0].receiver]) : LENS_GOOD[lens][g]
  const keys = FRICTION_KEYS[lens]
  const pick = (k: string) => res.blocks.find((b) => b.key === k)!
  const focus = keys.map(pick).find((b) => b.tone === 'watch') ?? pick(keys[0])
  const wk = watchKind(s, lens)
  const focusTip = focus.tip ?? `${LENS_WATCH[lens][wk]}。`
  const highlights = res.blocks.filter((b) => b !== focus)

  // 相處重點分頁已出現的段落：避雷分頁一句都不重複
  const shown = new Set([...res.blocks.flatMap((b) => [b.answer, b.tip ?? '']), focusTip].filter(Boolean))
  const fresh = (x: FrictionLine) => !shown.has(x.answer) && !shown.has(x.tip)
  // 命盤訊號最多 3 條，再固定補 1 條這個關係特有的情境（不足 2 條時多補），四個視角不會長得一樣
  const lines = frictionLines(s, lens).filter(fresh).slice(0, MAX_FRICTIONS - 1)
  const target = Math.max(MIN_FRICTIONS, lines.length + 1)
  for (const [i, f] of FRICTION_FALLBACK[lens].entries()) if (lines.length < target && fresh(f)) lines.push({ key: `fallback${i}`, ...f })
  const frictions: LensBlock[] = lines.map((x) => ({ key: `${lens}.friction.${x.key}`, question: x.title, answer: x.answer, tip: x.tip, tone: 'watch', basis: [], fromDefault: x.key.startsWith('fallback') }))

  const seen = new Set<string>()
  const out: LensView = {
    lens,
    score: lensScore(r, lens),
    tag: LENS_TAG[g],
    conclusion: `${good}；${LENS_WATCH[lens][wk]}，${LENS_ENDING[lens]}。`,
    quick,
    quickDirection,
    quickEmpty: s.mirror ? QUICK_MIRROR : QUICK_NONE,
    highlights,
    focus,
    focusTip,
    frictions,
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
