/**
 * Tier 4 的 12 流月條（DESIGN_AI_BLOCKS §3.4）：規則算出，不依賴 AI。
 * 桌機 12 欄、手機 6×2；灰階語言沿用 RhythmStrip：順＝向上灰條、壓＝向下深條、平＝細線，另有「順／壓／・」文字標記。
 */
import { useState } from 'react'
import { singleMonthAdvice } from '@/lib/explanations'
import { SINGLE_TONE_LABEL, liuYueAt, liuYueTitle, md, type SingleMonth, type SingleYear, type Tone } from '@/lib/liunian'
import { cn } from '@/lib/utils'
import { Fold, GanZhi } from './shared'

const MARK: Record<Tone, string> = { harmony: '順', steady: '・', tension: '壓' }
/** 長條半高（px）：分數絕對值每 1 分 8px，上限 24px */
const barPx = (score: number) => Math.max(6, Math.min(24, Math.round(Math.abs(score) * 8)))

function Bar({ m }: { m: SingleMonth }) {
  return (
    <div aria-hidden className="relative mx-auto h-12 w-full">
      <div className="absolute inset-x-1 top-1/2 h-px bg-border" />
      {m.tone === 'harmony' && <div className="absolute bottom-1/2 left-1/2 w-2.5 -translate-x-1/2 bg-[#6B7280]" style={{ height: barPx(m.score) }} />}
      {m.tone === 'tension' && <div className="absolute top-1/2 left-1/2 w-2.5 -translate-x-1/2 bg-foreground" style={{ height: barPx(m.score) }} />}
      {m.tone === 'steady' && <div className="absolute top-1/2 left-1/2 h-0.5 w-4 -translate-x-1/2 -translate-y-1/2 bg-[#CBD0D6]" />}
    </div>
  )
}

export function LiuYueStrip({ year, now }: { year: SingleYear; now: number }) {
  const current = liuYueAt(year.months, now)
  const [picked, setPicked] = useState<number | null>(null)
  const on = picked === null ? null : year.months.find((m) => m.index === picked)
  return (
    <div className="mt-4">
      <p className="text-xs text-muted-foreground">12 流月・以節氣分月；向上＝順、向下＝壓</p>
      <ol data-testid="liuyue-strip" aria-label="12 流月" className="mt-2 grid grid-cols-6 gap-y-2 sm:grid-cols-12">
        {year.months.map((m) => {
          const cur = current?.index === m.index
          const sel = picked === m.index
          return (
            <li key={m.index} className="min-w-0">
              <button
                type="button"
                data-testid={`liuyue-cell-${m.index}`}
                data-tone={m.tone}
                aria-pressed={sel}
                aria-label={`${liuYueTitle(m)}・${SINGLE_TONE_LABEL[m.tone]}${cur ? '（目前流月）' : ''}`}
                onClick={() => setPicked(sel ? null : m.index)}
                className={cn(
                  'w-full cursor-pointer rounded-sm border border-transparent px-0.5 py-1.5 text-center focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  cur && 'border-day-border bg-muted',
                  sel && 'border-foreground bg-muted',
                  !cur && !sel && 'hover:bg-muted/60',
                )}
              >
                <GanZhi gz={m.gan} className="block text-[15px] leading-tight" />
                <GanZhi gz={m.zhi} className="block text-[15px] leading-tight" />
                <Bar m={m} />
                <span className={cn('block text-xs leading-4', m.tone === 'tension' ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{MARK[m.tone]}</span>
                <span className="block text-xs leading-4 tabular text-muted-foreground">{md(m.start).replace(/^0/, '').replace('/0', '/')}</span>
              </button>
            </li>
          )
        })}
      </ol>
      {on && (
        <p data-testid="liuyue-advice" className="mt-2 border-l-2 border-foreground pl-3 text-sm leading-relaxed">
          <span className="font-semibold">{liuYueTitle(on)}</span>：{singleMonthAdvice(on)}
        </p>
      )}
    </div>
  )
}

/** 流月明細表（收合）：起訖、十神、調性、規則建議 */
export function LiuYueTable({ year }: { year: SingleYear }) {
  return (
    <Fold testId="liuyue-table" summary="流月明細表" className="mt-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-sm">
          <caption className="sr-only">{year.year} 年流月明細</caption>
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-normal">流月</th>
              <th scope="col" className="py-2 pr-3 font-normal">起訖</th>
              <th scope="col" className="py-2 pr-3 font-normal">十神（天干／地支）</th>
              <th scope="col" className="py-2 pr-3 font-normal">節奏</th>
              <th scope="col" className="py-2 font-normal">規則白話</th>
            </tr>
          </thead>
          <tbody>
            {year.months.map((m) => (
              <tr key={m.index} className="border-b border-divider align-top last:border-b-0">
                <th scope="row" className="py-2 pr-3 text-left font-normal whitespace-nowrap">
                  <GanZhi gz={m.ganZhi} />月<span className="ml-1 text-xs text-muted-foreground">{m.jie}</span>
                </th>
                <td className="py-2 pr-3 text-xs whitespace-nowrap tabular text-muted-foreground">
                  {md(m.start)}–{md(m.end)}
                </td>
                <td className="py-2 pr-3 text-xs whitespace-nowrap">
                  {m.transit.ganTenGod}／{m.transit.zhiTenGod}
                </td>
                <td className="py-2 pr-3 whitespace-nowrap">{SINGLE_TONE_LABEL[m.tone]}</td>
                <td className="py-2 leading-relaxed">{singleMonthAdvice(m)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Fold>
  )
}
