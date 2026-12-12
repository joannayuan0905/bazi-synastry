/**
 * 干支關係表與查詢：合盤（兩人之間）與流年／流月（運勢干支 × 命局）共用。
 * 每一種關係都有固定的 RelationType，白話文案（explanations.ts）以此為鍵。
 */
import type { WuXing } from './rules'

export const STEM_COMBOS: [string, string, WuXing][] = [
  ['甲', '己', '土'], ['乙', '庚', '金'], ['丙', '辛', '水'], ['丁', '壬', '木'], ['戊', '癸', '火'],
]
export const STEM_CLASHES: [string, string][] = [['甲', '庚'], ['乙', '辛'], ['丙', '壬'], ['丁', '癸']]
export const SIX_COMBOS: [string, string][] = [['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']]
export const SIX_CLASHES: [string, string][] = [['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']]
export const SIX_HARMS: [string, string][] = [['子', '未'], ['丑', '午'], ['寅', '巳'], ['卯', '辰'], ['申', '亥'], ['酉', '戌']]
export const PUNISH_PAIRS: [string, string, PunishKind][] = [
  ['寅', '巳', '無恩之刑'], ['巳', '申', '無恩之刑'], ['寅', '申', '無恩之刑'],
  ['丑', '戌', '恃勢之刑'], ['戌', '未', '恃勢之刑'], ['丑', '未', '恃勢之刑'],
  ['子', '卯', '無禮之刑'],
]
export const SELF_PUNISH = ['辰', '午', '酉', '亥']
export const TRINES: { set: [string, string, string]; el: WuXing }[] = [
  { set: ['申', '子', '辰'], el: '水' },
  { set: ['亥', '卯', '未'], el: '木' },
  { set: ['寅', '午', '戌'], el: '火' },
  { set: ['巳', '酉', '丑'], el: '金' },
]

export type PunishKind = '無恩之刑' | '恃勢之刑' | '無禮之刑' | '自刑'

/** 所有干支關係類型（新增類型時，explanations.ts 必須補上對應文案，測試會檢查） */
export const RELATION_TYPES = [
  'stemCombo',
  'stemClash',
  'sixCombo',
  'halfTrine',
  'trine',
  'clash',
  'harm',
  'punish',
] as const
export type RelationType = (typeof RELATION_TYPES)[number]

export interface Relation {
  type: RelationType
  /** 例如「甲己合」「子午沖」「寅巳刑・無恩之刑」「寅申沖（兼刑）」 */
  label: string
  /** 和諧（合）或緊張（沖刑害） */
  tone: 'harmony' | 'tension'
  punish?: PunishKind
  element?: WuXing
}

export const pairIn = <T extends [string, string, ...unknown[]]>(list: T[], a: string, b: string) =>
  list.find(([x, y]) => (x === a && y === b) || (x === b && y === a))

/**
 * 兩個天干之間的關係（五合／相沖），label 依 a、b 順序書寫（與地支一致）。
 * 先前固定寫成表內順序（如一律「丙壬沖」），當 a 方為壬、b 方為丙時，
 * 字序會和「位置」欄（a 方柱位 × b 方柱位）對不上，看起來像柱位標錯。
 */
export function stemRelations(a: string, b: string): Relation[] {
  const out: Relation[] = []
  const gg = `${a}${b}`
  const combo = pairIn(STEM_COMBOS, a, b)
  // 只寫「甲己合」：五合後成不成化要看月令，這版不判
  if (combo) out.push({ type: 'stemCombo', label: `${gg}合`, tone: 'harmony', element: combo[2] })
  const clash = pairIn(STEM_CLASHES, a, b)
  if (clash) out.push({ type: 'stemClash', label: `${gg}沖`, tone: 'tension' })
  return out
}

/** 兩個地支之間的關係（六合／半合／六沖／六害／相刑），label 依 a、b 順序書寫 */
export function branchRelations(a: string, b: string): Relation[] {
  const out: Relation[] = []
  const zz = `${a}${b}`
  if (pairIn(SIX_COMBOS, a, b)) out.push({ type: 'sixCombo', label: `${zz}合`, tone: 'harmony' })
  const trine = TRINES.find((t) => t.set.includes(a) && t.set.includes(b) && a !== b)
  if (trine && (a === trine.set[1] || b === trine.set[1]))
    out.push({ type: 'halfTrine', label: `${zz}半合${trine.el}局`, tone: 'harmony', element: trine.el })
  if (pairIn(SIX_CLASHES, a, b)) out.push({ type: 'clash', label: `${zz}沖`, tone: 'tension' })
  if (pairIn(SIX_HARMS, a, b)) out.push({ type: 'harm', label: `${zz}害`, tone: 'tension' })
  const pun = pairIn(PUNISH_PAIRS, a, b)
  if (a === b && SELF_PUNISH.includes(a)) out.push({ type: 'punish', label: `${zz}自刑`, tone: 'tension', punish: '自刑' })
  else if (pun) out.push({ type: 'punish', label: `${zz}刑・${pun[2]}`, tone: 'tension', punish: pun[2] })
  return out
}

/** 「兼〇」用的單字 */
export const RELATION_VERB: Record<RelationType, '合' | '沖' | '害' | '刑'> = {
  stemCombo: '合', sixCombo: '合', halfTrine: '合', trine: '合', stemClash: '沖', clash: '沖', harm: '害', punish: '刑',
}

/**
 * 同一對干支只計一次分：
 *  - 全是扣分：取最重的一項（同分依沖 > 害 > 刑）
 *  - 有加有減（巳申合兼刑）：取淨值，主項為淨值方向中最重的一項
 * 文字並列其餘關係，例如「寅申沖（兼刑）」「巳申合（兼刑）」。
 */
export function mergeRelations(rels: Relation[], pointsOf: (r: Relation) => number): { relation: Relation; points: number } | null {
  if (!rels.length) return null
  if (rels.length === 1) return { relation: rels[0], points: pointsOf(rels[0]) }
  const pts = rels.map(pointsOf)
  const allNeg = pts.every((p) => p <= 0)
  const points = allNeg ? Math.min(...pts) : pts.reduce((s, p) => s + p, 0)
  const rank = (i: number) => (points >= 0 ? -pts[i] : pts[i])
  const order = rels.map((_, i) => i).sort((i, j) => rank(i) - rank(j) || i - j)
  const main = rels[order[0]]
  const also = order.slice(1).map((i) => RELATION_VERB[rels[i].type]).filter((v) => v !== RELATION_VERB[main.type])
  const head = main.type === 'punish' ? `${main.label.split('・')[0]}` : main.label
  const label = also.length ? `${head}（兼${[...new Set(also)].join('、')}）` : main.label
  return { relation: { ...main, label }, points }
}
