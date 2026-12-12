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

/* ───────────── 雷達幾何 ───────────── */

export interface RadarGeometry {
  cx: number
  cy: number
  radius: number
}

/** 第 i 個頂點（木火土金水順時針，木在正上方），v 為 0–1 */
export function radarPoint(g: RadarGeometry, i: number, v: number): [number, number] {
  const a = (-90 + i * 72) * (Math.PI / 180)
  const r = g.radius * Math.max(0, Math.min(1, v))
  return [Number((g.cx + r * Math.cos(a)).toFixed(1)), Number((g.cy + r * Math.sin(a)).toFixed(1))]
}

export function radarPolygon(g: RadarGeometry, values: Record<WuXing, number>): string {
  return WU_XING.map((el, i) => radarPoint(g, i, values[el]).join(',')).join(' ')
}

export function radarRing(g: RadarGeometry, k: number): string {
  return WU_XING.map((_, i) => radarPoint(g, i, k).join(',')).join(' ')
}

/* ───────────── 盲測 → 共用元件 ───────────── */

/** 盲測：雷達用 energy 四級（level / 4），不給精確比例；長條 1 條＝兩人合計共鳴值 */
export function blindResonance(r: BlindResult, otherName: string): { series: [ResonanceSeries, ResonanceSeries]; rows: ResonanceBarRow[] } {
  const norm = (lv: BlindResult['energy']['self']) => Object.fromEntries(WU_XING.map((el) => [el, lv[el] / 4])) as Record<WuXing, number>
  return {
    series: [
      { label: '你', values: norm(r.energy.self), dashed: false },
      { label: otherName, values: norm(r.energy.other), dashed: true },
    ],
    rows: WU_XING.map((el) => {
      const x = r.resonance.find((y) => y.element === el)!
      return { element: el, status: x.status, emphasis: 'normal', valueText: String(x.value), bars: [x.value / 100] }
    }),
  }
}

/** 雙人合盤：chart.shares ÷ 兩人五行最大占比 */
export function pairSeries(nameA: string, a: Record<WuXing, number>, nameB: string, b: Record<WuXing, number>): [ResonanceSeries, ResonanceSeries] {
  const max = Math.max(...WU_XING.flatMap((el) => [a[el], b[el]]), 0.01)
  const norm = (s: Record<WuXing, number>) => Object.fromEntries(WU_XING.map((el) => [el, s[el] / max])) as Record<WuXing, number>
  return [
    { label: nameA, values: norm(a), dashed: false },
    { label: nameB, values: norm(b), dashed: true },
  ]
}

/** 無障礙文字：寫出兩人＋每個五行的狀態，不只靠圖形 */
export function resonanceAriaLabel(series: [ResonanceSeries, ResonanceSeries], rows: ResonanceBarRow[]): string {
  return `五行共鳴分佈圖：${series[0].label}與${series[1].label}。${rows.map((r) => `${r.element}：${r.status}，${r.valueText}`).join('；')}。`
}
