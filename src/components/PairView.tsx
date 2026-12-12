import { SCORE_DISCLAIMER } from '@/lib/rules'
import { buildPairPrompt } from '@/lib/prompt'
import type { PairResult } from '@/lib/synastry'
import { PairDetail, ScoreHero } from './PairDetail'
import { CopyPromptButton } from './shared'

export function PairView({ r }: { r: PairResult }) {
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
          <CopyPromptButton build={() => buildPairPrompt(r)} />
          <p className="max-w-xs text-xs text-muted-foreground sm:text-right">{SCORE_DISCLAIMER}</p>
        </div>
      </div>
      <PairDetail r={r} />
    </div>
  )
}
