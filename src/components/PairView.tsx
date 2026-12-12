import { BookmarkPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { liuNianGanZhi } from '@/lib/liunian'
import { buildPairPrompt } from '@/lib/prompt'
import { SCORE_DISCLAIMER } from '@/lib/rules'
import type { PairResult } from '@/lib/synastry'
import { LiuNianPanel } from './LiuNianPanel'
import { PairDetail, ScoreHero } from './PairDetail'
import { CopyPromptButton } from './shared'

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
  tab,
  onTabChange,
  year,
  onYearChange,
  onSaveReport,
}: {
  r: PairResult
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
        <h2 className="text-2xl font-semibold">
          {r.a.name} <span className="font-light text-faint">×</span> {r.b.name}
        </h2>
      </div>
      <div className="flex flex-col gap-4 rounded-[10px] border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <ScoreHero r={r} />
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <div className="flex flex-wrap gap-2">
            <SaveReportButton onClick={onSaveReport} />
            <CopyPromptButton build={() => buildPairPrompt(r, year)} />
          </div>
          <p className="max-w-xs text-[11px] text-muted-foreground sm:text-right">
            Prompt 含兩人喜用神與 {year} {liuNianGanZhi(year).ganZhi}年流年、流月重點。{SCORE_DISCLAIMER}
          </p>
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
