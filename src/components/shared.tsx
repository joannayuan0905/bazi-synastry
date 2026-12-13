import { ChevronRight, Copy } from 'lucide-react'
import { toast } from '@/lib/toast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { GAN_WUXING, PILLAR_LABEL, ZHI_WUXING, fmtLocal, type Chart } from '@/lib/bazi'
import type { WuXing } from '@/lib/rules'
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

/** 次要動作：外框按鈕＋白話說明，不搶命盤主視覺 */
export function CopyPromptButton({ build, className }: { build: () => string; className?: string }) {
  return (
    <Button
      variant="outline"
      data-testid="copy-prompt"
      className={cn('h-auto min-h-9 max-w-full gap-2 whitespace-normal text-left font-normal text-muted-foreground shadow-none hover:text-foreground', className)}
      title="複製一段整理好的命盤文字，貼到 ChatGPT 等 AI 對話裡請它幫你解讀"
      onClick={async () => {
        await copyText(build())
        toast.success('已複製！', { description: '貼到任一 AI 對話中，就能請它幫你解讀' })
      }}
    >
      <Copy className="size-4" />
      複製命盤文字，請 AI 幫忙解讀
    </Button>
  )
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b pb-2">
      <h3 className="text-sm font-semibold whitespace-nowrap">{children}</h3>
      {aside && <div className="text-xs text-muted-foreground">{aside}</div>}
    </div>
  )
}

/** 預設收合的補充區塊（原生 <details>） */
export function Fold({ summary, children, className, testId }: { summary: React.ReactNode; children: React.ReactNode; className?: string; testId?: string }) {
  return (
    <details data-testid={testId} className={cn('group', className)}>
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-sm text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
        {summary}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  )
}

export function Panel({ children, className, testId }: { children: React.ReactNode; className?: string; testId?: string }) {
  return (
    <section data-testid={testId} className={cn('min-w-0 rounded-[10px] border bg-card p-4 sm:px-5 sm:py-4', className)}>
      {children}
    </section>
  )
}

/** 天干地支字形：Noto Serif TC 600，字色＝五行墨色；旁邊 faint 小字標五行，作為不靠顏色的備援 */
export function Glyph({ ch, wx, className }: { ch: string; wx: keyof typeof WX_COLOR; className?: string }) {
  return (
    <span className={cn('inline-flex items-baseline leading-none', className)}>
      <span className="glyph" style={{ color: WX_COLOR[wx] }}>{ch}</span>
      <span className="ml-0.5 w-3 text-xs font-normal text-muted-foreground">{wx}</span>
    </span>
  )
}

/** 「本人」徽章：中性外框小字，不加色 */
export function SelfBadge({ className }: { className?: string }) {
  return (
    <span data-testid="self-badge" className={cn('inline-flex shrink-0 items-center rounded-sm border border-foreground/25 px-1 text-xs leading-4 font-medium text-foreground', className)}>
      本人
    </span>
  )
}

/**
 * 十神：純五行彩色文字（無底色塊、無圓角膠囊），字色＝對應天干（地支取本氣）的五行墨色。
 * 層級靠字級與粗細：四柱主星 14px／600、藏干 12px／400、大運流年卡與本命性格跟隨內文／500（由呼叫端給 className）。
 */
export function TenGodTag({ label, wx, className }: { label: string; wx: WuXing; className?: string }) {
  return (
    <span data-wx={wx} data-testid="ten-god" className={cn('inline-block leading-[1.45]', className)} style={{ color: WX_COLOR[wx] }}>
      {label}
    </span>
  )
}

/** 單一干或支的五行（天干與地支用字不重疊） */
const wuXingOf = (ch: string): WuXing | undefined => GAN_WUXING[ch] ?? ZHI_WUXING[ch]

/**
 * 干支文字（大運、流年、流月、解說卡標題…）：一字一色，每個字帶 data-wx。
 * 全站干支上色一律走這裡，不在各處自己寫 style color。
 */
export function GanZhi({ gz, className }: { gz: string; className?: string }) {
  return (
    <span className={cn('glyph', className)} data-testid="ganzhi">
      {Array.from(gz).map((ch, i) => {
        const wx = wuXingOf(ch)
        return wx ? (
          <span key={i} data-wx={wx} style={{ color: WX_COLOR[wx] }}>
            {ch}
          </span>
        ) : (
          <span key={i}>{ch}</span>
        )
      })}
    </span>
  )
}

const Char = ({ ch, wx }: { ch: string; wx: keyof typeof WX_COLOR }) => <Glyph ch={ch} wx={wx} className="pl-3.5 text-3xl sm:text-4xl" />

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
              <th key={k} className={cn('pb-2 text-sm font-normal text-muted-foreground', k === 'day' && 'font-medium text-foreground')}>
                {PILLAR_LABEL[k]}
                {!cols[i] && <span className="ml-1 text-xs">（不明）</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-divider">
            <th className={rowLabel}>十神</th>
            {cols.map((p, i) => (
              <td key={i} className="py-2.5 text-sm">{p ? <TenGodTag label={p.ganTenGod} wx={p.ganWuXing} className="text-sm font-semibold" /> : '—'}</td>
            ))}
          </tr>
          <tr>
            <th className={rowLabel}>天干</th>
            {cols.map((p, i) => (
              <td key={i} className="pt-4 pb-2">{p ? <Char ch={p.gan} wx={p.ganWuXing} /> : <span className="glyph text-2xl text-faint">？</span>}</td>
            ))}
          </tr>
          <tr className="border-b border-divider">
            <th className={rowLabel}>地支</th>
            {cols.map((p, i) => (
              <td key={i} className="pt-2 pb-4">{p ? <Char ch={p.zhi} wx={p.zhiWuXing} /> : <span className="glyph text-2xl text-faint">？</span>}</td>
            ))}
          </tr>
          <tr className="border-b border-divider">
            <th className={cn(rowLabel, 'align-top')}>藏干</th>
            {cols.map((p, i) => (
              <td key={i} data-testid="hidden-stems" className="px-1 py-2.5 align-top text-sm leading-snug">
                {p ? (
                  <div className="flex flex-col items-center justify-start gap-1.5">
                    {p.hiddenGan.map((g, j) => (
                      <div key={j} className="inline-flex items-baseline justify-center gap-1 whitespace-nowrap">
                        <GanZhi gz={g} className="shrink-0 leading-none" />
                        <TenGodTag label={p.hiddenTenGod[j]} wx={GAN_WUXING[g]} className="text-xs font-normal whitespace-nowrap leading-none" />
                      </div>
                    ))}
                  </div>
                ) : (
                  '—'
                )}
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
      <div className="mb-1.5 flex items-baseline gap-2">
        <span className="truncate text-sm font-semibold" title={name}>{name}</span>
        <span className="text-xs text-muted-foreground">日主 {chart.dayMaster}{chart.dayMasterWuXing}</span>
      </div>
      <div className="grid grid-cols-4 gap-2 text-center">
        {order.map((k) => {
          const p = chart.pillars.find((x) => x.key === k)
          return (
            <div key={k} className={cn('rounded-md border bg-card pt-1 pb-1.5', k === 'day' && 'border-day-border bg-day')}>
              <div className="text-xs tracking-[0.1em] text-muted-foreground">{PILLAR_LABEL[k].replace('柱', '')}</div>
              {p ? (
                <div className="flex flex-col items-center gap-1 pt-0.5 text-[21px] leading-[1.25]">
                  <Glyph ch={p.gan} wx={p.ganWuXing} className="pl-3.5" />
                  <Glyph ch={p.zhi} wx={p.zhiWuXing} className="pl-3.5" />
                </div>
              ) : (
                <div className="glyph flex flex-col items-center gap-1 pt-0.5 text-[21px] leading-[1.25] text-faint">
                  <span>？</span>
                  <span>？</span>
                </div>
              )}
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
      {chart.tzCorrection && <span className="text-foreground">{chart.tzCorrection.note}</span>}
      <span>{input.ziMode === 'late23' ? '23:00 換日' : '00:00 換日'}</span>
    </div>
  )
}

/** 晚子時（23 點）出生：兩派日柱並列，標出目前採用哪一派 */
export function ZiDualPillars({ chart }: { chart: Chart }) {
  const z = chart.ziDual
  if (!z) return null
  const rows = [
    { mode: 'late23', label: '23:00 換日', gz: z.late23, hint: '晚子時算隔天' },
    { mode: 'midnight00', label: '00:00 換日', gz: z.midnight00, hint: '23 點仍算當天' },
  ] as const
  return (
    <div data-testid="zi-dual-pillars" className="mt-4 border-t pt-3">
      <p className="text-xs text-muted-foreground">晚子時出生，兩派日柱不同，請自己核對：</p>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        {rows.map((r) => {
          const on = z.active === r.mode
          return (
            <div key={r.mode} className={cn('rounded-md border px-3 py-2', on ? 'border-day-border bg-day' : 'border-dashed')}>
              <dt className="flex items-center justify-between gap-2 text-xs">
                <span className={cn(on ? 'font-medium text-foreground' : 'text-muted-foreground')}>{r.label}</span>
                {on && <span className="rounded-sm bg-primary px-1.5 py-px text-xs text-primary-foreground">目前採用</span>}
              </dt>
              <dd className={cn('glyph mt-1 text-2xl tracking-[0.08em]', !on && 'text-muted-foreground')}>{r.gz}</dd>
              <dd className="text-xs text-muted-foreground">{r.hint}</dd>
            </div>
          )
        })}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">要換派別，請在「編輯人物」的「子時換日」切換。</p>
    </div>
  )
}

export function Warnings({ chart }: { chart: Chart }) {
  if (!chart.warnings.length) return null
  return (
    <div className="space-y-1">
      {chart.warnings.map((w) => (
        <Badge key={w} variant="outline" className="h-auto whitespace-normal py-1 text-left font-normal text-foreground">
          {w}
        </Badge>
      ))}
    </div>
  )
}
