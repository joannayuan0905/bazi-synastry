import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { elementTrait, type ElementLevel } from '@/lib/elementTraitCopy'
import { radarAriaLabel, radarPoint, radarPolygon, radarRing, type ResonanceBarRow, type ResonanceSeries } from '@/lib/resonance'
import { STRONG_SHARE, WEAK_SHARE, WU_XING, type WuXing } from '@/lib/rules'

/** 五行墨色：唯一來源是 index.css 的 --wx-* 變數（淺色／深色各一組），這裡只引用變數 */
export const WX_COLOR: Record<WuXing, string> = {
  木: 'var(--wx-wood)',
  火: 'var(--wx-fire)',
  土: 'var(--wx-earth)',
  金: 'var(--wx-metal)',
  水: 'var(--wx-water)',
}

/** 五行填色（長條、雷達點、圓點、色線）：金用亮金黃 --wx-metal-fill，其餘與字色相同 */
export const WX_FILL: Record<WuXing, string> = { ...WX_COLOR, 金: 'var(--wx-metal-fill)' }

/** 五行區的狀態標籤（偏旺／偏弱／均衡、共鳴狀態）：一律中性灰階，只用字重區分；彩色留給木火土金水本身 */
export const STATUS_TAG_CLASS = 'inline-block rounded-sm border border-border bg-muted px-1.5 text-xs leading-5'
const LEVEL_WEIGHT: Record<ElementLevel, string> = {
  high: 'font-semibold text-foreground',
  low: 'font-medium text-foreground',
  balanced: 'font-normal text-muted-foreground',
}

const pct = (n: number) => `${Math.round(n * 100)}%`

export function WxChip({ el, className }: { el: WuXing; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span className="inline-block size-1.5 shrink-0 rounded-full" style={{ background: WX_FILL[el] }} />
      {el}
    </span>
  )
}

/** 五行圓點＋五行字（唯一彩色），喜用神速查與合盤速查共用 */
export function WxMark({ el, className }: { el: WuXing; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-semibold', className)}>
      <span aria-hidden className="inline-block size-1.5 shrink-0 rounded-full" style={{ background: WX_FILL[el] }} />
      <span style={{ color: WX_COLOR[el] }}>{el}</span>
    </span>
  )
}

/** 單人五行長條：每條標字、百分比與偏旺／偏弱／均衡，整列可點開白話性格說明（預設收合） */
export function ElementBars({ shares, scores }: { shares: Record<WuXing, number>; scores: Record<WuXing, number> }) {
  const max = Math.max(...WU_XING.map((k) => shares[k] || 0), 0.4)
  return (
    <div className="space-y-1" role="list" aria-label="五行分布">
      {WU_XING.map((el) => (
        <ElementBarRow key={el} el={el} share={shares[el]} score={scores[el]} max={max} />
      ))}
      <p className="pt-1 text-xs text-muted-foreground">虛線為偏弱門檻 {pct(WEAK_SHARE)}；超過 {pct(STRONG_SHARE)} 視為偏旺。點任一列可看白話性格說明。</p>
    </div>
  )
}

function ElementBarRow({ el, share, score, max }: { el: WuXing; share: number; score: number; max: number }) {
  const [open, setOpen] = useState(false)
  const s = Number.isFinite(share) ? share : 0
  const t = elementTrait(el, share)
  const panelId = `element-trait-${el}-${useId()}`
  return (
    <div role="listitem" data-testid={`element-row-${el}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        title={`${el}：${(score ?? 0).toFixed(1)} 分（${pct(s)}）`}
        className="grid min-h-11 w-full cursor-pointer grid-cols-[1.5rem_minmax(0,1fr)_6.5rem] items-center gap-3 rounded-sm px-1 text-left transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="text-sm font-semibold" style={{ color: WX_COLOR[el] }}>{el}</span>
        <div className="relative h-1.5 rounded-full bg-track">
          <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(s / max) * 100}%`, background: WX_FILL[el] }} />
          <div className="absolute inset-y-[-3px] border-l border-dashed border-foreground/25" style={{ left: `${(WEAK_SHARE / max) * 100}%` }} />
        </div>
        <span className="flex items-center justify-end gap-1.5 tabular text-sm font-semibold text-foreground">
          {pct(s)}
          <span data-testid="element-level" data-level={t.level} className={cn(STATUS_TAG_CLASS, LEVEL_WEIGHT[t.level])}>{t.label}</span>
          <ChevronDown aria-hidden className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      {open && (
        <p id={panelId} data-testid="element-trait" className="mt-1 mb-2 ml-[2.25rem] border-l-2 pl-3 text-sm leading-relaxed text-foreground" style={{ borderColor: WX_FILL[el] }}>
          {t.text}
          {t.note && <span className="block text-xs text-muted-foreground">{t.note}</span>}
        </p>
      )}
    </div>
  )
}

/* ───────────── 五行共鳴分佈圖：雙人合盤與盲測共鳴卡共用（唯一一套雙人雷達） ───────────── */

export type { ResonanceBarRow, ResonanceSeries } from '@/lib/resonance'

const RADAR_GEOMETRY = { cx: 80, cy: 85, radius: 58 }
const RADAR_LABEL_POS: [number, number][] = [
  [80, 18],
  [148, 66],
  [124, 151],
  [36, 151],
  [12, 66],
]

function ResonanceRadar({ series, className, size }: { series: [ResonanceSeries, ResonanceSeries]; className?: string; size?: number }) {
  const g = RADAR_GEOMETRY
  const [a, b] = series
  return (
    <svg
      viewBox="0 0 160 166"
      fill="none"
      role="img"
      aria-label={radarAriaLabel(series)}
      data-testid="resonance-radar"
      className={className}
      {...(size ? { width: size, height: Math.round((size * 166) / 160) } : {})}
    >
      <g stroke="var(--border)" strokeWidth="0.75">
        {[1, 0.66, 0.33].map((k) => (
          <polygon key={k} points={radarRing(g, k)} />
        ))}
        {WU_XING.map((_, i) => {
          const [x, y] = radarPoint(g, i, 1)
          return <line key={i} x1={g.cx} y1={g.cy} x2={x} y2={y} />
        })}
      </g>
      {[b, a].map((s) => (
        <polygon
          key={s.label + String(s.dashed)}
          data-series={s.dashed ? 'b' : 'a'}
          points={radarPolygon(g, s.values)}
          stroke={s.dashed ? 'var(--muted-foreground)' : 'var(--foreground)'}
          strokeWidth={s.dashed ? 1.25 : 1.5}
          strokeDasharray={s.dashed ? '3 2' : undefined}
          strokeLinejoin="round"
        />
      ))}
      <g fill="var(--foreground)">
        {WU_XING.map((el, i) => {
          const [x, y] = radarPoint(g, i, a.values[el] ?? 0)
          return <circle key={el} cx={x} cy={y} r="2" />
        })}
      </g>
      <g className="glyph" fontSize="14" textAnchor="middle">
        {WU_XING.map((el, i) => (
          <text key={el} x={RADAR_LABEL_POS[i][0]} y={RADAR_LABEL_POS[i][1]} fill={WX_COLOR[el]} data-wx={el}>
            {el}
          </text>
        ))}
      </g>
    </svg>
  )
}

/** 圖例：A 實線、B 虛線，寫出兩人名字 */
export function ResonanceLegend({ series, className }: { series: [ResonanceSeries, ResonanceSeries]; className?: string }) {
  return (
    <div className={cn('flex min-w-0 gap-3 text-[11px] text-muted-foreground', className)} data-testid="resonance-legend">
      {series.map((s) => (
        <span key={s.label + String(s.dashed)} className="flex max-w-[8rem] min-w-0 items-center gap-[5px]">
          <svg width="16" height="6" aria-hidden className="shrink-0">
            <line x1="0" y1="3" x2="16" y2="3" stroke={s.dashed ? 'var(--muted-foreground)' : 'var(--foreground)'} strokeWidth="1.5" strokeDasharray={s.dashed ? '3 2' : undefined} />
          </svg>
          <span className="truncate" title={s.label}>{s.label}</span>
        </span>
      ))}
    </div>
  )
}

const EMPHASIS_CLASS: Record<ResonanceBarRow['emphasis'], string> = {
  strong: 'font-semibold text-foreground',
  warn: 'font-medium text-foreground',
  normal: 'font-normal text-muted-foreground',
}

function ResonanceBars({ rows, layout }: { rows: ResonanceBarRow[]; layout: 'side' | 'responsive' }) {
  if (layout === 'side')
    return (
      <ul className="flex flex-col gap-[13px]">
        {rows.map((x) => (
          <li key={x.element} data-testid="resonance-row" data-wx={x.element}>
            <div className="flex items-baseline justify-between text-xs">
              <span>
                <span className="glyph mr-1.5 text-sm" style={{ color: WX_COLOR[x.element] }}>{x.element}</span>
                <span className={cn(STATUS_TAG_CLASS, 'font-medium text-foreground')}>{x.status}</span>
              </span>
              <span className="text-[11px] text-muted-foreground tabular">{x.valueText}</span>
            </div>
            <div className="mt-[5px] h-1.5 overflow-hidden rounded-[3px] bg-track">
              <div className="h-full rounded-[3px]" style={{ width: `${Math.round((x.bars[0] ?? 0) * 100)}%`, background: WX_FILL[x.element] }} />
            </div>
          </li>
        ))}
      </ul>
    )
  return (
    <ul className="flex min-w-0 flex-col gap-3.5">
      {rows.map((x) => (
        <li key={x.element} data-testid="resonance-row" data-wx={x.element} className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
            <span className="min-w-0">
              <span className="glyph mr-1.5 text-sm" style={{ color: WX_COLOR[x.element] }}>{x.element}</span>
              <span className={cn(STATUS_TAG_CLASS, EMPHASIS_CLASS[x.emphasis])} data-emphasis={x.emphasis}>{x.status}</span>
            </span>
            <span className="text-[11px] text-muted-foreground tabular max-sm:hidden" title={x.valueText}>{x.valueText}</span>
          </div>
          <div className="mt-[5px] space-y-[3px]">
            {x.bars.map((v, i) => (
              <div key={i} className="h-1.5 overflow-hidden rounded-[3px] bg-track">
                <div
                  className="h-full rounded-[3px]"
                  data-bar={i === 0 ? 'a' : 'b'}
                  style={
                    i === 0
                      ? { width: `${Math.round(v * 100)}%`, background: WX_FILL[x.element] }
                      : { width: `${Math.round(v * 100)}%`, border: `1.5px dashed ${WX_FILL[x.element]}`, background: 'transparent' }
                  }
                />
              </div>
            ))}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground tabular sm:hidden" title={x.valueText}>{x.valueTextCompact ?? x.valueText}</div>
        </li>
      ))}
    </ul>
  )
}

/**
 * 五行共鳴分佈圖：左雙人疊圖五角雷達（A 實線、B 虛線），右木火土金水長條。
 * side＝一律左右並排（盲測卡，390 寬也並排）；responsive＝桌機並排、手機上雷達下長條（合盤）。
 */
export function ResonanceChart({
  series,
  rows,
  layout,
  ariaLabel,
}: {
  series: [ResonanceSeries, ResonanceSeries]
  rows: ResonanceBarRow[]
  layout: 'side' | 'responsive'
  ariaLabel: string
}) {
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      data-testid="resonance-chart"
      data-layout={layout}
      className={cn(
        'grid items-center',
        layout === 'side' ? 'grid-cols-[150px_1fr] gap-3.5' : 'grid-cols-1 gap-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:gap-8',
      )}
    >
      {layout === 'side' ? (
        <ResonanceRadar series={series} size={150} />
      ) : (
        <ResonanceRadar series={series} className="mx-auto w-full max-w-[240px] sm:max-w-[260px]" />
      )}
      <ResonanceBars rows={rows} layout={layout} />
    </div>
  )
}

/** 五行雷達（SVG）。可疊加多人淡線，主要多邊形為群組平均 */
export function ElementRadar({
  shares,
  members = [],
  missing = [],
  size = 300,
}: {
  shares: Record<WuXing, number>
  members?: { name: string; shares: Record<WuXing, number> }[]
  missing?: WuXing[]
  size?: number
}) {
  const pad = 46
  const c = size / 2
  const r = c - pad
  const maxV = Math.max(0.4, ...WU_XING.map((k) => shares[k]), ...members.flatMap((m) => WU_XING.map((k) => m.shares[k])))
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / 5
  const pt = (i: number, v: number) => [c + Math.cos(ang(i)) * r * (v / maxV), c + Math.sin(ang(i)) * r * (v / maxV)] as const
  const poly = (s: Record<WuXing, number>) => WU_XING.map((k, i) => pt(i, s[k]).join(',')).join(' ')
  const rings = [0.25, 0.5, 0.75, 1]
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto w-full max-w-[340px]" role="img" aria-label="群組五行雷達圖">
      {rings.map((f) => (
        <polygon key={f} points={WU_XING.map((_, i) => pt(i, maxV * f).join(',')).join(' ')} fill="none" stroke="currentColor" className="text-border" strokeWidth={1} />
      ))}
      {WU_XING.map((_, i) => {
        const [x, y] = pt(i, maxV)
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="currentColor" className="text-border" strokeWidth={1} />
      })}
      {/* 偏弱門檻 */}
      <polygon points={WU_XING.map((_, i) => pt(i, WEAK_SHARE).join(',')).join(' ')} fill="none" stroke="var(--muted-foreground)" strokeDasharray="3 3" strokeWidth={1} opacity={0.6} />
      {members.map((m) => (
        <polygon key={m.name} points={poly(m.shares)} fill="none" stroke="currentColor" className="text-muted-foreground" strokeWidth={1} opacity={0.45}>
          <title>{m.name}</title>
        </polygon>
      ))}
      <polygon points={poly(shares)} fill="var(--foreground)" fillOpacity={0.08} stroke="var(--foreground)" strokeWidth={2} strokeLinejoin="round" />
      {WU_XING.map((k, i) => {
        const [x, y] = pt(i, shares[k])
        return (
          <circle key={k} cx={x} cy={y} r={4.5} fill={WX_FILL[k]} stroke="var(--card)" strokeWidth={2}>
            <title>{`${k}：${pct(shares[k])}`}</title>
          </circle>
        )
      })}
      {WU_XING.map((k, i) => {
        const lx = c + Math.cos(ang(i)) * (r + 24)
        const ly = c + Math.sin(ang(i)) * (r + 24)
        const miss = missing.includes(k)
        return (
          <g key={k}>
            <text x={lx} y={ly - 2} textAnchor="middle" fontSize={15} fontWeight={600} fill={miss ? 'var(--muted-foreground)' : 'var(--foreground)'}>
              {k}
            </text>
            <text x={lx} y={ly + 13} textAnchor="middle" fontSize={11} fill={miss ? 'var(--muted-foreground)' : 'currentColor'} className={miss ? '' : 'text-muted-foreground'}>
              {pct(shares[k])}
              {miss ? ' 缺' : ''}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** 分數 → 中性灰階（與前景色混合），淺色與深色主題皆適用；高分格文字反白 */
export function scoreColor(score: number): { bg: string; fg: string } {
  const t = Math.max(0, Math.min(1, (score - 40) / 50))
  const mix = Math.round(4 + t * 56)
  return { bg: `color-mix(in oklab, var(--foreground) ${mix}%, var(--card))`, fg: mix > 34 ? 'var(--card)' : 'var(--foreground)' }
}

export function ScoreLegend() {
  const stops = [40, 50, 60, 70, 80, 90]
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span>低</span>
      <div className="flex overflow-hidden rounded-sm">
        {stops.map((s) => (
          <div key={s} className="h-2.5 w-7" style={{ background: scoreColor(s).bg }} title={`${s}`} />
        ))}
      </div>
      <span>高</span>
      <span className="ml-1">（40 以下同最淺、90 以上同最深）</span>
    </div>
  )
}
