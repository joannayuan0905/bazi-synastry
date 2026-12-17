import { useEffect, useMemo, useState } from 'react'
import { Copy, Download, KeyRound, RefreshCw, Settings2, Sparkles, Square, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAiConfig, useAiReading, useOpenAiSettings } from '@/lib/aiHooks'
import type { ReadingState } from '@/lib/aiReading'
import { readingKey } from '@/lib/llmCache'
import { PROVIDERS, isReady, modelShortName } from '@/lib/llmConfig'
import type { KeyTag } from '@/lib/llmPayload'
import { promptText, type PromptRequest } from '@/lib/prompt'
import { readingFileName, readingMarkdown, type ReadingExport } from '@/lib/readingExport'
import type { LensId } from '@/lib/relationshipLens'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Panel, copyText } from './shared'
import { SafeMarkdown } from './SafeMarkdown'

const fmtTime = (ms: number) => new Date(ms).toLocaleString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })

/** 複製按鈕的動作：內容＝promptText(request)，與站內送出的 system＋user 同一份 */
export async function copyProPrompt(request: PromptRequest, toastLabel?: string) {
  await copyText(promptText(request))
  toast.success(toastLabel ? `已複製 ${toastLabel}` : '已複製', { description: '可直接貼進 Claude／ChatGPT／Gemini' })
}

export function CopyProPromptButton({
  request,
  variant = 'outline',
  label = '一鍵複製專業論命 Prompt',
  toastLabel,
  className,
  disabled,
}: {
  request: PromptRequest | null
  variant?: 'default' | 'outline' | 'ghost'
  label?: string
  /** 例如「2026 年流年 Prompt」→ toast「已複製 2026 年流年 Prompt」 */
  toastLabel?: string
  className?: string
  disabled?: boolean
}) {
  return (
    <Button
      variant={variant}
      data-testid="copy-pro-prompt"
      className={cn('h-auto min-h-9 max-w-full gap-2 whitespace-normal text-left', className)}
      disabled={disabled || !request}
      onClick={() => request && copyProPrompt(request, toastLabel)}
    >
      <Copy className="size-4" />
      {label}
    </Button>
  )
}

export const TRUNCATED_TEXT = '輸出達到上限被截斷，內容不完整、未存入快取。請到設定調高輸出上限，或改用較高階模型後重新生成。'

function waitedText(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000))
  if (sec < 60) return `已等待 ${sec} 秒`
  if (sec < 3600) return `已等待 ${Math.floor(sec / 60)} 分 ${String(sec % 60).padStart(2, '0')} 秒`
  const min = Math.floor(sec / 60) % 60
  return `已等待 ${Math.floor(sec / 3600)} 小時${min ? ` ${String(min).padStart(2, '0')} 分` : ''}`
}

/** 已送出、還沒有正文：顯示思考中與每秒跳動的已等待時間（停止鈕在主鈕位置，隨時可按） */
function Thinking({ since, model }: { since: number; model?: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <p role="status" data-testid="ai-thinking" className="text-xs text-muted-foreground">
      模型思考中…{model && `・${modelShortName(model)}`}・
      <span aria-hidden data-testid="ai-waited">
        {waitedText(now - since)}
      </span>
    </p>
  )
}

export function Status({ s, onRetry, onSettings, fallbackLabel }: { s: ReadingState; onRetry: () => void; onSettings?: () => void; fallbackLabel?: string }) {
  const meta = s.meta
  if (s.phase === 'checking') return <p className="text-xs text-muted-foreground">讀取本機快取…</p>
  if (s.phase === 'streaming' && !s.text && meta) return <Thinking since={meta.createdAt} model={meta.model} />
  if (s.phase === 'streaming') return <p role="status" className="text-xs text-muted-foreground">生成中・{meta && modelShortName(meta.model)}</p>
  if (s.phase === 'done' && meta)
    return (
      <>
        <p data-testid="ai-meta" className="text-xs text-muted-foreground">
          {meta.fromCache ? `快取結果${fallbackLabel ?? ''}` : meta.saved ? '已快取' : meta.saved === false ? '未存入快取' : '快取寫入中…'}・{modelShortName(meta.model)}・<span className="whitespace-nowrap">{fmtTime(meta.createdAt)}</span>
        </p>
        {meta.saved === false && (
          <p role="alert" data-testid="ai-save-failed" className="mt-1 border-l-2 border-foreground/60 pl-3 text-sm font-medium">
            未能存入本機快取，建議先複製或下載 .md 保存
          </p>
        )}
      </>
    )
  if (s.phase === 'truncated')
    return (
      <div role="alert" data-testid="ai-truncated" className="space-y-1 border-l-2 border-foreground/60 pl-3 text-sm">
        <p className="font-medium">{TRUNCATED_TEXT}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant="outline" className="gap-1" onClick={onRetry}>
            <RefreshCw className="size-3.5" />
            重新生成
          </Button>
          {onSettings && (
            <Button size="sm" variant="outline" className="gap-1" onClick={onSettings}>
              <Settings2 className="size-3.5" />
              開設定
            </Button>
          )}
        </div>
      </div>
    )
  if (s.phase === 'stopped' || s.phase === 'error')
    return (
      <div role="alert" data-testid="ai-error" className="space-y-1 border-l-2 border-foreground/60 pl-3 text-sm">
        <p className="font-medium wrap-break-word">{s.phase === 'stopped' ? '生成已中斷，未儲存快取' : s.error?.message}</p>
        {s.error?.detail && <p className="text-xs break-all text-muted-foreground">服務回應：{s.error.detail}</p>}
        <Button size="sm" variant="outline" className="mt-1 gap-1" onClick={onRetry}>
          <RefreshCw className="size-3.5" />
          重試
        </Button>
      </div>
    )
  return null
}

/** 有結果（剛生成、快取載入或截斷的半篇）時才出現：複製全文、下載 .md；截斷時 .md 標註不完整 */
export function ResultTools({ s, names, lens }: { s: ReadingState; names: string[]; lens?: LensId }) {
  if ((s.phase !== 'done' && s.phase !== 'truncated') || !s.meta) return null
  const r: ReadingExport = { names, lens, provider: s.meta.provider, model: s.meta.model, createdAt: s.meta.createdAt, text: s.text, truncated: s.phase === 'truncated' }
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([readingMarkdown(r)], { type: 'text/markdown;charset=utf-8' }))
    a.download = readingFileName(r)
    a.click()
    URL.revokeObjectURL(a.href)
  }
  return (
    <>
      <Button
        variant="outline"
        data-testid="ai-copy-reading"
        className="gap-1.5"
        onClick={async () => {
          await copyText(readingMarkdown(r))
          toast.success('已複製解盤')
        }}
      >
        <Copy className="size-3.5" />
        複製解盤
      </Button>
      <Button variant="outline" data-testid="ai-download-md" className="gap-1.5" onClick={download}>
        <Download className="size-3.5" />
        下載 .md
      </Button>
    </>
  )
}

/**
 * AI 深度解盤卡片（單人／雙人共用）。
 * 未設定 Key：客觀關鍵標籤＋一鍵複製 Prompt＋設定 Key；已設定：串流、停止、重新生成、快取標示。
 */
export function AiReadingCard({
  title,
  action,
  names,
  request,
  scope,
  lens,
  keyTags,
}: {
  title: string
  action: string
  /** 對象姓名（下載檔名與 .md 標題用） */
  names: string[]
  request: PromptRequest
  scope: string
  lens?: LensId
  keyTags: KeyTag[]
}) {
  const config = useAiConfig()
  const openSettings = useOpenAiSettings()
  const ready = isReady(config)
  const key = useMemo(() => readingKey({ scope, lens, provider: config.provider, model: config.model, request }), [scope, lens, config.provider, config.model, request])
  const target = useMemo(() => (ready ? { key, scope, lens, config, request } : null), [ready, key, scope, lens, config, request])
  const { state, ctrl } = useAiReading(target, key)
  const streaming = state.phase === 'streaming'
  const hasResult = state.phase === 'done'
  const generate = () => ctrl.generate()
  const clear = async () => {
    await ctrl.clearScope()
    toast.success('已清除本盤快取')
  }

  return (
    <Panel>
      <section data-testid="ai-reading" data-mode={request.mode} data-phase={state.phase} aria-labelledby={`ai-title-${request.mode}`}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b pb-2">
          <h3 id={`ai-title-${request.mode}`} className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="size-4" />
            {title}
          </h3>
          <p className="text-xs text-muted-foreground">AI 全局綜合解讀（可能依特殊格局覆核上方規則初判）</p>
        </div>

        <dl data-testid="ai-key-tags" className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {keyTags.map((t) => (
            <div key={t.label} className="grid grid-cols-[4.5rem_1fr] gap-x-2">
              <dt className="text-xs leading-5 text-muted-foreground">{t.label}</dt>
              <dd className="min-w-0 font-medium">{t.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!ready ? (
            <>
              <CopyProPromptButton request={request} variant="default" />
              <Button variant="outline" data-testid="ai-setup" className="h-auto min-h-9 gap-2 whitespace-normal" onClick={openSettings}>
                <KeyRound className="size-4" />
                設定自己的 API Key（站內直接解盤）
              </Button>
            </>
          ) : streaming ? (
            <Button variant="outline" data-testid="ai-stop" className="gap-1.5" disabled={!state.stopReady} onClick={() => ctrl.stop()}>
              <Square className="size-3.5 fill-current" />
              停止生成
            </Button>
          ) : (
            <>
              <Button data-testid="ai-generate" className="gap-1.5" disabled={state.phase === 'checking'} onClick={generate}>
                {hasResult ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />}
                {hasResult ? '重新生成' : action}
              </Button>
              <ResultTools s={state} names={names} lens={lens} />
              <CopyProPromptButton request={request} />
              {hasResult && (
                <Button variant="ghost" data-testid="ai-clear-cache" className="gap-1.5 text-muted-foreground" onClick={clear}>
                  <Trash2 className="size-3.5" />
                  清除本盤快取
                </Button>
              )}
            </>
          )}
        </div>

        {(ready || state.phase === 'stopped') && (
          <div className="mt-3">
            <Status s={state} onRetry={ready ? generate : openSettings} onSettings={openSettings} />
          </div>
        )}

        {state.text && (
          <div aria-live="polite" aria-busy={streaming} data-testid="ai-output" className="mt-4 border-t border-divider pt-4 text-sm">
            <SafeMarkdown text={state.text} />
          </div>
        )}

        <p className="mt-4 text-xs text-muted-foreground">
          ※ AI 解讀僅供參考，客觀四柱以上方排盤表為準
          {ready && `・目前模型：${PROVIDERS[config.provider].label} ${config.model}`}
        </p>
      </section>
    </Panel>
  )
}
