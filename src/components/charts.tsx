import { cn } from '@/lib/utils'
import { STRONG_SHARE, WEAK_SHARE, WU_XING, type WuXing } from '@/lib/rules'

export const WX_COLOR: Record<WuXing, string> = {
  木: '#3f8a5a',
  火: '#c4502f',
  土: '#c29a2c',
  金: '#b8729c',
  水: '#285a96',
}

const pct = (n: number) => `${Math.round(n * 100)}%`

export function WxChip({ el, className }: { el: WuXing; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span className="inline-block size-2 rounded-full" style={{ background: WX_COLOR[el] }} />
      {el}
    </span>
  )
}

/** 單人五行長條：每條直接標字與百分比，偏弱／偏旺另以文字標示 */
export function ElementBars({ shares, scores }: { shares: Record<WuXing, number>; scores: Record<WuXing, number> }) {
  const max = Math.max(...WU_XING.map((k) => shares[k]), 0.4)
  return (
    <div className="space-y-2.5" role="list" aria-label="五行分布">
      {WU_XING.map((el) => {
        const s = shares[el]
        const tag = s < WEAK_SHARE ? '偏弱' : s > STRONG_SHARE ? '偏旺' : ''
        return (
          <div key={el} role="listitem" className="grid grid-cols-[1.5rem_1fr_5.5rem] items-center gap-3" title={`${el}：${scores[el].toFixed(1)} 分（${pct(s)}）`}>
            <span className="font-serif-tc text-base">{el}</span>
            <div className="relative h-3 rounded-sm bg-muted">
              <div className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ width: `${(s / max) * 100}%`, background: WX_COLOR[el] }} />
              <div className="absolute inset-y-[-3px] border-l border-dashed border-foreground/25" style={{ left: `${(WEAK_SHARE / max) * 100}%` }} />
            </div>
            <span className="tabular text-sm text-muted-foreground">
              {pct(s)} <span className={cn('ml-1 text-xs', tag === '偏弱' && 'text-cinnabar', tag === '偏旺' && 'text-foreground')}>{tag}</span>
            </span>
          </div>
        )
      })}
      <p className="pt-1 text-xs text-muted-foreground">虛線為偏弱門檻 {pct(WEAK_SHARE)}；超過 {pct(STRONG_SHARE)} 視為偏旺。</p>
    </div>
  )
}

/** 兩人五行對照：左右鏡像長條，互補處以朱紅箭頭標示 */
export function ElementCompare({
  a,
  b,
  nameA,
  nameB,
  complements,
}: {
  a: Record<WuXing, number>
  b: Record<WuXing, number>
  nameA: string
  nameB: string
  complements: { element: WuXing; giver: string; receiver: string }[]
}) {
  const max = Math.max(...WU_XING.flatMap((k) => [a[k], b[k]]), 0.35)
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1fr_3.5rem_1fr] text-xs text-muted-foreground">
        <span className="truncate text-right">{nameA}</span>
        <span />
        <span className="truncate">{nameB}</span>
      </div>
      {WU_XING.map((el) => {
        const comp = complements.find((c) => c.element === el)
        return (
          <div key={el} className="grid grid-cols-[1fr_3.5rem_1fr] items-center gap-0">
            <div className="flex items-center justify-end gap-2">
              <span className="tabular text-xs text-muted-foreground">{pct(a[el])}</span>
              <div className="h-3 w-[70%] rounded-sm bg-muted" style={{ direction: 'rtl' }}>
                <div className="h-full rounded-l-[4px]" style={{ width: `${(a[el] / max) * 100}%`, background: WX_COLOR[el] }} />
              </div>
            </div>
            <div className="text-center font-serif-tc text-sm leading-tight">
              {el}
              {comp && (
                <div className="text-[10px] text-cinnabar" title={`${comp.giver} 補 ${comp.receiver} 的${el}`}>
                  {comp.giver === nameA ? '補 →' : '← 補'}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-[70%] rounded-sm bg-muted">
                <div className="h-full rounded-r-[4px]" style={{ width: `${(b[el] / max) * 100}%`, background: WX_COLOR[el] }} />
              </div>
              <span className="tabular text-xs text-muted-foreground">{pct(b[el])}</span>
            </div>
          </div>
        )
      })}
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
      <polygon points={WU_XING.map((_, i) => pt(i, WEAK_SHARE).join(',')).join(' ')} fill="none" stroke="var(--cinnabar)" strokeDasharray="3 3" strokeWidth={1} opacity={0.6} />
      {members.map((m) => (
        <polygon key={m.name} points={poly(m.shares)} fill="none" stroke="currentColor" className="text-muted-foreground" strokeWidth={1} opacity={0.45}>
          <title>{m.name}</title>
        </polygon>
      ))}
      <polygon points={poly(shares)} fill="var(--ink)" fillOpacity={0.08} stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" />
      {WU_XING.map((k, i) => {
        const [x, y] = pt(i, shares[k])
        return (
          <circle key={k} cx={x} cy={y} r={4.5} fill={WX_COLOR[k]} stroke="var(--card)" strokeWidth={2}>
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
            <text x={lx} y={ly - 2} textAnchor="middle" className="font-serif-tc" fontSize={15} fill={miss ? 'var(--cinnabar)' : 'var(--ink)'}>
              {k}
            </text>
            <text x={lx} y={ly + 13} textAnchor="middle" fontSize={11} fill={miss ? 'var(--cinnabar)' : 'currentColor'} className={miss ? '' : 'text-muted-foreground'}>
              {pct(shares[k])}
              {miss ? ' 缺' : ''}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** 分數 → 單色（朱紅）由淺到深；文字依底色切換 */
export function scoreColor(score: number): { bg: string; fg: string } {
  const t = Math.max(0, Math.min(1, (score - 40) / 50))
  const l = 0.96 - t * 0.48
  const ch = 0.02 + t * 0.11
  return { bg: `oklch(${l.toFixed(3)} ${ch.toFixed(3)} 35)`, fg: l < 0.66 ? 'oklch(0.98 0.01 85)' : 'var(--ink)' }
}

export function ScoreLegend() {
  const stops = [40, 50, 60, 70, 80, 90]
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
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
