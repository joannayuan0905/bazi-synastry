/**
 * 本命性格與天生格局：純規則、零 LLM、不碰 DOM、不呼叫網路。
 * 輸入只用現有引擎結果（Chart＋analyzeStrength），不改任何分數。
 *
 * 四個基礎訊號：
 *  P1 日主五行×陰陽×身強弱
 *  P2 月令格局（只認正格：十神格＋建祿＋月刃）
 *  P3 十神佔比／主導十神（權重同 tenGodGroupCounts）
 *  P4 原局自帶的沖／刑／害（合不進雷點）
 */
import { GAN, GAN_WUXING, PILLAR_LABEL, type Chart, type Pillar, type PillarKey } from './bazi'
import { TEN_GODS, type TenGodName } from './explanations'
import {
  DAY_MASTER_NATURE,
  NATAL_RELATION_TEXT,
  PALACE_NAME,
  PATTERN_EXTRA,
  PERSONALITY_NOTES,
  SEASON_OF_BRANCH,
  STRENGTH_TONE,
  TEN_GOD_PERSONA,
  USE_GOD_DIRECTION,
  USE_GOD_GROWTH,
  JI_GOD_TRAIT,
  type NatalPalaceCombo,
  type NatalTensionType,
  type StrengthToneKey,
} from './personalityCopy'
import { branchRelations, mergeRelations, stemRelations, type Relation } from './relations'
import { ELEMENT_WEIGHTS, PERSONALITY_RULES, SYNASTRY_WEIGHTS, TEN_GOD_GROUP } from './rules'
import { analyzeStrength, type GodGroup, type StrengthResult } from './strength'

export interface PatternInfo {
  /** 「正官格」「建祿格」「月刃格」 */
  name: string
  /** 「正官」；建祿＝比肩、月刃＝劫財 */
  tenGod: string
  source: '透干' | '本氣' | '祿刃'
  /** 取格的藏干，例「癸」 */
  stem: string
  /** 透在哪一柱 */
  revealedAt?: PillarKey
  /** 「月令正官格（癸水透年干）」／「月令食神當令」 */
  label: string
}

export interface TenGodWeight {
  tenGod: string
  group: GodGroup
  weight: number
  share: number
}

/** term 保留命理原詞，plain 為白話 */
export interface ProfileBasis {
  term: string
  plain: string
}

export type ProfileSectionTitle = '核心性格與行事風格' | '天生優勢與適合發展方向' | '需要避免的雷點與注意事項'

export interface ProfileSection {
  key: 'nature' | 'strengths' | 'pitfalls'
  title: ProfileSectionTitle
  /** 1–3 句白話 */
  points: string[]
  /** 至少 1 條 */
  basis: ProfileBasis[]
}

export interface PersonalityProfile {
  /** 「日主丙火・身弱」 */
  dayMasterLabel: string
  pattern: PatternInfo
  dominant: { tenGod: string; group: GodGroup; share: number } | null
  /** 一句總結 */
  hook: string
  /** 恆為 3 個，順序固定 a→b→c */
  sections: [ProfileSection, ProfileSection, ProfileSection]
  /** 時辰不明、極旺極弱提醒 */
  notes: string[]
}

export const SECTION_TITLES: readonly ProfileSectionTitle[] = ['核心性格與行事風格', '天生優勢與適合發展方向', '需要避免的雷點與注意事項']

const GROUPS: GodGroup[] = ['比劫', '食傷', '財', '官殺', '印']
const short = (k: PillarKey) => PILLAR_LABEL[k].replace('柱', '')
const pct = (n: number) => `${Math.round(n * 100)}%`
const isYang = (g: string) => GAN.indexOf(g as (typeof GAN)[number]) % 2 === 0
const groupOfTenGod = (tg: string) => TEN_GOD_GROUP[tg] as GodGroup

/* ───────────── P2 月令格局 ───────────── */

/**
 * 以月支藏干（本氣→中氣→餘氣）判定，第一條命中即止：
 *  1. 本氣為比肩 → 建祿格；劫財 → 月刃格
 *  2. 藏干依序第一個透出在年干、月干或時干者 → 「{十神}格」
 *  3. 都沒透 → 本氣十神，「月令{十神}當令」
 * 時辰不明時沒有時柱，自然不看時干。
 */
export function monthPattern(c: Chart): PatternInfo {
  const month = c.pillars.find((p) => p.key === 'month')!
  const main = month.hiddenTenGod[0]
  const mainStem = month.hiddenGan[0]
  if (main === '比肩' || main === '劫財') {
    const name = main === '比肩' ? '建祿格' : '月刃格'
    return { name, tenGod: main, source: '祿刃', stem: mainStem, label: `月令${name}（${month.zhi}中${mainStem}${GAN_WUXING[mainStem]}）` }
  }
  const stems = c.pillars.filter((p) => p.key !== 'day')
  for (let i = 0; i < month.hiddenGan.length; i++) {
    const stem = month.hiddenGan[i]
    const at = stems.find((p) => p.gan === stem)
    if (at) {
      const tg = month.hiddenTenGod[i]
      return { name: `${tg}格`, tenGod: tg, source: '透干', stem, revealedAt: at.key, label: `月令${tg}格（${stem}${GAN_WUXING[stem]}透${short(at.key)}干）` }
    }
  }
  return { name: `${main}格`, tenGod: main, source: '本氣', stem: mainStem, label: `月令${main}當令` }
}

/* ───────────── P3 十神佔比 ───────────── */

/** 權重與 tenGodGroupCounts 一致：年月時干 stem、藏干依氣位，日干本身不計，不乘月令 */
export function tenGodWeights(c: Chart): { byTenGod: TenGodWeight[]; byGroup: Record<GodGroup, number> } {
  const w = new Map<string, number>(TEN_GODS.map((t) => [t, 0]))
  const add = (tg: string, n: number) => w.set(tg, (w.get(tg) ?? 0) + n)
  for (const p of c.pillars) {
    if (p.key !== 'day') add(p.ganTenGod, ELEMENT_WEIGHTS.stem)
    p.hiddenTenGod.forEach((tg, i) => add(tg, i === 0 ? ELEMENT_WEIGHTS.branchMain : i === 1 ? ELEMENT_WEIGHTS.hiddenMiddle : ELEMENT_WEIGHTS.hiddenResidual))
  }
  const total = [...w.values()].reduce((s, x) => s + x, 0) || 1
  const byTenGod = TEN_GODS.map((tenGod) => ({ tenGod, group: groupOfTenGod(tenGod), weight: w.get(tenGod)!, share: w.get(tenGod)! / total }))
  const byGroup = Object.fromEntries(GROUPS.map((g) => [g, byTenGod.filter((x) => x.group === g).reduce((s, x) => s + x.share, 0)])) as Record<GodGroup, number>
  return { byTenGod, byGroup }
}

/** 平手時：月令格局的十神 → 天干透出者 → TEN_GODS 順序 */
function heaviest(list: TenGodWeight[], c: Chart, pattern: PatternInfo): TenGodWeight {
  const revealed = new Set(c.pillars.filter((p) => p.key !== 'day').map((p) => p.ganTenGod))
  const rank = (t: TenGodWeight) => [t.tenGod === pattern.tenGod ? 0 : 1, revealed.has(t.tenGod) ? 0 : 1, TEN_GODS.indexOf(t.tenGod as TenGodName)]
  const EPS = 1e-9
  return [...list].sort((x, y) => {
    if (Math.abs(y.weight - x.weight) > EPS) return y.weight - x.weight
    const [a, b] = [rank(x), rank(y)]
    return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
  })[0]
}

/**
 * 主導：佔比最高的類別 ≥ dominantShare 才成立；主導十神取該類中最重的單一十神。
 * （類別與十神同一組，避免「主導十神」和「主導類別」指向不同類。）
 */
export type PersonalityRules = { [K in keyof typeof PERSONALITY_RULES]: number }

export function dominantTenGod(c: Chart, pattern = monthPattern(c), rules: PersonalityRules = PERSONALITY_RULES): PersonalityProfile['dominant'] {
  const { byTenGod, byGroup } = tenGodWeights(c)
  const top = [...GROUPS].sort((a, b) => byGroup[b] - byGroup[a] || GROUPS.indexOf(a) - GROUPS.indexOf(b))[0]
  if (byGroup[top] + 1e-9 < rules.dominantShare) return null
  // 同分的類別：交給單一十神的平手規則決定
  const tied = GROUPS.filter((g) => Math.abs(byGroup[g] - byGroup[top]) < 1e-9)
  const best = heaviest(byTenGod.filter((t) => tied.includes(t.group)), c, pattern)
  return { tenGod: best.tenGod, group: best.group, share: byGroup[best.group] }
}

/* ───────────── P4 原局刑沖害 ───────────── */

const ORDER: PillarKey[] = ['year', 'month', 'day', 'time']
const TENSION_PTS: Record<string, number> = { clash: SYNASTRY_WEIGHTS.branchClash, harm: SYNASTRY_WEIGHTS.branchHarm, punish: SYNASTRY_WEIGHTS.branchPunish }

/** 原局四柱兩兩比對（時辰不明只有 3 組），只回沖／刑／害；同一對地支用 mergeRelations 合併（寅申沖兼刑） */
export function natalRelations(c: Chart): { pillars: [PillarKey, PillarKey]; relation: Relation }[] {
  const ps = ORDER.flatMap((k) => c.pillars.filter((p) => p.key === k))
  const out: { pillars: [PillarKey, PillarKey]; relation: Relation }[] = []
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const [p, q] = [ps[i], ps[j]]
      for (const rel of stemRelations(p.gan, q.gan)) if (rel.type === 'stemClash') out.push({ pillars: [p.key, q.key], relation: rel })
      const tension = branchRelations(p.zhi, q.zhi).filter((r) => r.tone === 'tension')
      const m = mergeRelations(tension, (r) => TENSION_PTS[r.type] ?? -1)
      if (m) out.push({ pillars: [p.key, q.key], relation: m.relation })
    }
  }
  return out
}

/** 月支、日支相關的優先；地支優先於天干 */
function natalPriority(x: { pillars: [PillarKey, PillarKey]; relation: Relation }): number {
  const touches = (k: PillarKey) => x.pillars.includes(k)
  const palace = touches('month') && touches('day') ? 0 : touches('day') ? 1 : touches('month') ? 2 : 3
  return palace * 2 + (x.relation.type === 'stemClash' ? 1 : 0)
}

const natalCombo = (pillars: [PillarKey, PillarKey]) => `${pillars[0]}-${pillars[1]}` as NatalPalaceCombo
const natalType = (r: Relation): NatalTensionType => (r.type === 'stemClash' || r.type === 'clash' ? 'clash' : r.type === 'harm' ? 'harm' : 'punish')
const palaceLabel = (pillars: [PillarKey, PillarKey], stem: boolean) => pillars.map((k) => (stem ? PALACE_NAME[k].stem : PALACE_NAME[k].branch)).join('×')

/* ───────────── 組合 ───────────── */

function strengthKey(s: StrengthResult): StrengthToneKey {
  if (s.verdict !== '中和') return s.verdict
  return s.lean === '偏弱' ? '中和偏弱' : '中和偏強'
}

const RELATION_PLAIN: Record<NatalTensionType, string> = { clash: '沖：方向相反、互相拉扯', punish: '刑：反覆磨合、互相要求', harm: '害：小誤會慢慢累積' }

const cache = new WeakMap<Chart, PersonalityProfile>()

/** s 省略時內部呼叫 analyzeStrength（本身有 WeakMap 快取）；rules 只給測試調門檻用 */
export function personalityProfile(c: Chart, s?: StrengthResult, rules: PersonalityRules = PERSONALITY_RULES): PersonalityProfile {
  if (s || rules !== PERSONALITY_RULES) return build(c, s ?? analyzeStrength(c), rules)
  const hit = cache.get(c)
  if (hit) return hit
  const r = build(c, analyzeStrength(c), rules)
  cache.set(c, r)
  return r
}

function build(c: Chart, s: StrengthResult, rules: PersonalityRules): PersonalityProfile {
  const dm = c.dayMaster
  const wx = c.dayMasterWuXing
  const nature = DAY_MASTER_NATURE[dm]
  const sKey = strengthKey(s)
  const pattern = monthPattern(c)
  const { byTenGod, byGroup } = tenGodWeights(c)
  const dominant = dominantTenGod(c, pattern, rules)
  const month = c.pillars.find((p) => p.key === 'month') as Pillar
  const lowNote = s.precision === 'low' ? PERSONALITY_NOTES.lowPrecision : ''

  const notes: string[] = []
  if (!c.hasTime) notes.push(PERSONALITY_NOTES.noTime)
  if (s.extreme) notes.push(PERSONALITY_NOTES.extreme)

  const dayMasterLabel = `日主${dm}${wx}・${sKey}`

  /* (a) 核心性格與行事風格 */
  const strengthLine = lowNote ? STRENGTH_TONE[sKey].replace(/。$/, `${lowNote}。`) : STRENGTH_TONE[sKey]
  const nPoints = [
    `${dm}${wx}是${nature.image}：${nature.core}${nature.style}`,
    strengthLine,
    dominant ? `主導十神${dominant.tenGod}：${TEN_GOD_PERSONA[dominant.tenGod as TenGodName].trait}` : PERSONALITY_NOTES.balanced,
  ]
  const nBasis: { term: string; plain: string }[] = [
    { term: `日主${dm}${wx}`, plain: `${isYang(dm) ? '陽' : '陰'}${wx}，${nature.image}之象` },
    { term: c.hasTime ? `${s.verdict}${s.lean ?? ''}（${s.score} 分）` : `${s.verdict}${s.lean ?? ''}（時辰不明，不顯示分數）`, plain: `生於${month.zhi}月，日主在月令為「${s.monthStatus}」；分數由得令、得地、得勢加總` },
    dominant
      ? { term: `主導十神：${dominant.tenGod}（${dominant.group}類約 ${pct(dominant.share)}）`, plain: TEN_GOD_PERSONA[dominant.tenGod as TenGodName].plain }
      : { term: '十神分佈平均', plain: `沒有任何一類十神佔比達 ${pct(rules.dominantShare)}` },
  ]

  /* (b) 天生優勢與適合發展方向 */
  const isLuRen = pattern.name === '建祿格' || pattern.name === '月刃格'
  const extra = isLuRen ? PATTERN_EXTRA[pattern.name as '建祿格' | '月刃格'] : null
  const persona = TEN_GOD_PERSONA[pattern.tenGod as TenGodName]
  const fields = extra ? extra.fields : persona.fields
  const bPoints = [
    extra ? `${extra.talent}適合的舞台：${fields.join('、')}。` : `${pattern.name}：${persona.talent}適合的舞台：${fields.join('、')}。`,
    `用神為${s.yong}（${s.groupOf[s.yong]}）：${USE_GOD_DIRECTION[s.groupOf[s.yong]]}`,
    USE_GOD_GROWTH[s.yong],
  ]
  const bBasis = [
    { term: pattern.label, plain: extra ? extra.plain : pattern.source === '透干' ? `月支${month.zhi}中${pattern.stem}透出天干，格局清楚` : `月支${month.zhi}本氣${pattern.stem}當令，藏干未透出天干` },
    { term: `用神：${s.yong}（${s.groupOf[s.yong]}），喜神：${s.xi}（${s.groupOf[s.xi]}）`, plain: '對命盤最有幫助的五行，日常多接觸、多做相關的事' },
    { term: `${pattern.tenGod}`, plain: persona.plain },
  ]

  /* (c) 需要避免的雷點與注意事項 */
  const overloads = GROUPS.filter((g) => byGroup[g] + 1e-9 >= rules.overloadShare).sort((a, b) => byGroup[b] - byGroup[a])
  const natal = natalRelations(c).sort((x, y) => natalPriority(x) - natalPriority(y))
  const cand: { point: string; basis: ProfileBasis }[] = []
  for (const g of overloads) {
    const top = heaviest(byTenGod.filter((t) => t.group === g), c, pattern)
    cand.push({
      point: TEN_GOD_PERSONA[top.tenGod as TenGodName].overload.replace(/過旺：/, `過旺（約 ${pct(byGroup[g])}）：`),
      basis: { term: `${g}類佔比 ${pct(byGroup[g])} ≥ ${pct(rules.overloadShare)}＝過旺`, plain: `${top.tenGod}最重：${TEN_GOD_PERSONA[top.tenGod as TenGodName].plain}過頭` },
    })
  }
  const jiPoint = {
    point: `忌神為${s.ji}（${s.groupOf[s.ji]}）：${JI_GOD_TRAIT[s.ji]}`,
    basis: { term: `忌神：${s.ji}（${s.groupOf[s.ji]}）`, plain: '命盤裡已經太多、再加會失衡的五行，相關的環境與習慣要節制' },
  }
  cand.push(jiPoint)
  for (const n of natal) {
    const stem = n.relation.type === 'stemClash'
    const where = palaceLabel(n.pillars, stem)
    cand.push({
      point: `${n.relation.label}（${where}）：${NATAL_RELATION_TEXT[natalCombo(n.pillars)][natalType(n.relation)]}`,
      basis: { term: `原局${short(n.pillars[0])}${stem ? '干' : '支'}與${short(n.pillars[1])}${stem ? '干' : '支'}：${n.relation.label}`, plain: RELATION_PLAIN[natalType(n.relation)] },
    })
  }
  let picked = cand.slice(0, rules.maxPoints)
  if (!overloads.length && !natal.length) {
    picked = [
      { point: `命盤沒有明顯過旺的十神，也沒有自帶沖刑害；注意事項主要是避開忌神${s.ji}的環境。`, basis: jiPoint.basis },
      { point: jiPoint.point, basis: jiPoint.basis },
    ]
  }
  const cBasis = dedupeBasis(picked.map((p) => p.basis))

  const season = SEASON_OF_BRANCH[month.zhi]
  const inner = dominant ? TEN_GOD_PERSONA[dominant.tenGod as TenGodName].inner : PERSONALITY_NOTES.balancedInner
  const hook = `你像${season}天的${nature.image}——${nature.outer}，${inner}。`

  return {
    dayMasterLabel,
    pattern,
    dominant,
    hook,
    sections: [
      { key: 'nature', title: SECTION_TITLES[0] as '核心性格與行事風格', points: nPoints, basis: nBasis },
      { key: 'strengths', title: SECTION_TITLES[1] as '天生優勢與適合發展方向', points: bPoints, basis: bBasis },
      { key: 'pitfalls', title: SECTION_TITLES[2] as '需要避免的雷點與注意事項', points: picked.map((p) => p.point), basis: cBasis },
    ],
    notes,
  }
}

function dedupeBasis(list: ProfileBasis[]): ProfileBasis[] {
  const seen = new Set<string>()
  return list.filter((b) => (seen.has(b.term) ? false : (seen.add(b.term), true)))
}
