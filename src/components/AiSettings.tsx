import { useState } from 'react'
import { Eraser, PlugZap } from 'lucide-react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAiConfig, useIsDesktop } from '@/lib/aiHooks'
import { MIN_OUTPUT_TOKENS } from '@/lib/rules'
import { testConnection, LlmError } from '@/lib/llmClient'
import {
  MAX_TOKENS_DEFAULT,
  MAX_TOKENS_MAX,
  MAX_TOKENS_MIN,
  MAX_TOKENS_PRESETS,
  PROVIDERS,
  PROVIDER_IDS,
  THINKING_EFFORTS,
  aiConfigStore,
  configIssue,
  defaultConfig,
  isReady,
  maxTokensHint,
  modelShortName,
  type AiConfig,
  type ProviderId,
  type ThinkingEffort,
} from '@/lib/llmConfig'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const CUSTOM_MODEL = '__custom__'

type TestState = { kind: 'idle' } | { kind: 'running' } | { kind: 'ok'; ms: number } | { kind: 'fail'; text: string }

/** 頁首狀態：未設定／已就緒＋模型短名（手機只顯示右上角狀態燈，文字留給螢幕閱讀器） */
export function AiStatusLabel({ className }: { className?: string }) {
  const c = useAiConfig()
  const ready = isReady(c)
  return (
    <span data-testid="ai-status" data-ready={ready} className={cn('inline-flex items-center gap-1', className)}>
      <span aria-hidden className={cn('inline-block size-1.5 rounded-full max-sm:absolute max-sm:top-1.5 max-sm:right-1.5', ready ? 'bg-wx-wood' : 'border border-faint')} />
      <span className="max-sm:sr-only">{ready ? modelShortName(c.model) : '未設定'}</span>
    </span>
  )
}

/** 輸出上限：快速預設＋自訂數字；空白回預設，超範圍／非整數只提示，儲存時由 normalizeConfig 夾值取整 */
export function MaxTokensField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value))
  const hint = maxTokensHint(text)
  const edit = (t: string) => {
    setText(t)
    onChange(t.trim() ? Number(t) : MAX_TOKENS_DEFAULT)
  }
  return (
    <div className="space-y-2">
      <Label htmlFor="ai-max-tokens">輸出上限（max tokens）</Label>
      <div role="group" aria-label="輸出上限快速預設" className="flex flex-wrap gap-1.5">
        {MAX_TOKENS_PRESETS.map((n) => (
          <Button key={n} type="button" size="sm" variant={value === n ? 'default' : 'outline'} aria-pressed={value === n} data-testid={`max-tokens-${n}`} onClick={() => edit(String(n))}>
            {n}
          </Button>
        ))}
      </div>
      <Input
        id="ai-max-tokens"
        type="number"
        inputMode="numeric"
        min={MAX_TOKENS_MIN}
        max={MAX_TOKENS_MAX}
        step={512}
        value={text}
        placeholder={String(MAX_TOKENS_DEFAULT)}
        aria-invalid={!!hint}
        aria-describedby="ai-max-tokens-help"
        onChange={(e) => edit(e.target.value)}
      />
      {hint && <p role="status" className="text-xs">{hint}</p>}
      <p id="ai-max-tokens-help" className="text-xs leading-relaxed text-muted-foreground">
        思考型模型（如 Claude 5.x、Gemini 2.5 Pro）會把思考也算進上限，設太小可能沒有正文；預設 {MAX_TOKENS_DEFAULT}。
      </p>
      <p data-testid="ai-min-tokens-note" className="text-xs leading-relaxed text-muted-foreground">
        單人深解會自動提高到至少：本命／大運 {MIN_OUTPUT_TOKENS.natal.toLocaleString('en-US')}、流年 {MIN_OUTPUT_TOKENS.liunian.toLocaleString('en-US')}（自訂端點除外）
      </p>
    </div>
  )
}

const EFFORT_LABEL: Record<ThinkingEffort, string> = { low: '省費快速', medium: '預設平衡', high: '深度推理' }

/** Anthropic 5.x 思考強度（output_config.effort） */
export function ThinkingEffortField({ value, onChange }: { value: ThinkingEffort; onChange: (e: ThinkingEffort) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend id="ai-effort-label" className="mb-2 font-medium">思考強度（effort）</legend>
      <RadioGroup
        value={value}
        onValueChange={(v) => onChange(v as ThinkingEffort)}
        aria-labelledby="ai-effort-label"
        aria-describedby="ai-effort-help"
        data-testid="ai-effort"
        className="gap-1.5"
      >
        {THINKING_EFFORTS.map((e) => (
          <label key={e} className="flex cursor-pointer items-center gap-2 py-1">
            <RadioGroupItem value={e} data-testid={`effort-${e}`} />
            <span className="font-medium">{e}</span>
            <span className="text-xs text-muted-foreground">{EFFORT_LABEL[e]}</span>
          </label>
        ))}
      </RadioGroup>
      <p id="ai-effort-help" className="text-xs leading-relaxed text-muted-foreground">
        只套用於 Claude 5.x；越高推理越深，也越耗 token 與時間。
      </p>
    </fieldset>
  )
}

/** 進階設定內容；思考強度只在 Anthropic 顯示 */
export function AdvancedFields({ config, onChange }: { config: AiConfig; onChange: (patch: Partial<AiConfig>) => void }) {
  return (
    <div className="space-y-5">
      <MaxTokensField value={config.maxTokens} onChange={(maxTokens) => onChange({ maxTokens })} />
      {config.provider === 'anthropic' && <ThinkingEffortField value={config.thinkingEffort} onChange={(thinkingEffort) => onChange({ thinkingEffort })} />}
    </div>
  )
}

export function AdvancedSettings(props: { config: AiConfig; onChange: (patch: Partial<AiConfig>) => void }) {
  return (
    <Accordion type="single" collapsible data-testid="ai-advanced">
      <AccordionItem value="advanced" className="border-y">
        <AccordionTrigger className="font-medium">進階設定</AccordionTrigger>
        <AccordionContent>
          <AdvancedFields {...props} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}

function SettingsForm({ onDone }: { onDone: () => void }) {
  const saved = useAiConfig()
  const [draft, setDraft] = useState<AiConfig>(saved)
  const [test, setTest] = useState<TestState>({ kind: 'idle' })
  const [cleared, setCleared] = useState(false)
  const info = PROVIDERS[draft.provider]
  const customModel = !info.models.includes(draft.model)
  const modelHint = customModel ? undefined : info.modelInfo?.[draft.model]?.hint
  const issue = configIssue(draft)
  const set = (patch: Partial<AiConfig>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setTest({ kind: 'idle' })
    setCleared(false)
  }
  const pickProvider = (p: ProviderId) => set({ ...(p === saved.provider ? saved : defaultConfig(p)), maxTokens: draft.maxTokens, thinkingEffort: draft.thinkingEffort })

  const runTest = async () => {
    setTest({ kind: 'running' })
    try {
      const { latencyMs } = await testConnection(draft)
      setTest({ kind: 'ok', ms: latencyMs })
    } catch (e) {
      const err = e instanceof LlmError ? e : new LlmError('network')
      setTest({ kind: 'fail', text: `${err.status ? `（${err.status}）` : ''}${err.message}${err.detail ? `：${err.detail}` : ''}` })
    }
  }
  const save = () => {
    aiConfigStore.set(draft)
    toast.success('AI 設定已儲存')
    onDone()
  }
  const clear = () => {
    aiConfigStore.clearKey()
    setDraft((d) => ({ ...d, apiKey: '' }))
    setTest({ kind: 'idle' })
    setCleared(true)
  }

  return (
    <div data-testid="ai-settings" className="space-y-5 text-sm">
      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium">AI 服務</legend>
        <RadioGroup value={draft.provider} onValueChange={(v) => pickProvider(v as ProviderId)} className="gap-1.5">
          {PROVIDER_IDS.map((id) => (
            <label key={id} className="flex cursor-pointer items-center gap-2 py-1">
              <RadioGroupItem value={id} data-testid={`provider-${id}`} />
              <span className="font-medium">{PROVIDERS[id].label}</span>
              {PROVIDERS[id].recommended && <span className="text-xs text-muted-foreground">{PROVIDERS[id].recommended}</span>}
            </label>
          ))}
        </RadioGroup>
        <p className="border-l-2 border-faint pl-3 text-xs leading-relaxed wrap-break-word text-muted-foreground">{info.note}</p>
      </fieldset>

      {draft.provider === 'custom' && (
        <div className="space-y-1.5">
          <Label htmlFor="ai-base-url">Base URL</Label>
          <Input id="ai-base-url" inputMode="url" spellCheck={false} value={draft.baseUrl} placeholder="http://localhost:11434/v1" onChange={(e) => set({ baseUrl: e.target.value })} />
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="ai-key">API Key{info.keyRequired ? '' : '（選填）'}</Label>
        <Input
          id="ai-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={draft.apiKey}
          placeholder={info.keyRequired ? '貼上你的 API Key' : '本機 Ollama 可留空'}
          onChange={(e) => set({ apiKey: e.target.value.trim() })}
        />
        {cleared && <p role="status" className="text-xs">已從本機清除 Key</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ai-model">模型</Label>
        {info.models.length > 0 && (
          <Select value={customModel ? CUSTOM_MODEL : draft.model} onValueChange={(v) => set({ model: v === CUSTOM_MODEL ? '' : v })}>
            <SelectTrigger id={customModel ? undefined : 'ai-model'} className="w-full" aria-label="常用模型"><SelectValue /></SelectTrigger>
            <SelectContent>
              {info.models.map((m) => {
                const mi = info.modelInfo?.[m]
                return (
                  <SelectItem key={m} value={m}>
                    {mi ? (
                      <>
                        {mi.label}
                        <span className="text-xs text-muted-foreground">{mi.tag}</span>
                      </>
                    ) : (
                      m
                    )}
                  </SelectItem>
                )
              })}
              <SelectItem value={CUSTOM_MODEL}>自訂模型 ID…</SelectItem>
            </SelectContent>
          </Select>
        )}
        {customModel && (
          <Input id="ai-model" spellCheck={false} value={draft.model} placeholder="例如 llama3.1:8b" onChange={(e) => set({ model: e.target.value.trim() })} />
        )}
        {modelHint && <p data-testid="ai-model-info" className="text-xs text-muted-foreground">{modelHint}</p>}
      </div>

      <AdvancedSettings config={draft} onChange={set} />

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="gap-1.5" disabled={!!issue || test.kind === 'running'} onClick={runTest}>
            <PlugZap className="size-4" />
            {test.kind === 'running' ? '測試中…' : '測試連線'}
          </Button>
          <Button variant="ghost" className="gap-1.5" data-testid="ai-clear-key" disabled={!saved.apiKey && !draft.apiKey} onClick={clear}>
            <Eraser className="size-4" />
            一鍵清除 Key
          </Button>
          <Button className="ml-auto" disabled={!!issue} onClick={save}>儲存</Button>
        </div>
        <p role="status" data-testid="ai-test-result" className="min-h-5 text-xs">
          {issue && test.kind === 'idle' && <span className="text-muted-foreground">{issue}</span>}
          {test.kind === 'ok' && `連線成功（延遲 ${test.ms}ms）`}
          {test.kind === 'fail' && test.text}
        </p>
      </div>

      <div className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
        <p>API Key 只存在你的瀏覽器，呼叫費用由你的 API 帳號計費；同命盤同模型會自動快取在本機不重複扣費。</p>
        <p>若在公用電腦使用，離開前請按「一鍵清除 Key」。</p>
      </div>
    </div>
  )
}

const TITLE = 'AI 設定'
const DESC = '用自己的 API Key 在站內直接解盤（BYOK，純前端直連，不經過任何伺服器）'

export function AiSettingsPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const desktop = useIsDesktop()
  const form = open && <SettingsForm onDone={() => onOpenChange(false)} />
  if (desktop)
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{TITLE}</DialogTitle>
            <DialogDescription>{DESC}</DialogDescription>
          </DialogHeader>
          {form}
        </DialogContent>
      </Dialog>
    )
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[90vh]">
        <DrawerHeader>
          <DrawerTitle>{TITLE}</DrawerTitle>
          <DrawerDescription>{DESC}</DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-6">{form}</div>
      </DrawerContent>
    </Drawer>
  )
}
