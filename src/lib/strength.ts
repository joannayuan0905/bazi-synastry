/**
 * 身強身弱與喜用神：決定性、逐步可追溯的規則引擎。
 * 權重與門檻全部在 rules.ts（STRENGTH_WEIGHTS、STRENGTH_THRESHOLDS、TIAOHOU_RULES）。
 *
 * 判斷順序：
 *  1. 得令：日主在月令的旺相休囚死
 *  2. 得地：年、日、時支藏干的根氣（本氣／中氣／餘氣）
 *  3. 得勢：年、月、時干的比劫印星
 *  4. 分數 → 身強／中和／身弱
 *  5. 依五行失衡（同黨中誰重、異黨中誰重）取用神，其餘四神由此推出
 *  6. 調候：冬生需火、夏生需水
 */
import { GAN, GAN_WUXING, ZHI, ZHI_WUXING, controls, generates, type Chart, type Pillar } from './bazi'
import {
  STRENGTH_THRESHOLDS as T,
  STRENGTH_WEIGHTS as W,
  TIAOHOU_RULES,
  WU_XING,
  type WuXing,
} from './rules'

export type GodGroup = '比劫' | '印' | '食傷' | '財' | '官殺'
export type FavorRole = '用神' | '喜神' | '忌神' | '仇神' | '閒神'
export const FAVOR_ROLES: FavorRole[] = ['用神', '喜神', '忌神', '仇神', '閒神']
export type MonthStatus = '旺' | '相' | '休' | '囚' | '死'
export type StrengthVerdict = '身強' | '中和' | '身弱'

export interface StrengthStep {
  /** 得令／得地／得勢／判定／取用／調候 */
  title: string
  detail: string
  points?: number
}

export interface StrengthResult {
  dayMaster: string
  dayMasterWuXing: WuXing
  score: number
  verdict: StrengthVerdict
  /** 中和時偏哪一邊（用於取用方向） */
  lean: '偏強' | '偏弱' | null
  extreme: '極旺' | '極弱' | null
  monthStatus: MonthStatus
  components: { deLing: number; deDi: number; deShi: number }
  /** 五行 → 十神類別（以日主為準） */
  groupOf: Record<WuXing, GodGroup>
  /** 五行 → 喜忌角色 */
  roles: Record<WuXing, FavorRole>
  yong: WuXing
  xi: WuXing
  ji: WuXing
  chou: WuXing
  xian: WuXing
  tiaohou: { season: string; need: WuXing; applied: boolean; note: string } | null
  steps: StrengthStep[]
  precision: 'normal' | 'low'
  /** 時辰不明時，以 12 個可能時柱試算的分數範圍與判定 */
  unknownTimeRange?: { min: number; max: number; verdicts: StrengthVerdict[] }
  notes: string[]
}

const QI_NAME = ['本氣', '中氣', '餘氣']

/** 以日主五行為準，某五行屬於哪一類十神 */
export function groupFor(dm: WuXing, el: WuXing): GodGroup {
  if (el === dm) return '比劫'
  if (generates(el) === dm) return '印'
  if (generates(dm) === el) return '食傷'
  if (controls(dm) === el) return '財'
  return '官殺'
}

export function elementOfGroup(dm: WuXing, g: GodGroup): WuXing {
  return WU_XING.find((el) => groupFor(dm, el) === g)!
}

/** 月令五行：以月支本氣論（辰戌丑未為土） */
export function monthStatus(dm: WuXing, monthZhi: string): MonthStatus {
  const season = ZHI_WUXING[monthZhi]
  if (season === dm) return '旺'
  if (generates(season) === dm) return '相'
  if (generates(dm) === season) return '休'
  if (controls(dm) === season) return '囚'
  return '死'
}

const SUPPORT: GodGroup[] = ['比劫', '印']
const isSupport = (g: GodGroup) => SUPPORT.includes(g)
const r1 = (n: number) => Math.round(n * 10) / 10
const fmt = (n: number) => (n > 0 ? `+${r1(n)}` : `${r1(n)}`)

interface PillarLike {
  key: Pillar['key']
  gan: string
  zhi: string
  hiddenGan: string[]
}

/** 核心計分：只看干支，方便時辰不明時以不同時柱重算 */
function scorePillars(dayGan: string, pillars: PillarLike[]) {
  const dm = GAN_WUXING[dayGan]
  const month = pillars.find((p) => p.key === 'month')!
  const status = monthStatus(dm, month.zhi)
  const deLing = W.monthStatus[status]

  const rootLines: string[] = []
  let deDi = 0
  for (const p of pillars) {
    if (p.key === 'month') continue
    p.hiddenGan.forEach((g, i) => {
      const grp = groupFor(dm, GAN_WUXING[g])
      const q = W.qi[i] ?? 0
      const pts = q * (grp === '比劫' ? W.rootPeer : grp === '印' ? W.rootSeal : W.rootDrain)
      deDi += pts
      if (isSupport(grp)) rootLines.push(`${p.zhi}藏${g}（${QI_NAME[i]}・${grp === '比劫' ? '通根' : '印根'} ${fmt(pts)}）`)
    })
  }

  const stemLines: string[] = []
  let deShi = 0
  for (const p of pillars) {
    if (p.key === 'day') continue
    const grp = groupFor(dm, GAN_WUXING[p.gan])
    const pts = grp === '比劫' ? W.stemPeer : grp === '印' ? W.stemSeal : W.stemDrain
    deShi += pts
    stemLines.push(`${p.gan}${grp} ${fmt(pts)}`)
  }

  const score = Math.max(0, Math.min(100, Math.round(W.base + deLing + deDi + deShi)))
  return { dm, status, deLing, deDi: r1(deDi), deShi, score, rootLines, stemLines }
}

const verdictOf = (score: number): StrengthVerdict => (score >= T.strong ? '身強' : score <= T.weak ? '身弱' : '中和')

/** 五鼠遁：日干 → 子時天干序 */
function timePillarCandidates(dayGan: string): PillarLike[] {
  const start = (GAN.indexOf(dayGan as (typeof GAN)[number]) % 5) * 2
  return ZHI.map((zhi, i) => ({ key: 'time' as const, gan: GAN[(start + i) % 10], zhi, hiddenGan: HIDDEN[zhi] }))
}

/** 地支藏干（本氣、中氣、餘氣），與 lunar-typescript 的 ZHI_HIDE_GAN 相同 */
export const HIDDEN: Record<string, string[]> = {
  子: ['癸'], 丑: ['己', '癸', '辛'], 寅: ['甲', '丙', '戊'], 卯: ['乙'], 辰: ['戊', '乙', '癸'], 巳: ['丙', '庚', '戊'],
  午: ['丁', '己'], 未: ['己', '丁', '乙'], 申: ['庚', '壬', '戊'], 酉: ['辛'], 戌: ['戊', '辛', '丁'], 亥: ['壬', '甲'],
}

const cache = new WeakMap<Chart, StrengthResult>()

export function analyzeStrength(chart: Chart): StrengthResult {
  const hit = cache.get(chart)
  if (hit) return hit
  const r = computeStrength(chart)
  cache.set(chart, r)
  return r
}

function computeStrength(chart: Chart): StrengthResult {
  const s = scorePillars(chart.dayMaster, chart.pillars)
  const { dm } = s
  const steps: StrengthStep[] = []
  const notes: string[] = []
  const monthZhi = chart.pillars.find((p) => p.key === 'month')!.zhi

  steps.push({
    title: '得令',
    detail: `${chart.dayMaster}${dm}生於${monthZhi}月（${ZHI_WUXING[monthZhi]}當令），日主在月令為「${s.status}」${
      s.status === '旺' || s.status === '相' ? '，得令' : '，失令'
    }。`,
    points: s.deLing,
  })
  steps.push({
    title: '得地',
    detail: s.rootLines.length
      ? `年、日、時支中的根氣：${s.rootLines.join('、')}；其餘藏干為洩耗剋，各依氣位扣分。`
      : '年、日、時支沒有比劫或印星的根氣，日主不得地。',
    points: s.deDi,
  })
  steps.push({
    title: '得勢',
    detail: `年、月、時干：${s.stemLines.join('、')}。`,
    points: s.deShi,
  })

  const verdict = verdictOf(s.score)
  const extreme = s.score >= T.extremeHigh ? '極旺' : s.score <= T.extremeLow ? '極弱' : null
  const lean = verdict === '中和' ? (s.score >= W.base ? '偏強' : '偏弱') : null
  steps.push({
    title: '判定',
    detail: `基準 ${W.base} ${fmt(s.deLing)} ${fmt(s.deDi)} ${fmt(s.deShi)} = ${s.score} 分；≥ ${T.strong} 為身強、≤ ${T.weak} 為身弱，判定為「${verdict}」${
      lean ? `（${lean}）` : ''
    }${extreme ? `，屬${extreme}` : ''}。`,
  })

  // 五行失衡：以十神類別統計整盤五行分數（沿用五行分布權重）
  const groupOf = {} as Record<WuXing, GodGroup>
  for (const el of WU_XING) groupOf[el] = groupFor(dm, el)
  const weightOf = (g: GodGroup) => chart.elements[elementOfGroup(dm, g)]
  const E = (g: GodGroup) => elementOfGroup(dm, g)

  let yong: WuXing, xi: WuXing, ji: WuXing, chou: WuXing
  let reason: string
  const strongSide = verdict === '身強' || lean === '偏強'
  if (strongSide) {
    const sealHeavy = weightOf('印') > weightOf('比劫')
    const guanPresent = weightOf('官殺') >= 1
    if (sealHeavy) {
      yong = E('財'); xi = E('食傷'); ji = E('印'); chou = E('比劫')
      reason = `同黨以印星（${E('印')}）最重，取財星（${E('財')}）制印為用神，食傷（${E('食傷')}）生財為喜神。`
    } else if (guanPresent) {
      yong = E('官殺'); xi = E('財'); ji = E('比劫'); chou = E('印')
      reason = `同黨以比劫（${E('比劫')}）最重、命中有官殺，取官殺（${E('官殺')}）制比劫為用神，財（${E('財')}）生官殺為喜神。`
    } else {
      yong = E('食傷'); xi = E('財'); ji = E('比劫'); chou = E('印')
      reason = `同黨以比劫（${E('比劫')}）最重、官殺不顯，取食傷（${E('食傷')}）洩秀為用神，財（${E('財')}）承接為喜神。`
    }
  } else {
    const drains: GodGroup[] = ['官殺', '食傷', '財']
    const heaviest = [...drains].sort((x, y) => weightOf(y) - weightOf(x) || drains.indexOf(x) - drains.indexOf(y))[0]
    if (heaviest === '財') {
      yong = E('比劫'); xi = E('印'); ji = E('財'); chou = E('官殺')
      reason = `異黨以財星（${E('財')}）最重，取比劫（${E('比劫')}）幫身分財為用神，印（${E('印')}）生身為喜神。`
    } else {
      // 財星壞印，故無論官殺或食傷最重，仇神皆為財
      yong = E('印'); xi = E('比劫'); ji = E(heaviest); chou = E('財')
      reason =
        heaviest === '官殺'
          ? `異黨以官殺（${E('官殺')}）最重，取印星（${E('印')}）化殺生身為用神，比劫（${E('比劫')}）為喜神。`
          : `異黨以食傷（${E('食傷')}）最重，取印星（${E('印')}）制食傷、生日主為用神，比劫（${E('比劫')}）為喜神。`
    }
  }
  let xian = WU_XING.find((el) => ![yong, xi, ji, chou].includes(el))!
  steps.push({ title: '取用', detail: reason })

  // 調候
  let tiaohou: StrengthResult['tiaohou'] = null
  const rule = TIAOHOU_RULES.find((t) => t.months.includes(monthZhi))
  if (rule) {
    const share = chart.shares[rule.need]
    const pct = Math.round(share * 100)
    let note: string
    let applied = false
    const need = rule.need
    const cold = `${rule.season}生${monthZhi}月${rule.season === '冬' ? '寒' : '燥'}，${need}僅占 ${pct}%`
    // 身強與中和時，閒神也屬於可取的方向（洩耗剋或平衡），調候可直接升為用神；身弱時閒神是洩身之神，只升為喜神
    const xianIsFavorable = verdict !== '身弱'
    if (yong === need) {
      note = `${rule.season}生${monthZhi}月需${need}調候，與用神一致。`
    } else if (share >= rule.shareBelow) {
      note = `${rule.season}生${monthZhi}月宜${need}調候，命中${need}已占 ${pct}%，${xi === need ? '與喜神一致，' : ''}不另調整。`
    } else if (xi === need) {
      note = `${cold}，調候為急：${need}由喜神升為用神，原用神${yong}改列喜神。`
      ;[yong, xi] = [need, yong]
      applied = true
    } else if (xian === need && xianIsFavorable) {
      note = `${cold}，調候為急：${need}由閒神升為用神，原用神${yong}改列喜神、原喜神${xi}改列閒神。`
      ;[yong, xi, xian] = [need, yong, xi]
      applied = true
    } else if (xian === need) {
      note = `${cold}，調候為急，但身弱以扶身為先：${need}由閒神升為喜神，原喜神${xi}改列閒神。`
      ;[xi, xian] = [need, xi]
      applied = true
    } else {
      note = `${cold}，但${need}在扶抑上屬${need === ji ? '忌神' : '仇神'}，維持扶抑結果；實務上可酌量取${need}調節寒暖。`
    }
    tiaohou = { season: rule.season, need: rule.need, applied, note }
    steps.push({ title: '調候', detail: note })
  } else {
    steps.push({ title: '調候', detail: `生於${monthZhi}月，非寒暖極端季節，不另做調候調整。` })
  }

  const roles = {} as Record<WuXing, FavorRole>
  roles[yong] = '用神'
  roles[xi] = '喜神'
  roles[ji] = '忌神'
  roles[chou] = '仇神'
  roles[xian] = '閒神'

  let unknownTimeRange: StrengthResult['unknownTimeRange']
  let precision: StrengthResult['precision'] = 'normal'
  if (!chart.hasTime) {
    precision = 'low'
    const scores = timePillarCandidates(chart.dayMaster).map((tp) => scorePillars(chart.dayMaster, [...chart.pillars, tp]).score)
    const min = Math.min(...scores)
    const max = Math.max(...scores)
    const verdicts = [...new Set(scores.map(verdictOf))]
    unknownTimeRange = { min, max, verdicts }
    notes.push(
      `時辰不明：以三柱推算，精度較低。若代入 12 個可能時柱，分數介於 ${min}–${max}${
        verdicts.length > 1 ? `，判定可能為${verdicts.join('或')}` : `，判定皆為${verdicts[0]}`
      }。`,
    )
  }
  if (extreme) notes.push(`分數屬${extreme}，古法可能論「從${extreme === '極旺' ? '旺' : '弱'}格」而反取順勢之神；本工具不自動判從格，請以命理師判斷為準。`)

  return {
    dayMaster: chart.dayMaster,
    dayMasterWuXing: dm,
    score: s.score,
    verdict,
    lean,
    extreme,
    monthStatus: s.status,
    components: { deLing: s.deLing, deDi: s.deDi, deShi: s.deShi },
    groupOf,
    roles,
    yong,
    xi,
    ji,
    chou,
    xian,
    tiaohou,
    steps,
    precision,
    unknownTimeRange,
    notes,
  }
}

/** 一行摘要，例如「身弱（38 分）・用神 水、喜神 金、忌神 土」 */
export function strengthSummary(s: StrengthResult): string {
  return `${s.verdict}${s.lean ? `${s.lean}` : ''}（${s.score} 分）・用神 ${s.yong}、喜神 ${s.xi}、忌神 ${s.ji}、仇神 ${s.chou}、閒神 ${s.xian}`
}
