/**
 * IA_SPEC §2.4、§2.6、§3.8–§3.10、AC-02／AC-04／AC-05／AC-09／AC-10、§6 H-2／H-3／R-4／D-1／D-7：
 * 單人頁三區 AiReadingSlot（純畫面以 AiReadingSlotView 靜態渲染各狀態）、12 流月條、截斷提示、無 Key 一鍵複製。
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiReadingSlotView, DaYunResult, LiuNianResult, NatalResult, copyMainLabel, generateLabel, summaryLine, type AiReadingSlotViewProps } from '../src/components/AiReadingSlot'
import { copyProPrompt } from '../src/components/AiReadingCard'
import { LiuYueStrip } from '../src/components/LiuYueStrip'
import { MaxTokensField } from '../src/components/AiSettings'
import { SingleView } from '../src/components/SingleView'
import { specialPatternHints } from '../src/lib/llmPayload'
import { randomCharts } from './calibration'
import { computeChart } from '../src/lib/bazi'
import type { ReadingState } from '../src/lib/aiReading'
import { analyzeSingleYear } from '../src/lib/liunian'
import { defaultConfig } from '../src/lib/llmConfig'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { dayunRequest, dayunSlot, liunianRequest, liunianSlot, natalRequest, promptText, type PromptRequest } from '../src/lib/prompt'

const toastSpy = vi.hoisted(() => ({ success: vi.fn() }))
vi.mock('../src/lib/toast', () => ({ toast: Object.assign(vi.fn(), { success: toastSpy.success, error: vi.fn() }) }))

const now = new Date('2026-06-01')
const NOW = Date.UTC(2026, 5, 1, 4)
const refs = SAMPLE_PEOPLE.map((p) => ({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), now) }))
const p = refs[0]
const dy = p.chart.yun.current ?? p.chart.yun.daYun[0]
const sy = analyzeSingleYear(p, 2026)!
const reqs = { natal: natalRequest(p), dayun: dayunRequest(p, [], dy), liunian: liunianRequest(p, [], dy, sy, NOW)! }
const noop = () => {}
const cfg = { ...defaultConfig('anthropic'), apiKey: 'sk-test-only' }

const chapters = (n: number) => Array.from({ length: n }, (_, i) => `## 第 ${i + 1} 章\n第 ${i + 1} 章內容。\n\n- 第一件事\n- 第二件事`).join('\n\n')
const done = (text: string, meta: Partial<NonNullable<ReadingState['meta']>> = {}, phase: ReadingState['phase'] = 'done'): ReadingState => ({
  phase,
  key: 'k',
  text,
  meta: { provider: 'anthropic', model: 'claude-sonnet-5-5', createdAt: Date.UTC(2026, 11, 13), fromCache: false, saved: phase === 'done' ? true : false, ...meta },
})
const IDLE: ReadingState = { phase: 'idle', key: 'k', text: '' }

type Kind = 'natal' | 'dayun' | 'liunian'
const BASE: Record<Kind, Omit<AiReadingSlotViewProps, 'state' | 'open' | 'ready' | 'config' | 'onToggle' | 'onGenerate' | 'onStop' | 'onClear' | 'onSettings' | 'children'>> = {
  natal: { kind: 'natal', scopeLabel: '一生', targetLabel: '本命', names: ['小安'], request: reqs.natal, scope: 's', slot: 'natal', size: 'lg', variant: 'solid' },
  dayun: { kind: 'dayun', scopeLabel: '十年', targetLabel: `${dy.ganZhi}大運（${dy.startYear}–${dy.endYear}）`, names: ['小安'], request: reqs.dayun, scope: 's', slot: dayunSlot(dy), size: 'md', variant: 'outline' },
  liunian: { kind: 'liunian', scopeLabel: '一年', targetLabel: '2026 年（逐月行動手冊）', names: ['小安'], request: reqs.liunian, scope: 's', slot: liunianSlot(2026, dy), size: 'md', variant: 'solid' },
}
const RESULT = { natal: NatalResult, dayun: DaYunResult, liunian: LiuNianResult }

function view(kind: Kind, over: Partial<AiReadingSlotViewProps> = {}) {
  const R = RESULT[kind]
  return renderToStaticMarkup(
    <AiReadingSlotView
      {...BASE[kind]}
      ready
      config={cfg}
      state={IDLE}
      open={false}
      onToggle={noop}
      onGenerate={noop}
      onStop={noop}
      onClear={noop}
      onSettings={noop}
      {...over}
    >
      {(s) => <R s={s} />}
    </AiReadingSlotView>,
  )
}
const count = (h: string, id: string) => h.split(`data-testid="${id}"`).length - 1
const tagOf = (h: string, id: string) => new RegExp(`<[a-z]+ [^>]*data-testid="${id}"[^>]*>`).exec(h)?.[0] ?? ''

afterEach(() => {
  vi.unstubAllGlobals()
  toastSpy.success.mockClear()
})

describe('AC-02：三區各自獨立、按鈕尺寸階梯、範圍標籤', () => {
  it('section 帶 data-kind／data-phase／data-open／data-slot，標題 id 為 ai-title-${kind}', () => {
    for (const kind of ['natal', 'dayun', 'liunian'] as const) {
      const h = view(kind)
      const sec = tagOf(h, 'ai-reading')
      expect(sec).toContain(`data-kind="${kind}"`)
      expect(sec).toContain('data-phase="idle"')
      expect(sec).toContain('data-open="false"')
      expect(sec).toContain(`data-slot="${BASE[kind].slot}"`)
      expect(sec).toContain(`aria-labelledby="ai-title-${kind}"`)
      expect(h).toContain(`id="ai-title-${kind}"`)
      expect(count(h, 'ai-more')).toBe(1)
    }
  })
  it('A：h-10 實心；B：h-9 外框；C：h-9 實心；範圍・一生／十年／一年', () => {
    const btn = (kind: Kind) => tagOf(view(kind), 'ai-generate')
    expect(btn('natal')).toMatch(/data-variant="default"/)
    expect(btn('natal')).toContain('sm:h-10')
    expect(btn('dayun')).toMatch(/data-variant="outline"/)
    expect(btn('dayun')).toContain('sm:h-9')
    expect(btn('liunian')).toMatch(/data-variant="default"/)
    expect(btn('liunian')).toContain('sm:h-9')
    expect(view('natal')).toContain('範圍・一生')
    expect(view('dayun')).toContain('範圍・十年')
    expect(view('liunian')).toContain('範圍・一年')
  })
  it('主鈕文字帶對象：開始本命深解／深解 ○○大運（起訖）／深解 2026 年（逐月行動手冊）', () => {
    expect(view('natal')).toContain('開始本命深解')
    expect(view('dayun')).toContain(`深解 ${dy.ganZhi}大運（${dy.startYear}–${dy.endYear}）`)
    expect(view('liunian')).toContain('深解 2026 年（逐月行動手冊）')
    expect(generateLabel('dayun', '乙酉大運（2023–2032）', true)).toBe('重新深解 乙酉大運（2023–2032）')
  })
  it('全區無 emoji、無漸層、無陰影類別', () => {
    for (const kind of ['natal', 'dayun', 'liunian'] as const) {
      const h = view(kind, { state: done(chapters(kind === 'liunian' ? 9 : 6)), open: true })
      expect(h).not.toMatch(/\p{Extended_Pictographic}/u)
      expect(h).not.toMatch(/gradient|[\s"]shadow-(sm|md|lg|xl)[\s"]/)
    }
  })
})

describe('§2.4 展開／收合與單行摘要（AC-04、H-2）', () => {
  it('快取命中：data-open=false、顯示單行摘要（第一段前 60 字），不渲染 ai-output', () => {
    const text = `## 一句話看懂你\n${'很長的第一段'.repeat(20)}\n\n第二段`
    const h = view('natal', { state: done(text, { fromCache: true }) })
    expect(tagOf(h, 'ai-reading')).toContain('data-open="false"')
    expect(count(h, 'ai-summary-line')).toBe(1)
    expect(count(h, 'ai-output')).toBe(0)
    expect(count(h, 'ai-toggle')).toBe(1)
    expect([...summaryLine(text)]).toHaveLength(60)
    expect(summaryLine(text).startsWith('很長的第一段')).toBe(true)
    expect(h).toContain('重新深解本命')
  })
  it('展開：ai-output＋依章節排版；生成中顯示串流全文', () => {
    const h = view('natal', { state: done(chapters(6)), open: true })
    expect(tagOf(h, 'ai-reading')).toContain('data-open="true"')
    expect(count(h, 'ai-output')).toBe(1)
    expect(count(h, 'ai-result-natal')).toBe(1)
    const s = view('natal', { state: { phase: 'streaming', key: 'k', text: '## 一句話看懂你\n寫到一半', stopReady: true, meta: done('').meta }, open: true })
    expect(count(s, 'ai-stop')).toBe(1)
    expect(s).toContain('寫到一半')
  })
  it('手機入口鈕列：左群組在 <640px 為 contents，主鈕獨佔一列；複製 Prompt、⋯、收合／展開同列（收合靠右）', () => {
    const row = (h: string) => /<div class="mt-3 flex[^"]*">(<div class="contents sm:flex[^"]*">)/.exec(h)
    const cases: [ReadingState, boolean][] = [
      [done('x'), true],
      [done('x', { fromCache: true, fallback: true, model: 'claude-opus-5-5' }), true],
      [{ phase: 'streaming', key: 'k', text: '寫到一半', stopReady: true, meta: done('').meta }, true],
      [{ phase: 'streaming', key: 'k', text: '', meta: done('').meta }, false],
      [IDLE, false],
    ]
    for (const [state, toggle] of cases) {
      const h = view('dayun', { state })
      expect(row(h)).not.toBeNull()
      expect(count(h, 'ai-toggle')).toBe(toggle ? 1 : 0)
      if (toggle) expect(h).toMatch(/<div class="ml-auto flex[^"]*sm:ml-0"><span class="hidden[^"]*">.*?<\/span><button[^>]*data-testid="ai-toggle"/)
    }
    expect(view('dayun', { state: IDLE })).not.toContain('ml-auto')
  })
  it('生成中尚無文字：靜態灰條 skeleton，沒有動畫類別', () => {
    const s = view('dayun', { state: { phase: 'streaming', key: 'k', text: '', meta: done('').meta }, open: true })
    expect(s).toContain('bg-[#EEF0F3]')
    expect(s).not.toMatch(/animate-/)
  })
})

describe('D-7：AI 輸出缺章節時退回全文，不吞內容', () => {
  it('只有 3 章：三區都改用全文顯示，所有章節文字都在', () => {
    for (const kind of ['natal', 'dayun', 'liunian'] as const) {
      const h = view(kind, { state: done(chapters(3)), open: true })
      expect(count(h, 'ai-fulltext'), kind).toBe(1)
      for (let i = 1; i <= 3; i++) expect(h).toContain(`第 ${i} 章內容。`)
    }
  })
  it('B 完整 6 章：三欄＋佈局建議；C 完整 9 章：五面向分頁＋分區／全文切換＋3 件行動勾選框', () => {
    const b = view('dayun', { state: done(chapters(6)), open: true })
    expect(count(b, 'ai-result-dayun')).toBe(1)
    expect(b).toContain('md:grid-cols-3')
    const c = view('liunian', { state: done(chapters(9)), open: true })
    expect(count(c, 'ai-result-liunian')).toBe(1)
    for (const t of ['工作轉職', '財運資源', '感情婚姻', '家庭人際', '健康心態', '分區檢視', '全文閱讀']) expect(c).toContain(t)
    expect(c.match(/type="checkbox"/g)).toHaveLength(2)
    expect(c).toContain('健康章為作息與壓力管理提醒，不是醫療診斷')
  })
})

describe('§3.8 截斷（AC-10、D-2）', () => {
  it('phase truncated：恰好 1 個 ai-truncated、主鈕「重新深解…」、可複製／下載', () => {
    for (const kind of ['natal', 'dayun', 'liunian'] as const) {
      const h = view(kind, { state: done(chapters(2), {}, 'truncated'), open: true })
      expect(count(h, 'ai-truncated'), kind).toBe(1)
      expect(h).toContain('輸出達到上限被截斷，內容不完整、未存入快取。')
      expect(h).toContain('開設定')
      expect(tagOf(h, 'ai-reading')).toContain('data-phase="truncated"')
      const btn = h.slice(h.indexOf('data-testid="ai-generate"'), h.indexOf('</button>', h.indexOf('data-testid="ai-generate"')))
      expect(btn).toContain('重新深解')
      expect(count(h, 'ai-copy-reading')).toBe(1)
      expect(count(h, 'ai-download-md')).toBe(1)
      expect(count(h, 'ai-fulltext')).toBe(1)
    }
  })
  it('非截斷狀態沒有 ai-truncated', () => {
    for (const s of [IDLE, done('x'), done('x', { fromCache: true })]) expect(count(view('liunian', { state: s }), 'ai-truncated')).toBe(0)
  })
})

describe('R-4：回退舊篇的快取標籤', () => {
  it('不同模型 →「（舊模型）」；同模型但 key 不同 →「（較早產生）」', () => {
    const old = view('natal', { state: done('舊', { fromCache: true, fallback: true, model: 'claude-opus-5-5' }) })
    expect(old).toContain('快取結果（舊模型）')
    const same = view('natal', { state: done('舊', { fromCache: true, fallback: true, model: cfg.model }) })
    expect(same).toContain('快取結果（較早產生）')
    expect(view('natal', { state: done('新', { fromCache: true }) })).not.toMatch(/舊模型|較早產生/)
  })
})

describe('AC-05：未設定 Key', () => {
  it('三區主鈕都是各自的「複製○○ Prompt」（實心），附長文提示；ai-setup 只在本命，其他是一行小字連結', () => {
    const labels = { natal: '複製本命 Prompt', dayun: `複製 ${dy.ganZhi}大運 Prompt`, liunian: '複製 2026 年流年 Prompt' }
    for (const kind of ['natal', 'dayun', 'liunian'] as const) {
      const h = view(kind, { ready: false })
      expect(count(h, 'copy-pro-prompt')).toBe(1)
      expect(tagOf(h, 'copy-pro-prompt')).toContain('data-variant="default"')
      expect(h).toContain(labels[kind])
      expect(count(h, 'ai-long-hint')).toBe(1)
      expect(count(h, 'ai-generate')).toBe(0)
      expect(count(h, 'ai-setup')).toBe(kind === 'natal' ? 1 : 0)
      expect(count(h, 'ai-setup-link')).toBe(kind === 'natal' ? 0 : 1)
    }
    expect(copyMainLabel('liunian', '2031 年（逐月行動手冊）')).toBe('複製 2031 年流年 Prompt')
  })

  it('H-3：按「複製 2026 年流年 Prompt」→ 剪貼簿＝promptText(liunianRequest)，toast 帶年份', async () => {
    const writeText = vi.fn(async (_t: string) => {})
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await copyProPrompt(reqs.liunian, '2026 年流年 Prompt')
    const text = writeText.mock.calls[0][0]
    expect(text).toBe(promptText(reqs.liunian))
    expect(text.split('\n')[0]).toBe('# 八字流年逐月行動手冊請求')
    expect(text.match(/"ruleAdvice"/g)).toHaveLength(12)
    expect(toastSpy.success).toHaveBeenCalledWith('已複製 2026 年流年 Prompt', { description: '可直接貼進 Claude／ChatGPT／Gemini' })
  })
})

describe('R-3：生成中清除 API Key', () => {
  it('未設定 Key 但 phase stopped：三區都顯示「生成已中斷，未儲存快取」；idle 不顯示', () => {
    const stopped = done('半篇', {}, 'stopped')
    for (const kind of ['natal', 'dayun', 'liunian'] as const) {
      const h = view(kind, { ready: false, state: stopped })
      expect(count(h, 'ai-error')).toBe(1)
      expect(h).toContain('生成已中斷，未儲存快取')
      expect(count(view(kind, { ready: false }), 'ai-error')).toBe(0)
    }
  })
})

describe('D-1：超出 1901–2099（request＝null）', () => {
  it('無 Key：複製鈕 disabled；有 Key：主鈕 disabled；都顯示說明', () => {
    const msg = '這一年超出節氣表支援範圍（1901–2099）'
    const off = view('liunian', { ready: false, request: null, unavailable: msg })
    expect(tagOf(off, 'copy-pro-prompt')).toMatch(/disabled=""/)
    expect(off).toContain(msg)
    const on = view('liunian', { request: null, unavailable: msg })
    expect(tagOf(on, 'ai-generate')).toMatch(/disabled=""/)
    expect(tagOf(on, 'copy-pro-prompt')).toMatch(/disabled=""/)
  })
})

describe('12 流月條（AC-09）', () => {
  const h = renderToStaticMarkup(<LiuYueStrip year={sy} now={NOW} />)
  it('12 格、data-tone 有效、aria-pressed；手機 6×2、桌機 12 欄；每格有文字標記與交節日期', () => {
    expect(count(h, 'liuyue-strip')).toBe(1)
    expect(tagOf(h, 'liuyue-strip')).toContain('grid-cols-6 gap-y-2 sm:grid-cols-12')
    for (let i = 1; i <= 12; i++) {
      const cell = tagOf(h, `liuyue-cell-${i}`)
      expect(cell).toMatch(/data-tone="(harmony|steady|tension)"/)
      expect(cell).toContain('aria-pressed="false"')
      expect(cell).toContain(`data-tone="${sy.months[i - 1].tone}"`)
    }
    const marks = [...h.matchAll(/<span class="block text-xs leading-4[^"]*">([順・壓])<\/span>/g)].map((m) => m[1])
    expect(marks).toHaveLength(12)
  })
  it('目前流月（2026-06-01 → 巳月）加底色與日柱框線；預設不展開白話', () => {
    expect(tagOf(h, 'liuyue-cell-4')).toContain('border-day-border bg-muted')
    expect(tagOf(h, 'liuyue-cell-5')).not.toContain('border-day-border')
    expect(count(h, 'liuyue-advice')).toBe(0)
  })
})

describe('型別：PromptRequest 帶 kind 與 slot', () => {
  it('三份 request 的 kind／slot 對上 slot 欄位', () => {
    const all: [Kind, PromptRequest][] = [['natal', reqs.natal], ['dayun', reqs.dayun], ['liunian', reqs.liunian]]
    for (const [k, r] of all) {
      expect(r.kind).toBe(k)
      expect(r.slot).toBe(BASE[k].slot)
    }
  })
})

/* ───────────── 整頁（SingleView） ───────────── */

describe('單人頁整頁：三區、data-testid 清單（§2.6、AC-02、AC-05）', () => {
  const h = renderToStaticMarkup(<SingleView person={p} now={NOW} />)
  const sections = [...h.matchAll(/data-testid="ai-reading" data-kind="(\w+)"/g)].map((m) => m[1])

  it('恰好 3 個 ai-reading，kind 依序 natal／dayun／liunian；標題 id 不重複', () => {
    expect(sections).toEqual(['natal', 'dayun', 'liunian'])
    const ids = [...h.matchAll(/id="(ai-title-\w+)"/g)].map((m) => m[1])
    expect(ids).toEqual(['ai-title-natal', 'ai-title-dayun', 'ai-title-liunian'])
  })
  it('未設定 Key：ai-setup 全頁恰好 1 個（在本命區）；Tier 3／4 各一個 ai-setup-link；3 顆 copy-pro-prompt 各在自己的區', () => {
    expect(count(h, 'ai-setup')).toBe(1)
    expect(count(h, 'ai-setup-link')).toBe(2)
    expect(count(h, 'copy-pro-prompt')).toBe(3)
    expect(count(h, 'ai-long-hint')).toBe(3)
    const natal = h.slice(h.indexOf('data-kind="natal"'), h.indexOf('data-kind="dayun"'))
    expect(count(natal, 'ai-setup')).toBe(1)
    expect(natal).toContain('複製本命 Prompt')
    expect(h.slice(h.indexOf('data-kind="dayun"'), h.indexOf('data-kind="liunian"'))).toContain(`複製 ${dy.ganZhi}大運 Prompt`)
    expect(h.slice(h.indexOf('data-kind="liunian"'))).toContain('複製 2026 年流年 Prompt')
  })
  it('Tier 錨點、膠囊、喜用神橫條、規則速覽、流月條、跳轉列都在；預設沒有回到目前鈕、沒有截斷提示', () => {
    for (const id of ['tier-natal', 'tier-dayun', 'tier-liunian', 'favor-bar', 'pill-current-dayun', 'pill-current-year', 'liuyue-strip', 'liuyue-table', 'scene-fold', 'personality-fold', 'jump-bar', 'jump-natal', 'jump-dayun', 'jump-liunian'])
      expect(count(h, id), id).toBe(1)
    for (const id of ['tier-natal', 'tier-dayun', 'tier-liunian']) expect(h).toContain(`id="${id}"`)
    expect(count(h, 'rule-glance')).toBe(2)
    expect(count(h, 'back-to-current')).toBe(0)
    expect(count(h, 'back-to-current-dayun')).toBe(0)
    expect(count(h, 'ai-truncated')).toBe(0)
    expect(count(h, 'liuyue-unsupported')).toBe(0)
    for (const id of ['work', 'money', 'love', 'people', 'health']) expect(h.split(`data-domain="${id}"`)).toHaveLength(3)
  })
  it('AC-01：十神／藏干／納音全開，不包在任何 <details> 內；單人頁無 YearPicker', () => {
    const pillars = h.slice(h.indexOf('>四柱<'), h.indexOf('>五行分布<'))
    expect(pillars).toContain('data-testid="hidden-stems"')
    expect(pillars).not.toContain('<details')
    expect(h).not.toContain('year-quick-')
  })
  it('四柱卡標題旁一句白話身分（你是○○：…）', () => {
    expect(h).toMatch(/你是[甲乙丙丁戊己庚辛壬癸][木火土金水]：像/)
  })
})

describe('ai-model-hint（AC-07）：流年固定顯示；本命只在有特殊格局提示時', () => {
  const charts = randomCharts(60, 4)
  const withHint = charts.find((c) => specialPatternHints(c).length > 0)!
  const without = charts.find((c) => specialPatternHints(c).length === 0)!
  const page = (chart: typeof withHint) => renderToStaticMarkup(<SingleView person={{ id: 'x', name: '測試', chart }} now={NOW} />)
  it('有提示：本命＋流年各 1；無提示：只有流年 1', () => {
    const a = page(withHint)
    expect(count(a, 'ai-model-hint')).toBe(2)
    expect(count(a.slice(a.indexOf('data-kind="natal"'), a.indexOf('data-kind="dayun"')), 'ai-model-hint')).toBe(1)
    const b = page(without)
    expect(count(b, 'ai-model-hint')).toBe(1)
    expect(count(b.slice(b.indexOf('data-kind="liunian"')), 'ai-model-hint')).toBe(1)
    expect(a).toContain('Claude Fable 5.2')
    expect(a).not.toMatch(/\$\d|美元|元\/|最貴/)
  })
})

describe('D-1：選到 2100 年以後的流年，整頁不白屏', () => {
  it('2025 年出生、今天是 2101 年：顯示 liuyue-unsupported、不渲染流月條、流年複製鈕 disabled、規則速覽照常', () => {
    const chart = computeChart({ ...toBirthInput(SAMPLE_PEOPLE[0]), date: '2025-03-01' }, new Date('2101-06-01'))
    expect(chart.yun.currentYear).toBe(2101)
    let h = ''
    expect(() => (h = renderToStaticMarkup(<SingleView person={{ id: 'late', name: '晚生', chart }} now={Date.UTC(2101, 5, 1)} />))).not.toThrow()
    expect(count(h, 'liuyue-unsupported')).toBe(1)
    expect(h).toContain('這一年超出節氣表支援範圍（1901–2099），流月與流年深解暫不提供；大運與流年規則速覽仍可參考。')
    expect(count(h, 'liuyue-strip')).toBe(0)
    const ln = h.slice(h.indexOf('data-kind="liunian"'))
    expect(tagOf(ln, 'copy-pro-prompt')).toMatch(/disabled=""/)
    expect(count(ln, 'ai-unavailable')).toBe(1)
    expect(count(h, 'rule-glance')).toBe(2)
  })
})

describe('AI 設定：輸出上限欄下方的下限說明（§3.7）', () => {
  it('寫明本命／大運 16,384、流年 32,768、自訂端點除外', () => {
    const h = renderToStaticMarkup(<MaxTokensField value={2048} onChange={noop} />)
    expect(h).toContain('單人深解會自動提高到至少：本命／大運 16,384、流年 32,768（自訂端點除外）')
  })
})
