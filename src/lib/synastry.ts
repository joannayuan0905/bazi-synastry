import { PILLAR_LABEL, emptyElements, tenGod, tenGodGroupCounts, type Chart, type Pillar, type PillarKey } from './bazi'
import { TRINES, branchRelations, mergeRelations, stemRelations, type RelationType } from './relations'
import { analyzeStrength, type FavorRole } from './strength'
import {
  CATEGORY_CAPS,
  DAY_MASTER_TEN_GOD_POINTS,
  FAVOR_WEIGHTS,
  GROUP_ROLES,
  SCORE_BASELINE,
  STRONG_SHARE,
  SYNASTRY_WEIGHTS as W,
  TEN_GOD_MEANING,
  WEAK_SHARE,
  WU_XING,
  type WuXing,
} from './rules'

/* ───────────── 型別 ───────────── */

export type RelationKind = 'combo' | 'clash' | 'harm' | 'punish' | 'complement' | 'lack' | 'tengod' | 'favor' | 'cap'

/** 每一條明細對應的規則類型；白話文案（explanations.ts）以此為鍵 */
export const RULE_KEYS = ['dayMaster', ...(['stemCombo', 'stemClash', 'sixCombo', 'halfTrine', 'trine', 'clash', 'harm', 'punish'] satisfies RelationType[]), 'complement', 'sharedLack', 'favorYong', 'favorXi', 'favorJi'] as const
export type RuleKey = (typeof RULE_KEYS)[number]

export interface ScoreItem {
  category: string
  kind: RelationKind
  /** 規則類型（封頂調整為 null） */
  rule: RuleKey | null
  /** 日主互看的十神、相刑的種類等細節，用於挑選白話文案 */
  detail?: string
  /** 五行互補／喜用互補涉及的五行 */
  element?: WuXing
  points: number
  /** 例如「甲己合」 */
  label: string
  /** 例如「A 日干 × B 日干」 */
  where: string
  /** 干支關係涉及的柱位（a 方、b 方）；盲測去識別化輸出只用這個，不讀 label */
  pillars?: [PillarKey, PillarKey]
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

export interface FavorMatch {
  element: WuXing
  /** 命局此五行偏旺的一方 */
  giver: string
  /** 喜用（或忌）是這一方的 */
  receiver: string
  role: Extract<FavorRole, '用神' | '喜神' | '忌神'>
  points: number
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
  favorMatches: FavorMatch[]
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
      push({ category: '日主互看', kind: 'tengod', rule: 'dayMaster', detail: v.tenGod, points: v.points, label: `${v.from}看${v.to}為${v.tenGod}`, where: '', spouse: false })
  }

  // 2. 天干
  const KIND: Record<RelationType, RelationKind> = {
    stemCombo: 'combo', stemClash: 'clash', sixCombo: 'combo', halfTrine: 'combo', trine: 'combo', clash: 'clash', harm: 'harm', punish: 'punish',
  }
  const STEM_PTS = {
    stemCombo: { cat: ['天干五合', '日干五合'], pts: [W.stemCombo, W.stemComboDay] },
    stemClash: { cat: ['天干相沖', '日干相沖'], pts: [W.stemClash, W.stemClashDay] },
  } as const
  for (const pa of a.chart.pillars) {
    for (const pb of b.chart.pillars) {
      const isDay = pa.key === 'day' && pb.key === 'day'
      const i = isDay ? 1 : 0
      for (const rel of stemRelations(pa.gan, pb.gan)) {
        const cfg = STEM_PTS[rel.type as keyof typeof STEM_PTS]
        push({ category: cfg.cat[i], kind: KIND[rel.type], rule: rel.type, points: cfg.pts[i], label: rel.label, where: where(a, pa, b, pb, '干'), pillars: [pa.key, pb.key], spouse: isDay })
      }
    }
  }

  // 3. 地支兩兩
  const BRANCH_PTS = {
    sixCombo: { cat: ['地支六合', '日支六合'], pts: [W.branchSixCombo, W.branchSixComboSpouse] },
    halfTrine: { cat: ['地支半合', '日支半合'], pts: [W.branchHalfTrine, W.branchHalfTrineSpouse] },
    clash: { cat: ['地支六沖', '日支六沖'], pts: [W.branchClash, W.branchClashSpouse] },
    harm: { cat: ['地支六害', '日支六害'], pts: [W.branchHarm, W.branchHarmSpouse] },
    punish: { cat: ['地支相刑', '日支相刑'], pts: [W.branchPunish, W.branchPunishSpouse] },
  } as const
  for (const pa of a.chart.pillars) {
    for (const pb of b.chart.pillars) {
      const sp = pa.key === 'day' && pb.key === 'day'
      const i = sp ? 1 : 0
      const cfgOf = (t: RelationType) => BRANCH_PTS[t as keyof typeof BRANCH_PTS]
      // 同一對地支只計一次分（寅申沖兼刑、巳申合兼刑）
      const m = mergeRelations(branchRelations(pa.zhi, pb.zhi), (r) => cfgOf(r.type).pts[i])
      if (!m) continue
      const rel = m.relation
      push({
        category: cfgOf(rel.type).cat[i],
        kind: KIND[rel.type],
        rule: rel.type,
        detail: rel.punish,
        points: m.points,
        label: rel.label,
        where: where(a, pa, b, pb, '支'),
        pillars: [pa.key, pb.key],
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
      push({ category: '地支三合', kind: 'combo', rule: 'trine', points: W.branchTrine, label: `${t.set.join('')}三合${t.el}局`, where: '兩人地支合力', spouse: false })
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
    push({ category: '五行互補', kind: 'complement', rule: 'complement', element: c.element, points: W.elementComplement, label: `${c.giver} 補 ${c.receiver} 的${c.element}`, where: '', spouse: false })
  for (const el of sharedLack)
    push({ category: '五行同缺', kind: 'lack', rule: 'sharedLack', element: el, points: W.elementSharedLack, label: `兩人的${el}都偏弱`, where: '', spouse: false })

  // 6. 喜用神互補：對方命局偏旺的五行，恰為自己的用神／喜神（加分）或忌神（小幅扣分）
  const favorMatches: FavorMatch[] = []
  for (const [giver, receiver] of [[b, a], [a, b]] as const) {
    const st = analyzeStrength(receiver.chart)
    for (const el of giver.chart.strong) {
      const role = st.roles[el]
      if (role === '用神' || role === '喜神' || role === '忌神') {
        const points = role === '用神' ? FAVOR_WEIGHTS.givesYong : role === '喜神' ? FAVOR_WEIGHTS.givesXi : FAVOR_WEIGHTS.givesJi
        favorMatches.push({ element: el, giver: giver.name, receiver: receiver.name, role, points })
      }
    }
  }
  for (const m of favorMatches) {
    const good = m.role !== '忌神'
    push({
      category: good ? '喜用互補' : '忌神加重',
      kind: 'favor',
      rule: m.role === '用神' ? 'favorYong' : m.role === '喜神' ? 'favorXi' : 'favorJi',
      detail: m.role,
      element: m.element,
      points: m.points,
      label: good ? `${m.giver}補${m.receiver}的${m.role}：${m.element}` : `${m.giver}的旺${m.element}是${m.receiver}的忌神`,
      where: '',
      spouse: false,
    })
  }

  // 7. 類別上限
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
        rule: null,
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
    favorMatches,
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

