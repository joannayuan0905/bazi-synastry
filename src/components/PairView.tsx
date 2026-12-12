import { useMemo } from 'react'
import { BookmarkPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { liuNianGanZhi } from '@/lib/liunian'
import { buildPairPrompt } from '@/lib/prompt'
import { LENS_IDS, LENS_LABEL, relationshipLens, type LensBlock, type LensId } from '@/lib/relationshipLens'
import { SCORE_DISCLAIMER } from '@/lib/rules'
import type { PairResult } from '@/lib/synastry'
import { cn } from '@/lib/utils'
import { LiuNianPanel } from './LiuNianPanel'
import { PairDetail } from './PairDetail'
import { CopyPromptButton, Fold } from './shared'

/** 截圖與測試用的頁籤 key（kin 對外叫 family） */
const LENS_TEST_KEY: Record<LensId, string> = { partner: 'partner', coworker: 'coworker', business: 'business', kin: 'family' }

/** 4 個關係視角：segmented 等寬按鈕（default 膠囊樣式，和下方底線分頁區分） */
export function LensTabs({ lens, onChange }: { lens: LensId; onChange: (l: LensId) => void }) {
  return (
    <Tabs value={lens} onValueChange={(v) => onChange(v as LensId)} className="gap-0">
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

function LensAnswer({ b }: { b: LensBlock }) {
  return (
    <section data-testid="lens-answer" data-key={b.key} data-tone={b.tone} className="min-w-0 py-3.5 sm:px-1">
      <h4 className="text-xs text-muted-foreground">{b.question}</h4>
      <p className="mt-1 text-sm leading-relaxed">{b.answer}</p>
      {b.tip && (
        <p className="mt-1.5 text-sm leading-relaxed">
          <span className="font-semibold">可以做：</span>
          {b.tip}
        </p>
      )}
      {b.basis.length > 0 && (
        <Fold summary="命理依據" className="mt-2">
          <dl className="space-y-1.5 text-xs leading-relaxed">
            {b.basis.map((x) => (
              <div key={x.term}>
                <dt className="font-medium text-foreground">{x.term}</dt>
                <dd className="text-muted-foreground">{x.plain}</dd>
              </div>
            ))}
          </dl>
        </Fold>
      )}
    </section>
  )
}

/** 分數卡：干支綜合分縮成一行小字，下方是目前視角的 4 個答案（桌機 2×2、手機 1 欄） */
export function LensHero({ r, lens }: { r: PairResult; lens: LensId }) {
  // 切換視角只換這一層解讀，不重算八字、不重跑 analyzePair
  const res = useMemo(() => relationshipLens(r, lens), [r, lens])
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold">{LENS_LABEL[lens]}視角：你們最常問的 4 件事</h3>
        <p data-testid="pair-score" className="text-xs text-muted-foreground tabular">
          干支綜合分 <span className="font-semibold text-foreground">{r.score}</span>／100（不分關係）
        </p>
      </div>
      <div data-testid="lens-answers" data-lens={lens} className="mt-1 grid sm:grid-cols-2 sm:gap-x-6 [&>*]:border-b [&>*]:border-divider sm:[&>*:nth-last-child(-n+2)]:border-b-0 max-sm:[&>*:last-child]:border-b-0">
        {res.blocks.map((b) => (
          <LensAnswer key={b.key} b={b} />
        ))}
      </div>
      {res.notes.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
          {res.notes.map((n) => (
            <li key={n}>※ {n}</li>
          ))}
        </ul>
      )}
    </div>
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
}: {
  r: PairResult
  lens: LensId
  onLensChange: (l: LensId) => void
  tab: PairTab
  onTabChange: (t: PairTab) => void
  year: number
  onYearChange: (y: number) => void
  onSaveReport: () => void
}) {
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-xs tracking-[0.12em] text-muted-foreground">雙人合盤</p>
        <h2 className="text-2xl font-semibold break-all" title={`${r.a.name} × ${r.b.name}`}>
          {r.a.name} <span className="font-light text-faint">×</span> {r.b.name}
        </h2>
      </div>
      <LensTabs lens={lens} onChange={onLensChange} />
      <div className="rounded-[10px] border bg-card p-4 sm:px-5">
        <LensHero r={r} lens={lens} />
        <div className={cn('mt-3 flex flex-col items-start gap-1.5 border-t pt-3 sm:flex-row sm:items-center sm:justify-between')}>
          <p className="max-w-md text-[11px] text-muted-foreground">
            複製給 AI 的文字含兩人喜用神與 {year} {liuNianGanZhi(year).ganZhi}年流年、流月重點。{SCORE_DISCLAIMER}
          </p>
          <div className="flex flex-wrap gap-2">
            <SaveReportButton onClick={onSaveReport} />
            <CopyPromptButton build={() => buildPairPrompt(r, year)} />
          </div>
        </div>
      </div>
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
          <PairDetail r={r} />
        </TabsContent>
        <TabsContent value="liunian">
          <LiuNianPanel r={r} year={year} onYearChange={onYearChange} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
