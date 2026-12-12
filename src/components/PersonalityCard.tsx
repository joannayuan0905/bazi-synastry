import { useMemo } from 'react'
import { GAN_WUXING, type Chart } from '@/lib/bazi'
import { personalityProfile } from '@/lib/personalityProfile'
import { TEN_GOD_GROUP } from '@/lib/rules'
import { elementOfGroup, type GodGroup } from '@/lib/strength'
import { cn } from '@/lib/utils'
import { Fold, GanZhi, Panel, TenGodTag } from './shared'

const pct = (n: number) => `${Math.round(n * 100)}%`

/** 本命性格與天生格局：個人命盤內容區第一個 Panel（分享／報告暫時檢視一樣顯示） */
export function PersonalityCard({ chart }: { chart: Chart }) {
  const p = useMemo(() => personalityProfile(chart), [chart])
  const dm = chart.dayMaster
  const wxOfTenGod = (tg: string) => elementOfGroup(chart.dayMasterWuXing, TEN_GOD_GROUP[tg] as GodGroup)
  const [, verdict] = p.dayMasterLabel.split('・')
  return (
    <Panel>
      <section data-testid="personality-profile" aria-labelledby="personality-title">
        <h3 id="personality-title" className="mb-3 border-b pb-2 text-sm font-semibold">本命性格與天生格局</h3>
        <p data-testid="personality-terms" className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
          <span className="font-semibold">
            日主<GanZhi gz={dm} />
            {GAN_WUXING[dm]}・{verdict}
          </span>
          <span aria-hidden className="text-faint">｜</span>
          <span className="font-semibold">
            {p.pattern.label.replace(/（.*$/, '')}
            {p.pattern.label.includes('（') && <span className="font-normal text-muted-foreground">{p.pattern.label.slice(p.pattern.label.indexOf('（'))}</span>}
          </span>
          <span aria-hidden className="text-faint">｜</span>
          {p.dominant ? (
            <span className="font-semibold">
              主導十神：<TenGodTag label={p.dominant.tenGod} wx={wxOfTenGod(p.dominant.tenGod)} className="font-medium" />
              <span className="font-normal text-muted-foreground">（{p.dominant.group}類約 {pct(p.dominant.share)}）</span>
            </span>
          ) : (
            <span className="font-semibold">十神分佈平均</span>
          )}
        </p>
        <p data-testid="personality-hook" className="mt-2 text-lg leading-relaxed">
          <span className="text-muted-foreground">白話：</span>
          {p.hook}
        </p>
        {p.notes.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-xs text-foreground">
            {p.notes.map((n) => (
              <li key={n}>※ {n}</li>
            ))}
          </ul>
        )}
        <div className="mt-4 grid border-t border-divider lg:grid-cols-3 lg:divide-x lg:divide-divider">
          {p.sections.map((s, i) => (
            <section
              key={s.key}
              data-testid={`personality-${s.key}`}
              className={cn('min-w-0 py-4 lg:px-5 lg:first:pl-0 lg:last:pr-0', i > 0 && 'border-t border-divider lg:border-t-0')}
            >
              <h4 className="text-sm font-semibold">{s.title}</h4>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
                {s.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
              <Fold summary="命理依據" className="mt-3">
                <dl className="space-y-1.5 text-xs leading-relaxed">
                  {s.basis.map((b) => (
                    <div key={b.term}>
                      <dt className="font-medium text-foreground">{b.term}</dt>
                      <dd className="text-muted-foreground">{b.plain}</dd>
                    </div>
                  ))}
                </dl>
              </Fold>
            </section>
          ))}
        </div>
      </section>
    </Panel>
  )
}
