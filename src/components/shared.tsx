import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PILLAR_LABEL, fmtLocal, type Chart } from '@/lib/bazi'
import { cn } from '@/lib/utils'
import { WX_COLOR } from './charts'

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
}

export function CopyPromptButton({ build, className }: { build: () => string; className?: string }) {
  return (
    <Button
      size="lg"
      className={cn('gap-2 bg-cinnabar text-white shadow-none hover:bg-cinnabar/90', className)}
      onClick={async () => {
        await copyText(build())
        toast.success('已複製！', { description: '貼到任一 AI 對話中即可請它解盤' })
      }}
    >
      <Copy className="size-4" />
      一鍵複製 AI 解盤 Prompt
    </Button>
  )
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-border/80 pb-2">
      <h3 className="font-serif-tc text-lg whitespace-nowrap">{children}</h3>
      {aside && <div className="text-xs text-muted-foreground">{aside}</div>}
    </div>
  )
}

export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn('min-w-0 rounded-md border bg-card/70 p-5 sm:p-6', className)}>{children}</section>
}

const Char = ({ ch, wx, size = 'lg' }: { ch: string; wx: keyof typeof WX_COLOR; size?: 'lg' | 'md' }) => (
  <span className={cn('font-serif-tc leading-none', size === 'lg' ? 'text-3xl sm:text-4xl' : 'text-2xl')}>
    {ch}
    <span className="ml-0.5 align-top text-[10px] font-sans" style={{ color: WX_COLOR[wx] }}>
      {wx}
    </span>
  </span>
)

/** 傳統四柱表：由右至左為年月日時的直式排法在手機上不易閱讀，這裡採左→右「時日月年」傳統順序 */
export function PillarTable({ chart }: { chart: Chart }) {
  const order = ['time', 'day', 'month', 'year'] as const
  const cols = order.map((k) => chart.pillars.find((p) => p.key === k))
  const rowLabel = 'py-2.5 pr-3 text-left text-xs font-normal text-muted-foreground whitespace-nowrap'
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[300px] border-collapse text-center">
        <thead>
          <tr className="border-b">
            <th className={rowLabel} />
            {order.map((k, i) => (
              <th key={k} className={cn('pb-2 text-sm font-normal text-muted-foreground', k === 'day' && 'text-cinnabar')}>
                {PILLAR_LABEL[k]}
                {!cols[i] && <span className="ml-1 text-xs">（不明）</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-dashed">
            <th className={rowLabel}>十神</th>
            {cols.map((p, i) => (
              <td key={i} className="py-2.5 text-sm">{p ? <span className={cn(p.key === 'day' && 'text-cinnabar')}>{p.ganTenGod}</span> : '—'}</td>
            ))}
          </tr>
          <tr>
            <th className={rowLabel}>天干</th>
            {cols.map((p, i) => (
              <td key={i} className="pt-4 pb-2">{p ? <Char ch={p.gan} wx={p.ganWuXing} /> : <span className="text-2xl text-border">？</span>}</td>
            ))}
          </tr>
          <tr className="border-b border-dashed">
            <th className={rowLabel}>地支</th>
            {cols.map((p, i) => (
              <td key={i} className="pt-2 pb-4">{p ? <Char ch={p.zhi} wx={p.zhiWuXing} /> : <span className="text-2xl text-border">？</span>}</td>
            ))}
          </tr>
          <tr className="border-b border-dashed">
            <th className={rowLabel}>藏干</th>
            {cols.map((p, i) => (
              <td key={i} className="py-2.5 text-sm leading-relaxed">
                {p
                  ? p.hiddenGan.map((g, j) => (
                      <div key={j} className={cn(j > 0 && 'text-muted-foreground')}>
                        {g}
                        <span className="ml-1 text-xs">{p.hiddenTenGod[j]}</span>
                      </div>
                    ))
                  : '—'}
              </td>
            ))}
          </tr>
          <tr>
            <th className={rowLabel}>納音</th>
            {cols.map((p, i) => (
              <td key={i} className="py-2.5 text-sm text-muted-foreground">{p ? p.naYin : '—'}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

export function MiniChart({ name, chart }: { name: string; chart: Chart }) {
  const order = ['year', 'month', 'day', 'time'] as const
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-baseline gap-2">
        <span className="truncate font-serif-tc text-lg">{name}</span>
        <span className="text-xs text-muted-foreground">日主 {chart.dayMaster}{chart.dayMasterWuXing}</span>
      </div>
      <div className="grid grid-cols-4 gap-1 text-center">
        {order.map((k) => {
          const p = chart.pillars.find((x) => x.key === k)
          return (
            <div key={k} className={cn('rounded-sm border py-2', k === 'day' && 'border-cinnabar/40 bg-cinnabar/5')}>
              <div className="text-[10px] text-muted-foreground">{PILLAR_LABEL[k].replace('柱', '')}</div>
              <div className="font-serif-tc text-xl leading-tight">{p ? p.gan : '？'}</div>
              <div className="font-serif-tc text-xl leading-tight">{p ? p.zhi : '？'}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function ChartMeta({ chart }: { chart: Chart }) {
  const { input } = chart
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span>陽曆 {input.date} {chart.hasTime ? input.time : '時辰不明'}</span>
      {chart.trueSolar && (
        <span>
          真太陽時 {fmtLocal(chart.trueSolar.solar)}（{chart.trueSolar.totalMinutes >= 0 ? '+' : ''}
          {chart.trueSolar.totalMinutes.toFixed(1)} 分）
        </span>
      )}
      <span>{input.ziMode === 'late23' ? '23:00 換日' : '00:00 換日'}</span>
    </div>
  )
}

export function Warnings({ chart }: { chart: Chart }) {
  if (!chart.warnings.length) return null
  return (
    <div className="space-y-1">
      {chart.warnings.map((w) => (
        <Badge key={w} variant="outline" className="h-auto whitespace-normal border-cinnabar/30 bg-cinnabar/5 py-1 text-left font-normal text-foreground">
          {w}
        </Badge>
      ))}
    </div>
  )
}
