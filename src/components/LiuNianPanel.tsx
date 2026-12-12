import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FOCUS_TEXT, TRANSIT_RELATION_TEXT, monthAdvice, personYearText, yearRhythm } from '@/lib/explanations'
import { TONE_LABEL, analyzePairYear, liuNianGanZhi, md, type PairMonth, type PersonTransit, type Tone } from '@/lib/liunian'
import { LIUNIAN_QUICK_YEARS, YEAR_RANGE } from '@/lib/rules'
import type { PairResult, PersonRef } from '@/lib/synastry'
import { GAN_WUXING, ZHI_WUXING } from '@/lib/bazi'
import { DOMAIN_KEYS, DOMAIN_LABEL, explainFortune } from '@/lib/fortune'
import { cn } from '@/lib/utils'
import { Fold, GanZhi, Panel, SectionTitle, TenGodTag } from './shared'

const TONE_TEXT: Record<Tone, string> = { harmony: 'text-foreground', steady: 'text-muted-foreground', tension: 'text-foreground font-medium' }

export function YearPicker({ year, onChange }: { year: number; onChange: (y: number) => void }) {
  const [draft, setDraft] = useState(String(year))
  const [error, setError] = useState('')
  const commit = (raw: string) => {
    const y = Number(raw)
    if (!Number.isInteger(y) || y < YEAR_RANGE.min || y > YEAR_RANGE.max) {
      setError(`請輸入 ${YEAR_RANGE.min}–${YEAR_RANGE.max} 的年份`)
      return
    }
    setError('')
    onChange(y)
  }
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
      <div role="group" aria-label="快速切換流年" className="flex min-w-0 flex-wrap gap-1.5">
        {LIUNIAN_QUICK_YEARS.map((y) => (
          <Button
            key={y}
            size="sm"
            variant="outline"
            data-testid={`year-quick-${y}`}
            aria-pressed={y === year}
            className={cn('shadow-none', y === year && 'border-foreground bg-muted hover:bg-muted dark:border-foreground dark:bg-muted dark:hover:bg-muted')}
            onClick={() => {
              setDraft(String(y))
              setError('')
              onChange(y)
            }}
          >
            <span className={cn('tabular', y === year && 'font-semibold')}>{y}</span> <GanZhi gz={liuNianGanZhi(y).ganZhi} />
          </Button>
        ))}
      </div>
      <form
        noValidate
        className="flex items-end gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          commit(draft)
        }}
      >
        <div className="grid gap-1">
          <Label htmlFor="liunian-year" className="text-xs font-normal text-muted-foreground">
            其他年份
          </Label>
          <Input
            id="liunian-year"
            type="number"
            inputMode="numeric"
            min={YEAR_RANGE.min}
            max={YEAR_RANGE.max}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => draft !== String(year) && commit(draft)}
            aria-invalid={!!error}
            aria-describedby={error ? 'liunian-year-error' : undefined}
            className="h-8 w-24 tabular"
          />
        </div>
        <Button type="submit" size="sm" variant="ghost">
          查看
        </Button>
      </form>
      {error && (
        <p id="liunian-year-error" role="alert" className="w-full text-xs text-foreground">
          {error}
        </p>
      )}
    </div>
  )
}

/** 單人在這一年的白話解讀：開頭總結＋四個生活面向（與個人頁大運流年同一套規則），命理依據收合 */
function PersonYear({ p, person, gz }: { p: PersonTransit; person: PersonRef; gz: { gan: string; zhi: string; ganZhi: string } }) {
  const { theme, favor } = personYearText(p, gz.gan)
  const reading = explainFortune(person.chart, gz.ganZhi, '流年')
  const hits = [...p.hits].sort((x, y) => Number(!!y.focus) - Number(!!x.focus))
  return (
    <section data-testid="pair-liunian-person" className="min-w-0">
      <h4 className="truncate text-base" title={p.name}>{p.name}</h4>
      <p className="mt-0.5 text-xs text-muted-foreground">
        天干 <TenGodTag label={p.ganTenGod} wx={GAN_WUXING[gz.gan]} className="font-medium" />・地支 <TenGodTag label={p.zhiTenGod} wx={ZHI_WUXING[gz.zhi]} className="font-medium" />
      </p>
      {!person.chart.hasTime && <p data-testid="liunian-time-notice" className="mt-2 text-xs text-muted-foreground">※ 出生時辰不明，僅供參考。</p>}
      <p data-testid="fortune-headline" className="mt-3 text-base font-semibold leading-snug">{reading.headline}</p>
      <dl data-testid="fortune-domains" className="mt-2 divide-y divide-divider text-sm leading-relaxed">
        {DOMAIN_KEYS.map((k) => (
          <div key={k} data-domain={k} className="py-2.5">
            <dt className="font-semibold">{DOMAIN_LABEL[k]}</dt>
            <dd className="mt-0.5">{reading.domains[k]}</dd>
          </div>
        ))}
      </dl>
      <Fold testId="pair-liunian-basis" summary="命理依據" className="mt-2">
        <p className="text-sm leading-relaxed">{theme}</p>
        <p className="mt-1 text-sm text-muted-foreground">{favor}</p>
        <h5 className="mt-3 text-xs text-muted-foreground">流年干支 × 命局</h5>
        {hits.length ? (
          <ul className="mt-1 space-y-1.5 text-sm">
            {hits.map((h, i) => (
              <li key={i} className={cn(h.focus && 'font-medium')}>
                <span>{h.relation.label}</span>
                <span className="text-muted-foreground">・{h.where}</span>
                {h.focus && <span className="ml-1 text-xs text-foreground">{h.focus}</span>}
                <span className="block text-xs font-normal text-muted-foreground">
                  {TRANSIT_RELATION_TEXT[h.relation.type]}
                  {h.focus && FOCUS_TEXT[h.focus]}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">流年干支和命盤之間沒有明顯的合、沖、刑、害（互相牽動）。</p>
        )}
      </Fold>
    </section>
  )
}

/** 12 個流月的節奏條：向上＝和諧、向下＝緊張，以基準線為中點；每根附文字標示，不只靠顏色 */
function RhythmStrip({ months }: { months: PairMonth[] }) {
  const max = Math.max(5, ...months.map((m) => Math.abs(m.score)))
  const H = 44
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>流月節奏（兩人合計分數）</span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-[2px] bg-muted-foreground/70" />
          向上：和諧
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-[2px] bg-foreground" />
          向下：緊張
        </span>
      </figcaption>
      <ol className="grid grid-cols-12 gap-[2px]" aria-label="流月節奏">
        {months.map((m) => {
          const h = Math.max(2, (Math.abs(m.score) / max) * H)
          const up = m.score > 0
          return (
            <li key={m.index} className="group relative text-center" title={`${m.ganZhi}月 ${md(m.start)}–${md(m.end)}：${TONE_LABEL[m.tone]}（${m.score > 0 ? '+' : ''}${m.score}）`}>
              <div className="relative" style={{ height: H * 2 }}>
                <div className="absolute inset-x-0 top-1/2 border-t border-foreground/20" />
                <div
                  className={cn(
                    'absolute left-1/2 w-[min(70%,1.25rem)] -translate-x-1/2 transition-opacity group-hover:opacity-80',
                    m.tone === 'harmony' ? 'bg-muted-foreground/70' : m.tone === 'tension' ? 'bg-foreground' : 'bg-faint/40',
                    up ? 'rounded-t-[4px]' : 'rounded-b-[4px]',
                  )}
                  style={up ? { bottom: '50%', height: h } : { top: '50%', height: h }}
                />
              </div>
              <GanZhi gz={m.zhi} className="mt-1 block text-sm leading-tight" />
              <div className={cn('text-[10px] leading-tight', TONE_TEXT[m.tone])}>{m.tone === 'steady' ? '・' : TONE_LABEL[m.tone]}</div>
            </li>
          )
        })}
      </ol>
    </figure>
  )
}

function MonthList({ months }: { months: PairMonth[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">12 個流月的干支、起訖節氣與相處建議</caption>
        <thead className="max-sm:sr-only">
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-normal whitespace-nowrap">流月</th>
            <th scope="col" className="py-2 pr-3 font-normal whitespace-nowrap">起訖（交節）</th>
            <th scope="col" className="py-2 pr-3 font-normal">節奏</th>
            <th scope="col" className="py-2 font-normal">白話建議</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.index} className={cn('border-b border-divider align-top last:border-b-0 max-sm:grid max-sm:grid-cols-[auto_1fr_auto] max-sm:gap-x-3 max-sm:py-2.5', m.tone !== 'steady' && 'sm:bg-muted/30')}>
              <th scope="row" className="py-2.5 pr-3 text-left text-base font-normal whitespace-nowrap max-sm:py-0">
                <GanZhi gz={m.ganZhi} />
              </th>
              <td className="py-2.5 pr-3 text-xs whitespace-nowrap text-muted-foreground tabular max-sm:py-0 max-sm:leading-6">
                {m.jie} {md(m.start)}–{md(m.end)}
              </td>
              <td className={cn('py-2.5 pr-3 whitespace-nowrap max-sm:py-0 max-sm:leading-6', TONE_TEXT[m.tone])}>{TONE_LABEL[m.tone]}</td>
              <td className={cn('py-2.5 leading-relaxed max-sm:col-span-3 max-sm:pt-1 max-sm:pb-0', m.tone === 'steady' && 'text-muted-foreground')}>{monthAdvice(m)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function LiuNianPanel({ r, year, onYearChange }: { r: PairResult; year: number; onYearChange: (y: number) => void }) {
  const y = useMemo(() => analyzePairYear(r.a, r.b, year), [r.a, r.b, year])
  const rhythm = yearRhythm(y)
  return (
    <div className="space-y-6">
      <Panel>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h3 className="text-2xl font-semibold">
              {year} <GanZhi gz={y.gz.ganZhi} />年
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              整體節奏：<span className={TONE_TEXT[y.tone]}>{TONE_LABEL[y.tone]}</span>
              <span className="ml-2 font-semibold tabular text-foreground">（兩人合計 {y.score > 0 ? '+' : ''}{y.score}）</span>
            </p>
          </div>
          <YearPicker year={year} onChange={onYearChange} />
        </div>
        <div className="mt-6 grid gap-6 border-t pt-5 md:grid-cols-2">
          <PersonYear p={y.a} person={r.a} gz={y.gz} />
          <PersonYear p={y.b} person={r.b} gz={y.gz} />
        </div>
      </Panel>

      <Panel>
        <SectionTitle>{year} 年相處節奏提醒</SectionTitle>
        <p className="text-base font-medium leading-relaxed">{rhythm[0]}</p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed marker:text-muted-foreground">
          {rhythm.slice(1, -1).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">{rhythm[rhythm.length - 1]}</p>
      </Panel>

      <Panel>
        <SectionTitle aside="以節氣為月界（立春起寅月），交節時刻為北京時間">流月</SectionTitle>
        <RhythmStrip months={y.months} />
        <div className="mt-6">
          <MonthList months={y.months} />
        </div>
      </Panel>
    </div>
  )
}
