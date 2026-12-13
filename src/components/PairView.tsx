import { useMemo, useState } from 'react'
import { ArrowRight, BookmarkPlus, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { liuNianGanZhi } from '@/lib/liunian'
import { readingScope } from '@/lib/llmCache'
import { pairKeyTags } from '@/lib/llmPayload'
import { buildPairPrompt, pairRequest } from '@/lib/prompt'
import { lensView, relationCounts } from '@/lib/lensView'
import { LENS_IDS, LENS_LABEL, proseNames, type LensBlock, type LensId } from '@/lib/relationshipLens'
import { SCORE_DISCLAIMER } from '@/lib/rules'
import type { PairResult } from '@/lib/synastry'
import { cn, proseName } from '@/lib/utils'
import { STATUS_TAG_CLASS, WX_COLOR, WX_FILL, WxMark } from './charts'
import { AiReadingCard } from './AiReadingCard'
import { LiuNianPanel } from './LiuNianPanel'
import { PairDetail } from './PairDetail'
import { CopyPromptButton, Panel, SectionTitle } from './shared'

/** 截圖與測試用的頁籤 key（kin 對外叫 family） */
const LENS_TEST_KEY: Record<LensId, string> = { partner: 'partner', coworker: 'coworker', business: 'business', kin: 'family' }

/** 4 個關係視角：segmented 等寬按鈕（default 膠囊樣式，和下方底線分頁區分） */
export function LensTabs({ lens, onChange }: { lens: LensId; onChange: (l: LensId) => void }) {
  return (
    <Tabs value={lens} onValueChange={(v) => onChange(v as LensId)} className="w-full max-w-md gap-0">
      <TabsList data-testid="lens-tabs" aria-label="關係視角" className="grid h-9 w-full max-w-md grid-cols-4 group-data-horizontal/tabs:h-9">
        {LENS_IDS.map((id) => (
          <TabsTrigger key={id} value={id} data-testid={`lens-tab-${LENS_TEST_KEY[id]}`} className="min-w-0 px-1 text-[13px] sm:text-sm">
            {LENS_LABEL[id]}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

const SECTIONS = [
  { id: 'focus', label: '相處重點' },
  { id: 'friction', label: '互動摩擦與避雷' },
  { id: 'detail', label: '五行與十神對照' },
] as const
export type LensSection = (typeof SECTIONS)[number]['id']

function Pts({ n }: { n: number }) {
  return <span className="tabular inline-block w-7 shrink-0 text-right font-semibold">{n > 0 ? `+${n}` : n}</span>
}

/** 結論卡：視角契合度＋一句結論＋五行互補速查；底部折疊不分關係的干支綜合分 */
export function LensHero({ r, lens }: { r: PairResult; lens: LensId }) {
  // 切換視角只換這一層解讀，不重算八字、不重跑 analyzePair
  const v = useMemo(() => lensView(r, lens), [r, lens])
  const names = proseNames(r)
  const counts = relationCounts(r)
  const rel = r.items.filter((i) => i.kind === 'combo' || i.kind === 'clash' || i.kind === 'punish' || i.kind === 'harm')
  return (
    <section data-testid="lens-hero" data-lens={lens} className="overflow-hidden rounded-[10px] border bg-card">
      <div className="grid md:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 px-4 py-4 sm:px-6 sm:py-5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {(['a', 'b'] as const).map((side, i) => (
              <span key={side} className="inline-flex items-center gap-1.5">
                {i > 0 && <span className="mr-0.5 font-light text-faint">×</span>}
                <span className="font-semibold">{names[side]}</span>
                <span className="inline-flex items-center gap-1 text-xs">
                  <span aria-hidden className="inline-block size-1.5 rounded-full" style={{ background: WX_FILL[r[side].chart.dayMasterWuXing] }} />
                  <span className="glyph font-semibold" style={{ color: WX_COLOR[r[side].chart.dayMasterWuXing] }}>{r[side].chart.dayMaster}</span>
                  <span style={{ color: WX_COLOR[r[side].chart.dayMasterWuXing] }}>{r[side].chart.dayMasterWuXing}</span>
                </span>
              </span>
            ))}
          </p>
          <p className="mt-3 text-xs text-muted-foreground">{LENS_LABEL[lens]}視角契合度</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="leading-none">
              <span data-testid="lens-score" className="tabular text-5xl font-bold tracking-tight">{v.score}</span>
              <span className="ml-1.5 text-sm text-muted-foreground">/ 100</span>
            </p>
            <div role="img" aria-label={`契合度 ${v.score}／100`} className="h-1.5 w-36 overflow-hidden rounded-full bg-track sm:w-48">
              <div className="h-full rounded-full bg-foreground/80" style={{ width: `${v.score}%` }} />
            </div>
            <span data-testid="lens-tag" className={cn(STATUS_TAG_CLASS, 'font-medium text-foreground')}>{v.tag}</span>
          </div>
          <p data-testid="lens-conclusion" className="mt-4 max-w-xl text-lg leading-relaxed font-medium">{v.conclusion}</p>
          {v.notes.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
              {v.notes.map((n) => (
                <li key={n}>※ {n}</li>
              ))}
            </ul>
          )}
        </div>
        <aside data-testid="lens-quick" data-direction={v.quickDirection} className="min-w-0 border-t bg-aside px-4 py-4 sm:px-5 md:border-t-0 md:border-l">
          <div className="flex items-baseline justify-between border-b border-divider pb-2">
            <h3 className="text-sm font-semibold">五行互補速查</h3>
            <span className="text-xs text-muted-foreground">誰補誰</span>
          </div>
          {v.quick.length ? (
            <ul className="divide-y divide-divider">
              {v.quick.map((q) => (
                <li key={`${q.giver}${q.element}`} data-testid="lens-quick-item" className="py-3">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
                    {q.giver}
                    <ArrowRight aria-label="補" className="size-3.5 text-muted-foreground" />
                    {q.receiver}
                    <WxMark el={q.element} className="text-base" />
                    {q.role && <span className={cn(STATUS_TAG_CLASS, 'font-normal text-foreground')}>{q.role}</span>}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{q.text}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p data-testid="lens-quick-empty" className="pt-3 text-sm text-muted-foreground">{v.quickEmpty}</p>
          )}
        </aside>
      </div>
      <details data-testid="pair-score" className="group border-t border-divider">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 text-xs text-muted-foreground select-none hover:text-foreground sm:px-6 [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-center gap-1">
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
            查看底層干支交互明細（不分關係・天合地合／刑沖）
          </span>
          <span className="inline-flex flex-wrap items-center gap-2 sm:ml-auto">
            <span data-testid="lens-invariant" className={cn(STATUS_TAG_CLASS, 'text-foreground')}>不隨視角變動</span>
            <span className="tabular">
              干支綜合分 <span className="font-semibold text-foreground">{r.score}</span>／100・{counts.combo} 合 {counts.clash} 沖
            </span>
          </span>
        </summary>
        <ul className="divide-y divide-divider px-4 pb-3 text-sm sm:px-6">
          {rel.map((it, i) => (
            <li key={i} className="flex gap-2 py-1.5">
              <Pts n={it.points} />
              <span className="min-w-0">
                {it.label}
                <span className="ml-2 text-xs text-muted-foreground">{proseName(it.where)}</span>
              </span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}

function Advice({ b, n }: { b: LensBlock; n?: number }) {
  return (
    <li data-testid="lens-answer" data-key={b.key} data-tone={b.tone} className="border-t border-divider py-3.5 first:border-t-0">
      <h4 className="flex items-baseline gap-2 text-[15px] font-semibold">
        {n !== undefined && <span className="tabular inline-grid size-5 shrink-0 place-items-center rounded-sm border text-xs font-medium">{n}</span>}
        {b.question}
      </h4>
      <p className="mt-1.5 text-sm leading-relaxed">{b.answer}</p>
      {b.tip && (
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">可以這樣做：</span>
          {b.tip}
        </p>
      )}
    </li>
  )
}

/** 下半部 3 頁：相處重點（左 2/3 合拍、右 1/3 最容易踩到的點）｜互動摩擦與避雷｜五行與十神對照 */
export function LensSections({ r, lens, initial = 'focus' }: { r: PairResult; lens: LensId; initial?: LensSection }) {
  const [section, setSection] = useState<LensSection>(initial)
  const v = useMemo(() => lensView(r, lens), [r, lens])
  return (
    // overflow-clip（不是 hidden）：clip 不能被程式捲動，點到最右邊的分頁時不會把整塊往左推、切掉每行左緣
    // 分頁列在窄螢幕縮字、縮間距，放大字級時換行，不撐出容器
    <Tabs data-testid="lens-sections" data-lens={lens} value={section} onValueChange={(x) => setSection(x as LensSection)} className="min-w-0 gap-0 overflow-clip rounded-[10px] border bg-card">
      <div data-testid="section-tabbar" className="flex min-w-0 items-end justify-between gap-3 border-b px-3 min-[390px]:px-4 sm:px-6">
        <TabsList variant="line" className="h-auto min-h-11 min-w-0 flex-wrap justify-start gap-x-3 gap-y-0 p-0 min-[390px]:gap-x-5">
          {SECTIONS.map((x) => (
            <TabsTrigger key={x.id} value={x.id} data-testid="section-tab" data-section={x.id} className="h-11 flex-none px-0.5 text-xs data-active:font-semibold min-[390px]:text-sm">
              {x.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <span className="hidden pb-3 text-xs text-muted-foreground sm:inline">{LENS_LABEL[lens]}視角</span>
      </div>
      <TabsContent value="focus" data-testid="section-panel" data-section="focus" className="grid min-w-0 md:grid-cols-3">
        <section data-testid="lens-good" className="min-w-0 px-4 py-3 sm:px-6 md:col-span-2">
          <h3 className="pt-1 text-xs text-muted-foreground">你們合拍的地方</h3>
          <ol>
            {v.highlights.map((b, i) => (
              <Advice key={b.key} b={b} n={i + 1} />
            ))}
          </ol>
        </section>
        <aside data-testid="lens-focus" className="min-w-0 border-t bg-aside px-4 py-4 sm:px-5 md:col-span-1 md:border-t-0 md:border-l">
          <h3 className="text-xs text-muted-foreground">最容易踩到的點</h3>
          <p className="mt-2 text-[15px] leading-relaxed font-semibold">{v.focus.answer}</p>
          <div className="mt-3 border-t border-dashed border-divider pt-3">
            <h4 className="text-sm font-semibold">可以這樣做</h4>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{v.focusTip}</p>
          </div>
        </aside>
      </TabsContent>
      <TabsContent value="friction" data-testid="section-panel" data-section="friction" className="min-w-0 px-4 py-3 sm:px-6">
        <ul>
          {v.frictions.map((b) => (
            <Advice key={b.key} b={b} />
          ))}
        </ul>
      </TabsContent>
      <TabsContent value="detail" data-testid="section-panel" data-section="detail" className="min-w-0 space-y-6 bg-background p-3 min-[390px]:p-4 sm:p-6">
        <Panel>
          <SectionTitle aside="命理名詞＋白話">{LENS_LABEL[lens]}視角的命理依據</SectionTitle>
          <dl data-testid="lens-basis" className="divide-y divide-divider text-sm leading-relaxed">
            {v.basis.map((x) => (
              <div key={x.term} className="py-2">
                <dt className="font-medium">{x.term}</dt>
                <dd className="text-muted-foreground">{x.plain}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <PairDetail r={r} />
      </TabsContent>
    </Tabs>
  )
}

export type PairTab = 'natal' | 'liunian'

export function SaveReportButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" className="gap-1.5 shadow-none" onClick={onClick}>
      <BookmarkPlus className="size-4" />
      儲存報告
    </Button>
  )
}

export function PairView({
  r,
  lens,
  onLensChange,
  tab,
  onTabChange,
  year,
  onYearChange,
  onSaveReport,
  tags,
}: {
  r: PairResult
  lens: LensId
  onLensChange: (l: LensId) => void
  tab: PairTab
  onTabChange: (t: PairTab) => void
  year: number
  onYearChange: (y: number) => void
  onSaveReport: () => void
  /** 只進 AI Prompt 的 subject_meta */
  tags?: { a?: readonly string[]; b?: readonly string[] }
}) {
  const request = useMemo(() => pairRequest(r, lens, { tags }), [r, lens, tags])
  const scope = useMemo(() => readingScope('pair', [r.a.chart, r.b.chart]), [r])
  const keyTags = useMemo(() => pairKeyTags(r), [r])
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-xs tracking-[0.12em] text-muted-foreground">雙人合盤</p>
        <h2 className="text-2xl font-semibold break-all" title={`${r.a.name} × ${r.b.name}`}>
          {r.a.name} <span className="font-light text-faint">×</span> {r.b.name}
        </h2>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <LensTabs lens={lens} onChange={onLensChange} />
        <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <ArrowRight aria-hidden className="size-3.5" />
          切換後，下方結論與建議整組跟著換
        </p>
      </div>
      <LensHero r={r} lens={lens} />
      <AiReadingCard key={`${scope}|${lens}`} title={`AI 深度合盤・${LENS_LABEL[lens]}視角`} action="AI 深度合盤" names={[r.a.name, r.b.name]} request={request} scope={scope} lens={lens} keyTags={keyTags} />
      <Tabs value={tab} onValueChange={(v) => onTabChange(v as PairTab)} className="gap-5">
        <TabsList variant="line" className="h-10 w-full justify-start gap-6 border-b p-0">
          <TabsTrigger value="natal" className="flex-none px-0.5 text-sm data-active:font-semibold">
            命盤合盤
          </TabsTrigger>
          <TabsTrigger value="liunian" className="flex-none px-0.5 text-sm data-active:font-semibold">
            流年合盤
          </TabsTrigger>
        </TabsList>
        <TabsContent value="natal">
          <LensSections r={r} lens={lens} />
        </TabsContent>
        <TabsContent value="liunian">
          <LiuNianPanel r={r} year={year} onYearChange={onYearChange} />
        </TabsContent>
      </Tabs>
      <div className="flex flex-col items-start gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-md text-xs text-muted-foreground">
          ※ {SCORE_DISCLAIMER}。複製給 AI 的文字含兩人喜用神與 {year} {liuNianGanZhi(year).ganZhi}年流年、流月重點。
        </p>
        <div className="flex flex-wrap gap-2">
          <SaveReportButton onClick={onSaveReport} />
          <CopyPromptButton build={() => buildPairPrompt(r, year, lens)} />
        </div>
      </div>
    </div>
  )
}
