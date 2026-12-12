import { useState } from 'react'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { SCORE_DISCLAIMER, WU_XING } from '@/lib/rules'
import { buildGroupPrompt, buildPairPrompt } from '@/lib/prompt'
import type { GroupResult, PairResult } from '@/lib/synastry'
import { cn } from '@/lib/utils'
import { ElementRadar, ScoreLegend, WxChip, scoreColor } from './charts'
import { PairDetail, ScoreHero } from './PairDetail'
import { SaveReportButton } from './PairView'
import { CopyPromptButton, Panel, SectionTitle } from './shared'

export function GroupView({ g, onSaveReport }: { g: GroupResult; onSaveReport: () => void }) {
  const [open, setOpen] = useState<PairResult | null>(null)
  const n = g.members.length
  const best = [...g.pairs].sort((a, b) => b.score - a.score)[0]
  const worst = [...g.pairs].sort((a, b) => a.score - b.score)[0]
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-xs tracking-[0.12em] text-muted-foreground">群組合盤・{n} 人</p>
          <h2 className="text-2xl font-semibold">兩兩矩陣</h2>
          <p className="text-sm break-all text-muted-foreground">
            平均參考契合度 <span className="tabular font-medium text-foreground">{g.average}</span>
            {best && best !== worst && (
              <>
                ・最高 {best.a.name}×{best.b.name}（{best.score}）・最低 {worst.a.name}×{worst.b.name}（{worst.score}）
              </>
            )}
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap gap-2">
          <SaveReportButton onClick={onSaveReport} />
          <CopyPromptButton build={() => buildGroupPrompt(g)} />
        </div>
      </div>

      <Panel>
        <SectionTitle aside="點格子看該組完整明細">參考契合度矩陣</SectionTitle>
        <div className="overflow-x-auto">
          <table className="mx-auto border-separate" style={{ borderSpacing: 3 }}>
            <thead>
              <tr>
                <th />
                {g.members.map((m) => (
                  <th key={m.id} title={m.name} className="max-w-[6rem] truncate px-1 pb-1 align-bottom text-xs font-normal whitespace-nowrap text-muted-foreground">
                    {m.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.members.map((row, i) => (
                <tr key={row.id}>
                  <th title={row.name} className="max-w-[6rem] truncate pr-2 text-right text-xs font-normal whitespace-nowrap text-muted-foreground">
                    {row.name}
                  </th>
                  {g.members.map((col, j) => {
                    const r = g.matrix[i][j]
                    if (!r)
                      return (
                        <td key={col.id} className="size-14 rounded-md border border-dashed text-center text-xs text-muted-foreground sm:size-16">
                          —
                        </td>
                      )
                    const c = scoreColor(r.score)
                    return (
                      <td key={col.id} className="p-0">
                        <button
                          type="button"
                          onClick={() => setOpen(r)}
                          className="tabular flex size-14 items-center justify-center rounded-md text-base font-semibold transition-transform hover:scale-[1.04] focus-visible:outline-2 focus-visible:outline-ring sm:size-16 sm:text-xl"
                          style={{ background: c.bg, color: c.fg }}
                          title={`${r.a.name} × ${r.b.name}：${r.score}`}
                          aria-label={`${r.a.name} 與 ${r.b.name} 參考契合度 ${r.score}，點擊查看明細`}
                        >
                          {r.score}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex justify-center">
          <ScoreLegend />
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <SectionTitle aside="實線＝群組平均；淡線＝個人；虛線＝偏弱門檻">群組五行</SectionTitle>
          <ElementRadar
            shares={g.groupShares}
            missing={g.missing}
            members={g.members.map((m) => ({ name: m.name, shares: m.chart.shares }))}
          />
          <div className="mt-4 space-y-2 text-sm">
            <p>
              {g.missing.length ? (
                <>
                  群組偏弱：
                  {g.missing.map((el) => (
                    <WxChip key={el} el={el} className="mr-2 text-foreground" />
                  ))}
                </>
              ) : (
                '群組五行沒有明顯缺項。'
              )}
              {g.abundant.length > 0 && <span className="text-muted-foreground">　偏旺：{g.abundant.join('、')}</span>}
            </p>
          </div>
        </Panel>

        <Panel>
          <SectionTitle>誰補誰</SectionTitle>
          {g.flows.length === 0 && <p className="text-sm text-muted-foreground">每個人的五行都沒有明顯偏弱。</p>}
          <ul className="space-y-3 text-sm">
            {g.flows.map((f) => (
              <li key={f.element} className="grid grid-cols-[2.5rem_1fr] gap-2">
                <WxChip el={f.element} className="text-base" />
                <div>
                  <span className="text-muted-foreground">偏弱：</span>
                  {f.receivers.join('、')}
                  <br />
                  {f.givers.length ? (
                    <>
                      <span className="text-muted-foreground">可補者：</span>
                      <span className="text-foreground">{f.givers.join('、')}</span>
                    </>
                  ) : (
                    <span className="text-foreground">群組內無人偏旺，屬共同課題</span>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-6">
            <SectionTitle aside="依十神結構・趣味參考">群組角色</SectionTitle>
            <ul className="space-y-2.5">
              {g.roles.map((r) => (
                <li key={r.id} className="flex items-baseline gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate" title={r.name}>{r.name}</span>
                  <span className="rounded-sm border px-2 py-0.5">{r.role}</span>
                  <span className="hidden w-48 text-xs text-muted-foreground sm:inline">{r.desc}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">角色取十神五大類（比劫、食傷、財、官殺、印）權重最高者，純屬趣味參考。</p>
          </div>
        </Panel>
      </div>

      <Panel>
        <SectionTitle>各人五行占比</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="py-2 text-left font-normal">人物</th>
                {WU_XING.map((el) => (
                  <th key={el} className="py-2 font-normal"><WxChip el={el} /></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.members.map((m) => (
                <tr key={m.id} className="border-b border-divider last:border-0">
                  <td className="max-w-[8rem] truncate py-2" title={m.name}>{m.name}</td>
                  {WU_XING.map((el) => (
                    <td
                      key={el}
                      className={cn(
                        'tabular py-2 text-center',
                        m.chart.weak.includes(el) && 'text-foreground',
                        m.chart.strong.includes(el) && 'font-medium',
                      )}
                    >
                      {Math.round(m.chart.shares[el] * 100)}%
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t text-muted-foreground">
                <td className="py-2">群組平均</td>
                {WU_XING.map((el) => (
                  <td key={el} className={cn('tabular py-2 text-center', g.missing.includes(el) && 'text-foreground')}>
                    {Math.round(g.groupShares[el] * 100)}%
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>
      <p className="text-xs text-muted-foreground">※ {SCORE_DISCLAIMER}。</p>

      <Drawer open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DrawerContent className="max-h-[92vh] bg-background">
          {open && (
            <div className="mx-auto w-full max-w-5xl overflow-y-auto px-4 pb-8 sm:px-6">
              <DrawerHeader className="px-0">
                <DrawerTitle className="text-xl font-semibold break-all" title={`${open.a.name} × ${open.b.name}`}>
                  {open.a.name} × {open.b.name}
                </DrawerTitle>
                <DrawerDescription>{SCORE_DISCLAIMER}</DrawerDescription>
              </DrawerHeader>
              <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <ScoreHero r={open} compact />
                <CopyPromptButton build={() => buildPairPrompt(open)} />
              </div>
              <PairDetail r={open} />
            </div>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  )
}
