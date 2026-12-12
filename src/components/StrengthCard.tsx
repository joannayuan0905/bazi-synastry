import type { Chart } from '@/lib/bazi'
import { STRENGTH_DISCLAIMER, STRENGTH_THRESHOLDS as T } from '@/lib/rules'
import { favorSummary, lifeGuide, strengthHeadline, type LifeGuide } from '@/lib/favorGuide'
import { analyzeStrength, type StrengthResult } from '@/lib/strength'
import type { FavorMatch, PersonRef } from '@/lib/synastry'
import { WX_COLOR, WX_FILL, WxChip } from './charts'
import { Fold, Panel, SectionTitle } from './shared'

const MINOR_HINT: Record<string, string> = {
  仇神: '生出忌神的五行，次不宜',
  閒神: '影響較小',
}

const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`)

function Verdict({ s }: { s: StrengthResult }) {
  return (
    <span>
      {s.verdict}
      {s.lean && <span className="text-muted-foreground">{s.lean}</span>}
      {s.extreme && <span className="text-foreground">・{s.extreme}</span>}
    </span>
  )
}

/** 0–100 刻度：標出身弱／身強門檻與本命分數 */
function ScoreScale({ score }: { score: number }) {
  return (
    <div className="mb-4 max-w-xs" aria-hidden>
      <div className="relative h-1.5 bg-muted">
        <div className="absolute inset-y-0 bg-foreground/10" style={{ left: `${T.weak}%`, width: `${T.strong - T.weak}%` }} />
        <div className="absolute -top-1 h-3.5 w-0.5 bg-ink" style={{ left: `calc(${score}% - 1px)` }} />
      </div>
      <div className="relative mt-1 h-4 text-xs tabular text-muted-foreground">
        <span className="absolute left-0">身弱</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${(T.weak + T.strong) / 2}%` }}>中和</span>
        <span className="absolute right-0">身強</span>
      </div>
    </div>
  )
}

export function StrengthCard({ chart }: { chart: Chart }) {
  const s = analyzeStrength(chart)
  const guide = favorSummary(s, chart.hasTime)
  const head = strengthHeadline(s, chart.hasTime)
  return (
    <Panel>
      <SectionTitle aside={s.precision === 'low' ? <span className="text-foreground">時辰不明・精度較低</span> : `日主 ${s.dayMaster}${s.dayMasterWuXing}`}>
        喜用神
      </SectionTitle>
      {/* 以容器寬度決定並排，字體放大時自動改成上下堆疊 */}
      <div className="@container">
        <div className="grid gap-6 @xl:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
          <div>
            <p className="text-xl font-semibold">
              <Verdict s={s} />
              {head.score !== null ? (
                <span data-testid="strength-score" className="ml-2 align-middle text-sm font-semibold tabular text-foreground">{head.score} 分</span>
              ) : (
                <span data-testid="strength-no-score" className="ml-2 align-middle text-xs font-normal text-muted-foreground">{head.notice}</span>
              )}
            </p>
            <dl data-testid="strength-roles" className="mt-4 space-y-3 text-sm">
              <div>
                <dt>
                  <span className="font-medium">喜用神</span>
                  <span className="text-muted-foreground">｜命盤缺少、補了會更順的能量</span>
                </dt>
                <dd className="mt-1 flex gap-4 text-base">
                  <span><span className="mr-1 text-xs text-muted-foreground">用神</span><WxChip el={s.yong} className="font-medium" /></span>
                  <span><span className="mr-1 text-xs text-muted-foreground">喜神</span><WxChip el={s.xi} /></span>
                </dd>
              </div>
              <div>
                <dt>
                  <span className="font-medium">忌神</span>
                  <span className="text-muted-foreground">｜已經偏多、再加容易過載的能量</span>
                </dt>
                <dd className="mt-1 text-base"><WxChip el={s.ji} /></dd>
              </div>
            </dl>
          </div>
          <div data-testid="favor-guide" className="min-w-0">
            {guide.note && <p className="mb-2 text-xs text-muted-foreground">※ {guide.note}</p>}
            <p data-testid="favor-summary" className="text-sm leading-relaxed">
              {guide.summary.map((p, i) =>
                typeof p === 'string' ? (
                  <span key={i}>{p}</span>
                ) : (
                  <span key={i} className="mx-0.5 whitespace-nowrap font-semibold" style={{ color: WX_COLOR[p.element] }}>
                    {p.element}
                    <span className="text-xs font-normal text-muted-foreground">（{p.role}）</span>
                  </span>
                ),
              )}
            </p>
            <h4 data-testid="favor-heading" className="mt-4 mb-1.5 text-sm font-semibold">{guide.heading}</h4>
            <ul data-testid="favor-actions" className="space-y-1.5 text-sm leading-relaxed">
              {guide.actions.map((t) => (
                <li key={t.text} className="flex gap-2">
                  <span aria-hidden className="mt-[0.55em] inline-block size-1.5 shrink-0 rounded-full" style={{ background: t.element ? WX_FILL[t.element] : 'var(--muted-foreground)' }} />
                  <span className="min-w-0">{t.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <LifeGuideSection g={lifeGuide(s, chart.hasTime)} />
      <p className="mt-5 text-xs text-muted-foreground">※ 特殊格局需人工判讀。</p>
      <Fold testId="strength-details" summary="判斷依據與說明" className="mt-3">
        {head.score !== null && <ScoreScale score={head.score} />}
        <ol className="divide-y divide-divider text-sm leading-relaxed">
          {s.steps.map((st, i) => (
            <li key={st.title} className="grid grid-cols-[1.25rem_2.5rem_1fr] gap-x-1 py-1.5">
              <span className="tabular text-muted-foreground">{i + 1}.</span>
              <span className="font-medium">{st.title}</span>
              <span className="min-w-0">
                {st.detail}
                {st.points !== undefined && <span className="ml-1 tabular text-muted-foreground">（{fmt(st.points)}）</span>}
              </span>
            </li>
          ))}
        </ol>
        {s.notes.length > 0 && (
          <ul className="mt-3 space-y-1 border-l-2 border-faint pl-3 text-sm">
            {s.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <dl className="mt-4 grid grid-cols-[auto_auto_1fr] items-baseline gap-x-3 gap-y-1.5 text-sm">
          {([['仇神', s.chou], ['閒神', s.xian]] as const).map(([role, el]) => (
            <div key={role} className="contents">
              <dt className="text-muted-foreground">{role}</dt>
              <dd><WxChip el={el} /></dd>
              <dd className="text-xs text-muted-foreground">{MINOR_HINT[role]}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">※ 特殊格局（從格、專旺、化氣格）需人工判讀，這裡只用扶抑＋簡化調候。</p>
        <p className="mt-1 text-xs text-muted-foreground">※ {STRENGTH_DISCLAIMER}。</p>
      </Fold>
    </Panel>
  )
}

/** v1.2.1：喜用神／忌神的後天生活對應，4 個面向（桌機 2×2、手機 1 欄），以細線分隔、不做浮起小卡 */
function LifeGuideSection({ g }: { g: LifeGuide }) {
  return (
    <section data-testid="favor-life" aria-labelledby="favor-life-title" className="mt-6 border-t pt-4">
      <h4 id="favor-life-title" className="text-sm font-semibold">喜用神／忌神的後天生活對應</h4>
      <p className="mt-1 text-xs text-muted-foreground">都是自己可以選、可以調整的事：多靠近喜用神，少碰忌神。</p>
      {g.note && <p className="mt-1 text-xs text-muted-foreground">※ {g.note}</p>}
      <div className="mt-3 grid gap-x-8 md:grid-cols-2">
        {g.facets.map((f) => (
          <section key={f.key} data-testid="favor-life-facet" data-facet={f.key} className="border-b border-divider py-3 last:border-b-0 md:[&:nth-last-child(2)]:border-b-0">
            <h5 className="text-sm font-medium">{f.label}</h5>
            <dl className="mt-1.5 space-y-1.5 text-sm leading-relaxed">
              {f.boost.map((b) => (
                <div key={b.element} className="grid grid-cols-[auto_1fr] gap-x-2">
                  <dt className="whitespace-nowrap text-xs leading-6 text-muted-foreground">
                    多靠近 <span className="font-semibold" style={{ color: WX_COLOR[b.element] }}>{b.element}</span>
                    <span className="ml-0.5">{b.role}</span>
                  </dt>
                  <dd className="min-w-0">{b.text}</dd>
                </div>
              ))}
              <div className="grid grid-cols-[auto_1fr] gap-x-2">
                <dt className="whitespace-nowrap text-xs leading-6 text-muted-foreground">
                  少碰 <span className="font-semibold" style={{ color: WX_COLOR[f.avoid.element] }}>{f.avoid.element}</span>
                  <span className="ml-0.5">忌神</span>
                </dt>
                <dd className="min-w-0">{f.avoid.text}</dd>
              </div>
            </dl>
          </section>
        ))}
      </div>
    </section>
  )
}

/** 雙人喜用神對照表；favorMatches 中的五行會加註「對方補」 */
export function StrengthCompare({ people, matches }: { people: PersonRef[]; matches: FavorMatch[] }) {
  const rows = people.map((p) => ({ p, s: analyzeStrength(p.chart) }))
  const gets = (name: string, role: string) => matches.find((m) => m.receiver === name && m.role === role)
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[20rem] border-collapse text-sm">
        <caption className="sr-only">兩人喜用神對照</caption>
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-normal">人物</th>
            <th scope="col" className="py-2 pr-3 font-normal">身強弱</th>
            <th scope="col" className="py-2 pr-3 font-normal">用神</th>
            <th scope="col" className="py-2 pr-3 font-normal">喜神</th>
            <th scope="col" className="py-2 pr-3 font-normal">忌神</th>
            <th scope="col" className="py-2 font-normal">偏旺</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ p, s }) => (
            <tr key={p.id} className="border-b border-divider align-top last:border-b-0">
              <th scope="row" className="max-w-[7rem] truncate py-2.5 pr-3 text-left font-normal" title={p.name}>{p.name}</th>
              <td className="py-2.5 pr-3 whitespace-nowrap">
                <Verdict s={s} />
                {p.chart.hasTime ? <span className="ml-1 text-xs font-semibold tabular text-foreground">{s.score}</span> : <span className="ml-1 text-xs text-muted-foreground">時辰不明</span>}
              </td>
              {(['用神', '喜神', '忌神'] as const).map((role) => {
                const el = role === '用神' ? s.yong : role === '喜神' ? s.xi : s.ji
                const m = gets(p.name, role)
                return (
                  <td key={role} className="py-2.5 pr-3 align-top whitespace-nowrap">
                    <WxChip el={el} />
                    {m && (
                      <span className="block max-w-[6rem] truncate text-xs" title={`${m.giver}命局偏旺`}>
                        {m.giver}旺
                      </span>
                    )}
                  </td>
                )
              })}
              <td className="py-2.5">{p.chart.strong.length ? p.chart.strong.map((el) => <WxChip key={el} el={el} className="mr-2 whitespace-nowrap" />) : <span className="text-muted-foreground">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
