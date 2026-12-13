import { useMemo } from 'react'
import { UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { readingScope } from '@/lib/llmCache'
import { singleKeyTags } from '@/lib/llmPayload'
import { ELEMENT_WEIGHT_NOTE } from '@/lib/rules'
import { singleRequest } from '@/lib/prompt'
import type { PersonRef } from '@/lib/synastry'
import { AiReadingCard } from './AiReadingCard'
import { ElementBars } from './charts'
import { PersonalityCard } from './PersonalityCard'
import { StrengthCard } from './StrengthCard'
import { YunPanel } from './YunPanel'
import { ChartMeta, Fold, Panel, PillarTable, SectionTitle, SelfBadge, Warnings, ZiDualPillars } from './shared'

/** self：只有清單裡的人物才有（分享／報告暫時檢視不能設本人）；tags 只進 AI Prompt 的 subject_meta */
export function SingleView({ person, self, tags }: { person: PersonRef; self?: { isSelf: boolean; onToggle: () => void }; tags?: readonly string[] }) {
  const { chart } = person
  const yun = chart.yun
  const request = useMemo(() => singleRequest(person, tags), [person, tags])
  const scope = useMemo(() => readingScope('single', [chart]), [chart])
  const keyTags = useMemo(() => singleKeyTags(chart), [chart])
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs tracking-[0.12em] text-muted-foreground">個人命盤</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="min-w-0 text-2xl font-semibold break-all" title={person.name}>{person.name}</h2>
            {self?.isSelf && <SelfBadge className="text-xs leading-5" />}
            {self && (
              <Button
                size="sm"
                variant={self.isSelf ? 'ghost' : 'outline'}
                className="h-7 gap-1 px-2 text-xs shadow-none"
                data-testid="set-self"
                data-person-id={person.id}
                aria-pressed={self.isSelf}
                onClick={self.onToggle}
              >
                <UserRound className={self.isSelf ? 'size-3.5 fill-current' : 'size-3.5'} />
                {self.isSelf ? '取消本人' : '設為本人'}
              </Button>
            )}
          </div>
          <ChartMeta chart={chart} />
        </div>
      </div>
      <Warnings chart={chart} />

      {/* 第一屏：四柱＋五行分布 → AI 深度解盤 →（收合）規則版性格 → 喜用神／忌神 → 大運流年 */}
      {/* 以容器寬度（而非視窗）決定並排：字體放大 200% 時 rem 跟著放大，會自動改成上下堆疊 */}
      <div className="@container">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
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
      </div>

      <AiReadingCard key={scope} title="AI 深度解盤・本命" action="AI 深度解盤" names={[person.name]} request={request} scope={scope} keyTags={keyTags} />

      <Fold testId="personality-fold" summary="規則版性格速寫（簡版，僅供對照）">
        <PersonalityCard chart={chart} />
      </Fold>

      <StrengthCard chart={chart} />

      <YunPanel key={`${person.id}|${chart.hasTime ? 't' : 'n'}|${yun.startSolar}|${yun.daYun[0]?.ganZhi}`} chart={chart} />
    </div>
  )
}
