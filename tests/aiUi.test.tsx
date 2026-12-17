/**
 * LLM_SPEC §1、§4.2／4.3、§6 D-4／R-3／H-2：AI 卡片位置與無 Key 畫面、罐頭文案降級、客觀層保留、安全 Markdown（XSS）。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AiReadingCard, ResultTools, Status } from '../src/components/AiReadingCard'
import { AdvancedFields, AdvancedSettings, AiStatusLabel, MaxTokensField, ThinkingEffortField } from '../src/components/AiSettings'
import { PairView } from '../src/components/PairView'
import { SafeMarkdown } from '../src/components/SafeMarkdown'
import { SingleView } from '../src/components/SingleView'
import { computeChart } from '../src/lib/bazi'
import type { ReadingState } from '../src/lib/aiReading'
import { PROVIDER_IDS, defaultConfig } from '../src/lib/llmConfig'
import { parseInline, parseMarkdown } from '../src/lib/markdown'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { singleRequest } from '../src/lib/prompt'
import { LENS_IDS, LENS_LABEL } from '../src/lib/relationshipLens'
import { analyzePair } from '../src/lib/synastry'

const now = new Date('2026-06-01')
const refs = SAMPLE_PEOPLE.map((p) => ({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), now) }))
const noop = () => {}
const pair = analyzePair(refs[0], refs[1])
const pairView = (lens: (typeof LENS_IDS)[number]) =>
  renderToStaticMarkup(<PairView r={pair} lens={lens} onLensChange={noop} tab="natal" onTabChange={noop} year={2026} onYearChange={noop} onSaveReport={noop} />)

describe('單人頁：三區 AI 深解（IA_SPEC §2；以 data-kind 區分）', () => {
  const h = renderToStaticMarkup(<SingleView person={refs[0]} />)
  const at = (s: string) => h.indexOf(s)
  const NATAL = 'data-testid="ai-reading" data-kind="natal"'
  const DAYUN = 'data-testid="ai-reading" data-kind="dayun"'
  const LIUNIAN = 'data-testid="ai-reading" data-kind="liunian"'

  it('位置：四柱、五行分布、喜用神之下是本命 AI（含規則版性格收合），其後依序大運、流年 AI', () => {
    expect(at('>五行分布<')).toBeLessThan(at('>喜用神<'))
    expect(at('>喜用神<')).toBeLessThan(at(NATAL))
    expect(at(NATAL)).toBeLessThan(at('data-testid="personality-fold"'))
    expect(at('data-testid="personality-fold"')).toBeLessThan(at(DAYUN))
    expect(at(DAYUN)).toBeLessThan(at(LIUNIAN))
    expect(h.split('data-testid="ai-reading"')).toHaveLength(4)
  })
  it('原罐頭性格降級：收在預設收合的 <details> 內', () => {
    const fold = h.slice(at('data-testid="personality-fold"') - 200, at('data-testid="personality-profile"'))
    expect(fold).toMatch(/<details data-testid="personality-fold" class="group[^"]*">/)
    expect(fold).not.toMatch(/<details[^>]*open/)
  })
  it('未設定 Key：本命區主鈕「複製本命 Prompt」（實心）＋設定 Key；單人頁不再顯示客觀關鍵標籤（雙人頁保留）；沒有空框', () => {
    const card = h.slice(at(NATAL), at(DAYUN))
    expect(card).not.toContain('data-testid="ai-key-tags"')
    expect(h).not.toContain('data-testid="ai-key-tags"')
    expect(pairView('partner')).toContain('data-testid="ai-key-tags"')
    expect(card).toContain('複製本命 Prompt')
    expect(card).toContain('設定自己的 API Key（站內直接解盤）')
    expect(card).not.toContain('data-testid="ai-output"')
    expect(card).not.toContain('data-testid="ai-generate"')
    // 複製按鈕是主按鈕樣式（與設定按鈕同等醒目）
    expect(card).toMatch(/data-variant="default"[^>]*data-testid="copy-pro-prompt"|data-testid="copy-pro-prompt"[^>]*data-variant="default"/)
  })
  it('來源標示：本命區說明解盤依據＋三區各一句僅供參考聲明', () => {
    expect(h.slice(at(NATAL), at(DAYUN))).toContain('解盤依據：上方排盤')
    expect(h.split('AI 解讀僅供參考，客觀四柱以上方排盤為準')).toHaveLength(4)
  })
  it('客觀結構層完整保留：四柱、五行、喜用神、大運', () => {
    for (const s of ['>四柱<', '>五行分布<', '>喜用神<', '>十年大運<']) expect(h).toContain(s)
  })
  it('時辰不明的人一樣有 AI 卡片', () => {
    expect(renderToStaticMarkup(<SingleView person={refs[2]} />)).toContain(NATAL)
  })
  it('三區各自恰好一個 copy-pro-prompt（以所在 data-kind 區分），全頁無重複 id', () => {
    const parts = [h.slice(at(NATAL), at(DAYUN)), h.slice(at(DAYUN), at(LIUNIAN)), h.slice(at(LIUNIAN))]
    for (const part of parts) expect(part.split('data-testid="copy-pro-prompt"')).toHaveLength(2)
    const ids = [...h.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('雙人頁：4 視角 AI 深度合盤', () => {
  it('每個視角都有對應標題，位於視角結論卡之下、規則版相處建議之上', () => {
    for (const lens of LENS_IDS) {
      const h = pairView(lens)
      expect(h).toContain(`AI 深度合盤・${LENS_LABEL[lens]}視角`)
      expect(h.indexOf('data-testid="lens-hero"')).toBeLessThan(h.indexOf('data-testid="ai-reading"'))
      expect(h.indexOf('data-testid="ai-reading"')).toBeLessThan(h.indexOf('data-testid="lens-sections"'))
      for (const label of ['日主', '日主互看', '主要刑沖', '喜用互補']) expect(h).toContain(`>${label}</dt>`)
      expect(h).toContain('一鍵複製專業論命 Prompt')
    }
  })
})

describe('AiReadingCard／狀態標籤', () => {
  it('卡片 data-mode 與 request 一致', () => {
    const h = renderToStaticMarkup(<AiReadingCard title="T" action="A" names={[refs[0].name]} request={singleRequest(refs[0])} scope="s" keyTags={[]} />)
    expect(h).toContain('data-mode="single"')
    expect(h).toContain('data-phase="idle"')
  })
  it('雙人頁仍是單一 AiReadingCard：不帶 data-kind，複製鈕文案不變', () => {
    const h = pairView('partner')
    expect(h.split('data-testid="ai-reading"')).toHaveLength(2)
    expect(h).not.toContain('data-kind=')
    expect(h).toContain('id="ai-title-pair"')
    expect(h.split('data-testid="copy-pro-prompt"')).toHaveLength(2)
  })
  it('頁首狀態燈：未設定', () => {
    expect(renderToStaticMarkup(<AiStatusLabel />)).toContain('未設定')
  })
})

describe('AI 卡片：存檔狀態與複製／下載', () => {
  const done = (meta: Partial<NonNullable<ReadingState['meta']>> = {}): ReadingState => ({
    phase: 'done',
    key: 'k',
    text: '## 一\n全文',
    meta: { provider: 'gemini', model: 'gemini-2.5-pro', createdAt: Date.UTC(2026, 11, 13, 4, 5), fromCache: false, ...meta },
  })
  const status = (s: ReadingState) => renderToStaticMarkup(<Status s={s} onRetry={noop} />)
  const tools = (s: ReadingState) => renderToStaticMarkup(<ResultTools s={s} names={['小安']} />)

  it('meta 為「已快取・模型・時間」：模型用短名、不帶 provider；寫入中不宣稱已存', () => {
    const meta = (h: string) => h.match(/data-testid="ai-meta"[^>]*>(.*?)<\/p>/)![1].replace(/<[^>]+>/g, '')
    expect(meta(status(done({ saved: true, provider: 'anthropic', model: 'anthropic/claude-sonnet-5-5-20261201' })))).toMatch(/^已快取・claude-sonnet-5-5・2026\/12\/13\s\d{2}:05$/)
    expect(status(done({ saved: true }))).not.toContain('Google')
    expect(meta(status(done()))).toMatch(/^快取寫入中…・gemini-2\.5-pro・/)
    expect(status(done())).not.toContain('ai-save-failed')
  })
  it('兩層都失敗：meta 寫「未存入快取」，並明確提示先複製或下載 .md', () => {
    const h = status(done({ saved: false }))
    expect(h).not.toContain('已快取')
    expect(h).toContain('未存入快取・gemini-2.5-pro・')
    expect(h).toMatch(/role="alert"[^>]*data-testid="ai-save-failed"[^>]*>未能存入本機快取，建議先複製或下載 \.md 保存</)
  })
  it('回退命中的舊解盤：meta 顯示該筆實際的 model、時間', () => {
    const h = status(done({ fromCache: true, provider: 'anthropic', model: 'claude-opus-5-5' }))
    expect(h).toContain('快取結果・claude-opus-5-5・<span class="whitespace-nowrap">2026/12/13')
    expect(h).not.toContain('Anthropic')
  })
  it('完成或快取載入時才出現「複製解盤」「下載 .md」', () => {
    for (const s of [done(), done({ fromCache: true }), done({ saved: false })]) {
      const h = tools(s)
      expect(h).toContain('data-testid="ai-copy-reading"')
      expect(h).toContain('複製解盤')
      expect(h).toContain('data-testid="ai-download-md"')
      expect(h).toContain('下載 .md')
    }
    for (const phase of ['idle', 'checking', 'streaming', 'stopped', 'error'] as const) expect(tools({ ...done(), phase })).toBe('')
    // 截斷的半篇也可複製／下載（IA_SPEC §3.8）
    expect(tools({ ...done({ saved: false }), phase: 'truncated' })).toContain('data-testid="ai-download-md"')
  })
  it('截斷：Status 顯示 ai-truncated 與重新生成，不顯示 ai-meta', () => {
    const h = status({ ...done({ saved: false }), phase: 'truncated' })
    expect(h).toMatch(/role="alert"[^>]*data-testid="ai-truncated"/)
    expect(h).toContain('重新生成')
    expect(h).not.toContain('data-testid="ai-meta"')
  })
  it('未設定 Key 的卡片沒有複製／下載按鈕', () => {
    const h = renderToStaticMarkup(<AiReadingCard title="T" action="A" names={['小安']} request={singleRequest(refs[0])} scope="s" keyTags={[]} />)
    expect(h).not.toMatch(/ai-copy-reading|ai-download-md/)
  })
})

describe('AI 設定：進階設定（輸出上限、思考強度）', () => {
  it('預設收合：觸發鈕 aria-expanded=false，看不到預設按鈕、輸入框與思考強度', () => {
    const h = renderToStaticMarkup(<AdvancedSettings config={defaultConfig('anthropic')} onChange={noop} />)
    expect(h).toMatch(/<button[^>]*aria-expanded="false"[^>]*>進階設定/)
    expect(h).not.toContain('max-tokens-16384')
    expect(h).not.toContain('id="ai-max-tokens"')
    expect(h).not.toContain('data-testid="ai-effort"')
  })
  it('展開內容：標籤、6 個快速預設（目前值 aria-pressed）、512–128000 的數字輸入、思考模型說明', () => {
    const h = renderToStaticMarkup(<MaxTokensField value={16384} onChange={noop} />)
    expect(h).toContain('輸出上限（max tokens）')
    expect(h.match(/data-testid="max-tokens-\d+"/g)).toHaveLength(6)
    for (const n of [2048, 4096, 8192, 16384, 32768, 65536]) {
      const btn = h.match(new RegExp(`<button[^>]*data-testid="max-tokens-${n}"[^>]*>`))![0]
      expect(btn).toContain(`aria-pressed="${n === 16384}"`)
      expect(btn).toContain(`data-variant="${n === 16384 ? 'default' : 'outline'}"`)
    }
    const input = h.match(/<input[^>]*id="ai-max-tokens"[^>]*>/)![0]
    for (const attr of ['type="number"', 'min="512"', 'max="128000"', 'step="512"', 'value="16384"']) expect(input).toContain(attr)
    expect(h).toContain('思考型模型（如 Claude 5.x、Gemini 2.5 Pro）會把思考也算進上限，設太小可能沒有正文；預設 16384')
  })
  it('自訂值：選中狀態跟著值走；超範圍顯示提示', () => {
    const h = renderToStaticMarkup(<MaxTokensField value={4096} onChange={noop} />)
    expect(h).toMatch(/data-testid="max-tokens-4096"/)
    expect(h.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(h.match(/<button[^>]*aria-pressed="true"[^>]*>/)![0]).toContain('max-tokens-4096')
    for (const n of [2048, 65536]) {
      expect(renderToStaticMarkup(<MaxTokensField value={n} onChange={noop} />).match(/<button[^>]*aria-pressed="true"[^>]*>/)![0]).toContain(`max-tokens-${n}`)
    }
    const big = renderToStaticMarkup(<MaxTokensField value={100000} onChange={noop} />)
    expect(big).not.toContain('aria-pressed="true"')
    expect(big).toMatch(/<input[^>]*aria-invalid="false"/)
    const over = renderToStaticMarkup(<MaxTokensField value={200000} onChange={noop} />)
    expect(over).toContain('範圍為 512–128000，儲存時會調整為 128000')
    expect(over).toMatch(/<input[^>]*aria-invalid="true"/)
  })
  it('思考強度：radiogroup 有標籤與說明，low／medium／high 三選項，預設選中 medium', () => {
    const h = renderToStaticMarkup(<ThinkingEffortField value={defaultConfig('anthropic').thinkingEffort} onChange={noop} />)
    expect(h).toContain('思考強度（effort）')
    const group = h.match(/<div[^>]*role="radiogroup"[^>]*>/)![0]
    expect(group).toContain('aria-labelledby="ai-effort-label"')
    expect(group).toContain('aria-describedby="ai-effort-help"')
    expect(h).toContain('id="ai-effort-label"')
    for (const [e, label] of [['low', '省費快速'], ['medium', '預設平衡'], ['high', '深度推理']]) {
      const item = h.match(new RegExp(`<button[^>]*data-testid="effort-${e}"[^>]*>`))![0]
      expect(item).toContain('role="radio"')
      expect(item).toContain(`aria-checked="${e === 'medium'}"`)
      expect(h).toContain(label)
    }
    const high = renderToStaticMarkup(<ThinkingEffortField value="high" onChange={noop} />)
    expect(high.match(/<button[^>]*aria-checked="true"[^>]*>/)![0]).toContain('effort-high')
  })
  it('思考強度只在 Anthropic 顯示；輸出上限所有 provider 都有', () => {
    for (const id of PROVIDER_IDS) {
      const h = renderToStaticMarkup(<AdvancedFields config={defaultConfig(id)} onChange={noop} />)
      expect(h).toContain('id="ai-max-tokens"')
      if (id === 'anthropic') expect(h).toContain('data-testid="ai-effort"')
      else expect(h).not.toMatch(/ai-effort|effort-medium|思考強度/)
    }
  })
})

describe('安全 Markdown（D-4）', () => {
  const html = (md: string) => renderToStaticMarkup(<SafeMarkdown text={md} />)

  it('<img onerror> 與 <script> 一律變成純文字', () => {
    const h = html('## 標題\n<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>')
    expect(h).not.toMatch(/<img|<script/i)
    expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(h).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })
  it('連結與圖片只留文字，不產生 <a>（含 javascript: 與 https:）', () => {
    const h = html('[點我](javascript:alert(1)) 與 [官網](https://x.test) ![圖](https://x.test/a.png)')
    expect(h).not.toMatch(/<a\b|href=|<img/)
    expect(h).toContain('點我 與 官網 圖')
  })
  it('標題、段落、條列、粗體、斜體、引言、分隔線', () => {
    const h = html('## 一、性格\n第一段\n接續\n\n- **重點**：*斜體*\n- 第二點\n\n1. 甲\n2. 乙\n\n> 引言\n\n---')
    expect(h).toContain('<h4')
    expect(h).toContain('第一段 接續')
    expect(h).toMatch(/<ul[^>]*><li[^>]*><strong[^>]*>重點<\/strong>：<em>斜體<\/em><\/li>/)
    expect(h).toMatch(/<ol start="1"/)
    expect(h).toContain('<blockquote')
    expect(h).toContain('<hr')
  })
  it('串流中未閉合的粗體保留原字，不吞字', () => {
    expect(parseInline('一半**粗')).toEqual([{ t: 'text', v: '一半**粗' }])
  })
  it('程式碼區塊標記被略過、內文當一般段落', () => {
    expect(parseMarkdown('```html\n<b>x</b>\n```')).toEqual([{ t: 'p', c: [{ t: 'text', v: '<b>x</b>' }] }])
  })
  it('src 內沒有任何 dangerouslySetInnerHTML／innerHTML', () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
    for (const f of walk(join(import.meta.dirname, '../src')).filter((f) => /\.(ts|tsx)$/.test(f))) {
      const t = readFileSync(f, 'utf8')
      expect(t.includes('dangerouslySetInnerHTML'), f).toBe(false)
      expect(/\.innerHTML\s*=/.test(t), f).toBe(false)
    }
  })
})
