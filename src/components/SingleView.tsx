import { UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ELEMENT_WEIGHT_NOTE } from '@/lib/rules'
import { buildSinglePrompt } from '@/lib/prompt'
import type { PersonRef } from '@/lib/synastry'
import { ElementBars } from './charts'
import { PersonalityCard } from './PersonalityCard'
import { StrengthCard } from './StrengthCard'
import { YunPanel } from './YunPanel'
import { ChartMeta, CopyPromptButton, Panel, PillarTable, SectionTitle, SelfBadge, Warnings, ZiDualPillars } from './shared'

/** self：只有清單裡的人物才有（分享／報告暫時檢視不能設本人） */
export function SingleView({ person, self }: { person: PersonRef; self?: { isSelf: boolean; onToggle: () => void } }) {
  const { chart } = person
  const yun = chart.yun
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
        <CopyPromptButton build={() => buildSinglePrompt(person)} />
      </div>
      <Warnings chart={chart} />

      {/* v1.2.1 第一屏：四柱＋五行分布 → 本命性格 → 喜用神／忌神 → 大運流年 */}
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

      <PersonalityCard chart={chart} />

      <StrengthCard chart={chart} />

      <YunPanel key={`${person.id}|${chart.hasTime ? 't' : 'n'}|${yun.startSolar}|${yun.daYun[0]?.ganZhi}`} chart={chart} />
    </div>
  )
}
