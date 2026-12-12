import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { explainItem } from '@/lib/explanations'
import { SCORE_DISCLAIMER } from '@/lib/rules'
import type { PairResult, RelationKind, ScoreItem } from '@/lib/synastry'
import { cn } from '@/lib/utils'
import { ElementCompare } from './charts'
import { StrengthCompare } from './StrengthCard'
import { MiniChart, Panel, SectionTitle } from './shared'

const GROUPS: { title: string; kinds: RelationKind[] }[] = [
  { title: '合（和諧）', kinds: ['combo'] },
  { title: '沖・刑・害（需要磨合）', kinds: ['clash', 'punish', 'harm'] },
  { title: '五行與喜用神', kinds: ['complement', 'lack', 'favor'] },
]

function Pts({ n }: { n: number }) {
  return (
    <span className={cn('tabular inline-block w-9 shrink-0 text-right font-medium', n > 0 ? 'text-jade' : n < 0 ? 'text-cinnabar' : 'text-muted-foreground')}>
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
      {it.where && <p className="text-xs text-muted-foreground">位置：{it.where}</p>}
    </div>
  )
}

/** 一條可展開的規則項目 */
function RuleRow({ it, value, title }: { it: ScoreItem; value: string; title?: React.ReactNode }) {
  return (
    <AccordionItem value={value} className="border-dashed">
      <AccordionTrigger>
        <span className="flex min-w-0 flex-1 gap-2">
          <Pts n={it.points} />
          <span className="min-w-0">
            {title ?? it.label}
            {it.spouse && <span className="ml-2 text-xs text-cinnabar">夫妻宮</span>}
            {it.where && <span className="block text-xs text-muted-foreground">{it.where}</span>}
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
  return (
    <div className={cn('flex items-end gap-4', compact && 'gap-3')}>
      <div className="leading-none">
        <div className="mb-2 text-xs tracking-[0.2em] text-muted-foreground">參考契合度</div>
        <span className={cn('tabular font-serif-tc', compact ? 'text-5xl' : 'text-7xl')}>{r.score}</span>
        <span className="ml-1 text-lg text-muted-foreground">/ 100</span>
      </div>
      <div className="mb-1 max-w-[14rem] text-xs leading-relaxed text-muted-foreground">
        基準 {r.baseline} 分，依下方明細加減。
      </div>
    </div>
  )
}

export function PairDetail({ r, showMini = true }: { r: PairResult; showMini?: boolean }) {
  const relItems = r.items.filter((i) => i.kind !== 'cap')
  const { ab, ba } = r.dayMaster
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
            {[ab, ba].map((v, i) => {
              const it = dmItems[i]
              return (
                <RuleRow
                  key={v.from + i}
                  value={`dm-${i}`}
                  it={it}
                  title={
                    <>
                      <span className="font-medium">{v.from}</span> 看 <span className="font-medium">{v.to}</span> 為「{v.tenGod}」
                      <span className="block text-xs text-muted-foreground">{v.meaning}</span>
                    </>
                  }
                />
              )
            })}
          </Accordion>
          <div className="mt-5 border-l-2 border-cinnabar/50 pl-3 text-sm">
            <h4 className="mb-1 text-xs text-cinnabar">日支・夫妻宮</h4>
            {r.spouseNotes.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </div>
        </Panel>

        <Panel>
          <SectionTitle aside="對方命局偏旺的五行，是否正是自己的喜用">喜用神對照</SectionTitle>
          <StrengthCompare people={[r.a, r.b]} matches={r.favorMatches} />
          {r.favorMatches.length > 0 ? (
            <ul className="mt-4 space-y-1 text-sm">
              {r.favorMatches.map((m) => (
                <li key={`${m.giver}${m.role}${m.element}`} className={cn(m.role === '忌神' ? 'text-cinnabar' : 'font-medium')}>
                  <span className="tabular mr-2">{m.points > 0 ? `+${m.points}` : m.points}</span>
                  {m.role === '忌神' ? `${m.giver}命局旺${m.element}，是${m.receiver}的忌神` : `${m.giver}補${m.receiver}的${m.role}：${m.element}`}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">兩人命局偏旺的五行，沒有落在對方的用神、喜神或忌神上。</p>
          )}
        </Panel>
      </div>

      <Panel>
        <SectionTitle aside="每一條都可展開：白話意義、默契亮點、容易卡關、溝通建議">干支互動・白話解讀</SectionTitle>
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
          {GROUPS.map((g) => {
            const list = relItems.filter((i) => g.kinds.includes(i.kind))
            return (
              <section key={g.title} className={cn('min-w-0', g.kinds.includes('favor') && 'lg:col-span-2')}>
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
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <SectionTitle aside="朱紅箭頭＝一方偏弱、另一方偏旺">五行互補</SectionTitle>
          <ElementCompare a={r.a.chart.shares} b={r.b.chart.shares} nameA={r.a.name} nameB={r.b.name} complements={r.complements} />
          {r.complements.length > 0 && (
            <p className="mt-4 text-sm">
              {r.complements.map((c) => `${c.giver} 補 ${c.receiver} 的${c.element}`).join('；')}
            </p>
          )}
          {r.sharedLack.length > 0 && <p className="mt-1 text-sm text-muted-foreground">兩人同樣偏弱：{r.sharedLack.join('、')}</p>}
        </Panel>

        <Panel>
          <SectionTitle aside={`基準 ${r.baseline}`}>分數明細</SectionTitle>
          <ul className="space-y-1.5 pr-1 text-sm lg:max-h-[22rem] lg:overflow-y-auto">
            {r.items.map((it, i) => (
              <li key={i} className={cn('flex gap-2', it.kind === 'cap' && 'text-muted-foreground')}>
                <Pts n={it.points} />
                <span className="min-w-0">
                  {it.kind === 'cap' ? '封頂調整' : it.category}
                  <span className="text-muted-foreground">（{it.kind === 'cap' ? it.label : it.label}{it.where ? `・${it.where}` : ''}）</span>
                </span>
              </li>
            ))}
            <li className="flex gap-2 border-t pt-2 font-medium">
              <span className="tabular inline-block w-9 text-right">{r.score}</span>
              <span>
                合計{r.rawScore !== r.score && <span className="font-normal text-muted-foreground">（原始 {r.rawScore}，限制於 0–100）</span>}
              </span>
            </li>
          </ul>
        </Panel>
      </div>
      <p className="text-xs text-muted-foreground">※ {SCORE_DISCLAIMER}。</p>
    </div>
  )
}
