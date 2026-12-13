/**
 * 單人頁 Tier 3（十年大運）＋ Tier 4（流年）（IA_SPEC §2.2、§2.3）。
 * YunTiers 持有大運／流年選取狀態（原 YunPanel 的 reducer 原封上提），兩張卡各自掛一個 AiReadingSlot。
 */
import { useMemo, useReducer } from 'react'
import { Button } from '@/components/ui/button'
import { GAN_WUXING, ZHI_WUXING, type Chart, type DaYunItem, type YunInfo } from '@/lib/bazi'
import { FORTUNE_DISCLAIMER, SINGLE_DOMAIN_KEYS, SINGLE_DOMAIN_LABEL, explainFortune, singleDomainText, type FortuneReading, type FortuneTone } from '@/lib/fortune'
import { analyzeSingleYear, inYearRange, type SingleYear } from '@/lib/liunian'
import { singleScope } from '@/lib/llmCache'
import { dayunRequest, dayunSlot, liunianRequest, liunianSlot } from '@/lib/prompt'
import type { PersonRef } from '@/lib/synastry'
import { defaultSelection, reduceYun, selectionView, type YunAction, type YunSelection } from '@/lib/yunSelection'
import { cn } from '@/lib/utils'
import { AiReadingSlot, DaYunResult, LiuNianResult, ModelHint } from './AiReadingSlot'
import { STATUS_TAG_CLASS } from './charts'
import { LiuYueStrip, LiuYueTable } from './LiuYueStrip'
import { Fold, GanZhi, Panel, TenGodTag } from './shared'

const TONE_CLASS: Record<FortuneTone, string> = {
  favorable: 'font-semibold text-foreground',
  neutral: 'font-normal text-muted-foreground',
  pressure: 'font-semibold text-foreground underline decoration-1 underline-offset-4',
}

export const LIUYUE_UNSUPPORTED = '這一年超出節氣表支援範圍（1901–2099），流月與流年深解暫不提供；大運與流年規則速覽仍可參考。'

/** 規則速覽 5 欄（§2.7）：工作轉職／財運資源／感情婚姻／家庭人際／健康心態 */
export function RuleGlance({ r }: { r: FortuneReading }) {
  return (
    <section data-testid="rule-glance" className="mt-3">
      <p className="text-xs text-muted-foreground">規則速覽</p>
      <dl data-testid="fortune-domains" className="mt-1 grid gap-x-5 divide-y divide-divider text-sm leading-relaxed sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5">
        {SINGLE_DOMAIN_KEYS.map((k) => (
          <div key={k} data-domain={k} className="py-2.5 sm:py-1.5">
            <dt className="font-semibold">{SINGLE_DOMAIN_LABEL[k]}</dt>
            <dd className="mt-0.5">{singleDomainText(r, k)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** 命理依據（收合）：情境、喜忌判斷、與原局的互動 */
function Basis({ r }: { r: FortuneReading }) {
  return (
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
  )
}

/** 選中大運／流年的摘要抬頭：干支＋十神白話＋調性標籤＋一行 headline */
function DetailHead({ title, sub, gz, r, notice }: { title: React.ReactNode; sub: string; gz: string; r: FortuneReading; notice?: string }) {
  return (
    <>
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="text-base font-semibold">{title}</h4>
        <span className={cn(STATUS_TAG_CLASS, TONE_CLASS[r.tone])} data-tone={r.tone}>
          調性・{r.toneLabel}
        </span>
      </header>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {sub}・天干 <TenGodTag label={r.ganTenGod} wx={GAN_WUXING[gz[0]]} className="font-medium" />・地支 <TenGodTag label={r.zhiTenGod} wx={ZHI_WUXING[gz[1]]} className="font-medium" />
      </p>
      {notice && <p data-testid="yun-notice" className="mt-2 text-xs text-muted-foreground">※ {notice}</p>}
      <p data-testid="fortune-headline" className="mt-2 text-base leading-snug font-semibold">
        {r.headline}
      </p>
    </>
  )
}

/** 「你正在看：○○」＋回到目前 */
function Viewing({ label, testId, onReset }: { label: React.ReactNode; testId: string; onReset: () => void }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <span>你正在看：{label}</span>
      <Button size="sm" variant="outline" className="shadow-none" data-testid={testId} onClick={onReset}>
        回到目前
      </Button>
    </span>
  )
}

type View = ReturnType<typeof selectionView>

export function DaYunCard({
  chart,
  view,
  r,
  off,
  dispatch,
  children,
}: {
  chart: Chart
  view: View
  r: FortuneReading
  /** 選了非目前的大運 */
  off: boolean
  dispatch: (a: YunAction) => void
  children?: React.ReactNode
}) {
  const yun = chart.yun
  const thisYear = yun.currentYear
  return (
    <section id="tier-dayun" data-testid="tier-dayun" className="scroll-mt-4">
      <Panel>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b pb-2">
          <h3 className="text-sm font-semibold whitespace-nowrap">十年大運</h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>
              {yun.forward ? '順行' : '逆行'}・出生後約 {yun.startYear} 年 {yun.startMonth} 個月起運（{yun.startSolar}）
              {yun.approximate && <span className="text-foreground">・時辰不明，起運為估算</span>}
            </span>
            {off && <Viewing label={`${view.daYun.ganZhi}大運`} testId="back-to-current-dayun" onReset={() => dispatch({ type: 'reset' })} />}
          </div>
        </div>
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
                      <div className={cn('mt-1.5 text-xs tabular', on ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{d.startAge} 歲</div>
                      <div className={cn('text-xs tabular', on ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{d.startYear}</div>
                      <div className={cn('h-4 text-xs leading-4', on || cur ? 'text-foreground' : 'text-muted-foreground')}>{cur ? '目前' : ''}</div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          點大運可切換下方解說與流年。歲數為虛歲（出生就算 1 歲）；幾歲起運，是依出生到前後節氣的時間推算。目前大運從實際交運那天算起
          {yun.current && `（本步 ${yun.current.start} 交運）`}。
        </p>

        <article data-testid="dayun-detail" className="mt-4 min-w-0 border-t border-divider pt-4">
          <DetailHead
            title={
              <>
                <GanZhi gz={view.daYun.ganZhi} className="text-base" /> 大運
              </>
            }
            sub={`${view.daYun.startYear}–${view.daYun.endYear}・${view.daYun.startAge}–${view.daYun.endAge} 歲`}
            gz={view.daYun.ganZhi}
            r={r}
            notice={
              [
                !yun.current && view.daYun.startYear > thisYear ? '目前尚未進入第一步大運，先以本命盤與流年為準。' : '',
                chart.hasTime ? '' : '出生時辰不明，起運時間為估算，僅供參考。',
              ]
                .filter(Boolean)
                .join('') || undefined
            }
          />
          <RuleGlance r={r} />
          <Basis r={r} />
        </article>
        <div className="mt-4">{children}</div>
        <p className="mt-3 text-xs text-muted-foreground">{FORTUNE_DISCLAIMER}</p>
      </Panel>
    </section>
  )
}

export function LiuNianCard({
  chart,
  view,
  r,
  year,
  now,
  off,
  dispatch,
  children,
}: {
  chart: Chart
  view: View
  r: FortuneReading
  /** null＝超出 1901–2099，不顯示流月 */
  year: SingleYear | null
  now: number
  /** 選了非目前的流年 */
  off: boolean
  dispatch: (a: YunAction) => void
  children?: React.ReactNode
}) {
  const yun = chart.yun
  const thisYear = yun.currentYear
  const item = view.liuNianItem
  return (
    <section id="tier-liunian" data-testid="tier-liunian" className="scroll-mt-4">
      <Panel>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b pb-2">
          <h3 className="text-sm font-semibold whitespace-nowrap">
            流年{' '}
            <span className="text-xs font-normal text-muted-foreground">
              屬於：{view.daYun.ganZhi}大運（{view.daYun.startYear}–{view.daYun.endYear}）{!yun.current && '・目前尚未起運'}
            </span>
          </h3>
          {off && <Viewing label={`${item.year} ${item.ganZhi}年`} testId="back-to-current" onReset={() => dispatch({ type: 'reset' })} />}
        </div>
        <div className="-mx-1 overflow-x-auto pb-1">
          <ol className="flex min-w-max gap-0 px-1">
            {view.liuNian.map((l) => {
              const cur = l.year === thisYear
              const on = l.year === item.year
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
                    <div className={cn('text-xs tabular', on ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{l.year}</div>
                    <div className="text-xs tabular text-muted-foreground">{l.age} 歲</div>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">點流年可切換解說；流年從每年立春開始算，流月以節氣分月。</p>

        <article data-testid="liunian-detail" className="mt-4 min-w-0 border-t border-divider pt-4">
          <DetailHead
            title={
              <>
                {item.year} <GanZhi gz={item.ganZhi} className="text-base" /> 年
              </>
            }
            sub={`${item.age} 歲${item.year === thisYear ? '・目前流年' : ''}`}
            gz={item.ganZhi}
            r={r}
            notice={chart.hasTime ? undefined : '出生時辰不明，僅供參考。'}
          />
          {year ? (
            <>
              <LiuYueStrip year={year} now={now} />
              <LiuYueTable year={year} />
            </>
          ) : (
            <p data-testid="liuyue-unsupported" className="mt-3 border-l-2 border-foreground pl-3 text-sm">
              {LIUYUE_UNSUPPORTED}
            </p>
          )}
          <RuleGlance r={r} />
          <Basis r={r} />
        </article>
        <div className="mt-4">{children}</div>
        <p className="mt-3 text-xs text-muted-foreground">{FORTUNE_DISCLAIMER}</p>
      </Panel>
    </section>
  )
}

const yunKeyOf = (p: PersonRef) => {
  const yun = p.chart.yun
  return `${p.id}|${p.chart.hasTime ? 't' : 'n'}|${yun.startSolar}|${yun.daYun[0]?.ganZhi}`
}

/** Tier 3＋4 的共同父層：持有選取狀態，換人或改生辰（key 改變）自動重置 */
export function YunTiers(props: { person: PersonRef; tags?: readonly string[]; now?: number; scope?: string; names?: string[] }) {
  return <YunTiersInner key={yunKeyOf(props.person)} {...props} />
}

const reducerOf = (yun: YunInfo) => (s: YunSelection, a: YunAction) => reduceYun(yun, s, a)

function YunTiersInner({ person, tags = [], now: givenNow, scope: givenScope, names }: { person: PersonRef; tags?: readonly string[]; now?: number; scope?: string; names?: string[] }) {
  const { chart } = person
  const yun = chart.yun
  const now = useMemo(() => givenNow ?? Date.now(), [givenNow])
  const [sel, dispatch] = useReducer(useMemo(() => reducerOf(yun), [yun]), yun, defaultSelection)
  const view = selectionView(yun, sel)
  const def = defaultSelection(yun)
  const dy = explainFortune(chart, view.daYun.ganZhi, '大運')
  const ln = explainFortune(chart, view.liuNianItem.ganZhi, '流年')
  const yearNo = view.liuNianItem.year
  const year = useMemo(() => (inYearRange(yearNo) ? analyzeSingleYear(person, yearNo) : null), [person, yearNo])
  const d: DaYunItem = view.daYun
  const dayunReq = useMemo(() => dayunRequest(person, tags, d), [person, tags, d])
  const liunianReq = useMemo(() => liunianRequest(person, tags, d, year, now), [person, tags, d, year, now])
  const scope = useMemo(() => givenScope ?? singleScope(chart), [givenScope, chart])
  const who = names ?? [person.name]
  return (
    <>
      <DaYunCard chart={chart} view={view} r={dy} off={sel.daYunIndex !== def.daYunIndex} dispatch={dispatch}>
        <AiReadingSlot
          kind="dayun"
          scopeLabel="十年"
          targetLabel={`${d.ganZhi}大運（${d.startYear}–${d.endYear}）`}
          names={who}
          request={dayunReq}
          scope={scope}
          slot={dayunSlot(d)}
          size="md"
          variant="outline"
        >
          {(s) => <DaYunResult s={s} />}
        </AiReadingSlot>
      </DaYunCard>
      <LiuNianCard chart={chart} view={view} r={ln} year={year} now={now} off={!view.atDefault} dispatch={dispatch}>
        <AiReadingSlot
          kind="liunian"
          scopeLabel="一年"
          targetLabel={`${yearNo} 年（逐月行動手冊）`}
          names={who}
          request={liunianReq}
          scope={scope}
          slot={liunianSlot(yearNo, d)}
          size="md"
          variant="solid"
          hint={<ModelHint text="流年解盤建議用較高階模型（如 Claude Fable 5.2）" />}
          unavailable={year ? undefined : LIUYUE_UNSUPPORTED}
        >
          {(s) => <LiuNianResult s={s} />}
        </AiReadingSlot>
      </LiuNianCard>
    </>
  )
}

/** 只有命盤、沒有人物資料時的相容入口（同 YunTiers） */
export function YunPanel({ chart }: { chart: Chart }) {
  return <YunTiers person={{ id: 'chart', name: '命主', chart }} />
}
