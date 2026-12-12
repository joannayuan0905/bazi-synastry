import { useReducer } from 'react'
import { Button } from '@/components/ui/button'
import type { Chart } from '@/lib/bazi'
import { GAN_WUXING, ZHI_WUXING } from '@/lib/bazi'
import { DOMAIN_KEYS, DOMAIN_LABEL, explainFortune, type FortuneReading, type FortuneTone } from '@/lib/fortune'
import { defaultSelection, reduceYun, selectionView } from '@/lib/yunSelection'
import { cn } from '@/lib/utils'
import { Fold, GanZhi, Panel, SectionTitle, TenGodTag } from './shared'

const TONE_CLASS: Record<FortuneTone, string> = {
  favorable: 'font-semibold text-foreground',
  neutral: 'font-normal text-muted-foreground',
  pressure: 'font-semibold text-foreground underline decoration-1 underline-offset-4',
}

function FortuneCard({ title, sub, gz, r, testId, notice }: { title: React.ReactNode; sub: string; gz: string; r: FortuneReading; testId: string; notice?: string }) {
  return (
    <article data-testid={testId} className="min-w-0 rounded-[10px] border bg-card p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="text-sm font-semibold">{title}</h4>
        <span className={cn('text-sm', TONE_CLASS[r.tone])} data-tone={r.tone}>
          {r.toneLabel}
        </span>
      </header>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {sub}・天干 <TenGodTag label={r.ganTenGod} wx={GAN_WUXING[gz[0]]} className="font-medium" />・地支 <TenGodTag label={r.zhiTenGod} wx={ZHI_WUXING[gz[1]]} className="font-medium" />
      </p>
      {notice && <p data-testid="yun-notice" className="mt-3 text-xs text-muted-foreground">※ {notice}</p>}
      <p data-testid="fortune-headline" className="mt-3 border-t border-divider pt-3 text-base font-semibold leading-snug">{r.headline}</p>
      <dl data-testid="fortune-domains" className="mt-2 divide-y divide-divider text-sm leading-relaxed">
        {DOMAIN_KEYS.map((k) => (
          <div key={k} data-domain={k} className="py-2.5">
            <dt className="font-semibold">{DOMAIN_LABEL[k]}</dt>
            <dd className="mt-0.5">{r.domains[k]}</dd>
          </div>
        ))}
      </dl>
      <Fold testId="fortune-basis" summary="命理依據" className="mt-2">
        <div className="space-y-2 text-sm leading-relaxed">
          <p>{r.scene}</p>
          <p>{r.outlook}</p>
        </div>
        {r.relations.length > 0 && (
          <div className="mt-3">
            <p className="text-xs text-muted-foreground">與原局的互動</p>
            <ul className="mt-1 space-y-1 text-sm leading-relaxed">
              {r.relations.map((x) => (
                <li key={x.label}>
                  <span className="font-medium">{x.label}</span>
                  <span className="text-xs text-muted-foreground">（{x.where}）</span>
                  <span>{x.text}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Fold>
    </article>
  )
}

export function YunPanel({ chart }: { chart: Chart }) {
  const yun = chart.yun
  const thisYear = yun.currentYear
  const [sel, dispatch] = useReducer((s: ReturnType<typeof defaultSelection>, a: Parameters<typeof reduceYun>[2]) => reduceYun(yun, s, a), yun, defaultSelection)
  const view = selectionView(yun, sel)
  const dyReading = explainFortune(chart, view.daYun.ganZhi, '大運')
  const lnReading = explainFortune(chart, view.liuNianItem.ganZhi, '流年')

  return (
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
        <ol className="flex min-w-max gap-1 px-1 py-0.5">
          {yun.daYun.slice(0, 9).map((d, i) => {
            const cur = yun.current?.index === d.index
            const on = view.daYun.index === d.index
            return (
              <li key={d.index}>
                <button
                  type="button"
                  data-testid={`dayun-card-${i}`}
                  aria-pressed={on}
                  aria-label={`${d.ganZhi}大運，${d.startAge} 歲起${cur ? '（目前大運）' : ''}`}
                  title={`交運 ${d.start}`}
                  onClick={() => dispatch({ type: 'selectDaYun', index: d.index })}
                  className={cn(
                    'w-[4.6rem] cursor-pointer rounded-sm border px-2 py-2.5 text-center transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    on ? 'border-2 border-foreground bg-muted px-[7px] py-[9px]' : 'bg-card hover:bg-muted',
                    cur && !on && 'border-foreground/60',
                  )}
                >
                  <GanZhi gz={d.ganZhi[0]} className="block text-xl leading-tight" />
                  <GanZhi gz={d.ganZhi[1]} className="block text-xl leading-tight" />
                  <div data-testid="dayun-meta" className={cn(d.endYear < thisYear && !on && !cur && 'opacity-55')}>
                    <div className={cn('mt-1.5 text-[11px] tabular', on ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{d.startAge} 歲</div>
                    <div className={cn('text-[11px] tabular', on ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{d.startYear}</div>
                    <div className={cn('h-4 text-[10px] leading-4', on || cur ? 'text-foreground' : 'text-muted-foreground')}>{cur ? '目前' : ''}</div>
                  </div>
                </button>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="mt-6">
        <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="text-sm">
            流年{' '}
            <span className="text-xs text-muted-foreground">
              （檢視 {view.daYun.ganZhi} 大運，{view.daYun.startYear}–{view.daYun.endYear}
              {!yun.current && '・目前尚未起運'}）
            </span>
          </div>
          {!view.atDefault && (
            <Button size="sm" variant="outline" className="shadow-none" data-testid="back-to-current" onClick={() => dispatch({ type: 'reset' })}>
              回到目前
            </Button>
          )}
        </div>
        <div className="-mx-1 overflow-x-auto pb-1">
          <ol className="flex min-w-max gap-0 px-1">
            {view.liuNian.map((l) => {
              const cur = l.year === thisYear
              const on = l.year === view.liuNianItem.year
              return (
                <li key={l.year}>
                  <button
                    type="button"
                    data-testid={`liunian-item-${l.year}`}
                    aria-pressed={on}
                    aria-label={`${l.year} ${l.ganZhi}年${cur ? '（目前流年）' : ''}`}
                    onClick={() => dispatch({ type: 'selectYear', year: l.year })}
                    className={cn(
                      'w-16 cursor-pointer rounded-sm border border-transparent py-1.5 text-center transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      on ? 'border-foreground/60 bg-muted' : 'hover:bg-muted/60',
                    )}
                  >
                    <div className={cn('mx-auto mb-1.5 size-2 rounded-full', cur ? 'bg-foreground ring-4 ring-foreground/10' : 'bg-border')} />
                    <GanZhi gz={l.ganZhi} className="block text-base" />
                    <div className={cn('text-[11px] tabular', on ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{l.year}</div>
                    <div className="text-[11px] tabular text-muted-foreground">{l.age} 歲</div>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          點大運或流年可切換解說。歲數為虛歲；起運演算採 lunar-typescript 分鐘精度法。目前大運以精確交運日為切點
          {yun.current && `（本步 ${yun.current.start} 交運）`}，目前流年以立春為切點。
        </p>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <FortuneCard
          testId="dayun-detail"
          title={
            <>
              <GanZhi gz={view.daYun.ganZhi} className="text-base" /> 大運
            </>
          }
          sub={`${view.daYun.startYear}–${view.daYun.endYear}・${view.daYun.startAge}–${view.daYun.endAge} 歲`}
          gz={view.daYun.ganZhi}
          r={dyReading}
          notice={
            [
              !yun.current && view.daYun.startYear > thisYear ? '目前尚未進入第一步大運，先以本命盤與流年為準。' : '',
              chart.hasTime ? '' : '出生時辰不明，起運時間為估算，僅供參考。',
            ]
              .filter(Boolean)
              .join('') || undefined
          }
        />
        <FortuneCard
          testId="liunian-detail"
          title={
            <>
              {view.liuNianItem.year} <GanZhi gz={view.liuNianItem.ganZhi} className="text-base" /> 年
            </>
          }
          sub={`${view.liuNianItem.age} 歲${view.liuNianItem.year === thisYear ? '・目前流年' : ''}`}
          gz={view.liuNianItem.ganZhi}
          r={lnReading}
          notice={chart.hasTime ? undefined : '出生時辰不明，僅供參考。'}
        />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{dyReading.disclaimer}</p>
    </Panel>
  )
}
