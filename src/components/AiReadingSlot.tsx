/**
 * 單人頁三區共用的 AI 深解卡（IA_SPEC §2.4、§3.8–§3.10；版面依 DESIGN_AI_BLOCKS.md §3）。
 * - AiReadingSlot：接 useAiReading（背景 job 的 view），算出 target 與展開狀態
 * - AiReadingSlotView：純畫面，吃 state，方便以靜態渲染測試各狀態
 * 雙人頁仍用 AiReadingCard，不受影響。
 */
import { useMemo, useState } from 'react'
import { Briefcase, Coins, Copy, Download, Heart, KeyRound, Moon, MoreHorizontal, RefreshCw, Sparkles, Square, Trash2, Users, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAiConfig, useAiReading, useOpenAiSettings } from '@/lib/aiHooks'
import type { ReadingState } from '@/lib/aiReading'
import { readingKey } from '@/lib/llmCache'
import { isReady, type AiConfig } from '@/lib/llmConfig'
import type { PromptRequest, ReadingKind } from '@/lib/prompt'
import { readingFileName, readingMarkdown, type ReadingExport } from '@/lib/readingExport'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { CopyProPromptButton, ResultTools, Status } from './AiReadingCard'
import { SafeMarkdown } from './SafeMarkdown'
import { Fold, copyText } from './shared'

export type ScopeLabel = '一生' | '十年' | '一年'

export interface AiReadingSlotProps {
  kind: ReadingKind
  scopeLabel: ScopeLabel
  /** 鈕上對象文字：'本命' | '乙酉大運（2023–2032）' | '2026 年（逐月行動手冊）' */
  targetLabel: string
  names: string[]
  /** null＝不可生成（超出 1901–2099） */
  request: PromptRequest | null
  scope: string
  slot: string
  size: 'lg' | 'md'
  variant: 'solid' | 'outline'
  /** ai-model-hint */
  hint?: React.ReactNode
  /** request 為 null 時顯示的說明 */
  unavailable?: string
  /** 卡底的收合區（本命：規則版生活場景建議、規則版性格速寫） */
  footer?: React.ReactNode
  children: (state: ReadingState) => React.ReactNode
}

const TITLE: Record<ReadingKind, string> = { natal: '本命＋一生大運鳥瞰', dayun: '十年大運深解', liunian: '流年逐月行動手冊' }
const COPY_LABEL: Record<ReadingKind, (t: string) => string> = {
  natal: () => '複製本命 Prompt',
  dayun: () => '複製大運 Prompt',
  liunian: () => '複製流年 Prompt',
}
export const LONG_HINT = '內容較長，建議貼到支援長文的模型'
export const AI_DISCLAIMER = 'AI 解讀僅供參考，客觀四柱以上方排盤為準'

/** 收合時的單行摘要：第一段（略過標題）前 60 字 */
export function summaryLine(text: string): string {
  const line = text
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .map((l) => l.replace(/^[>\-*\d.\s]+/, '').replace(/\*\*/g, '').trim())
    .find(Boolean)
  return line ? [...line].slice(0, 60).join('') : ''
}

/** 主鈕（已設 Key）：第一次「深解…」、有結果或截斷後「重新深解…」 */
export function generateLabel(kind: ReadingKind, targetLabel: string, again: boolean): string {
  if (kind === 'natal') return again ? '重新深解本命' : '開始本命深解'
  return `${again ? '重新深解' : '深解'} ${targetLabel}`
}

/** 無 Key 時主鈕：「複製本命 Prompt」「複製 乙酉大運 Prompt」「複製 2026 年流年 Prompt」 */
export function copyMainLabel(kind: ReadingKind, targetLabel: string): string {
  if (kind === 'natal') return '複製本命 Prompt'
  if (kind === 'dayun') return `複製 ${targetLabel.replace(/（.*$/, '')} Prompt`
  return `複製 ${targetLabel.replace(/（.*$/, '').replace(/\s*年$/, ' 年')}流年 Prompt`
}

/* ───────────── 展開狀態（§2.4） ───────────── */

interface OpenView {
  key: string | null
  manual: boolean | null
  sawStream: boolean
}

function useOpenState(key: string | null, phase: ReadingState['phase']) {
  const [v, setV] = useState<OpenView>({ key, manual: null, sawStream: false })
  let view = v
  if (v.key !== key) {
    view = { key, manual: null, sawStream: false }
    setV(view)
  } else if (phase === 'streaming' && !v.sawStream) {
    view = { ...v, sawStream: true }
    setV(view)
  }
  const auto = phase === 'streaming' || (view.sawStream && (phase === 'done' || phase === 'truncated' || phase === 'stopped' || phase === 'error'))
  const open = view.manual ?? auto
  return [open, () => setV({ ...view, manual: !open })] as const
}

/* ───────────── 容器 ───────────── */

export function AiReadingSlot(props: AiReadingSlotProps) {
  const config = useAiConfig()
  const openSettings = useOpenAiSettings()
  const ready = isReady(config)
  const { request, scope, slot } = props
  const key = useMemo(() => (request ? readingKey({ scope, slot, provider: config.provider, model: config.model, request }) : null), [request, scope, slot, config.provider, config.model])
  const target = useMemo(() => (ready && request && key ? { key, scope, slot, config, request } : null), [ready, request, key, scope, slot, config])
  const { state, ctrl } = useAiReading(target, key)
  const [open, toggle] = useOpenState(key, state.phase)
  return (
    <AiReadingSlotView
      {...props}
      ready={ready}
      config={config}
      state={state}
      open={open}
      onToggle={toggle}
      onGenerate={() => ctrl.generate()}
      onStop={() => ctrl.stop()}
      onClear={async () => {
        await ctrl.clearSlot()
        toast.success('已清除這篇解盤')
      }}
      onSettings={openSettings}
    />
  )
}

export interface AiReadingSlotViewProps extends AiReadingSlotProps {
  ready: boolean
  config: AiConfig
  state: ReadingState
  open: boolean
  onToggle: () => void
  onGenerate: () => void
  onStop: () => void
  onClear: () => void
  onSettings: () => void
}

function exportOf(s: ReadingState, names: string[]): ReadingExport | null {
  if ((s.phase !== 'done' && s.phase !== 'truncated') || !s.meta) return null
  return { names, provider: s.meta.provider, model: s.meta.model, createdAt: s.meta.createdAt, text: s.text, truncated: s.phase === 'truncated' }
}

function download(r: ReadingExport) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([readingMarkdown(r)], { type: 'text/markdown;charset=utf-8' }))
  a.download = readingFileName(r)
  a.click()
  URL.revokeObjectURL(a.href)
}

/** 「⋯」選單：複製解盤、下載 .md、重新生成、清除這篇解盤 */
function MoreMenu({ s, names, onGenerate, onClear, canGenerate }: { s: ReadingState; names: string[]; onGenerate: () => void; onClear: () => void; canGenerate: boolean }) {
  const [open, setOpen] = useState(false)
  const r = exportOf(s, names)
  const item = 'flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-sm hover:bg-muted disabled:opacity-50'
  return (
    <div className="relative">
      <Button variant="ghost" size="icon" data-testid="ai-more" aria-label="更多動作" aria-haspopup="menu" aria-expanded={open} className="h-11 w-10 sm:size-8" onClick={() => setOpen(!open)}>
        <MoreHorizontal className="size-4" strokeWidth={1.5} />
      </Button>
      {open && (
        <div role="menu" className="absolute top-full left-0 z-20 mt-1 w-44 rounded-md border bg-card p-1" onClick={() => setOpen(false)}>
          <button type="button" role="menuitem" className={item} disabled={!r} onClick={async () => r && (await copyText(readingMarkdown(r)), toast.success('已複製解盤'))}>
            <Copy className="size-3.5" strokeWidth={1.5} />
            複製解盤
          </button>
          <button type="button" role="menuitem" className={item} disabled={!r} onClick={() => r && download(r)}>
            <Download className="size-3.5" strokeWidth={1.5} />
            下載 .md
          </button>
          <button type="button" role="menuitem" className={item} disabled={!canGenerate} onClick={onGenerate}>
            <RefreshCw className="size-3.5" strokeWidth={1.5} />
            重新生成
          </button>
          <button type="button" role="menuitem" data-testid="ai-clear-cache" className={item} disabled={s.phase !== 'done'} onClick={onClear}>
            <Trash2 className="size-3.5" strokeWidth={1.5} />
            清除這篇解盤
          </button>
        </div>
      )}
    </div>
  )
}

export function AiReadingSlotView(p: AiReadingSlotViewProps) {
  const { kind, state: s, ready, request, open } = p
  const streaming = s.phase === 'streaming'
  const hasText = !!s.text
  const again = s.phase === 'done' || s.phase === 'truncated'
  const mainSize = p.size === 'lg' ? 'h-11 text-[15px] font-semibold sm:h-10' : 'h-11 text-sm font-semibold sm:h-9'
  const mainVariant = p.variant === 'solid' ? 'default' : 'outline'
  const fallbackLabel = s.meta?.fallback ? (s.meta.model !== p.config.model ? '（舊模型）' : '（較早產生）') : undefined
  const copyLabel = copyMainLabel(kind, p.targetLabel)

  return (
    <section
      data-testid="ai-reading"
      data-kind={kind}
      data-phase={s.phase}
      data-open={open}
      data-slot={p.slot}
      aria-labelledby={`ai-title-${kind}`}
      className={cn(kind === 'natal' ? 'rounded-[10px] border border-t-2 border-t-primary bg-card px-3.5 py-3.5 sm:px-5 sm:py-4' : 'border-t border-border pt-4')}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id={`ai-title-${kind}`} className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <Sparkles className="size-4" strokeWidth={1.5} aria-hidden />
          {TITLE[kind]}
        </h3>
        <span data-testid="ai-scope-label" className="inline-block rounded-sm border border-border bg-muted px-1.5 text-xs leading-5 text-muted-foreground">
          範圍・{p.scopeLabel}
        </span>
      </header>
      {kind === 'natal' && <p className="mt-1 text-xs text-muted-foreground">性格、天生賽道、喜用神覆核與特殊格局，加上一生大運節奏；解盤依據：上方排盤</p>}

      {/* 入口鈕列：左＝主鈕＋複製 Prompt＋⋯；右＝快取資訊＋複製／下載＋收合 */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-1 gap-y-2 sm:gap-x-4">
        <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
          {!ready ? (
            <CopyProPromptButton
              request={request}
              variant="default"
              label={copyLabel}
              toastLabel={copyLabel.replace(/^複製\s*/, '')}
              className={cn('w-full justify-center sm:w-auto', mainSize)}
            />
          ) : streaming ? (
            <Button variant="outline" data-testid="ai-stop" className={cn('w-full gap-1.5 sm:w-auto', mainSize)} disabled={!s.stopReady} onClick={p.onStop}>
              <Square className="size-3.5 fill-current" />
              停止生成
            </Button>
          ) : (
            <Button data-testid="ai-generate" variant={mainVariant} className={cn('w-full gap-1.5 px-4 sm:w-auto', mainSize)} disabled={!request || s.phase === 'checking'} onClick={p.onGenerate}>
              {again ? <RefreshCw className="size-4" strokeWidth={1.5} /> : <Sparkles className="size-4" strokeWidth={1.5} />}
              {generateLabel(kind, p.targetLabel, again)}
            </Button>
          )}
          {ready && <CopyProPromptButton request={request} variant="ghost" label={COPY_LABEL[kind](p.targetLabel)} toastLabel={copyLabel.replace(/^複製\s*/, '')} className="min-h-8 px-2 font-normal sm:px-2.5" />}
          {ready && <MoreMenu s={s} names={p.names} onGenerate={p.onGenerate} onClear={p.onClear} canGenerate={!!request && !streaming && s.phase !== 'checking'} />}
        </div>
        {ready && (hasText || s.phase === 'checking') && (
          <div className="ml-auto flex flex-wrap items-center gap-2 text-xs sm:ml-0">
            <span className="hidden gap-2 sm:inline-flex [&_button]:h-7 [&_button]:font-normal">
              <ResultTools s={s} names={p.names} />
            </span>
            {hasText && (
              <Button variant="ghost" size="sm" data-testid="ai-toggle" aria-expanded={open} className="h-7 px-2 font-normal sm:px-2.5" onClick={p.onToggle}>
                {open ? '收合' : '展開'}
              </Button>
            )}
          </div>
        )}
      </div>

      {!ready && (
        <div className="mt-2 space-y-1 text-xs text-muted-foreground">
          <p data-testid="ai-long-hint">{LONG_HINT}</p>
          {kind === 'natal' ? (
            <Button variant="outline" data-testid="ai-setup" className="mt-1 h-auto min-h-9 gap-2 whitespace-normal text-sm" onClick={p.onSettings}>
              <KeyRound className="size-4" strokeWidth={1.5} />
              設定自己的 API Key（站內直接解盤）
            </Button>
          ) : (
            <p>
              <button type="button" data-testid="ai-setup-link" className="cursor-pointer underline underline-offset-4 hover:text-foreground" onClick={p.onSettings}>
                設定 API Key
              </button>
              ，就能在站內直接深解
            </p>
          )}
        </div>
      )}
      {!request && p.unavailable && (
        <p data-testid="ai-unavailable" className="mt-2 text-xs text-muted-foreground">
          {p.unavailable}
        </p>
      )}
      {p.hint && <div className="mt-2 text-xs text-muted-foreground">{p.hint}</div>}

      {(ready || s.phase === 'stopped') && (
        <div className="mt-2">
          <Status s={s} onRetry={ready ? p.onGenerate : p.onSettings} onSettings={p.onSettings} fallbackLabel={fallbackLabel} />
        </div>
      )}

      {hasText && !open && (
        <p data-testid="ai-summary-line" className="mt-3 truncate text-sm text-muted-foreground">
          {summaryLine(s.text)}
        </p>
      )}

      {streaming && !hasText && (
        <div aria-hidden className="mt-4 space-y-2">
          {[92, 100, 84, 60].map((w) => (
            <div key={w} className="h-3 rounded-sm bg-[#EEF0F3] dark:bg-muted" style={{ width: `${w}%` }} />
          ))}
        </div>
      )}

      {hasText && open && (
        <div aria-live="polite" aria-busy={streaming} data-testid="ai-output" className="mt-4 border-t border-divider pt-4">
          {streaming ? <SafeMarkdown text={s.text} /> : p.children(s)}
        </div>
      )}

      {p.footer && <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 border-t border-divider pt-3">{p.footer}</div>}

      <p className="mt-4 text-xs text-muted-foreground">
        ※ {AI_DISCLAIMER}
        {kind === 'liunian' && '；健康章為作息與壓力管理提醒，不是醫療診斷'}
      </p>
    </section>
  )
}

/** 高階模型建議（只提示、不自動切換）；目前已是 Fable 時不顯示 */
export const HIGH_MODEL = 'claude-fable-5-2'
export function ModelHint({ text }: { text: string }) {
  const config = useAiConfig()
  const openSettings = useOpenAiSettings()
  if (config.model === HIGH_MODEL) return null
  return (
    <p data-testid="ai-model-hint" className="text-xs text-muted-foreground">
      {text}・
      <button type="button" className="cursor-pointer underline underline-offset-4 hover:text-foreground" onClick={openSettings}>
        開設定
      </button>
    </p>
  )
}

/* ───────────── 結果容器（DESIGN_AI_BLOCKS §3.3；解析失敗一律退回全文） ───────────── */

export interface Chapter {
  title: string
  body: string
}

/** 依「## 」切章；回傳章節陣列（章前文字放進 lead） */
export function splitChapters(text: string): { lead: string; chapters: Chapter[] } {
  const parts = text.split(/^##\s+/m)
  const lead = parts[0].trim()
  const chapters = parts.slice(1).map((p) => {
    const i = p.indexOf('\n')
    return { title: (i < 0 ? p : p.slice(0, i)).trim(), body: i < 0 ? '' : p.slice(i + 1).trim() }
  })
  return { lead, chapters }
}

/** 結構化顯示的條件：完整生成、章數正確；否則一律全文（不吞內容） */
function parsed(s: ReadingState, n: number) {
  if (s.phase !== 'done') return null
  const r = splitChapters(s.text)
  return r.chapters.length === n ? r : null
}

const chapterNo = (i: number) => <span className="mr-2 text-xs font-normal text-[#6B7280] dark:text-muted-foreground tabular">{i + 1}</span>

function ChapterBlock({ c, i, id }: { c: Chapter; i: number; id?: string }) {
  return (
    <section id={id} className="scroll-mt-20">
      <h4 className="text-[15px] font-semibold">
        {chapterNo(i)}
        {c.title}
      </h4>
      <div className="mt-1.5 text-[15px] leading-[1.8]">
        <SafeMarkdown text={c.body} />
      </div>
    </section>
  )
}

/** 第一段（摘要）：2px 前景色左線 */
function Summary({ body }: { body: string }) {
  const first = body.split(/\n\s*\n/)[0] ?? ''
  return (
    <div data-testid="ai-result-summary" className="border-l-2 border-primary pl-3 text-base leading-relaxed font-semibold sm:text-[16.5px]">
      <SafeMarkdown text={first} />
    </div>
  )
}

export function FullText({ s }: { s: ReadingState }) {
  return (
    <div data-testid="ai-fulltext" className="max-w-[760px] text-[15px] leading-[1.8]">
      <SafeMarkdown text={s.text} />
    </div>
  )
}

/** A 本命：左 150px 章節錨點欄（桌機 sticky）＋右側正文 */
export function NatalResult({ s }: { s: ReadingState }) {
  const r = parsed(s, 6)
  if (!r) return <FullText s={s} />
  return (
    <div data-testid="ai-result-natal" className="space-y-4">
      <Summary body={r.chapters[0].body} />
      <div className="grid gap-6 sm:grid-cols-[150px_minmax(0,1fr)]">
        <nav aria-label="章節" className="hidden sm:block">
          <ol className="sticky top-4 space-y-1.5 text-xs">
            {r.chapters.map((c, i) => (
              <li key={c.title}>
                <a href={`#ai-natal-${i + 1}`} className="block border-l-2 border-transparent pl-2 text-muted-foreground hover:border-foreground hover:text-foreground">
                  {i + 1} {c.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="max-w-[760px] space-y-5">
          {r.chapters.map((c, i) => (
            <ChapterBlock key={c.title} c={c} i={i} id={`ai-natal-${i + 1}`} />
          ))}
        </div>
      </div>
    </div>
  )
}

/** B 大運：摘要 → 三欄（攻守｜四個戰場｜關鍵年份）→ 3 個佈局建議；大運與原局的作用收合 */
export function DaYunResult({ s }: { s: ReadingState }) {
  const r = parsed(s, 6)
  if (!r) return <FullText s={s} />
  const [theme, effect, stance, fields, years, plan] = r.chapters
  return (
    <div data-testid="ai-result-dayun" className="space-y-5">
      <Summary body={theme.body} />
      <ChapterBlock c={theme} i={0} />
      <div className="grid gap-5 md:grid-cols-3 md:gap-6">
        <ChapterBlock c={stance} i={2} />
        <ChapterBlock c={fields} i={3} />
        <ChapterBlock c={years} i={4} />
      </div>
      <ChapterBlock c={plan} i={5} />
      <Fold summary={`命理依據（${effect.title}）`}>
        <ChapterBlock c={effect} i={1} />
      </Fold>
    </div>
  )
}

const FACETS: { label: string; icon: LucideIcon }[] = [
  { label: '工作轉職', icon: Briefcase },
  { label: '財運資源', icon: Coins },
  { label: '感情婚姻', icon: Heart },
  { label: '家庭人際', icon: Users },
  { label: '健康心態', icon: Moon },
]

/** C 流年：定調 → 互動 → 五面向分頁（分區／全文）→ 十二個月 → 3 件優先行動（勾選只存畫面狀態） */
export function LiuNianResult({ s }: { s: ReadingState }) {
  const [mode, setMode] = useState<'tabs' | 'all'>('tabs')
  const [checked, setChecked] = useState<Record<number, boolean>>({})
  const r = parsed(s, 9)
  if (!r) return <FullText s={s} />
  const ch = r.chapters
  const facets = ch.slice(2, 7)
  const actions = ch[8].body
    .split('\n')
    .map((l) => /^\s*(?:[-*]|\d+[.、）)])\s+(.+)$/.exec(l)?.[1])
    .filter((x): x is string => !!x)
  return (
    <div data-testid="ai-result-liunian" className="space-y-5">
      <Summary body={ch[0].body} />
      <ChapterBlock c={ch[0]} i={0} />
      <ChapterBlock c={ch[1]} i={1} />
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[15px] font-semibold">五個面向</h4>
          <div role="group" aria-label="檢視方式" className="inline-flex rounded-md border p-0.5 text-xs">
            {(['tabs', 'all'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={cn('cursor-pointer rounded-sm px-2 py-1', mode === m ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground')}
              >
                {m === 'tabs' ? '分區檢視' : '全文閱讀'}
              </button>
            ))}
          </div>
        </div>
        {mode === 'tabs' ? (
          <Tabs defaultValue="0" className="mt-2 gap-0">
            <TabsList variant="line" aria-label="五個面向" className="w-full justify-start overflow-x-auto">
              {facets.map((c, i) => {
                const Icon = FACETS[i].icon
                return (
                  <TabsTrigger key={c.title} value={String(i)} className="flex-none px-3 text-[13px]">
                    <Icon aria-hidden className="size-3.5" strokeWidth={1.5} />
                    {FACETS[i].label}
                  </TabsTrigger>
                )
              })}
            </TabsList>
            {facets.map((c, i) => (
              <TabsContent key={c.title} value={String(i)} className="mt-3">
                <ChapterBlock c={c} i={i + 2} />
              </TabsContent>
            ))}
          </Tabs>
        ) : (
          <div className="mt-3 space-y-5">
            {facets.map((c, i) => (
              <ChapterBlock key={c.title} c={c} i={i + 2} />
            ))}
          </div>
        )}
      </div>
      <ChapterBlock c={ch[7]} i={7} />
      <section>
        <h4 className="text-[15px] font-semibold">
          {chapterNo(8)}
          {ch[8].title}
        </h4>
        {actions.length ? (
          <ul className="mt-2 space-y-2 text-[15px] leading-relaxed">
            {actions.map((a, i) => (
              <li key={a}>
                <label className="flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0 accent-foreground"
                    checked={!!checked[i]}
                    onChange={(e) => setChecked({ ...checked, [i]: e.target.checked })}
                  />
                  <span className={cn(checked[i] && 'text-muted-foreground line-through')}>
                    <SafeMarkdown text={a} />
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-1.5 text-[15px] leading-[1.8]">
            <SafeMarkdown text={ch[8].body} />
          </div>
        )}
      </section>
    </div>
  )
}
