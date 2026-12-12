import { useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { liuNianGanZhi } from '@/lib/liunian'
import { buildPairPrompt } from '@/lib/prompt'
import { LIUNIAN_DEFAULT_YEAR, SCORE_DISCLAIMER } from '@/lib/rules'
import type { PairResult } from '@/lib/synastry'
import { LiuNianPanel } from './LiuNianPanel'
import { PairDetail, ScoreHero } from './PairDetail'
import { CopyPromptButton } from './shared'

export function PairView({ r }: { r: PairResult }) {
  const [year, setYear] = useState(LIUNIAN_DEFAULT_YEAR)
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs tracking-[0.3em] text-cinnabar">雙人合盤</p>
        <h2 className="font-serif-tc text-3xl">
          {r.a.name} <span className="text-muted-foreground">×</span> {r.b.name}
        </h2>
      </div>
      <div className="flex flex-col gap-5 rounded-md border bg-card/70 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <ScoreHero r={r} />
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <CopyPromptButton build={() => buildPairPrompt(r, year)} />
          <p className="max-w-xs text-xs text-muted-foreground sm:text-right">
            Prompt 含兩人喜用神與 {year} {liuNianGanZhi(year).ganZhi}年流年、流月重點。{SCORE_DISCLAIMER}
          </p>
        </div>
      </div>
      <Tabs defaultValue="natal" className="gap-6">
        <TabsList variant="line" className="h-10 w-full justify-start border-b p-0">
          <TabsTrigger value="natal" className="flex-none px-3 font-serif-tc text-base">
            命盤合盤
          </TabsTrigger>
          <TabsTrigger value="liunian" className="flex-none px-3 font-serif-tc text-base">
            流年合盤
          </TabsTrigger>
        </TabsList>
        <TabsContent value="natal">
          <PairDetail r={r} />
        </TabsContent>
        <TabsContent value="liunian">
          <LiuNianPanel r={r} year={year} onYearChange={setYear} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
