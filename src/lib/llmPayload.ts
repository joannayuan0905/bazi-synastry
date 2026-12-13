/**
 * 餵給 LLM 的結構化命盤資料（站內 AI 解盤與一鍵複製 Prompt 共用）。
 * 全部由本機規則引擎產生、輸出確定；人物姓名與標籤只出現在 subjectMeta，命盤資料一律用「命主／甲方／乙方」代稱。
 */
import { GAN_WUXING, PILLAR_LABEL, fmtLocal, ZHI_WUXING, type Chart, type PillarKey } from './bazi'
import { liuNianGanZhi } from './liunian'
import { lensScore } from './lensView'
import { LENS_LABEL, type LensId } from './relationshipLens'
import { TRINES, branchRelations, mergeRelations, stemRelations, type Relation } from './relations'
import { STRENGTH_THRESHOLDS, WU_XING, type WuXing } from './rules'
import { analyzeStrength } from './strength'
import { analyzePair, type PairResult, type PersonRef } from './synastry'

export const META_NAME_MAX = 20
export const META_TAG_MAX = 10
const META_TAG_COUNT = 5

/** 單一五行占比達此值：五行高度集中 */
export const CONCENTRATED_SHARE = 0.55
/** 原局地支沖（含刑害）達此數：地支張力高 */
const MANY_CLASHES = 2
/** 原局合（含半合、三合、天干五合）達此數：多合 */
const MANY_COMBOS = 3

/** 去掉換行、控制字元與尖括號，壓縮空白並截斷；用於任何寫進 Prompt 的使用者輸入 */
export function sanitizeMeta(raw: unknown, max: number): string {
  const s = String(raw ?? '')
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ')
    .replace(/[<>＜＞〈〉《》]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return [...s].slice(0, max).join('').trim()
}

export interface SubjectMeta {
  alias: string
  name: string
  tags: string[]
}

function subjectMeta(alias: string, name: string, tags: readonly string[] = []): SubjectMeta {
  return {
    alias,
    name: sanitizeMeta(name, META_NAME_MAX) || alias,
    tags: tags.map((t) => sanitizeMeta(t, META_TAG_MAX)).filter(Boolean).slice(0, META_TAG_COUNT),
  }
}

export interface NatalRelation {
  pillars: string
  label: string
  tone: 'harmony' | 'tension'
}

const tonePoints = (r: Relation) => (r.tone === 'harmony' ? 1 : -1)

/** 原局四柱兩兩的干支關係（同一對地支合併成一條，例如「寅申沖（兼刑）」），另加三合局 */
export function natalRelations(c: Chart): NatalRelation[] {
  const out: NatalRelation[] = []
  const ps = c.pillars
  const where = (keys: PillarKey[], part: '干' | '支') => keys.map((k) => `${PILLAR_LABEL[k].replace('柱', '')}${part}`).join('×')
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const [p, q] = [ps[i], ps[j]]
      for (const rel of stemRelations(p.gan, q.gan)) out.push({ pillars: where([p.key, q.key], '干'), label: rel.label, tone: rel.tone })
      const m = mergeRelations(branchRelations(p.zhi, q.zhi), tonePoints)
      if (m) out.push({ pillars: where([p.key, q.key], '支'), label: m.relation.label, tone: m.relation.tone })
    }
  }
  for (const t of TRINES) {
    const hit = t.set.map((z) => ps.find((p) => p.zhi === z))
    if (hit.every(Boolean)) out.push({ pillars: where(hit.map((p) => p!.key), '支'), label: `${t.set.join('')}三合${t.el}局`, tone: 'harmony' })
  }
  return out
}

/** 日主在四柱地支藏干裡有沒有同五行的根 */
const hasRoot = (c: Chart) => c.pillars.some((p) => p.hiddenGan.some((g) => GAN_WUXING[g] === c.dayMasterWuXing))

/** 純規則偵測「疑似特殊格局」：只提醒 LLM 重點覆核，不下結論 */
export function specialPatternHints(c: Chart): string[] {
  const s = analyzeStrength(c)
  const hints: string[] = []
  const top = WU_XING.reduce((a, b) => (c.shares[b] > c.shares[a] ? b : a))
  if (c.shares[top] >= CONCENTRATED_SHARE)
    hints.push(`${top}占 ${Math.round(c.shares[top] * 100)}%，五行高度集中，請覆核是否屬專旺／從格傾向。`)
  if (!hasRoot(c) && s.score <= STRENGTH_THRESHOLDS.extremeLow)
    hints.push(`日主${c.dayMaster}${c.dayMasterWuXing}在四柱無根且印比極弱（${s.score} 分），請覆核扶抑與從格的差異。`)
  else if (s.extreme === '極弱') hints.push(`日主極弱（${s.score} 分），請覆核是否有從弱傾向。`)
  if (s.extreme === '極旺') hints.push(`日主極旺（${s.score} 分），請覆核是否有從強／專旺傾向。`)
  const rels = natalRelations(c)
  const clashes = rels.filter((r) => r.tone === 'tension' && r.label.includes('沖')).length
  const combos = rels.filter((r) => r.tone === 'harmony').length
  if (clashes >= MANY_CLASHES) hints.push(`原局有 ${clashes} 組沖，地支張力高，請結合宮位整體看互動。`)
  if (combos >= MANY_COMBOS) hints.push(`原局有 ${combos} 組合，請逐組說明合住了誰、牽動哪個宮位，只論「合」。`)
  return hints
}

export interface PillarData {
  pillar: string
  stem: string
  branch: string
  /** 例如「庚・食神」 */
  hiddenStems: string[]
  naYin: string
}

export interface ChartData {
  gender: '男' | '女'
  birth: { date: string; time: string | null; trueSolarTime: string | null; ziMode: string }
  timeKnown: boolean
  dayMaster: string
  monthBranch: string
  pillars: PillarData[]
  elementShares: Record<WuXing, string>
  strongElements: WuXing[]
  weakElements: WuXing[]
  natalRelations: { combos: string[]; tensions: string[] }
  strength: {
    verdict: string
    score: number
    extreme: string | null
    monthStatus: string
    favor: { 用神: WuXing; 喜神: WuXing; 忌神: WuXing; 仇神: WuXing; 閒神: WuXing }
    steps: string[]
    notes: string[]
  }
  specialPatternHints: string[]
  luck: {
    direction: '順行' | '逆行'
    startAge: string
    daYun: string[]
    currentDaYun: string | null
    currentYear: { year: number; ganZhi: string }
  }
}

const pct = (n: number) => `${Math.round(n * 100)}%`

export function chartData(c: Chart): ChartData {
  const s = analyzeStrength(c)
  const yun = c.yun
  const year = yun.currentYear
  const rels = natalRelations(c)
  return {
    gender: c.input.gender === 'male' ? '男' : '女',
    birth: {
      date: c.input.date,
      time: c.hasTime ? c.input.time : null,
      trueSolarTime: c.trueSolar ? fmtLocal(c.trueSolar.solar) : null,
      ziMode: c.input.ziMode === 'late23' ? '23:00 換日' : '00:00 換日',
    },
    timeKnown: c.hasTime,
    dayMaster: `${c.dayMaster}${c.dayMasterWuXing}`,
    monthBranch: (() => {
      const z = c.pillars.find((p) => p.key === 'month')!.zhi
      return `${z}（${ZHI_WUXING[z]}）`
    })(),
    pillars: c.pillars.map((p) => ({
      pillar: PILLAR_LABEL[p.key],
      stem: `${p.gan}・${p.ganTenGod}`,
      branch: p.zhi,
      hiddenStems: p.hiddenGan.map((g, i) => `${g}・${p.hiddenTenGod[i]}`),
      naYin: p.naYin,
    })),
    elementShares: Object.fromEntries(WU_XING.map((k) => [k, pct(c.shares[k])])) as Record<WuXing, string>,
    strongElements: c.strong,
    weakElements: c.weak,
    natalRelations: {
      combos: rels.filter((r) => r.tone === 'harmony').map((r) => `${r.pillars} ${r.label}`),
      tensions: rels.filter((r) => r.tone === 'tension').map((r) => `${r.pillars} ${r.label}`),
    },
    strength: {
      verdict: `${s.verdict}${s.lean ?? ''}`,
      score: s.score,
      extreme: s.extreme,
      monthStatus: s.monthStatus,
      favor: { 用神: s.yong, 喜神: s.xi, 忌神: s.ji, 仇神: s.chou, 閒神: s.xian },
      steps: s.steps.map((x) => `${x.title}：${x.detail}`),
      notes: s.notes,
    },
    specialPatternHints: specialPatternHints(c),
    luck: {
      direction: yun.forward ? '順行' : '逆行',
      startAge: `${yun.startYear} 年 ${yun.startMonth} 個月${yun.approximate ? '（時辰不明，估算）' : ''}`,
      daYun: yun.daYun.slice(0, 8).map((d) => `${d.ganZhi}（${d.startAge} 歲起，${d.startYear}–${d.endYear}）`),
      currentDaYun: yun.current ? `${yun.current.ganZhi}（${yun.current.startYear}–${yun.current.endYear}）` : null,
      currentYear: { year, ganZhi: liuNianGanZhi(year).ganZhi },
    },
  }
}

export interface SinglePayload {
  mode: 'single'
  subject: SubjectMeta
  chart: ChartData
}

export const SINGLE_ALIAS = '命主'
export const PAIR_ALIAS = { a: '甲方', b: '乙方' } as const

export function buildSinglePayload(p: PersonRef, tags: readonly string[] = []): SinglePayload {
  return { mode: 'single', subject: subjectMeta(SINGLE_ALIAS, p.name, tags), chart: chartData(p.chart) }
}

export interface PairPayload {
  mode: 'pair'
  lens: { id: LensId; label: string; score: number }
  subjects: { a: SubjectMeta; b: SubjectMeta }
  charts: { a: ChartData; b: ChartData }
  interaction: {
    dayMasterView: string[]
    spousePalace: string[]
    complements: string[]
    favorMatches: string[]
    sharedWeak: WuXing[]
    relations: string[]
    baseScore: number
  }
}

const aliased = new WeakMap<PairResult, PairResult>()

/** 以代稱重跑一次干支互動，讓互動明細完全不含真名；同一組 PairResult 只算一次，切換視角不重算 */
export function aliasPair(r: PairResult): PairResult {
  let x = aliased.get(r)
  if (!x) aliased.set(r, (x = analyzePair({ ...r.a, name: PAIR_ALIAS.a }, { ...r.b, name: PAIR_ALIAS.b })))
  return x
}

export function buildPairPayload(r: PairResult, lens: LensId, tags: { a?: readonly string[]; b?: readonly string[] } = {}): PairPayload {
  const x = aliasPair(r)
  return {
    mode: 'pair',
    lens: { id: lens, label: LENS_LABEL[lens], score: lensScore(x, lens) },
    subjects: { a: subjectMeta(PAIR_ALIAS.a, r.a.name, tags.a), b: subjectMeta(PAIR_ALIAS.b, r.b.name, tags.b) },
    charts: { a: chartData(r.a.chart), b: chartData(r.b.chart) },
    interaction: {
      dayMasterView: [x.dayMaster.ab, x.dayMaster.ba].map((v) => `${v.from}看${v.to}為「${v.tenGod}」`),
      spousePalace: x.spouseNotes,
      complements: x.complements.map((c) => `${c.giver}補${c.receiver}的${c.element}`),
      favorMatches: x.favorMatches.map((m) => (m.role === '忌神' ? `${m.giver}命局旺${m.element}，是${m.receiver}的忌神` : `${m.giver}補${m.receiver}的${m.role}：${m.element}`)),
      sharedWeak: x.sharedLack,
      relations: x.items.map((i) => i.text),
      baseScore: x.score,
    },
  }
}

/* ───────────── 未設定 Key 時顯示的客觀關鍵標籤 ───────────── */

export interface KeyTag {
  label: string
  value: string
}

function mainTension(c: Chart): string {
  const t = natalRelations(c).filter((r) => r.tone === 'tension')
  return t.length ? t.slice(0, 2).map((r) => `${r.pillars} ${r.label}`).join('、') : '原局無明顯刑沖'
}

export function singleKeyTags(c: Chart): KeyTag[] {
  const s = analyzeStrength(c)
  const month = c.pillars.find((p) => p.key === 'month')!.zhi
  return [
    { label: '日主', value: `${c.dayMaster}${c.dayMasterWuXing}・${s.verdict}${s.extreme ? `（${s.extreme}）` : ''}` },
    { label: '月令', value: `${month}月・日主${s.monthStatus}` },
    { label: '主要刑沖', value: mainTension(c) },
    { label: '喜用方向', value: `用神${s.yong}、喜神${s.xi}；忌${s.ji}` },
  ]
}

export function pairKeyTags(r: PairResult): KeyTag[] {
  const tension = r.items.filter((i) => i.kind === 'clash' || i.kind === 'punish' || i.kind === 'harm')
  const fav = r.favorMatches.filter((m) => m.role !== '忌神')
  return [
    { label: '日主', value: `${r.a.chart.dayMaster}${r.a.chart.dayMasterWuXing} × ${r.b.chart.dayMaster}${r.b.chart.dayMasterWuXing}` },
    { label: '日主互看', value: `${r.dayMaster.ab.tenGod}／${r.dayMaster.ba.tenGod}` },
    { label: '主要刑沖', value: tension.length ? tension.slice(0, 2).map((i) => i.label).join('、') : '無明顯刑沖' },
    { label: '喜用互補', value: fav.length ? fav.map((m) => `${m.giver}補${m.receiver}${m.element}`).join('、') : '無直接互補' },
  ]
}
