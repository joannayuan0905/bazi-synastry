import { useState } from 'react'
import { Briefcase, Heart, House, Users, type LucideIcon } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Chart } from '@/lib/bazi'
import { STRENGTH_DISCLAIMER, STRENGTH_THRESHOLDS as T, type WuXing } from '@/lib/rules'
import { strengthHeadline, yongshenGuide, type FavorRole, type SceneGuide, type SceneItem, type SceneKey } from '@/lib/favorGuide'
import { specialPatternHints } from '@/lib/llmPayload'
import { analyzeStrength, type StrengthResult } from '@/lib/strength'
import type { FavorMatch, PersonRef } from '@/lib/synastry'
import { cn } from '@/lib/utils'
import { STATUS_TAG_CLASS, WX_COLOR, WxChip, WxMark } from './charts'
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

const ROLE_HINT: Record<FavorRole, string> = { 用神: '最需要補', 喜神: '加分項', 忌神: '已經偏多', 仇神: '容易耗氣' }

/** 中性灰關鍵詞膠囊：不帶五行色 */
const ROLE_GROUPS = [
  { id: 'boost', title: '補能量', hint: '多靠近', roles: ['用神', '喜神'] },
  { id: 'avoid', title: '少碰', hint: '減消耗', roles: ['忌神', '仇神'] },
] as const satisfies readonly { id: string; title: string; hint: string; roles: readonly FavorRole[] }[]

const roleEl = (s: StrengthResult, role: FavorRole): WuXing => ({ 用神: s.yong, 喜神: s.xi, 忌神: s.ji, 仇神: s.chou })[role]

const CHIP_CLASS = 'inline-block rounded-sm border border-border bg-card px-2 text-xs leading-5 text-foreground'

const SCENE_ICON: Record<SceneKey, LucideIcon> = { work: Briefcase, team: Users, relation: Heart, daily: House }

/** 舊版整張喜用神卡＝喜用神橫條＋生活場景分頁（單人頁改由 FavorBar 與 Tier 2 收合區分開呈現） */
export function StrengthCard({ chart, initialScene = 'work' }: { chart: Chart; initialScene?: SceneKey }) {
  return (
    <FavorBar chart={chart}>
      <SceneTabs scenes={yongshenGuide(analyzeStrength(chart), chart.hasTime).scenes} initial={initialScene} />
    </FavorBar>
  )
}

/**
 * Tier 1e 喜用神橫條（IA_SPEC §2.2）：身強弱 → 結論句 → 用／喜／忌／仇 → 特殊格局提示（請 AI 覆核）→ 判斷依據（收合）。
 * children 放在四格之後（舊版 StrengthCard 用來接場景分頁）。
 */
export function FavorBar({ chart, children, className }: { chart: Chart; children?: React.ReactNode; className?: string }) {
  const s = analyzeStrength(chart)
  const guide = yongshenGuide(s, chart.hasTime)
  const head = strengthHeadline(s, chart.hasTime)
  const hints = specialPatternHints(chart)
  return (
    <Panel className={className} testId="favor-bar">
      <SectionTitle aside={s.precision === 'low' ? <span className="text-foreground">時辰不明・精度較低</span> : `日主 ${s.dayMaster}${s.dayMasterWuXing}`}>
        喜用神
      </SectionTitle>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:gap-8">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span data-testid="strength-verdict" className={cn(STATUS_TAG_CLASS, 'font-medium text-foreground')}>
              <Verdict s={s} />
              {head.score !== null && (
                <>
                  ・<span data-testid="strength-score" className="tabular">{head.score} 分</span>
                </>
              )}
            </span>
            {head.notice && (
              <span data-testid="strength-no-score" className="text-xs text-muted-foreground">
                {head.notice}
              </span>
            )}
          </p>
          {guide.note && <p className="mt-2 text-xs text-muted-foreground">※ {guide.note}</p>}
          <p data-testid="favor-summary" className="mt-2 text-base leading-relaxed font-medium">
            {guide.summary.map((p, i) =>
              typeof p === 'string' ? (
                <span key={i}>{p}</span>
              ) : (
                <span key={i} className="mx-0.5 font-semibold" style={{ color: WX_COLOR[p.element] }}>
                  {p.element}
                </span>
              ),
            )}
          </p>
        </div>
        <div data-testid="strength-roles" className="grid content-center gap-4 border-t border-divider pt-3 sm:grid-cols-2 sm:gap-0 md:border-t-0 md:border-l md:pt-0 md:pl-7">
          {ROLE_GROUPS.map((g, i) => (
            <dl key={g.id} data-testid={`roles-${g.id}`} className={cn('grid content-start gap-1.5 text-sm', i > 0 && 'sm:border-l sm:border-divider sm:pl-6', i === 0 && 'sm:pr-6')}>
              <div className="mb-0.5 flex items-baseline gap-2 border-b border-divider pb-1.5">
                <span className="text-sm font-semibold">{g.title}</span>
                <span className="text-xs text-muted-foreground">{g.hint}</span>
              </div>
              {g.roles.map((role) => (
                <div key={role} className="grid grid-cols-[2.75rem_auto_1fr] items-center gap-x-2">
                  <dt className="text-xs text-muted-foreground">{role}</dt>
                  <dd><WxMark el={roleEl(s, role)} className="text-base" /></dd>
                  <dd className="text-xs text-muted-foreground">{ROLE_HINT[role]}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
      </div>
      {children}
      {hints.length > 0 && (
        <div data-testid="special-pattern-hints" className="mt-5 border-l-2 border-foreground pl-3 text-sm">
          <h4 className="text-xs font-semibold">疑似特殊格局提示（規則偵測，不下結論）</h4>
          <ul className="mt-1 space-y-0.5">
            {hints.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          <a href="#tier-natal" className="mt-1 inline-block text-xs font-medium underline underline-offset-4 hover:text-foreground">
            請 AI 覆核 ↓
          </a>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">※ 特殊格局需人工判讀。</p>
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
        <p className="mt-4 text-xs text-muted-foreground">※ 特殊格局（從格、專旺等）需人工判讀，這裡只用扶抑＋簡化調候。</p>
        <p className="mt-1 text-xs text-muted-foreground">※ {STRENGTH_DISCLAIMER}。</p>
      </Fold>
    </Panel>
  )
}

/** 方向 A：4 個生活場景分頁，一次只看 1 個；左 2/3 多靠近（用神＋喜神）、右 1/3 少碰（忌神），手機上下堆疊（單人頁 Tier 2 收合區重用） */
export function SceneTabs({ scenes, initial = 'work' }: { scenes: SceneGuide[]; initial?: SceneKey }) {
  const [active, setActive] = useState<SceneKey>(initial)
  return (
    <Tabs data-testid="favor-scenes" value={active} onValueChange={(v) => setActive(v as SceneKey)} className="mt-5 gap-0 border-t border-divider pt-4">
      <TabsList aria-label="生活場景" className="grid w-full grid-cols-2 group-data-horizontal/tabs:h-auto sm:flex sm:w-fit">
        {scenes.map((sc) => {
          const Icon = SCENE_ICON[sc.key]
          return (
            <TabsTrigger key={sc.key} value={sc.key} data-testid="scene-tab" data-scene={sc.key} className="h-8 px-3 text-[13px] data-active:font-semibold">
              <Icon aria-hidden className="size-3.5" />
              {sc.label}
            </TabsTrigger>
          )
        })}
      </TabsList>
      {scenes.map((sc) => (
        <TabsContent key={sc.key} value={sc.key} data-testid="scene-panel" data-scene={sc.key} className="mt-4 grid gap-4 md:grid-cols-3 md:gap-6">
          <section data-testid="scene-boost" className="min-w-0 md:col-span-2">
            <h4 className="text-xs text-muted-foreground">多靠近・補能量</h4>
            <ul>
              {sc.boost.map((it) => (
                <SceneRow key={it.role} item={it} />
              ))}
            </ul>
          </section>
          <section data-testid="scene-avoid" className="min-w-0 rounded-md bg-aside px-4 py-3 md:col-span-1">
            <h4 className="text-xs text-muted-foreground">少碰・減消耗</h4>
            <ul>
              <SceneRow item={sc.avoid} stacked label="忌神・主避" />
              {sc.avoidMinor && (
                <li data-testid="scene-item-minor" data-role="仇神" className="border-t border-divider pt-3 pb-1">
                  <p className="flex items-baseline gap-2">
                    <WxMark el={sc.avoidMinor.element} className="text-base leading-none" />
                    <span className="text-xs text-muted-foreground">仇神・次避</span>
                  </p>
                  <h5 className="mt-1.5 text-sm leading-snug font-semibold">{sc.avoidMinor.title}</h5>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{sc.avoidMinor.tip}</p>
                </li>
              )}
            </ul>
          </section>
        </TabsContent>
      ))}
      <div data-testid="scene-previews" className="mt-4 flex flex-wrap items-center gap-2 border-t border-divider pt-3 text-xs">
        <span className="text-muted-foreground">其他場景</span>
        {scenes
          .filter((sc) => sc.key !== active)
          .map((sc) => (
            <button
              key={sc.key}
              type="button"
              data-testid="scene-preview"
              data-scene={sc.key}
              onClick={() => setActive(sc.key)}
              className="inline-flex max-w-full cursor-pointer items-baseline gap-1.5 rounded-sm border px-2 py-1 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="shrink-0 font-medium text-foreground">{sc.label}</span>
              <span className="min-w-0 text-muted-foreground">{sc.preview}</span>
            </button>
          ))}
      </div>
    </Tabs>
  )
}

/** 一條建議：五行圓點＋五行字（唯一彩色）→ 粗體行動標題 → 中性灰膠囊 → 一句具體實作 */
function SceneRow({ item, stacked, label }: { item: SceneItem; stacked?: boolean; label?: string }) {
  return (
    <li data-testid="scene-item" data-role={item.role} className={cn('grid gap-x-4 gap-y-2 border-t border-divider py-3.5 first:border-t-0', !stacked && 'sm:grid-cols-[3.5rem_minmax(0,1fr)]')}>
      <div className={cn('flex items-baseline gap-2', !stacked && 'sm:flex-col sm:gap-0.5')}>
        <WxMark el={item.element} className="text-lg leading-none" />
        <span className={cn('text-xs text-muted-foreground', !stacked && 'sm:pl-3')}>{label ?? item.role}</span>
      </div>
      <div className="min-w-0">
        <h5 data-testid="scene-title" className="text-[15px] leading-snug font-semibold">{item.title}</h5>
        <ul aria-label="關鍵詞" className="mt-2 flex flex-wrap gap-1.5">
          {item.chips.map((c) => (
            <li key={c} data-testid="scene-chip" className={CHIP_CLASS}>
              {c}
            </li>
          ))}
        </ul>
        <p data-testid="scene-tip" className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.tip}</p>
      </div>
    </li>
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
