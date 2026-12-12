import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { RULE_EXPLANATIONS, explainItem, pairTakeaways } from '@/lib/explanations'
import { SCORE_DISCLAIMER } from '@/lib/rules'
import type { PairResult, RelationKind, ScoreItem } from '@/lib/synastry'
import { cn, proseName } from '@/lib/utils'
import { useMemo } from 'react'
import { elementRows, pairSignals, proseNames, resonanceConclusion, toResonanceRows } from '@/lib/relationshipLens'
import { RESONANCE_TEXT } from '@/lib/lensCopy'
import { pairSeries, resonanceAriaLabel } from '@/lib/resonance'
import { ResonanceChart, ResonanceLegend } from './charts'
import { StrengthCompare } from './StrengthCard'
import { Fold, MiniChart, Panel, SectionTitle } from './shared'

// 五行互補、同缺、喜用神已由上方「五行共鳴」與「喜用神對照」說明，這裡只列刑沖合害，避免同一句出現兩次
const GROUPS: { title: string; kinds: RelationKind[] }[] = [
  { title: '合（和諧）', kinds: ['combo'] },
  { title: '沖・刑・害（需要磨合）', kinds: ['clash', 'punish', 'harm'] },
]
const GROUP_KINDS = new Set(GROUPS.flatMap((g) => g.kinds))
const FAVOR_ROLES = ['用神', '喜神', '忌神'] as const

function Pts({ n }: { n: number }) {
  return (
    <span className={cn('tabular inline-block w-9 shrink-0 text-right font-semibold text-foreground')}>
      {n > 0 ? `+${n}` : n}
    </span>
  )
}

const EXPLAIN_ROWS: [keyof ReturnType<typeof explainItem> & string, string][] = [
  ['meaning', '白話意義'],
  ['highlight', '默契亮點'],
  ['friction', '容易卡關'],
  ['advice', '溝通建議'],
]

function ExplainBody({ it }: { it: ScoreItem }) {
  const e = explainItem(it)
  return (
    <div className="space-y-2 pl-11">
      <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[5rem_1fr]">
        {EXPLAIN_ROWS.map(([k, label]) => (
          <div key={k} className="contents">
            <dt className="text-xs leading-6 text-muted-foreground">{label}</dt>
            <dd className="leading-relaxed">{e[k] as string}</dd>
          </div>
        ))}
      </dl>
      {e.extra.map((x) => (
        <p key={x} className="text-muted-foreground">{x}</p>
      ))}
      {it.where && <p className="text-xs text-muted-foreground">位置：{proseName(it.where)}</p>}
    </div>
  )
}

/** 一條可展開的規則項目 */
function RuleRow({ it, value, title }: { it: ScoreItem; value: string; title?: React.ReactNode }) {
  return (
    <AccordionItem value={value} className="border-divider">
      <AccordionTrigger>
        <span className="flex min-w-0 flex-1 gap-2">
          <Pts n={it.points} />
          <span className="min-w-0">
            {title ?? proseName(it.label)}
            {it.spouse && <span className="ml-2 text-xs text-foreground">夫妻宮</span>}
            {it.where && <span className="block text-xs text-muted-foreground">{proseName(it.where)}</span>}
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent>
        <ExplainBody it={it} />
      </AccordionContent>
    </AccordionItem>
  )
}

export function ScoreHero({ r, compact }: { r: PairResult; compact?: boolean }) {
  const t = pairTakeaways(r)
  return (
    <div className="min-w-0 space-y-3">
      <div className={cn('flex items-end gap-4', compact && 'gap-3')}>
        <div className="leading-none">
          <div className="mb-1.5 text-xs tracking-[0.1em] text-muted-foreground">參考契合度</div>
          <span className={cn('tabular font-bold tracking-tight text-foreground', compact ? 'text-3xl' : 'text-4xl')}>{r.score}</span>
          <span className="ml-1.5 text-sm text-muted-foreground">/ 100</span>
        </div>
        <div className="mb-1 max-w-[14rem] text-xs leading-relaxed text-muted-foreground">
          基準 {r.baseline} 分，依下方明細加減。
        </div>
      </div>
      <ul data-testid="pair-summary" className="max-w-xl space-y-1 text-sm leading-relaxed">
        <li>{t.highlight}</li>
        <li>{t.friction}</li>
        <li>{t.advice}</li>
      </ul>
    </div>
  )
}

/** 五行共鳴：你們補在哪（與盲測共鳴卡共用 ResonanceChart） */
export function PairResonance({ r }: { r: PairResult }) {
  const { series, rows, conclusion } = useMemo(() => {
    const er = elementRows(r)
    const { a: nameA, b: nameB } = proseNames(r)
    return {
      series: pairSeries(nameA, r.a.chart.shares, nameB, r.b.chart.shares),
      rows: toResonanceRows(er, nameA, nameB),
      conclusion: resonanceConclusion(er, nameA, nameB),
    }
  }, [r])
  return (
    <Panel>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b pb-2">
        <h3 className="text-sm font-semibold">五行共鳴：你們補在哪</h3>
        <ResonanceLegend series={series} />
      </div>
      <ResonanceChart series={series} rows={rows} layout="responsive" ariaLabel={resonanceAriaLabel(series, rows)} />
      <div data-testid="resonance-conclusion" className="mt-5 border-t border-divider pt-4 text-sm leading-relaxed">
        {conclusion.paragraphs.length ? (
          <ol className="space-y-2">
            {conclusion.paragraphs.map((p) => (
              <li key={p.kind} data-kind={p.kind} className="grid gap-x-3 sm:grid-cols-[6.5rem_1fr]">
                <span className={cn('text-xs leading-6', p.kind === 'golden' ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground')}>{p.label}</span>
                <span>{p.text}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted-foreground">{conclusion.empty}</p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">{RESONANCE_TEXT.footnote}</p>
      </div>
    </Panel>
  )
}

export function PairDetail({ r, showMini = true }: { r: PairResult; showMini?: boolean }) {
  const relItems = r.items.filter((i) => i.kind !== 'cap')
  const listItems = relItems.filter((i) => GROUP_KINDS.has(i.kind))
  const mirror = pairSignals(r).mirror
  const { ab, ba } = r.dayMaster
  const sameTenGod = ab.tenGod === ba.tenGod
  // 日主互看 ±0 的十神不會進入分數明細，這裡補一個 0 分項目讓它也能展開解讀
  const dmItems = [ab, ba].map(
    (v): ScoreItem =>
      relItems.find((i) => i.rule === 'dayMaster' && i.label === `${v.from}看${v.to}為${v.tenGod}`) ?? {
        category: '日主互看', kind: 'tengod', rule: 'dayMaster', detail: v.tenGod, points: 0,
        label: `${v.from}看${v.to}為${v.tenGod}`, where: '', spouse: false, text: '',
      },
  )
  return (
    <div className="space-y-6">
      <PairResonance r={r} />

      {showMini && (
        <div className="grid gap-6 sm:grid-cols-2">
          <MiniChart name={r.a.name} chart={r.a.chart} />
          <MiniChart name={r.b.name} chart={r.b.chart} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <SectionTitle aside="點選展開白話解讀">日主雙向互看</SectionTitle>
          <Accordion type="multiple">
            {/* 兩人互看的十神相同時合成一列，十神白話與展開解讀只出現一次 */}
            {sameTenGod && (
              <RuleRow
                value="dm-0"
                it={dmItems[0]}
                title={
                  <>
                    <span className="font-medium">{proseName(ab.from)}</span> 與 <span className="font-medium">{proseName(ab.to)}</span> 互看都是「{ab.tenGod}」
                    <span className="block text-xs text-muted-foreground">{ab.meaning}</span>
                  </>
                }
              />
            )}
            {!sameTenGod && [ab, ba].map((v, i) => {
              const it = dmItems[i]
              return (
                <RuleRow
                  key={v.from + i}
                  value={`dm-${i}`}
                  it={it}
                  title={
                    <>
                      <span className="font-medium">{proseName(v.from)}</span> 看 <span className="font-medium">{proseName(v.to)}</span> 為「{v.tenGod}」
                      <span className="block text-xs text-muted-foreground">{v.meaning}</span>
                    </>
                  }
                />
              )
            })}
          </Accordion>
          <div className="mt-5 border-l-2 border-faint pl-3 text-sm">
            <h4 className="mb-1 text-xs text-foreground">日支・夫妻宮</h4>
            {r.spouseNotes.map((n) => (
              <p key={n}>{proseName(n)}</p>
            ))}
          </div>
        </Panel>

        <Panel>
          <SectionTitle aside="對方命局偏旺的五行，是否正是自己的喜用">喜用神對照</SectionTitle>
          {r.favorMatches.length > 0 ? (
            // 同一種角色（用神／喜神／忌神）的白話與建議只寫一次，底下列出命中的人與五行
            <ul data-testid="favor-matches" className="divide-y divide-divider text-sm">
              {FAVOR_ROLES.map((role) => {
                const list = r.favorMatches.filter((m) => m.role === role)
                if (!list.length) return null
                const e = RULE_EXPLANATIONS[role === '用神' ? 'favorYong' : role === '喜神' ? 'favorXi' : 'favorJi']
                // 同盤：兩人互為彼此，同一個五行只寫一次「兩人都旺」，不寫誰補誰
                const rows = mirror ? list.filter((m, i) => list.findIndex((x) => x.element === m.element) === i) : list
                return (
                  <li key={role} data-role={role} className="space-y-1 py-2 leading-relaxed">
                    {rows.map((m) => (
                      <p key={`${m.giver}${m.element}`} className="flex gap-2 font-medium">
                        <Pts n={m.points} />
                        <span className="min-w-0">
                          {mirror
                            ? `兩人的${m.element}一樣旺，同是兩人的${role}`
                            : proseName(role === '忌神' ? `${m.giver}命局旺${m.element}，是${m.receiver}的忌神` : `${m.giver}補${m.receiver}的${role}：${m.element}`)}
                        </span>
                      </p>
                    ))}
                    <p className="pl-11">{e.meaning}</p>
                    <p className="pl-11 text-muted-foreground">建議：{e.advice}</p>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">兩人命局偏旺的五行，沒有落在對方的用神、喜神或忌神上。</p>
          )}
          <Fold testId="strength-compare" summary="兩人喜用神對照表" className="mt-4">
            <StrengthCompare people={[r.a, r.b]} matches={r.favorMatches} />
          </Fold>
        </Panel>
      </div>

      <Panel>
        <SectionTitle aside="白話意義、默契亮點、容易卡關、溝通建議">干支互動・白話解讀</SectionTitle>
        <p className="text-sm text-muted-foreground">重點已整理在上方的關係答案；想看每一條刑沖合害的細節再展開。</p>
        <Fold testId="relations-list" summary={`展開 ${listItems.length} 條刑沖合害明細`} className="mt-3">
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
          {GROUPS.map((g) => {
            const list = listItems.filter((i) => g.kinds.includes(i.kind))
            return (
              <section key={g.title} className="min-w-0">
                <h4 className="mb-1 text-sm text-muted-foreground">
                  {g.title}
                  <span className="ml-2 tabular">{list.length}</span>
                </h4>
                {list.length ? (
                  <Accordion type="multiple">
                    {list.map((it, i) => (
                      <RuleRow key={i} value={`${g.title}-${i}`} it={it} />
                    ))}
                  </Accordion>
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">無</p>
                )}
              </section>
            )
          })}
        </div>
        </Fold>
      </Panel>

      <Panel>
        <SectionTitle aside={`基準 ${r.baseline}`}>分數明細</SectionTitle>
        <Fold testId="score-breakdown" summary={`展開 ${r.items.length} 項加減分`}>
          <ul className="divide-y divide-divider pr-1 text-sm lg:max-h-[22rem] lg:overflow-y-auto">
            {r.items.map((it, i) => (
              <li key={i} className={cn('flex gap-2 py-1.5', it.kind === 'cap' && 'text-muted-foreground')}>
                <Pts n={it.points} />
                <span className="min-w-0">
                  {it.kind === 'cap' ? '封頂調整' : it.category}
                  <span className="text-muted-foreground">（{proseName(`${it.label}${it.where ? `・${it.where}` : ''}`)}）</span>
                </span>
              </li>
            ))}
            <li className="flex gap-2 pt-2 font-semibold">
              <span className="tabular inline-block w-9 text-right font-bold">{r.score}</span>
              <span>
                合計{r.rawScore !== r.score && <span className="font-normal text-muted-foreground">（原始 {r.rawScore}，限制於 0–100）</span>}
              </span>
            </li>
          </ul>
        </Fold>
      </Panel>
      <p className="text-xs text-muted-foreground">※ {SCORE_DISCLAIMER}。</p>
    </div>
  )
}
