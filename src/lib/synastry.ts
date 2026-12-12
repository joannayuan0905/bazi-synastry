import { PILLAR_LABEL, emptyElements, tenGod, tenGodGroupCounts, type Chart, type Pillar } from './bazi'
import {
  CATEGORY_CAPS,
  DAY_MASTER_TEN_GOD_POINTS,
  GROUP_ROLES,
  SCORE_BASELINE,
  STRONG_SHARE,
  SYNASTRY_WEIGHTS as W,
  TEN_GOD_MEANING,
  WEAK_SHARE,
  WU_XING,
  type WuXing,
} from './rules'

/* ───────────── 關係表 ───────────── */

const STEM_COMBOS: [string, string, WuXing][] = [
  ['甲', '己', '土'], ['乙', '庚', '金'], ['丙', '辛', '水'], ['丁', '壬', '木'], ['戊', '癸', '火'],
]
const STEM_CLASHES: [string, string][] = [['甲', '庚'], ['乙', '辛'], ['丙', '壬'], ['丁', '癸']]
const SIX_COMBOS: [string, string][] = [['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']]
const SIX_CLASHES: [string, string][] = [['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']]
const SIX_HARMS: [string, string][] = [['子', '未'], ['丑', '午'], ['寅', '巳'], ['卯', '辰'], ['申', '亥'], ['酉', '戌']]
const PUNISH_PAIRS: [string, string, string][] = [
  ['寅', '巳', '無恩之刑'], ['巳', '申', '無恩之刑'], ['寅', '申', '無恩之刑'],
  ['丑', '戌', '恃勢之刑'], ['戌', '未', '恃勢之刑'], ['丑', '未', '恃勢之刑'],
  ['子', '卯', '無禮之刑'],
]
const SELF_PUNISH = ['辰', '午', '酉', '亥']
const TRINES: { set: [string, string, string]; el: WuXing }[] = [
  { set: ['申', '子', '辰'], el: '水' },
  { set: ['亥', '卯', '未'], el: '木' },
  { set: ['寅', '午', '戌'], el: '火' },
  { set: ['巳', '酉', '丑'], el: '金' },
]

const pairIn = (list: [string, string, ...unknown[]][], a: string, b: string) =>
  list.find(([x, y]) => (x === a && y === b) || (x === b && y === a))

/* ───────────── 型別 ───────────── */

export type RelationKind = 'combo' | 'clash' | 'harm' | 'punish' | 'complement' | 'lack' | 'tengod' | 'cap'

export interface ScoreItem {
  category: string
  kind: RelationKind
  points: number
  /** 例如「甲己合」 */
  label: string
  /** 例如「A 日干 × B 日干」 */
  where: string
  /** 是否涉及日支（夫妻宮）或日干 */
  spouse: boolean
  /** 是否計入上限內（被封頂者仍列出） */
  text: string
}

export interface PersonRef {
  id: string
  name: string
  chart: Chart
}

export interface DayMasterView {
  from: string
  to: string
  tenGod: string
  meaning: string
  points: number
}

export interface ComplementItem {
  element: WuXing
  giver: string
  receiver: string
}

export interface PairResult {
  a: PersonRef
  b: PersonRef
  score: number
  rawScore: number
  baseline: number
  items: ScoreItem[]
  dayMaster: { ab: DayMasterView; ba: DayMasterView }
  complements: ComplementItem[]
  sharedLack: WuXing[]
  spouseNotes: string[]
}

const fmtPts = (n: number) => (n > 0 ? `+${n}` : `${n}`)

function where(a: PersonRef, pa: Pillar, b: PersonRef, pb: Pillar, part: '干' | '支') {
  return `${a.name}${PILLAR_LABEL[pa.key].replace('柱', '')}${part} × ${b.name}${PILLAR_LABEL[pb.key].replace('柱', '')}${part}`
}

/* ───────────── 兩兩分析 ───────────── */

export function analyzePair(a: PersonRef, b: PersonRef): PairResult {
  const raw: ScoreItem[] = []
  const push = (it: Omit<ScoreItem, 'text'>) => {
    const tail = it.where ? `・${it.where}` : ''
    raw.push({ ...it, text: `${fmtPts(it.points)} ${it.category}（${it.label}${tail}）` })
  }

  // 1. 日主十神互看
  const view = (x: PersonRef, y: PersonRef): DayMasterView => {
    const tg = tenGod(x.chart.dayMaster, y.chart.dayMaster)
    return { from: x.name, to: y.name, tenGod: tg, meaning: TEN_GOD_MEANING[tg], points: DAY_MASTER_TEN_GOD_POINTS[tg] ?? 0 }
  }
  const ab = view(a, b)
  const ba = view(b, a)
  for (const v of [ab, ba]) {
    if (v.points !== 0)
      push({ category: '日主互看', kind: 'tengod', points: v.points, label: `${v.from}看${v.to}為${v.tenGod}`, where: '', spouse: false })
  }

  // 2. 天干
  for (const pa of a.chart.pillars) {
    for (const pb of b.chart.pillars) {
      const isDay = pa.key === 'day' && pb.key === 'day'
      const combo = pairIn(STEM_COMBOS, pa.gan, pb.gan)
      if (combo) {
        push({
          category: isDay ? '日干五合' : '天干五合',
          kind: 'combo',
          points: isDay ? W.stemComboDay : W.stemCombo,
          label: `${combo[0]}${combo[1]}合化${combo[2]}`,
          where: where(a, pa, b, pb, '干'),
          spouse: isDay,
        })
      }
      const clash = pairIn(STEM_CLASHES, pa.gan, pb.gan)
      if (clash) {
        push({
          category: isDay ? '日干相沖' : '天干相沖',
          kind: 'clash',
          points: isDay ? W.stemClashDay : W.stemClash,
          label: `${clash[0]}${clash[1]}沖`,
          where: where(a, pa, b, pb, '干'),
          spouse: isDay,
        })
      }
    }
  }

  // 3. 地支兩兩
  for (const pa of a.chart.pillars) {
    for (const pb of b.chart.pillars) {
      const sp = pa.key === 'day' && pb.key === 'day'
      const w = where(a, pa, b, pb, '支')
      const zz = `${pa.zhi}${pb.zhi}`
      const six = pairIn(SIX_COMBOS, pa.zhi, pb.zhi)
      if (six)
        push({ category: sp ? '日支六合' : '地支六合', kind: 'combo', points: sp ? W.branchSixComboSpouse : W.branchSixCombo, label: `${zz}合`, where: w, spouse: sp })
      const trine = TRINES.find((t) => t.set.includes(pa.zhi) && t.set.includes(pb.zhi) && pa.zhi !== pb.zhi)
      if (trine && (pa.zhi === trine.set[1] || pb.zhi === trine.set[1]))
        push({ category: sp ? '日支半合' : '地支半合', kind: 'combo', points: sp ? W.branchHalfTrineSpouse : W.branchHalfTrine, label: `${zz}半合${trine.el}局`, where: w, spouse: sp })
      if (pairIn(SIX_CLASHES, pa.zhi, pb.zhi))
        push({ category: sp ? '日支六沖' : '地支六沖', kind: 'clash', points: sp ? W.branchClashSpouse : W.branchClash, label: `${zz}沖`, where: w, spouse: sp })
      if (pairIn(SIX_HARMS, pa.zhi, pb.zhi))
        push({ category: sp ? '日支六害' : '地支六害', kind: 'harm', points: sp ? W.branchHarmSpouse : W.branchHarm, label: `${zz}害`, where: w, spouse: sp })
      const pun = pairIn(PUNISH_PAIRS, pa.zhi, pb.zhi)
      const selfPun = pa.zhi === pb.zhi && SELF_PUNISH.includes(pa.zhi)
      if (pun || selfPun)
        push({
          category: sp ? '日支相刑' : '地支相刑',
          kind: 'punish',
          points: sp ? W.branchPunishSpouse : W.branchPunish,
          label: selfPun ? `${zz}自刑` : `${zz}刑・${pun![2]}`,
          where: w,
          spouse: sp,
        })
    }
  }

  // 4. 三合局（兩人合力湊齊）
  const aZ = new Set(a.chart.pillars.map((p) => p.zhi))
  const bZ = new Set(b.chart.pillars.map((p) => p.zhi))
  for (const t of TRINES) {
    const all = t.set.every((z) => aZ.has(z) || bZ.has(z))
    const aOnly = t.set.every((z) => aZ.has(z))
    const bOnly = t.set.every((z) => bZ.has(z))
    const aHas = t.set.some((z) => aZ.has(z))
    const bHas = t.set.some((z) => bZ.has(z))
    if (all && !aOnly && !bOnly && aHas && bHas)
      push({ category: '地支三合', kind: 'combo', points: W.branchTrine, label: `${t.set.join('')}三合${t.el}局`, where: '兩人地支合力', spouse: false })
  }

  // 5. 五行互補與同缺
  const complements: ComplementItem[] = []
  const sharedLack: WuXing[] = []
  for (const el of WU_XING) {
    const aw = a.chart.shares[el]
    const bw = b.chart.shares[el]
    if (aw < WEAK_SHARE && bw > STRONG_SHARE) complements.push({ element: el, giver: b.name, receiver: a.name })
    if (bw < WEAK_SHARE && aw > STRONG_SHARE) complements.push({ element: el, giver: a.name, receiver: b.name })
    if (aw < WEAK_SHARE && bw < WEAK_SHARE) sharedLack.push(el)
  }
  for (const c of complements)
    push({ category: '五行互補', kind: 'complement', points: W.elementComplement, label: `${c.giver} 補 ${c.receiver} 的${c.element}`, where: '', spouse: false })
  for (const el of sharedLack)
    push({ category: '五行同缺', kind: 'lack', points: W.elementSharedLack, label: `兩人的${el}都偏弱`, where: '', spouse: false })

  // 6. 類別上限
  const items: ScoreItem[] = []
  const byCat = new Map<string, ScoreItem[]>()
  for (const it of raw) {
    if (!byCat.has(it.category)) byCat.set(it.category, [])
    byCat.get(it.category)!.push(it)
  }
  for (const [cat, list] of byCat) {
    items.push(...list)
    const cap = CATEGORY_CAPS[cat]
    if (cap === undefined) continue
    const sum = list.reduce((s, x) => s + x.points, 0)
    if (Math.abs(sum) > cap) {
      const adj = sum > 0 ? cap - sum : -cap - sum
      items.push({
        category: cat,
        kind: 'cap',
        points: adj,
        label: `${cat}合計 ${fmtPts(sum)}，上限 ±${cap}`,
        where: '',
        spouse: false,
        text: `${fmtPts(adj)} 封頂調整（${cat}上限 ±${cap}）`,
      })
    }
  }

  const rawScore = SCORE_BASELINE + items.reduce((s, x) => s + x.points, 0)
  const score = Math.max(0, Math.min(100, Math.round(rawScore)))

  const spouseNotes: string[] = []
  const ad = a.chart.pillars.find((p) => p.key === 'day')!
  const bd = b.chart.pillars.find((p) => p.key === 'day')!
  const spouseItems = items.filter((x) => x.spouse && x.kind !== 'cap')
  if (spouseItems.length === 0) spouseNotes.push(`日支（夫妻宮）${ad.zhi} 與 ${bd.zhi} 無明顯合沖刑害，互動平穩。`)
  else for (const s of spouseItems) spouseNotes.push(`${s.category}：${s.label}`)

  return {
    a,
    b,
    score,
    rawScore,
    baseline: SCORE_BASELINE,
    items,
    dayMaster: { ab, ba },
    complements,
    sharedLack,
    spouseNotes,
  }
}

/* ───────────── 群組 ───────────── */

export interface GroupMemberRole {
  id: string
  name: string
  role: string
  desc: string
  counts: Record<string, number>
}

export interface GroupResult {
  members: PersonRef[]
  pairs: PairResult[]
  matrix: (PairResult | null)[][]
  /** 每人五行占比加總 / 人數 */
  groupShares: Record<WuXing, number>
  missing: WuXing[]
  abundant: WuXing[]
  /** 誰補誰：element → givers / receivers */
  flows: { element: WuXing; givers: string[]; receivers: string[] }[]
  roles: GroupMemberRole[]
  average: number
}

export function analyzeGroup(members: PersonRef[]): GroupResult {
  const n = members.length
  const matrix: (PairResult | null)[][] = Array.from({ length: n }, () => Array(n).fill(null))
  const pairs: PairResult[] = []
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const r = analyzePair(members[i], members[j])
      pairs.push(r)
      matrix[i][j] = r
      matrix[j][i] = r
    }
  }
  const sum = emptyElements()
  for (const m of members) for (const el of WU_XING) sum[el] += m.chart.shares[el]
  const groupShares = emptyElements()
  for (const el of WU_XING) groupShares[el] = n ? sum[el] / n : 0
  const missing = WU_XING.filter((el) => groupShares[el] < WEAK_SHARE)
  const abundant = WU_XING.filter((el) => groupShares[el] > STRONG_SHARE)

  const flows = WU_XING.map((el) => ({
    element: el,
    givers: members.filter((m) => m.chart.shares[el] > STRONG_SHARE).map((m) => m.name),
    receivers: members.filter((m) => m.chart.shares[el] < WEAK_SHARE).map((m) => m.name),
  })).filter((f) => f.receivers.length > 0)

  const roles: GroupMemberRole[] = members.map((m) => {
    const counts = tenGodGroupCounts(m.chart)
    const top = Object.entries(counts).sort((x, y) => y[1] - x[1])[0][0]
    return { id: m.id, name: m.name, role: GROUP_ROLES[top].label, desc: GROUP_ROLES[top].desc, counts }
  })

  const average = pairs.length ? Math.round(pairs.reduce((s, p) => s + p.score, 0) / pairs.length) : 0
  return { members, pairs, matrix, groupShares, missing, abundant, flows, roles, average }
}

