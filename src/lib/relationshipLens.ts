/**
 * 關係視角：在既有 PairResult 上加一層解讀（純函式、零 LLM、不碰 DOM、不呼叫網路）。
 * 不重算八字、不重跑 analyzePair，也不新增任何分數；所有答案都能指回是哪一條干支或喜忌造成的。
 *
 * 對稱性：所有選句都以「角色」（主導方、付出方、強方、給予方…）書寫，候選項目依干支本身排序、不依 A／B 位置，
 * 因此交換 A、B 後答案只會換人名。
 */
import { GAN, ZHI, type PillarKey } from './bazi'
import { DAY_MASTER_EXPLANATIONS, ELEMENT_FLAVOR, type TenGodName } from './explanations'
import { FAVOR_GUIDE } from './favorGuide'
import {
  BUSINESS,
  BUSINESS_LACK_HELP,
  COWORKER,
  ELEMENT_BLINDSPOT,
  ELEMENT_HABIT,
  ELEMENT_OVERLOAD,
  KIN,
  MIRROR,
  PARTNER,
  RESONANCE_TEXT,
  type Line,
} from './lensCopy'
import type { Person } from './people'
import { RELATION_TYPES, type PunishKind, type RelationType } from './relations'
import type { ResonanceBarRow } from './resonance'
import { LENS_RULES, STRONG_SHARE, TEN_GOD_GROUP, WEAK_SHARE, WU_XING, type WuXing } from './rules'
import { analyzeStrength, type StrengthVerdict } from './strength'
import type { PairResult, ScoreItem } from './synastry'
import { proseName } from './utils'

export type LensId = 'partner' | 'coworker' | 'business' | 'kin'
export const LENS_IDS: LensId[] = ['partner', 'coworker', 'business', 'kin']
/** v1.1 定案文字 */
export const LENS_LABEL: Record<LensId, string> = { partner: '伴侶', coworker: '工作同事', business: '生意合夥', kin: '家人朋友' }
/** 每個視角的 4 個問題（順序同 §3.1） */
export const LENS_QUESTIONS: Record<LensId, [string, string, string, string]> = {
  partner: ['感情溫度', '衝突引爆點', '誰先退一步', '長期相處建議'],
  coworker: ['誰規劃決策、誰執行推進', '溝通節奏', '踩雷點', '協作建議'],
  business: ['開創 vs 守成、資源分工', '決策權與金錢風險', '拆夥雷區', '合夥制度建議'],
  kin: ['相處鬆弛感', '界線感（誰容易管太多）', '見面或共事頻率', '一起做什麼最加分'],
}

export type Palace = 'spouse' | 'career' | 'family' | 'other'
export type Side = 'a' | 'b'
export type Structure = 'peer' | 'aGeneratesB' | 'bGeneratesA' | 'aControlsB' | 'bControlsA'

export interface SideFavor {
  element: WuXing
  giver: Side
  receiver: Side
  role: '用神' | '喜神' | '忌神'
  /** 接收方自己這個五行也偏旺（「旺了還需要」要另外白話說明） */
  alsoStrong: boolean
}
export interface SideComplement {
  element: WuXing
  giver: Side
  receiver: Side
}

export interface LensRelation {
  palace: Palace
  rule: RelationType
  /** 干支字依表序書寫（不依 A／B 位置），例「卯酉沖」 */
  label: string
  points: number
  punish?: PunishKind
  /** 同一 rule＋宮位另有幾處（已去重） */
  dupCount: number
  item: ScoreItem
}

/** §3.3 四類訊號，給 UI 和測試共用 */
export interface PairSignals {
  /** 顯示用姓名（同名時加（A）／（B）） */
  names: Record<Side, string>
  dm: { structure: Structure; ab: string; ba: string }
  strength: {
    a: { verdict: StrengthVerdict; score: number; lowPrecision: boolean }
    b: { verdict: StrengthVerdict; score: number; lowPrecision: boolean }
    gap: number
    stronger: Side | null
  }
  /** 依位置（不依名字）判斷給予方與接收方 */
  favor: { good: SideFavor[]; ji: SideFavor[]; golden: { element: WuXing; giver: Side; receiver: Side; role: '用神' | '喜神' }[] }
  complements: SideComplement[]
  sharedLack: WuXing[]
  bothStrong: WuXing[]
  relations: LensRelation[]
  stemTalk: { combo: LensRelation[]; clash: LensRelation[] }
  tone: 'harmony' | 'steady' | 'tension'
  /** 兩人命盤（四柱或三柱）一模一樣，例如同年同月同日同時辰 */
  mirror: boolean
}

export interface LensBasis {
  signal: 'dayMaster' | 'strength' | 'favor' | 'relation' | 'element'
  /** 命理名詞原樣保留，例：「日主互看：小安看阿哲為正財」「日支卯酉沖（夫妻宮）」 */
  term: string
  /** 白話 */
  plain: string
}

export interface LensBlock {
  /** 例 'partner.warmth' */
  key: string
  /** 例「感情溫度」 */
  question: string
  /** 1–2 句白話，含人名 */
  answer: string
  /** 一句可以做的事 */
  tip: string | null
  tone: 'good' | 'watch' | 'neutral'
  /** 命理依據（UI 預設收合） */
  basis: LensBasis[]
  /** 沒有任何規則命中、用的是該區塊的預設句 */
  fromDefault: boolean
}

export interface LensResult {
  lens: LensId
  /** 恆為 4 個，順序同 §3.1 */
  blocks: LensBlock[]
  /** 例：時辰不明提醒 */
  notes: string[]
}

/* ───────────── 訊號 ───────────── */

/** 合盤 prose 用的兩人名字；去前綴後同名時加（A）／（B） */
export function proseNames(r: Pick<PairResult, 'a' | 'b'>): Record<Side, string> {
  const [a, b] = [proseName(r.a.name), proseName(r.b.name)]
  return a === b ? { a: `${a}（A）`, b: `${b}（B）` } : { a, b }
}

const other = (s: Side): Side => (s === 'a' ? 'b' : 'a')
const elIdx = (el: WuXing) => WU_XING.indexOf(el)
const sideIdx = (s: Side) => (s === 'a' ? 0 : 1)
const REL_SET = new Set<string>(RELATION_TYPES)

const PALACE_OF: Partial<Record<PillarKey, Palace>> = { day: 'spouse', month: 'career', year: 'family' }
function palaceOf(it: ScoreItem): Palace {
  const p = it.pillars
  if (!p || p[0] !== p[1]) return 'other'
  return PALACE_OF[p[0]] ?? 'other'
}

/** 干支字依表序書寫，交換兩人後字序不變（「戌卯合」→「卯戌合」） */
export function canonicalLabel(label: string, rule: string): string {
  if (rule === 'trine' || label.length < 2) return label
  const [x, y] = [label[0], label[1]]
  const order = (GAN as readonly string[]).includes(x) && (GAN as readonly string[]).includes(y) ? (GAN as readonly string[]) : (ZHI as readonly string[])
  const [i, j] = [order.indexOf(x), order.indexOf(y)]
  if (i < 0 || j < 0 || i <= j) return label
  return y + x + label.slice(2)
}

const relSort = (x: LensRelation, y: LensRelation) => Math.abs(y.points) - Math.abs(x.points) || (x.label < y.label ? -1 : x.label > y.label ? 1 : 0)

function structureOf(ab: string): Structure {
  const g = TEN_GOD_GROUP[ab]
  if (g === '比劫') return 'peer'
  if (g === '食傷') return 'aGeneratesB'
  if (g === '印') return 'bGeneratesA'
  if (g === '財') return 'aControlsB'
  return 'bControlsA'
}

const sigCache = new WeakMap<PairResult, PairSignals>()

function samePillars(a: PairResult['a']['chart'], b: PairResult['b']['chart']): boolean {
  return a.hasTime === b.hasTime && a.pillars.length === b.pillars.length && a.pillars.every((p, i) => p.gan === b.pillars[i].gan && p.zhi === b.pillars[i].zhi)
}

export function pairSignals(r: PairResult): PairSignals {
  const hit = sigCache.get(r)
  if (hit) return hit
  const charts = { a: r.a.chart, b: r.b.chart }
  const names = proseNames(r)
  const ab = r.dayMaster.ab.tenGod
  const ba = r.dayMaster.ba.tenGod

  const sa = analyzeStrength(charts.a)
  const sb = analyzeStrength(charts.b)
  const gap = Math.abs(sa.score - sb.score)
  const stronger: Side | null = gap >= LENS_RULES.strengthGap ? (sa.score > sb.score ? 'a' : 'b') : null

  // 依位置重建互補與喜忌（PairResult 用名字記錄，兩人同名時無法分辨）；規則與 analyzePair 相同
  const complements: SideComplement[] = []
  const sharedLack: WuXing[] = []
  const bothStrong: WuXing[] = []
  for (const el of WU_XING) {
    const [aw, bw] = [charts.a.shares[el], charts.b.shares[el]]
    if (aw < WEAK_SHARE && bw > STRONG_SHARE) complements.push({ element: el, giver: 'b', receiver: 'a' })
    if (bw < WEAK_SHARE && aw > STRONG_SHARE) complements.push({ element: el, giver: 'a', receiver: 'b' })
    if (aw < WEAK_SHARE && bw < WEAK_SHARE) sharedLack.push(el)
    if (aw > STRONG_SHARE && bw > STRONG_SHARE) bothStrong.push(el)
  }
  const fav: SideFavor[] = []
  for (const [giver, receiver] of [['a', 'b'], ['b', 'a']] as const) {
    const st = receiver === 'a' ? sa : sb
    for (const el of charts[giver].strong) {
      const role = st.roles[el]
      if (role === '用神' || role === '喜神' || role === '忌神') fav.push({ element: el, giver, receiver, role, alsoStrong: charts[receiver].strong.includes(el) })
    }
  }
  fav.sort((x, y) => elIdx(x.element) - elIdx(y.element) || sideIdx(x.giver) - sideIdx(y.giver))
  const good = fav.filter((f) => f.role !== '忌神')
  const ji = fav.filter((f) => f.role === '忌神')
  const golden = good
    .filter((f) => complements.some((c) => c.element === f.element && c.giver === f.giver))
    .map((f) => ({ element: f.element, giver: f.giver, receiver: f.receiver, role: f.role as '用神' | '喜神' }))

  // S4：去重後的刑沖合害；key = rule + 宮位，保留 |points| 最大者
  const raw = r.items.filter((i) => i.kind !== 'cap' && i.rule && REL_SET.has(i.rule))
  const groups = new Map<string, LensRelation[]>()
  for (const it of raw) {
    const rel: LensRelation = {
      palace: palaceOf(it),
      rule: it.rule as RelationType,
      label: canonicalLabel(it.label, it.rule as string),
      points: it.points,
      punish: it.detail as PunishKind | undefined,
      dupCount: 0,
      item: it,
    }
    const k = `${rel.rule}|${rel.palace}`
    groups.set(k, [...(groups.get(k) ?? []), rel])
  }
  const relations = [...groups.values()].map((list) => ({ ...[...list].sort(relSort)[0], dupCount: list.length - 1 })).sort(relSort)
  const stemItems = (rule: RelationType) =>
    raw
      .filter((i) => i.rule === rule)
      .map((it) => ({ palace: palaceOf(it), rule, label: canonicalLabel(it.label, rule), points: it.points, dupCount: 0, item: it }) as LensRelation)
      .sort(relSort)
  const sum = relations.reduce((s, x) => s + x.points, 0)
  const tone = sum >= LENS_RULES.toneHarmony ? 'harmony' : sum <= LENS_RULES.toneTension ? 'tension' : 'steady'

  const out: PairSignals = {
    names,
    dm: { structure: structureOf(ab), ab, ba },
    strength: {
      a: { verdict: sa.verdict, score: sa.score, lowPrecision: sa.precision === 'low' },
      b: { verdict: sb.verdict, score: sb.score, lowPrecision: sb.precision === 'low' },
      gap,
      stronger,
    },
    favor: { good, ji, golden },
    complements,
    sharedLack,
    bothStrong,
    relations,
    stemTalk: { combo: stemItems('stemCombo'), clash: stemItems('stemClash') },
    tone,
    mirror: samePillars(charts.a, charts.b),
  }
  sigCache.set(r, out)
  return out
}

/* ───────────── 視角 ───────────── */

interface Hit {
  line: Line
  tone: LensBlock['tone']
  basis: LensBasis[]
  /** 只能當補充句（規格表中標「補充：」的列） */
  suppOnly?: boolean
}
type Cand = () => Hit | null

const PALACE_TEXT: Record<Palace, string> = { spouse: '夫妻宮', career: '月支事業宮', family: '年支原生家庭', other: '交叉柱位' }
/** 依據欄的白話：講「落在哪、牽動哪個生活面」；規則本身的完整解讀在下方明細，這裡不重寫同一句 */
const PALACE_PLAIN: Record<Palace, string> = {
  spouse: '落在日柱夫妻宮，最貼近日常相處',
  career: '落在月柱，牽動做事方式與工作節奏',
  family: '落在年柱，牽動原生家庭與價值觀',
  other: '落在交叉柱位，影響比較間接',
}
const RELATION_PLAIN: Record<RelationType, string> = {
  stemCombo: '想法容易往同一邊靠',
  stemClash: '兩人的出發點方向相反',
  sixCombo: '生活習慣容易自然配合',
  halfTrine: '兩人朝同一個方向使力',
  trine: '兩人合起來才湊成完整的局',
  clash: '兩種節奏正面相撞',
  harm: '小地方的委屈容易累積',
  punish: '同一件事上反覆拉扯',
}
const STEM_PREFIX: Record<Palace, string> = { spouse: '日干', career: '月干', family: '年干', other: '' }
const BRANCH_PREFIX: Record<Palace, string> = { spouse: '日支', career: '月支', family: '年支', other: '' }

class Ctx {
  readonly s: PairSignals
  readonly shares: Record<Side, Record<WuXing, number>>
  constructor(s: PairSignals, shares: Record<Side, Record<WuXing, number>>) {
    this.s = s
    this.shares = shares
  }
  n = (side: Side) => this.s.names[side]
  /** 剋結構：主導方（看對方為財）與受規範方 */
  get control(): { ctrl: Side; ruled: Side; ctrlTg: string } | null {
    const { structure, ab, ba } = this.s.dm
    if (structure === 'aControlsB') return { ctrl: 'a', ruled: 'b', ctrlTg: ab }
    if (structure === 'bControlsA') return { ctrl: 'b', ruled: 'a', ctrlTg: ba }
    return null
  }
  /** 生結構：付出方（看對方為食傷）與被照顧方 */
  get generate(): { giver: Side; receiver: Side; giverTg: string } | null {
    const { structure, ab, ba } = this.s.dm
    if (structure === 'aGeneratesB') return { giver: 'a', receiver: 'b', giverTg: ab }
    if (structure === 'bGeneratesA') return { giver: 'b', receiver: 'a', giverTg: ba }
    return null
  }
  get peerTg(): string | null {
    return this.s.dm.structure === 'peer' ? this.s.dm.ab : null
  }
  /** 結構的代表十神（剋取主導方、生取付出方、平輩取共同） */
  get primaryTg(): string {
    return this.control?.ctrlTg ?? this.generate?.giverTg ?? this.s.dm.ab
  }
  /** 看對方為 tg 的一方 */
  sideSeeing(tg: string): Side | null {
    if (this.s.dm.ab === tg) return 'a'
    if (this.s.dm.ba === tg) return 'b'
    return null
  }
  palaceRel(palace: Palace, rules: RelationType[]): LensRelation | null {
    return this.s.relations.find((x) => x.palace === palace && rules.includes(x.rule)) ?? null
  }
  punishAny(kind: PunishKind): LensRelation | null {
    return this.s.relations.find((x) => x.rule === 'punish' && x.punish === kind) ?? null
  }
  get strong(): { strong: Side; weak: Side } | null {
    const st = this.s.strength.stronger
    return st ? { strong: st, weak: other(st) } : null
  }

  /* 依據 */
  dmBasis(): LensBasis {
    const { ab, ba } = this.s.dm
    return { signal: 'dayMaster', term: `日主互看：${this.n('a')}看${this.n('b')}為${ab}、${this.n('b')}看${this.n('a')}為${ba}`, plain: this.structurePlain() }
  }
  /** 日主結構的白話：只講五行生剋的位置關係（十神各自的意思在下方「日主雙向互看」，這裡不重寫） */
  structurePlain(): string {
    const c = this.control
    const g = this.generate
    if (c) return `${this.n(c.ctrl)}的日主五行剋${this.n(c.ruled)}的日主五行，結構上${this.n(c.ctrl)}站在出主意、訂方向的位置`
    if (g) return `${this.n(g.giver)}的日主五行生${this.n(g.receiver)}的日主五行，結構上${this.n(g.giver)}站在付出、輸出的位置`
    return this.s.dm.ab === '比肩' ? '兩人日主五行相同、陰陽也相同，結構上是並肩的平輩' : '兩人日主五行相同、陰陽相反，結構上是會互相比較的平輩'
  }
  mirrorBasis(): LensBasis {
    return { signal: 'element', term: '命盤相同：兩人四柱干支一模一樣（同頻）', plain: '五行旺弱完全同步：一方偏旺的五行，另一方也偏旺；一方缺的，另一方也缺' }
  }
  strengthBasis(): LensBasis {
    const { a, b, gap } = this.s.strength
    return {
      signal: 'strength',
      term: `日主強弱：${this.n('a')}${a.verdict} ${a.score} 分、${this.n('b')}${b.verdict} ${b.score} 分`,
      plain: `分差 ${gap}；差 ${LENS_RULES.strengthGap} 分以上才算一強一弱，強的一方主見較強、扛得住壓力`,
    }
  }
  favorBasis(f: SideFavor): LensBasis {
    if (this.s.mirror)
      return {
        signal: 'favor',
        term: `同頻${f.role === '忌神' ? '忌神' : '喜用'}：兩人都旺${f.element}，${f.element}也是兩人共同的${f.role}`,
        plain: f.role === '忌神' ? `${f.element}在兩張命盤裡一樣多，偏旺時兩人會一起被放大壓力` : `${f.element}在兩張命盤裡一樣多，兩人一起補到同一股力量`,
      }
    if (f.role === '忌神') return { signal: 'favor', term: `忌神加重：${this.n(f.giver)}的旺${f.element}是${this.n(f.receiver)}的忌神`, plain: `${this.n(f.giver)}命盤裡偏多的${f.element}（${ELEMENT_FLAVOR[f.element]}），落在${this.n(f.receiver)}最怕過量的位置` }
    const golden = this.s.favor.golden.some((g) => g.element === f.element && g.giver === f.giver)
    return {
      signal: 'favor',
      term: `${golden ? '★黃金互補' : '喜用互補'}：${this.n(f.giver)}補${this.n(f.receiver)}的${f.role}：${f.element}`,
      plain: golden
        ? `${this.n(f.receiver)}的${f.element}偏弱、${this.n(f.giver)}的${f.element}偏旺，而且正是${this.n(f.receiver)}的${f.role}`
        : `${this.n(f.giver)}命盤裡偏多的${f.element}（${ELEMENT_FLAVOR[f.element]}），落在${this.n(f.receiver)}${f.role === '用神' ? '最缺' : '用得上'}的位置`,
    }
  }
  relBasis(x: LensRelation): LensBasis {
    const where = x.palace === 'other' ? proseName(x.item.where) : PALACE_TEXT[x.palace]
    const isStem = x.rule === 'stemCombo' || x.rule === 'stemClash'
    const prefix = (isStem ? STEM_PREFIX : BRANCH_PREFIX)[x.palace]
    return {
      signal: 'relation',
      term: `${prefix}${x.label}（${where}）`,
      plain: `${PALACE_PLAIN[x.palace]}：${RELATION_PLAIN[x.rule]}` + (x.dupCount ? `（另有 ${x.dupCount} 處同類）` : ''),
    }
  }
  complementBasis(c: SideComplement): LensBasis {
    return { signal: 'element', term: `五行互補：${this.n(c.giver)}的${c.element}偏旺、${this.n(c.receiver)}的${c.element}偏弱`, plain: `「${ELEMENT_FLAVOR[c.element]}」這一塊，${this.n(c.giver)}的份量明顯比${this.n(c.receiver)}多` }
  }
  elementBasis(el: WuXing, what: '都偏旺' | '都偏弱'): LensBasis {
    return { signal: 'element', term: `五行：兩人的${el}${what}`, plain: what === '都偏旺' ? `「${ELEMENT_FLAVOR[el]}」這一塊兩人都多，同一種力道疊在一起` : `「${ELEMENT_FLAVOR[el]}」這一塊兩人都少，是兩張命盤共同的空缺` }
  }
  toneBasis(): LensBasis {
    const sum = this.s.relations.reduce((t, x) => t + x.points, 0)
    return { signal: 'relation', term: `刑沖合害整體氣氛：去重後合計 ${sum > 0 ? '+' : ''}${sum}`, plain: `合計 ≥ +${LENS_RULES.toneHarmony} 偏和諧、≤ ${LENS_RULES.toneTension} 偏緊張，其餘為平穩` }
  }
  noteFor(side: Side): string {
    return `${this.n(side)}時辰不明：強弱與喜用神精度較低，『誰先退一步』『開創 vs 守成』僅供參考`
  }
}

const hit = (line: Line, tone: LensBlock['tone'], basis: LensBasis[], suppOnly = false): Hit => ({ line, tone, basis, suppOnly })

function resolve(key: string, question: string, cands: Cand[], fallback: () => Hit): LensBlock {
  const hits = cands.map((c) => c()).filter((h): h is Hit => !!h)
  const ruled = hits.find((h) => !h.suppOnly)
  const main = ruled ?? fallback()
  const supp = hits.find((h) => h !== main)
  const seen = new Set<string>()
  const basis = [...main.basis, ...(supp?.basis ?? [])].filter((b) => (seen.has(b.term) ? false : (seen.add(b.term), true)))
  return {
    key,
    question,
    answer: supp ? `${main.line.answer}${supp.line.answer}` : main.line.answer,
    tip: main.line.tip,
    tone: main.tone,
    basis,
    fromDefault: !ruled,
  }
}

const advice = (tg: string) => DAY_MASTER_EXPLANATIONS[tg as TenGodName]?.advice ?? null

function partnerBlocks(x: Ctx): LensBlock[] {
  const { s, n } = x
  const q = LENS_QUESTIONS.partner
  const warmth = resolve('partner.warmth', q[0], [
    () => (s.mirror ? hit(MIRROR.partner(), 'good', [x.mirrorBasis()]) : null),
    () => { const r = x.palaceRel('spouse', ['sixCombo', 'halfTrine']); return r && hit(PARTNER.warmth.spouseCombo(), 'good', [x.relBasis(r)]) },
    () => { const g = x.generate; return g && hit(PARTNER.warmth.generate(n(g.giver), n(g.receiver)), 'good', [x.dmBasis()]) },
    () => { const c = x.control; return c && c.ctrlTg === '正財' ? hit(PARTNER.warmth.zhengCai(n(c.ctrl), n(c.ruled)), 'good', [x.dmBasis()]) : null },
    () => { const c = x.control; return c && c.ctrlTg === '偏財' ? hit(PARTNER.warmth.pianCai(n(c.ctrl), n(c.ruled)), 'watch', [x.dmBasis()]) : null },
    () => (x.peerTg === '比肩' ? hit(PARTNER.warmth.biJian(), 'neutral', [x.dmBasis()]) : null),
    () => (x.peerTg === '劫財' ? hit(PARTNER.warmth.jieCai(), 'watch', [x.dmBasis()]) : null),
    () => { const f = s.mirror ? null : (s.favor.good.find((g) => g.role === '用神') ?? s.favor.good[0]); return f ? hit(PARTNER.warmth.yongBoost(n(f.giver), n(f.receiver), f.element, f.alsoStrong), 'good', [x.favorBasis(f)], true) : null },
  ], () => hit(PARTNER.warmth.biJian(), 'neutral', [x.dmBasis()]))

  const conflict = resolve('partner.conflict', q[1], [
    () => { const r = x.palaceRel('spouse', ['clash']); return r && hit(PARTNER.conflict.spouseClash(), 'watch', [x.relBasis(r)]) },
    () => { const r = x.palaceRel('spouse', ['punish']); return r && hit(PARTNER.conflict.spousePunish(r.punish ?? '自刑'), 'watch', [x.relBasis(r)]) },
    () => { const r = x.palaceRel('spouse', ['harm']); return r && hit(PARTNER.conflict.spouseHarm(), 'watch', [x.relBasis(r)]) },
    () => { const r = x.palaceRel('spouse', ['stemClash']); return r && hit(PARTNER.conflict.stemClash(), 'watch', [x.relBasis(r)]) },
    () => {
      const f = s.favor.ji[0]
      if (!f) return null
      // 同盤：兩人互為彼此，不寫單向的「誰耗誰」
      const line = s.mirror ? MIRROR.partnerJi(f.element, ELEMENT_HABIT[f.element]) : PARTNER.conflict.ji(n(f.giver), n(f.receiver), f.element, ELEMENT_HABIT[f.element])
      return hit(line, 'watch', [x.favorBasis(f)])
    },
    () => {
      const sg = x.sideSeeing('傷官')
      if (sg) return hit(PARTNER.conflict.shangGuan(n(sg), n(other(sg)), advice('傷官')!), 'watch', [x.dmBasis()])
      const sk = x.sideSeeing('七殺')
      if (sk) return hit(PARTNER.conflict.qiSha(n(sk), advice('七殺')!), 'watch', [x.dmBasis()])
      return x.peerTg === '劫財' ? hit(PARTNER.conflict.jieCai(advice('劫財')!), 'watch', [x.dmBasis()]) : null
    },
  ], () => hit(PARTNER.conflict.none(), 'neutral', []))

  const yieldB = resolve('partner.yield', q[2], [
    () => {
      const st = x.strong
      if (!st) return null
      const [A, B] = [s.strength[st.strong], s.strength[st.weak]]
      return hit(PARTNER.yield.gap(n(st.strong), n(st.weak), A.lowPrecision || B.lowPrecision), 'neutral', [x.strengthBasis()])
    },
    () => { const c = x.control; return c && hit(PARTNER.yield.control(n(c.ctrl), n(c.ruled)), 'neutral', [x.dmBasis()]) },
    () => { const g = x.generate; return g && hit(PARTNER.yield.generate(n(g.giver), n(g.receiver)), 'neutral', [x.dmBasis()]) },
  ], () => hit(PARTNER.yield.even(), 'neutral', [x.strengthBasis(), x.dmBasis()]))

  const longTerm = resolve('partner.longTerm', q[3], [
    () => {
      const g = s.favor.golden[0]
      if (!g) return null
      const f = s.favor.good.find((y) => y.element === g.element && y.giver === g.giver)!
      return hit(PARTNER.longTerm.golden(n(g.giver), n(g.receiver), g.element, ELEMENT_FLAVOR[g.element]), 'good', [x.favorBasis(f)])
    },
    () => { const el = s.bothStrong[0]; return el ? hit(PARTNER.longTerm.overload(el), 'watch', [x.elementBasis(el, '都偏旺')]) : null },
    () => { const el = s.sharedLack[0]; return el ? hit(PARTNER.longTerm.lack(el), 'watch', [x.elementBasis(el, '都偏弱')]) : null },
  ], () => hit({ answer: advice(x.primaryTg) ?? '', tip: null }, 'neutral', [x.dmBasis()]))

  return [warmth, conflict, yieldB, longTerm]
}

function coworkerBlocks(x: Ctx): LensBlock[] {
  const { s, n } = x
  const q = LENS_QUESTIONS.coworker
  const roles = resolve('coworker.roles', q[0], [
    () => (s.mirror ? hit(MIRROR.coworker(), 'good', [x.mirrorBasis()]) : null),
    () => { const c = x.control; return c && hit(COWORKER.roles.control(n(c.ctrl), n(c.ruled)), 'neutral', [x.dmBasis()]) },
    () => { const g = x.generate; return g && hit(COWORKER.roles.generate(n(g.giver), n(g.receiver)), 'good', [x.dmBasis()]) },
    () => { const st = x.strong; return x.peerTg && st ? hit(COWORKER.roles.peerGap(n(st.strong), n(st.weak)), 'neutral', [x.dmBasis(), x.strengthBasis()]) : null },
  ], () => hit(COWORKER.roles.peer(), 'neutral', [x.dmBasis()]))

  const talk = resolve('coworker.talk', q[1], [
    () => { const r = s.stemTalk.combo[0]; return r && hit(COWORKER.talk.stemCombo(), 'good', [x.relBasis(r)]) },
    () => { const r = s.stemTalk.clash[0]; return r && hit(COWORKER.talk.stemClash(), 'watch', [x.relBasis(r)]) },
    () => { const r = x.palaceRel('career', ['sixCombo', 'halfTrine']); return r && hit(COWORKER.talk.monthCombo(), 'good', [x.relBasis(r)]) },
    () => { const r = x.palaceRel('career', ['clash']); return r && hit(COWORKER.talk.monthClash(), 'watch', [x.relBasis(r)]) },
    () => { const st = x.strong; return st && hit(COWORKER.talk.gap(n(st.strong), n(st.weak)), 'neutral', [x.strengthBasis()]) },
  ], () => hit(COWORKER.talk.none(), 'neutral', []))

  const pitfall = resolve('coworker.pitfall', q[2], [
    () => {
      const p = x.palaceRel('career', ['punish'])
      if (p) return hit(COWORKER.pitfall.monthPunish(p.punish ?? '自刑'), 'watch', [x.relBasis(p)])
      const h = x.palaceRel('career', ['harm'])
      return h && hit(COWORKER.pitfall.monthHarm(), 'watch', [x.relBasis(h)])
    },
    () => (x.peerTg === '劫財' ? hit(COWORKER.pitfall.jieCai(), 'watch', [x.dmBasis()]) : null),
    () => { const sg = x.sideSeeing('傷官'); return sg && hit(COWORKER.pitfall.shangGuan(n(sg), n(other(sg))), 'watch', [x.dmBasis()]) },
    () => { const sk = x.sideSeeing('七殺'); return sk && hit(COWORKER.pitfall.qiSha(n(sk), n(other(sk))), 'watch', [x.dmBasis()]) },
    () => { const f = s.favor.ji[0]; return f ? hit(s.mirror ? MIRROR.coworkerJi(f.element) : COWORKER.pitfall.ji(n(f.giver), n(f.receiver), f.element), 'watch', [x.favorBasis(f)]) : null },
  ], () => hit(COWORKER.pitfall.none(), 'neutral', []))

  const collab = resolve('coworker.collab', q[3], [
    () => {
      const g = s.favor.golden[0]
      const c = g ? s.complements.find((y) => y.element === g.element && y.giver === g.giver)! : s.complements[0]
      return c ? hit(COWORKER.collab.give(n(c.giver), n(c.receiver), c.element, !!g), 'good', [x.complementBasis(c)]) : null
    },
    () => { const el = s.sharedLack[0]; return el ? hit(COWORKER.collab.lack(el), 'watch', [x.elementBasis(el, '都偏弱')]) : null },
  ], () => {
    const c = x.control
    const g = x.generate
    const line = c ? COWORKER.collab.control(n(c.ctrl), n(c.ruled)) : g ? COWORKER.collab.generate(n(g.giver), n(g.receiver)) : COWORKER.collab.peer()
    return hit(line, 'neutral', [x.dmBasis()])
  })
  return [roles, talk, pitfall, collab]
}

function businessBlocks(x: Ctx): LensBlock[] {
  const { s, n } = x
  const q = LENS_QUESTIONS.business
  const split = resolve('business.split', q[0], [
    () => (s.mirror ? hit(MIRROR.business(), 'neutral', [x.mirrorBasis()]) : null),
    () => { const st = x.strong; return st && hit(BUSINESS.split.gap(n(st.strong), n(st.weak)), 'neutral', [x.strengthBasis()]) },
    () => (s.strength.a.verdict === '身強' && s.strength.b.verdict === '身強' ? hit(BUSINESS.split.bothStrong(), 'watch', [x.strengthBasis()]) : null),
    () => (s.strength.a.verdict === '身弱' && s.strength.b.verdict === '身弱' ? hit(BUSINESS.split.bothWeak(), 'watch', [x.strengthBasis()]) : null),
    () => { const c = s.complements[0]; return c ? hit(BUSINESS.split.give(n(c.giver), n(c.receiver), c.element), 'good', [x.complementBasis(c)], true) : null },
  ], () => hit(BUSINESS.split.even(), 'neutral', [x.strengthBasis()]))

  const money = resolve('business.money', q[1], [
    () => (x.peerTg === '劫財' ? hit(BUSINESS.money.jieCai(), 'watch', [x.dmBasis()]) : null),
    () => { const c = x.control; return c && hit(BUSINESS.money.control(n(c.ctrl), n(c.ruled)), 'watch', [x.dmBasis()]) },
    () => (x.peerTg === '比肩' ? hit(BUSINESS.money.biJian(), 'neutral', [x.dmBasis()]) : null),
    () => { const g = x.generate; return g && hit(BUSINESS.money.generate(n(g.giver)), 'neutral', [x.dmBasis()]) },
    () => { const f = s.favor.ji[0]; return f ? hit(s.mirror ? MIRROR.businessJi(f.element) : BUSINESS.money.ji(n(f.giver), n(f.receiver), f.element), 'watch', [x.favorBasis(f)]) : null },
  ], () => hit(BUSINESS.money.biJian(), 'neutral', [x.dmBasis()]))

  const breakupCands: Cand[] = [
    () => {
      const m = x.palaceRel('career', ['clash'])
      if (m) return hit(BUSINESS.breakup.monthClash(), 'watch', [x.relBasis(m)])
      const y = x.palaceRel('family', ['clash'])
      return y && hit(BUSINESS.breakup.yearClash(), 'watch', [x.relBasis(y)])
    },
    () => { const r = x.punishAny('恃勢之刑'); return r && hit(BUSINESS.breakup.shiShi(), 'watch', [x.relBasis(r)]) },
    () => { const r = x.punishAny('無恩之刑'); return r && hit(BUSINESS.breakup.wuEn(), 'watch', [x.relBasis(r)]) },
    () => { const r = x.palaceRel('spouse', ['stemClash']); return r && hit(BUSINESS.breakup.stemClash(), 'watch', [x.relBasis(r)]) },
  ]
  const breakup = resolve('business.breakup', q[2], breakupCands, () => hit(BUSINESS.breakup.none(), 'neutral', []))
  const breakupHit = breakupCands.some((c) => c())

  // 合夥制度建議：依序最多 3 條
  const sys: { text: string; basis: LensBasis }[] = []
  if (x.peerTg) sys.push({ text: BUSINESS.system.peer, basis: x.dmBasis() })
  if (x.control) sys.push({ text: BUSINESS.system.control, basis: x.dmBasis() })
  if (x.peerTg === '劫財' || s.favor.ji.length) sys.push({ text: BUSINESS.system.money, basis: s.favor.ji[0] ? x.favorBasis(s.favor.ji[0]) : x.dmBasis() })
  const lackOf = (els: WuXing[]) => els.find((el) => s.sharedLack.includes(el))
  const metalEarth = lackOf(['金', '土'])
  if (metalEarth) sys.push({ text: BUSINESS_LACK_HELP[metalEarth], basis: x.elementBasis(metalEarth, '都偏弱') })
  for (const el of ['水', '木', '火'] as WuXing[]) if (s.sharedLack.includes(el)) sys.push({ text: BUSINESS_LACK_HELP[el], basis: x.elementBasis(el, '都偏弱') })
  if (breakupHit) sys.push({ text: BUSINESS.system.exit, basis: breakup.basis[0] ?? x.dmBasis() })
  const top = sys.slice(0, 3)
  const seen = new Set<string>()
  const system: LensBlock = top.length
    ? {
        key: 'business.system',
        question: q[3],
        answer: `建議依序做：${top.map((t, i) => `${'①②③'[i]}${t.text}`).join('；')}。`,
        tip: null,
        tone: 'neutral',
        basis: top.map((t) => t.basis).filter((b) => (seen.has(b.term) ? false : (seen.add(b.term), true))),
        fromDefault: false,
      }
    : { key: 'business.system', question: q[3], answer: `建議：${BUSINESS.system.fallback}。`, tip: null, tone: 'neutral', basis: [x.dmBasis()], fromDefault: true }
  return [split, money, breakup, system]
}

function kinBlocks(x: Ctx): LensBlock[] {
  const { s, n } = x
  const q = LENS_QUESTIONS.kin
  const ease = resolve('kin.ease', q[0], [
    () => (s.mirror ? hit(MIRROR.kin(), 'good', [x.mirrorBasis()]) : null),
    () => (s.tone === 'harmony' && (x.generate || x.peerTg) ? hit(KIN.ease.relaxed(), 'good', [x.toneBasis(), x.dmBasis()]) : null),
    () => { const c = x.control; return c && c.ctrlTg === '偏財' ? hit(KIN.ease.tense(n(c.ctrl), n(c.ruled)), 'watch', [x.dmBasis()]) : null },
    () => (s.tone === 'tension' ? hit(KIN.ease.tension(), 'watch', [x.toneBasis()]) : null),
  ], () => hit(KIN.ease.none(), 'neutral', [x.toneBasis()]))

  const boundary = resolve('kin.boundary', q[1], [
    () => { const c = x.control; return c && c.ctrlTg === '正財' ? hit(KIN.boundary.zhengCai(n(c.ctrl)), 'watch', [x.dmBasis()]) : null },
    () => { const g = x.generate; return g && hit(KIN.boundary.shiShang(n(g.giver)), 'watch', [x.dmBasis()]) },
    () => (x.peerTg ? hit(KIN.boundary.peer(), 'neutral', [x.dmBasis()]) : null),
    () => { const r = x.punishAny('無禮之刑'); return r && hit(KIN.boundary.wuLi(), 'watch', [x.relBasis(r)]) },
    () => { const r = x.palaceRel('family', ['clash', 'punish', 'harm']); return r && hit(KIN.boundary.family(), 'watch', [x.relBasis(r)]) },
  ], () => hit(KIN.boundary.none(), 'neutral', [x.dmBasis()]))

  const frequency = resolve('kin.frequency', q[2], [
    () => hit(KIN.frequency[s.tone](), s.tone === 'harmony' ? 'good' : s.tone === 'tension' ? 'watch' : 'neutral', [x.toneBasis()]),
    () => { const r = x.palaceRel('career', ['clash']); return r && hit(KIN.frequency.monthClash(), 'watch', [x.relBasis(r)], true) },
  ], () => hit(KIN.frequency.steady(), 'neutral', [x.toneBasis()]))

  const together = resolve('kin.together', q[3], [
    () => {
      if (s.mirror) return null
      const g = s.favor.golden[0]
      const f = g ? s.favor.good.find((y) => y.element === g.element && y.giver === g.giver)! : s.favor.good[0]
      return f ? hit(KIN.together.favor(n(f.giver), n(f.receiver), f.element, f.role as '用神' | '喜神', FAVOR_GUIDE[f.element]['人際能量'].favorable), 'good', [x.favorBasis(f)]) : null
    },
  ], () => sharedTogether(x))
  return [ease, boundary, frequency, together]
}

/** 預設：兩人共同偏旺（兩人占比中較小者最大）的五行 */
function sharedTogether(x: Ctx): Hit {
  const r = x.shares
  const el = [...WU_XING].sort((p, q) => Math.min(r.a[q], r.b[q]) - Math.min(r.a[p], r.b[p]) || elIdx(p) - elIdx(q))[0]
  return hit(KIN.together.shared(el, FAVOR_GUIDE[el]['人際能量'].favorable), 'neutral', [{ signal: 'element', term: `五行：兩人共同較多的是${el}`, plain: `「${ELEMENT_FLAVOR[el]}」是兩人共同的底色，最容易一起投入` }])
}

const lensCache = new WeakMap<PairResult, Partial<Record<LensId, LensResult>>>()

export function relationshipLens(r: PairResult, lens: LensId): LensResult {
  const c = lensCache.get(r) ?? {}
  if (c[lens]) return c[lens]!
  const s = pairSignals(r)
  const x = new Ctx(s, { a: r.a.chart.shares, b: r.b.chart.shares })
  const blocks = lens === 'partner' ? partnerBlocks(x) : lens === 'coworker' ? coworkerBlocks(x) : lens === 'business' ? businessBlocks(x) : kinBlocks(x)
  const notes = (['a', 'b'] as Side[]).filter((side) => !(side === 'a' ? r.a : r.b).chart.hasTime).map((side) => x.noteFor(side))
  const out: LensResult = { lens, blocks, notes }
  c[lens] = out
  lensCache.set(r, c)
  return out
}

/* ───────────── 預設視角 ───────────── */

/**
 * 有一方是本人：只看另一方的標籤；兩方都不是本人：看兩人標籤的聯集。
 * 依序：伴侶 → 同事 → 合夥／生意 → 家人／朋友；都沒有就用伴侶。
 */
export function defaultLens(a: Pick<Person, 'tags' | 'isSelf'>, b: Pick<Person, 'tags' | 'isSelf'>): LensId {
  const tags = a.isSelf && !b.isSelf ? b.tags : b.isSelf && !a.isSelf ? a.tags : [...a.tags, ...b.tags]
  const has = (...words: string[]) => tags.some((t) => words.some((w) => t.includes(w)))
  if (has('伴侶')) return 'partner'
  if (has('同事')) return 'coworker'
  if (has('合夥', '生意')) return 'business'
  if (has('家人', '朋友')) return 'kin'
  return 'partner'
}

/* ───────────── 五行共鳴分佈圖（§4.2.2） ───────────── */

export type ElementRowKind = 'golden' | 'complement' | 'favorOnly' | 'ji' | 'bothStrong' | 'bothWeak' | 'aMore' | 'bMore' | 'even'

export interface ElementRow {
  element: WuXing
  /** 取 chart.shares */
  a: number
  b: number
  kind: ElementRowKind
  /** 有方向的才填 */
  giver?: Side
  /** 接收方對此五行的角色 */
  role?: '用神' | '喜神' | '忌神'
}

/** 恆 5 列，木火土金水順序；判定順序見 §4.2.2（第一條命中） */
export function elementRows(r: PairResult): ElementRow[] {
  const s = pairSignals(r)
  return WU_XING.map((el): ElementRow => {
    const a = r.a.chart.shares[el]
    const b = r.b.chart.shares[el]
    const base = { element: el, a, b }
    // 同盤：五行旺弱一模一樣，沒有誰補誰，只看兩人一起偏旺或偏弱
    if (s.mirror) return { ...base, kind: a > STRONG_SHARE ? 'bothStrong' : s.sharedLack.includes(el) ? 'bothWeak' : 'even' }
    const g = s.favor.golden.find((x) => x.element === el)
    if (g) return { ...base, kind: 'golden', giver: g.giver, role: g.role }
    const c = s.complements.find((x) => x.element === el)
    if (c) return { ...base, kind: 'complement', giver: c.giver }
    const f = s.favor.good.find((x) => x.element === el)
    if (f) return { ...base, kind: 'favorOnly', giver: f.giver, role: f.role }
    const j = s.favor.ji.find((x) => x.element === el)
    if (j) return { ...base, kind: 'ji', giver: j.giver, role: '忌神' }
    if (a > STRONG_SHARE && b > STRONG_SHARE) return { ...base, kind: 'bothStrong' }
    if (s.sharedLack.includes(el)) return { ...base, kind: 'bothWeak' }
    if (a - b >= LENS_RULES.elementDiff - 1e-9) return { ...base, kind: 'aMore' }
    if (b - a >= LENS_RULES.elementDiff - 1e-9) return { ...base, kind: 'bMore' }
    return { ...base, kind: 'even' }
  })
}

const pct = (n: number) => `${Math.round(n * 100)}%`
const short4 = (name: string) => (Array.from(name).length > 4 ? Array.from(name).slice(0, 4).join('') : name)

export const ELEMENT_KIND_LABEL: Record<ElementRowKind, string> = {
  golden: '★黃金互補',
  complement: '補短板',
  favorOnly: '補到喜用',
  ji: '踩到忌神',
  bothStrong: '都偏旺（同質過載）',
  bothWeak: '都偏弱（共同盲區）',
  aMore: '較多',
  bMore: '較多',
  even: '差不多',
}

/** 有方向的狀態標籤帶上角色（每位接收方的用神、喜神、忌神各只有一個）或五行，同一方向出現兩列時標籤也不會一字不差 */
function directionalLabel(row: ElementRow): string {
  if (row.kind === 'favorOnly') return `補到${row.role}`
  if (row.kind === 'golden') return `${ELEMENT_KIND_LABEL.golden}（${row.role}）`
  if (row.kind === 'complement') return `補${row.element}的短板`
  return ELEMENT_KIND_LABEL[row.kind]
}

/** 轉成共用元件的長條列：有方向的一律寫人名「阿哲→小安 ★黃金互補」 */
export function toResonanceRows(rows: ElementRow[], nameA: string, nameB: string): ResonanceBarRow[] {
  const max = Math.max(...rows.flatMap((x) => [x.a, x.b]), 0.01)
  const nm = (side: Side, compact = false) => {
    const full = side === 'a' ? nameA : nameB
    return compact ? short4(full) : full
  }
  return rows.map((row) => {
    const status = row.giver
      ? `${nm(row.giver)}→${nm(other(row.giver))} ${directionalLabel(row)}`
      : row.kind === 'aMore'
        ? `${nameA}較多`
        : row.kind === 'bMore'
          ? `${nameB}較多`
          : ELEMENT_KIND_LABEL[row.kind]
    return {
      element: row.element,
      status,
      emphasis: row.kind === 'golden' ? 'strong' : row.kind === 'ji' ? 'warn' : 'normal',
      valueText: `${nameA} ${pct(row.a)}・${nameB} ${pct(row.b)}`,
      valueTextCompact: `${nm('a', true)} ${pct(row.a)}・${nm('b', true)} ${pct(row.b)}`,
      bars: [row.a / max, row.b / max],
    }
  })
}

export interface ResonanceParagraph {
  kind: 'golden' | 'complement' | 'bothStrong' | 'bothWeak'
  /** 「★黃金互補」「補短板」「同質過載」「共同盲區」 */
  label: string
  text: string
}

/** 圖表正下方的白話解讀：★黃金互補／補短板 → 同質過載 → 共同盲區，最多 3 段，沒命中的段不顯示 */
export function resonanceConclusion(rows: ElementRow[], nameA: string, nameB: string): { paragraphs: ResonanceParagraph[]; empty: string | null } {
  const nm = (side: Side) => (side === 'a' ? nameA : nameB)
  const out: ResonanceParagraph[] = []
  const golden = rows.filter((x) => x.kind === 'golden')
  const comp = rows.filter((x) => x.kind === 'complement')
  if (golden.length)
    out.push({
      kind: 'golden',
      label: '★黃金互補',
      text: golden.map((x) => RESONANCE_TEXT.golden(nm(x.giver!), nm(other(x.giver!)), x.element, x.role!, ELEMENT_FLAVOR[x.element])).join(''),
    })
  else if (comp.length)
    out.push({ kind: 'complement', label: '補短板', text: comp.map((x) => RESONANCE_TEXT.complement(nm(x.giver!), nm(other(x.giver!)), x.element, ELEMENT_FLAVOR[x.element])).join('') })
  const strong = rows.filter((x) => x.kind === 'bothStrong')
  if (strong.length) out.push({ kind: 'bothStrong', label: '同質過載', text: strong.map((x) => ELEMENT_OVERLOAD[x.element]).join('') })
  const weak = rows.filter((x) => x.kind === 'bothWeak')
  if (weak.length) out.push({ kind: 'bothWeak', label: '共同盲區', text: weak.map((x) => ELEMENT_BLINDSPOT[x.element]).join('') })
  return { paragraphs: out, empty: out.length ? null : RESONANCE_TEXT.none }
}
