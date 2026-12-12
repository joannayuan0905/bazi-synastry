import { Solar } from 'lunar-typescript'
import { ELEMENT_WEIGHTS, STRONG_SHARE, TEN_GOD_GROUP, WEAK_SHARE, WU_XING, type WuXing } from './rules'
import { taiwanCorrection, type TaiwanCorrection } from './taiwanTime'

/**
 * 引擎版本：排盤或計分規則有任何會改變結果的修改就 +1。
 * 已存報告、盲測結果（以及 Phase 2 的 token）都帶著它，版本不同就重算。
 *   1：初版（未標版本）
 *   2：交節改用 UTC+8 鐘錶瞬間、台灣歷史時區、五合只寫「甲己合」不論成化、刑沖合害去重、大運以精確交運日切換
 */
export const ENGINE_VERSION = 2

/* ───────────── 基本干支表 ───────────── */

export const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const
export const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const

export const GAN_WUXING: Record<string, WuXing> = {
  甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水',
}
export const ZHI_WUXING: Record<string, WuXing> = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
}

/** 六十甲子納音（每兩柱一組，繁體） */
const NAYIN = [
  '海中金', '爐中火', '大林木', '路旁土', '劍鋒金', '山頭火', '澗下水', '城頭土', '白蠟金', '楊柳木',
  '泉中水', '屋上土', '霹靂火', '松柏木', '長流水', '沙中金', '山下火', '平地木', '壁上土', '金箔金',
  '覆燈火', '天河水', '大驛土', '釵釧金', '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水',
]

/** 干支 → 六十甲子序（甲子 = 0） */
export function ganZhiIndex(gan: string, zhi: string): number {
  const g = GAN.indexOf(gan as (typeof GAN)[number])
  const z = ZHI.indexOf(zhi as (typeof ZHI)[number])
  if (g < 0 || z < 0 || g % 2 !== z % 2) throw new Error(`無效干支：${gan}${zhi}`)
  return (((6 * g - 5 * z) % 60) + 60) % 60
}

export function naYin(gan: string, zhi: string): string {
  return NAYIN[Math.floor(ganZhiIndex(gan, zhi) / 2)]
}

const GENERATES: Record<WuXing, WuXing> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' }
const CONTROLS: Record<WuXing, WuXing> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' }

export function generates(a: WuXing): WuXing {
  return GENERATES[a]
}
export function controls(a: WuXing): WuXing {
  return CONTROLS[a]
}

const isYang = (gan: string) => GAN.indexOf(gan as (typeof GAN)[number]) % 2 === 0

/** 以 dayGan 為日主，看 other 天干屬於哪一種十神 */
export function tenGod(dayGan: string, other: string): string {
  const me = GAN_WUXING[dayGan]
  const it = GAN_WUXING[other]
  const same = isYang(dayGan) === isYang(other)
  if (me === it) return same ? '比肩' : '劫財'
  if (GENERATES[me] === it) return same ? '食神' : '傷官'
  if (CONTROLS[me] === it) return same ? '偏財' : '正財'
  if (CONTROLS[it] === me) return same ? '七殺' : '正官'
  return same ? '偏印' : '正印'
}

const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']
export function shichenName(hour: number): string {
  return `${SHICHEN[Math.floor(((hour + 1) % 24) / 2)]}時`
}

/* ───────────── 地點與真太陽時 ───────────── */

export interface CityPreset {
  id: string
  name: string
  longitude: number
  /** 該地標準時區（小時） */
  tzOffset: number
  /** 台灣：自動套用日治 UTC+9 與夏令時間修正 */
  taiwan?: boolean
}

export const CITY_PRESETS: CityPreset[] = [
  { id: 'taipei', name: '台北', longitude: 121.56, tzOffset: 8, taiwan: true },
  { id: 'taichung', name: '台中', longitude: 120.67, tzOffset: 8, taiwan: true },
  { id: 'kaohsiung', name: '高雄', longitude: 120.3, tzOffset: 8, taiwan: true },
  { id: 'hongkong', name: '香港', longitude: 114.17, tzOffset: 8 },
  { id: 'tokyo', name: '東京', longitude: 139.69, tzOffset: 9 },
  { id: 'custom', name: '自訂經度', longitude: 120, tzOffset: 8 },
]

function dayOfYear(y: number, m: number, d: number): number {
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1
}

/**
 * 均時差（Equation of Time），單位：分鐘。採 NOAA 的傅立葉近似式，誤差約 ±0.5 分鐘。
 * 正值代表真太陽比平太陽快（真太陽時 = 平太陽時 + EoT）。
 */
export function equationOfTime(y: number, m: number, d: number, hour = 12): number {
  const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  const gamma = ((2 * Math.PI) / (isLeap ? 366 : 365)) * (dayOfYear(y, m, d) - 1 + (hour - 12) / 24)
  return (
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma))
  )
}

/** 經度修正（分鐘）：每差 1 度 = 4 分鐘；以時區標準經線（UTC+8 → 120°E、UTC+9 → 135°E）為基準 */
export function longitudeCorrection(longitude: number, tzOffset: number): number {
  return (longitude - tzOffset * 15) * 4
}

export interface LocalDateTime {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

export interface TrueSolarResult {
  clock: LocalDateTime
  solar: LocalDateTime
  longitudeMinutes: number
  eotMinutes: number
  totalMinutes: number
}

const toMs = (t: LocalDateTime) => Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second)

function fromMs(ms: number): LocalDateTime {
  const t = new Date(ms)
  return {
    year: t.getUTCFullYear(),
    month: t.getUTCMonth() + 1,
    day: t.getUTCDate(),
    hour: t.getUTCHours(),
    minute: t.getUTCMinutes(),
    second: t.getUTCSeconds(),
  }
}

export const addMinutes = (t: LocalDateTime, minutes: number) => fromMs(toMs(t) + Math.round(minutes * 60) * 1000)

export function toTrueSolarTime(clock: LocalDateTime, longitude: number, tzOffset: number): TrueSolarResult {
  const lonMin = longitudeCorrection(longitude, tzOffset)
  const eot = equationOfTime(clock.year, clock.month, clock.day, clock.hour + clock.minute / 60)
  const total = lonMin + eot
  return {
    clock,
    solar: addMinutes(clock, total),
    longitudeMinutes: lonMin,
    eotMinutes: eot,
    totalMinutes: total,
  }
}

/* ───────────── 排盤 ───────────── */

export type Gender = 'male' | 'female'
/** late23 = 23:00 換日（晚子時算隔天日柱）；midnight00 = 00:00 換日（23 點仍算當天日柱） */
export type ZiMode = 'late23' | 'midnight00'

export interface BirthInput {
  /** YYYY-MM-DD，陽曆 */
  date: string
  /** HH:mm；timeUnknown 時忽略 */
  time: string
  timeUnknown: boolean
  gender: Gender
  longitude: number
  tzOffset: number
  useTrueSolar: boolean
  ziMode: ZiMode
  /** 出生地在台灣：依日期自動修正日治 UTC+9 與夏令時間 */
  taiwan?: boolean
}

/**
 * lunar-typescript 的 EightChar.setSect：
 *  sect = 1 → 23:00 起即算隔天日柱（日柱用 getDayGanExact）
 *  sect = 2 → 23:00–23:59 日柱仍為當天（getDayGanExact2），時柱用隔天的子時
 */
export function ziModeToSect(mode: ZiMode): 1 | 2 {
  return mode === 'late23' ? 1 : 2
}

export type PillarKey = 'year' | 'month' | 'day' | 'time'
export const PILLAR_LABEL: Record<PillarKey, string> = { year: '年柱', month: '月柱', day: '日柱', time: '時柱' }

export interface Pillar {
  key: PillarKey
  gan: string
  zhi: string
  ganWuXing: WuXing
  zhiWuXing: WuXing
  /** 天干十神（日柱為「日主」） */
  ganTenGod: string
  hiddenGan: string[]
  hiddenTenGod: string[]
  naYin: string
}

export interface DaYunItem {
  index: number
  ganZhi: string
  /** 精確交運時刻（UTC+8）YYYY-MM-DD HH:mm：起運時刻每十年同月同日同時 */
  start: string
  startYear: number
  endYear: number
  startAge: number
  endAge: number
}

export interface LiuNianItem {
  year: number
  age: number
  ganZhi: string
}

export interface YunInfo {
  forward: boolean
  startYear: number
  startMonth: number
  startDay: number
  startSolar: string
  /** 時辰不明時以正午估算，起運時間誤差可達數月 */
  approximate: boolean
  daYun: DaYunItem[]
  /** 依精確交運時刻判斷的目前大運 */
  current?: DaYunItem
  /** 目前流年（以立春為界的干支年，用西元年標示） */
  currentYear: number
  liuNian: LiuNianItem[]
}

/** 晚子時（23 點）出生：兩派日柱並列 */
export interface ZiDual {
  late23: string
  midnight00: string
  active: ZiMode
}

export interface Chart {
  engineVersion: number
  input: BirthInput
  /** 日柱、時柱用的時間（真太陽時或當地標準時） */
  used: LocalDateTime
  /** 年柱、月柱交節用的 UTC+8 鐘錶時間 */
  utc8: LocalDateTime
  /** 台灣日治／夏令時間修正 */
  tzCorrection?: TaiwanCorrection
  trueSolar?: TrueSolarResult
  ziDual?: ZiDual
  pillars: Pillar[]
  hasTime: boolean
  dayMaster: string
  dayMasterWuXing: WuXing
  elements: Record<WuXing, number>
  shares: Record<WuXing, number>
  weak: WuXing[]
  strong: WuXing[]
  yun: YunInfo
  warnings: string[]
}

function parseDate(date: string): [number, number, number] {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(date.trim())
  if (!m) throw new Error(`日期格式錯誤：${date}`)
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

function parseTime(time: string): [number, number] {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  if (!m) throw new Error(`時間格式錯誤：${time}`)
  return [Number(m[1]), Number(m[2])]
}

export function emptyElements(): Record<WuXing, number> {
  return { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 }
}

/** 依 rules.ts 權重計算五行分數 */
export function elementScores(pillars: Pillar[]): Record<WuXing, number> {
  const w = ELEMENT_WEIGHTS
  const out = emptyElements()
  for (const p of pillars) {
    const mult = p.key === 'month' ? w.monthBranchMultiplier : 1
    out[p.ganWuXing] += w.stem
    p.hiddenGan.forEach((g, i) => {
      const weight = i === 0 ? w.branchMain : i === 1 ? w.hiddenMiddle : w.hiddenResidual
      out[GAN_WUXING[g]] += weight * mult
    })
  }
  return out
}

export function toShares(el: Record<WuXing, number>): Record<WuXing, number> {
  const total = WU_XING.reduce((s, k) => s + el[k], 0) || 1
  const out = emptyElements()
  for (const k of WU_XING) out[k] = el[k] / total
  return out
}

function fmtSolar(s: { getYear(): number; getMonth(): number; getDay(): number }) {
  return `${s.getYear()}-${String(s.getMonth()).padStart(2, '0')}-${String(s.getDay()).padStart(2, '0')}`
}

const fmtTime = (t: LocalDateTime) => `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`

function eightChar(t: LocalDateTime, sect: 1 | 2) {
  const ec = Solar.fromYmdHms(t.year, t.month, t.day, t.hour, t.minute, t.second).getLunar().getEightChar()
  ec.setSect(sect)
  return ec
}

/** UTC+8 鐘錶時刻 → 絕對時間（毫秒） */
const utc8Ms = (y: number, m: number, d: number, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi) - 8 * 3600000

/** 目前流年：以 UTC+8 當下時刻比對當年立春 */
export function currentLiuNianYear(now: Date): number {
  const t = fromMs(now.getTime() + 8 * 3600000)
  const liChun = Solar.fromYmd(t.year, 6, 1).getLunar().getJieQiTable()['立春']
  const cur = Solar.fromYmdHms(t.year, t.month, t.day, t.hour, t.minute, t.second)
  return cur.isBefore(liChun) ? t.year - 1 : t.year
}

export function computeChart(input: BirthInput, now: Date = new Date()): Chart {
  const [y, mo, d] = parseDate(input.date)
  const hasTime = !input.timeUnknown && input.time.trim() !== ''
  const warnings: string[] = []
  let used: LocalDateTime
  let utc8: LocalDateTime
  let trueSolar: TrueSolarResult | undefined
  let tzCorrection: TaiwanCorrection | undefined

  if (hasTime) {
    const [h, mi] = parseTime(input.time)
    const clock = { year: y, month: mo, day: d, hour: h, minute: mi, second: 0 }
    tzCorrection = (input.taiwan && taiwanCorrection(y, mo, d, h, mi)) || undefined
    // 當地標準時（扣掉台灣日治／夏令的撥快）
    const std = tzCorrection ? addMinutes(clock, -60 * tzCorrection.hours) : clock
    // 交節一律換成 UTC+8 鐘錶時刻比對；真太陽時只影響日柱、時柱
    utc8 = addMinutes(std, (8 - input.tzOffset) * 60)
    if (input.useTrueSolar) {
      trueSolar = toTrueSolarTime(std, input.longitude, input.tzOffset)
      used = trueSolar.solar
      if ((std.hour === 23) !== (used.hour === 23))
        warnings.push(
          `真太陽時把出生時間從 ${fmtTime(std)} 調到 ${fmtTime(used)}，跨過子時交界（23:00）${used.hour === 23 ? '，請核對兩派日柱' : '，已不在晚子時'}。`,
        )
    } else {
      used = std
    }
  } else {
    // 時辰不明：以當日正午取年月日三柱，不產生時柱
    used = { year: y, month: mo, day: d, hour: 12, minute: 0, second: 0 }
    utc8 = used
  }

  const sect = ziModeToSect(input.ziMode)
  const jq = eightChar(utc8, sect)
  const ec = eightChar(used, sect)

  const dayGan = ec.getDayGan()
  const raw: { key: PillarKey; gan: string; zhi: string; hidden: string[] }[] = [
    { key: 'year', gan: jq.getYearGan(), zhi: jq.getYearZhi(), hidden: jq.getYearHideGan() },
    { key: 'month', gan: jq.getMonthGan(), zhi: jq.getMonthZhi(), hidden: jq.getMonthHideGan() },
    { key: 'day', gan: dayGan, zhi: ec.getDayZhi(), hidden: ec.getDayHideGan() },
  ]
  if (hasTime) raw.push({ key: 'time', gan: ec.getTimeGan(), zhi: ec.getTimeZhi(), hidden: ec.getTimeHideGan() })

  const pillars: Pillar[] = raw.map((r) => ({
    key: r.key,
    gan: r.gan,
    zhi: r.zhi,
    ganWuXing: GAN_WUXING[r.gan],
    zhiWuXing: ZHI_WUXING[r.zhi],
    ganTenGod: r.key === 'day' ? '日主' : tenGod(dayGan, r.gan),
    hiddenGan: [...r.hidden],
    hiddenTenGod: r.hidden.map((g) => tenGod(dayGan, g)),
    naYin: naYin(r.gan, r.zhi),
  }))

  const ziDual: ZiDual | undefined =
    hasTime && used.hour === 23
      ? { late23: eightChar(used, 1).getDay(), midnight00: eightChar(used, 2).getDay(), active: input.ziMode }
      : undefined

  if (!hasTime) {
    // 若當天有節氣交接，月柱（立春則含年柱）可能因時辰不同而改變
    const early = Solar.fromYmdHms(y, mo, d, 0, 0, 0).getLunar().getEightChar()
    const late = Solar.fromYmdHms(y, mo, d, 23, 59, 0).getLunar().getEightChar()
    if (early.getMonth() !== late.getMonth()) {
      warnings.push('出生當天正逢節氣交接，時辰不明時月柱（或年柱）可能不同，目前以正午判定。')
    }
    warnings.push('時辰不明：僅排年、月、日三柱；大運起運時間以正午估算，可能有數月誤差。')
  }

  const elements = elementScores(pillars)
  const shares = toShares(elements)
  const weak = WU_XING.filter((k) => shares[k] < WEAK_SHARE)
  const strong = WU_XING.filter((k) => shares[k] > STRONG_SHARE)

  // 大運：lunar-typescript getYun(性別 1 男 0 女, sect 2 = 精確到分鐘的起運演算法)，以 UTC+8 出生時刻計算
  const yunObj = jq.getYun(input.gender === 'male' ? 1 : 0, 2)
  const startSolar = yunObj.getStartSolar()
  const daYunAll = yunObj.getDaYun(10)
  const daYun: DaYunItem[] = daYunAll
    .filter((dy) => dy.getIndex() > 0)
    .map((dy) => {
      const s = startSolar.nextYear((dy.getIndex() - 1) * 10)
      return {
        index: dy.getIndex(),
        ganZhi: dy.getGanZhi(),
        start: s.toYmdHms().slice(0, 16),
        startYear: dy.getStartYear(),
        endYear: dy.getEndYear(),
        startAge: dy.getStartAge(),
        endAge: dy.getEndAge(),
      }
    })
  // 交運以精確交運時刻為切點（不是國曆元旦）
  const startMs = (dy: DaYunItem) => {
    const [dt, tm] = dy.start.split(' ')
    const [sy, sm, sd] = dt.split('-').map(Number)
    const [sh, smi] = tm.split(':').map(Number)
    return utc8Ms(sy, sm, sd, sh, smi)
  }
  const nowMs = now.getTime()
  const idx = daYun.findLastIndex((dy) => startMs(dy) <= nowMs)
  const current = idx >= 0 && (idx < daYun.length - 1 || nowMs < startMs(daYun[idx]) + 10 * 365.2425 * 86400000) ? daYun[idx] : undefined
  let liuNian: LiuNianItem[] = []
  const src = current ? daYunAll.find((dy) => dy.getIndex() === current.index) : daYunAll[0]
  if (src) {
    liuNian = src.getLiuNian(10).map((ln) => ({ year: ln.getYear(), age: ln.getAge(), ganZhi: ln.getGanZhi() }))
  }

  return {
    engineVersion: ENGINE_VERSION,
    input,
    used,
    utc8,
    tzCorrection,
    trueSolar,
    ziDual,
    pillars,
    hasTime,
    dayMaster: dayGan,
    dayMasterWuXing: GAN_WUXING[dayGan],
    elements,
    shares,
    weak,
    strong,
    yun: {
      forward: yunObj.isForward(),
      startYear: yunObj.getStartYear(),
      startMonth: yunObj.getStartMonth(),
      startDay: yunObj.getStartDay(),
      startSolar: fmtSolar(startSolar),
      approximate: !hasTime,
      daYun,
      current,
      currentYear: currentLiuNianYear(now),
      liuNian,
    },
    warnings,
  }
}

export function pillarString(c: Chart): string {
  return c.pillars.map((p) => p.gan + p.zhi).join(' ') + (c.hasTime ? '' : ' （時柱不明）')
}

export function fmtLocal(t: LocalDateTime): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${t.year}-${p(t.month)}-${p(t.day)} ${p(t.hour)}:${p(t.minute)}`
}

/** 十神五大類加權計數（年月時干 + 全部藏干，權重同五行） */
export function tenGodGroupCounts(c: Chart): Record<string, number> {
  const out: Record<string, number> = { 比劫: 0, 食傷: 0, 財: 0, 官殺: 0, 印: 0 }
  const groupOf = (tg: string) => TEN_GOD_GROUP[tg]
  for (const p of c.pillars) {
    if (p.key !== 'day') out[groupOf(p.ganTenGod)] += ELEMENT_WEIGHTS.stem
    p.hiddenTenGod.forEach((tg, i) => {
      out[groupOf(tg)] += i === 0 ? ELEMENT_WEIGHTS.branchMain : i === 1 ? ELEMENT_WEIGHTS.hiddenMiddle : ELEMENT_WEIGHTS.hiddenResidual
    })
  }
  return out
}
