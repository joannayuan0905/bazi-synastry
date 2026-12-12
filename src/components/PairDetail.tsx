import { SCORE_DISCLAIMER } from '@/lib/rules'
import type { PairResult, RelationKind, ScoreItem } from '@/lib/synastry'
import { cn } from '@/lib/utils'
import { ElementCompare } from './charts'
import { MiniChart, Panel, SectionTitle } from './shared'

const GROUPS: { title: string; kinds: RelationKind[]; tone: 'good' | 'bad' }[] = [
  { title: '合', kinds: ['combo'], tone: 'good' },
  { title: '沖', kinds: ['clash'], tone: 'bad' },
  { title: '刑', kinds: ['punish'], tone: 'bad' },
  { title: '害', kinds: ['harm'], tone: 'bad' },
]

function Pts({ n }: { n: number }) {
  return (
    <span className={cn('tabular inline-block w-9 shrink-0 text-right font-medium', n > 0 ? 'text-jade' : n < 0 ? 'text-cinnabar' : 'text-muted-foreground')}>
      {n > 0 ? `+${n}` : n}
    </span>
  )
}

function RelationBadge({ it }: { it: ScoreItem }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-xs',
        it.spouse ? 'border-cinnabar/50 bg-cinnabar/8 font-medium' : 'bg-card',
      )}
      title={`${it.where}（${it.points > 0 ? '+' : ''}${it.points}）`}
    >
      {it.label}
      {it.spouse && <span className="text-[10px] text-cinnabar">夫妻宮</span>}
    </span>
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
          <SectionTitle>日主雙向互看</SectionTitle>
          <div className="space-y-4">
            {[ab, ba].map((v) => (
              <div key={v.from} className="grid grid-cols-[auto_1fr] gap-x-3">
                <div className="row-span-2 flex size-11 items-center justify-center rounded-full border font-serif-tc text-sm">{v.tenGod}</div>
                <div className="text-sm">
                  <span className="font-medium">{v.from}</span> 看 <span className="font-medium">{v.to}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {v.points > 0 ? `+${v.points}` : v.points === 0 ? '±0' : v.points}
                  </span>
                </div>
                <div className="text-sm text-muted-foreground">{v.meaning}</div>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-sm border border-cinnabar/30 bg-cinnabar/5 p-3 text-sm">
            <div className="mb-1 text-xs text-cinnabar">日支・夫妻宮</div>
            {r.spouseNotes.map((n) => (
              <div key={n}>{n}</div>
            ))}
          </div>
        </Panel>

        <Panel>
          <SectionTitle>合・沖・刑・害</SectionTitle>
          <div className="space-y-3">
            {GROUPS.map((g) => {
              const list = relItems.filter((i) => g.kinds.includes(i.kind))
              return (
                <div key={g.title} className="grid grid-cols-[2rem_1fr] items-start gap-2">
                  <span
                    className={cn(
                      'flex size-7 items-center justify-center rounded-full font-serif-tc text-sm',
                      g.tone === 'good' ? 'bg-jade/15 text-jade' : 'bg-cinnabar/12 text-cinnabar',
                    )}
                  >
                    {g.title}
                  </span>
                  <div className="flex min-h-7 flex-wrap items-center gap-1.5">
                    {list.length ? list.map((it, i) => <RelationBadge key={i} it={it} />) : <span className="text-xs text-muted-foreground">無</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>
      </div>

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
