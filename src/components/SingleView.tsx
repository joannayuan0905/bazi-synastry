import { ELEMENT_WEIGHT_NOTE } from '@/lib/rules'
import { buildSinglePrompt } from '@/lib/prompt'
import type { PersonRef } from '@/lib/synastry'
import { cn } from '@/lib/utils'
import { ElementBars } from './charts'
import { StrengthCard } from './StrengthCard'
import { ChartMeta, CopyPromptButton, Panel, PillarTable, SectionTitle, Warnings, ZiDualPillars } from './shared'

export function SingleView({ person }: { person: PersonRef }) {
  const { chart } = person
  const yun = chart.yun
  const thisYear = yun.currentYear
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs tracking-[0.12em] text-muted-foreground">個人命盤</p>
          <h2 className="text-2xl font-semibold">{person.name}</h2>
          <ChartMeta chart={chart} />
        </div>
        <CopyPromptButton build={() => buildSinglePrompt(person)} />
      </div>
      <Warnings chart={chart} />

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel>
          <SectionTitle aside={`日主 ${chart.dayMaster}（${chart.dayMasterWuXing}）`}>四柱</SectionTitle>
          <PillarTable chart={chart} />
          <ZiDualPillars chart={chart} />
        </Panel>
        <Panel>
          <SectionTitle>五行分布</SectionTitle>
          <ElementBars shares={chart.shares} scores={chart.elements} />
          <details className="mt-4 text-xs text-muted-foreground">
            <summary className="cursor-pointer select-none">權重說明</summary>
            <ul className="mt-2 list-disc space-y-0.5 pl-4">
              {ELEMENT_WEIGHT_NOTE.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </details>
        </Panel>
      </div>

      <StrengthCard chart={chart} />

      <Panel>
        <SectionTitle
          aside={
            <>
              {yun.forward ? '順行' : '逆行'}・出生後約 {yun.startYear} 年 {yun.startMonth} 個月起運（{yun.startSolar}）
              {yun.approximate && <span className="text-foreground">・時辰不明，起運為估算</span>}
            </>
          }
        >
          大運
        </SectionTitle>
        <div className="-mx-1 overflow-x-auto pb-1">
          <ol className="flex min-w-max gap-1 px-1">
            {yun.daYun.slice(0, 9).map((d) => {
              const cur = yun.current?.index === d.index
              return (
                <li
                  key={d.index}
                  title={`交運 ${d.start}`}
                  className={cn(
                    'w-[4.6rem] rounded-sm border px-2 py-2.5 text-center',
                    cur ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
                    d.endYear < thisYear && !cur && 'opacity-55',
                  )}
                >
                  <div className="glyph text-xl leading-tight">{d.ganZhi[0]}</div>
                  <div className="glyph text-xl leading-tight">{d.ganZhi[1]}</div>
                  <div className={cn('mt-1.5 text-[11px] tabular', cur ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{d.startAge} 歲</div>
                  <div className={cn('text-[11px] tabular', cur ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{d.startYear}</div>
                </li>
              )
            })}
          </ol>
        </div>

        <div className="mt-6">
          <div className="mb-2 text-sm">
            流年 <span className="text-xs text-muted-foreground">{yun.current ? `（目前大運 ${yun.current.ganZhi}，${yun.current.startYear}–${yun.current.endYear}）` : '（起運前）'}</span>
          </div>
          <div className="-mx-1 overflow-x-auto pb-1">
            <ol className="relative flex min-w-max gap-0 px-1">
              {yun.liuNian.map((l) => {
                const cur = l.year === thisYear
                return (
                  <li key={l.year} className="relative w-16 text-center">
                    <div className={cn('mx-auto mb-1.5 size-2 rounded-full', cur ? 'bg-foreground ring-4 ring-foreground/10' : 'bg-border')} />
                    <div className={cn('glyph text-base', !cur && 'text-muted-foreground')}>{l.ganZhi}</div>
                    <div className="text-[11px] tabular text-muted-foreground">{l.year}</div>
                    <div className="text-[11px] tabular text-muted-foreground">{l.age} 歲</div>
                  </li>
                )
              })}
            </ol>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            歲數為虛歲；起運演算採 lunar-typescript 分鐘精度法。目前大運以精確交運日為切點
            {yun.current && `（本步 ${yun.current.start} 交運）`}，目前流年以立春為切點。
          </p>
        </div>
      </Panel>
    </div>
  )
}
