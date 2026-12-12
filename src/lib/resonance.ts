/**
 * 五行共鳴分佈圖的資料層（純函式、不碰 DOM）。
 * charts.tsx 的 ResonanceChart 只負責畫；盲測卡與雙人合盤都先轉成這裡的 series／rows。
 */
import type { BlindResult } from './blind'
import { WU_XING, type WuXing } from './rules'

export interface ResonanceSeries {
  /** 圖例文字：盲測＝「你」／對方暱稱；合盤＝兩人姓名 */
  label: string
  /** 已正規化 0–1 */
  values: Record<WuXing, number>
  /** A=false（實線）、B=true（虛線） */
  dashed: boolean
}

export interface ResonanceBarRow {
  element: WuXing
  /** 盲測：互補／共振／同缺／平衡；合盤：elementRows 的 kind 標籤 */
  status: string
  /** ★黃金互補＝strong、踩到忌神＝warn */
  emphasis: 'strong' | 'warn' | 'normal'
  /** 盲測：「72」；合盤：「小安 8%・阿哲 34%」 */
  valueText: string
  /** 手機用的短版（名字只留前 4 字）；省略時同 valueText */
  valueTextCompact?: string
  /** 0–1；盲測 1 條、合盤 2 條（A、B） */
  bars: number[]
}

/* ───────────── 數值防護 ───────────── */

/** 非有限數（undefined、NaN、Infinity、非數字）一律當 0 */
export const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** 夾在 0–1，非有限數當 0 */
export const unit = (v: unknown): number => Math.max(0, Math.min(1, finite(v)))

/* ───────────── 雷達幾何 ───────────── */

export interface RadarGeometry {
  cx: number
  cy: number
  radius: number
}

/** 第 i 個頂點（木火土金水順時針，木在正上方），v 為 0–1 */
export function radarPoint(g: RadarGeometry, i: number, v: number): [number, number] {
  const a = (-90 + i * 72) * (Math.PI / 180)
  const r = g.radius * unit(v)
  return [Number((g.cx + r * Math.cos(a)).toFixed(1)), Number((g.cy + r * Math.sin(a)).toFixed(1))]
}

export function radarPolygon(g: RadarGeometry, values: Partial<Record<WuXing, number>>): string {
  return WU_XING.map((el, i) => radarPoint(g, i, values?.[el] ?? 0).join(',')).join(' ')
}

export function radarRing(g: RadarGeometry, k: number): string {
  return WU_XING.map((_, i) => radarPoint(g, i, k).join(',')).join(' ')
}

/* ───────────── 盲測 → 共用元件 ───────────── */

/** 盲測：雷達用 energy 四級（level / 4），不給精確比例；長條 1 條＝兩人合計共鳴值 */
export function blindResonance(r: BlindResult, otherName: string): { series: [ResonanceSeries, ResonanceSeries]; rows: ResonanceBarRow[] } {
  const norm = (lv: BlindResult['energy']['self']) => Object.fromEntries(WU_XING.map((el) => [el, unit(finite(lv?.[el]) / 4)])) as Record<WuXing, number>
  return {
    series: [
      { label: '你', values: norm(r.energy.self), dashed: false },
      { label: otherName, values: norm(r.energy.other), dashed: true },
    ],
    rows: WU_XING.map((el) => {
      const x = r.resonance.find((y) => y.element === el)!
      const v = finite(x?.value)
      return { element: el, status: x?.status ?? '平衡', emphasis: 'normal', valueText: String(Math.round(v)), bars: [unit(v / 100)] }
    }),
  }
}

/** 雙人合盤：chart.shares ÷ 兩人五行最大占比；缺鍵、NaN、全 0 都不會產生 NaN */
export function pairSeries(nameA: string, a: Partial<Record<WuXing, number>>, nameB: string, b: Partial<Record<WuXing, number>>): [ResonanceSeries, ResonanceSeries] {
  const max = Math.max(...WU_XING.flatMap((el) => [finite(a?.[el]), finite(b?.[el])]), 0.0001)
  const norm = (s: Partial<Record<WuXing, number>>) => Object.fromEntries(WU_XING.map((el) => [el, unit(finite(s?.[el]) / max)])) as Record<WuXing, number>
  return [
    { label: nameA, values: norm(a), dashed: false },
    { label: nameB, values: norm(b), dashed: true },
  ]
}

/** 雷達 SVG 本身的無障礙文字（不寫數值：盲測不給精確比例，數值與狀態由長條與外層說明提供） */
export function radarAriaLabel(series: [ResonanceSeries, ResonanceSeries]): string {
  return `五行雷達圖：${series[0].label}（實線）與${series[1].label}（虛線）的木火土金水分布`
}

/** 無障礙文字：寫出兩人＋每個五行的狀態，不只靠圖形 */
export function resonanceAriaLabel(series: [ResonanceSeries, ResonanceSeries], rows: ResonanceBarRow[]): string {
  return `五行共鳴分佈圖：${series[0].label}與${series[1].label}。${rows.map((r) => `${r.element}：${r.status}，${r.valueText}`).join('；')}。`
}
