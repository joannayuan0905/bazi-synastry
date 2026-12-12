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
  /** 例如「甲己合化土」「子午沖」「寅巳刑・無恩之刑」 */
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
  if (combo) out.push({ type: 'stemCombo', label: `${gg}合化${combo[2]}`, tone: 'harmony', element: combo[2] })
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
