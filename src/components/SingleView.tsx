import { useMemo, useState } from 'react'
import { UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Chart } from '@/lib/bazi'
import { DAY_MASTER_PERSONA } from '@/lib/fortune'
import { yongshenGuide } from '@/lib/favorGuide'
import { singleScope } from '@/lib/llmCache'
import { specialPatternHints } from '@/lib/llmPayload'
import { ELEMENT_WEIGHT_NOTE } from '@/lib/rules'
import { natalRequest, natalSlot } from '@/lib/prompt'
import { analyzeStrength } from '@/lib/strength'
import type { PersonRef } from '@/lib/synastry'
import { yearGanZhi } from '@/lib/yunSelection'
import { AiReadingSlot, ModelHint, NatalResult } from './AiReadingSlot'
import { ElementBars } from './charts'
import { JumpBar, TIER1_SENTINEL } from './JumpBar'
import { PersonalityCard } from './PersonalityCard'
import { FavorBar, SceneTabs } from './StrengthCard'
import { YunTiers } from './YunPanel'
import { ChartMeta, Fold, GanZhi, Panel, PillarTable, SectionTitle, SelfBadge, Warnings, ZiDualPillars } from './shared'

/** 「庚金日主像刀斧，果斷直接，…」→「你是庚金：像刀斧，果斷直接」 */
export function personaLine(c: Chart): string {
  const p = DAY_MASTER_PERSONA[c.dayMaster] ?? ''
  return p.split('，').slice(0, 2).join('，').replace(/^.(.)?日主/, `你是${c.dayMaster}${c.dayMasterWuXing}：`)
}

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' })

/** Tier 1a：身分列＋兩顆時間膠囊（只捲動，不改變選取） */
function Tier1Identity({ person, self }: { person: PersonRef; self?: { isSelf: boolean; onToggle: () => void } }) {
  const { chart } = person
  const yun = chart.yun
  const pill = 'h-10 gap-1.5 rounded-sm px-3 text-sm font-normal shadow-none sm:h-8'
  return (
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
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Button variant="outline" data-testid="pill-current-dayun" className={pill} disabled={!yun.current} onClick={() => scrollTo('tier-dayun')}>
          {yun.current ? (
            <>
              <span className="text-muted-foreground">目前</span>
              <GanZhi gz={yun.current.ganZhi} />
              大運
            </>
          ) : (
            '尚未起運'
          )}
        </Button>
        <Button variant="outline" data-testid="pill-current-year" className={pill} onClick={() => scrollTo('tier-liunian')}>
          <span className="text-muted-foreground">今年</span>
          <span className="tabular">{yun.currentYear}</span>
          <GanZhi gz={yearGanZhi(yun.currentYear)} />
        </Button>
      </div>
    </div>
  )
}

/**
 * 單人命盤頁（IA_SPEC §2）：Tier 1 身分／四柱／五行／喜用神 → Tier 2 本命 AI → Tier 3 大運 → Tier 4 流年；手機底部跳轉列。
 * self：只有清單裡的人物才有（分享／報告暫時檢視不能設本人）；tags 只進 AI Prompt 的 subject_meta；now 可注入（測試）。
 */
export function SingleView({ person, self, tags, now: givenNow }: { person: PersonRef; self?: { isSelf: boolean; onToggle: () => void }; tags?: readonly string[]; now?: number }) {
  const { chart } = person
  const [now] = useState(() => givenNow ?? Date.now())
  const tagList = useMemo(() => tags ?? [], [tags])
  const request = useMemo(() => natalRequest(person, tagList), [person, tagList])
  const scope = useMemo(() => singleScope(chart), [chart])
  const scenes = useMemo(() => yongshenGuide(analyzeStrength(chart), chart.hasTime).scenes, [chart])
  const hasHints = useMemo(() => specialPatternHints(chart).length > 0, [chart])
  return (
    <div className="space-y-6">
      <div>
        <Tier1Identity person={person} self={self} />
        <div id={TIER1_SENTINEL} aria-hidden className="h-0" />
      </div>
      <Warnings chart={chart} />

      {/* 以容器寬度（而非視窗）決定並排：字體放大 200% 時自動上下堆疊。手機順序：四柱 → 喜用神 → 五行 */}
      <div className="@container">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Panel className="order-1">
            <SectionTitle aside={personaLine(chart)}>四柱</SectionTitle>
            <PillarTable chart={chart} />
            <ZiDualPillars chart={chart} />
          </Panel>
          <Panel className="order-3 @4xl:order-2">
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
          <FavorBar chart={chart} className="order-2 @4xl:order-3 @4xl:col-span-2" />
        </div>
      </div>

      <section id="tier-natal" data-testid="tier-natal" className="scroll-mt-4">
        <AiReadingSlot
          kind="natal"
          scopeLabel="一生"
          targetLabel="本命"
          names={[person.name]}
          request={request}
          scope={scope}
          slot={natalSlot()}
          size="lg"
          variant="solid"
          hint={hasHints ? <ModelHint text="這類解盤建議用較高階模型（如 Claude Fable 5.2）" /> : undefined}
          footer={
            <>
              <Fold testId="scene-fold" summary="規則版生活場景建議" className="w-full">
                <SceneTabs scenes={scenes} />
              </Fold>
              <Fold testId="personality-fold" summary="規則版性格速寫" className="w-full">
                <PersonalityCard chart={chart} />
              </Fold>
            </>
          }
        >
          {(s) => <NatalResult s={s} />}
        </AiReadingSlot>
      </section>

      <YunTiers person={person} tags={tagList} now={now} scope={scope} />

      <JumpBar />
    </div>
  )
}
