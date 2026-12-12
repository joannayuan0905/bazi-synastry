/**
 * LLM_SPEC §1、§4.2／4.3、§6 D-4／R-3／H-2：AI 卡片位置與無 Key 畫面、罐頭文案降級、客觀層保留、安全 Markdown（XSS）。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AiReadingCard } from '../src/components/AiReadingCard'
import { AiStatusLabel } from '../src/components/AiSettings'
import { PairView } from '../src/components/PairView'
import { SafeMarkdown } from '../src/components/SafeMarkdown'
import { SingleView } from '../src/components/SingleView'
import { computeChart } from '../src/lib/bazi'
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

describe('單人頁：AI 深度解盤卡片接手第一屏', () => {
  const h = renderToStaticMarkup(<SingleView person={refs[0]} />)
  const at = (s: string) => h.indexOf(s)

  it('位置：四柱與五行分布之下、規則版性格與喜用神之上', () => {
    expect(at('>五行分布<')).toBeLessThan(at('data-testid="ai-reading"'))
    expect(at('data-testid="ai-reading"')).toBeLessThan(at('data-testid="personality-fold"'))
    expect(at('data-testid="personality-fold"')).toBeLessThan(at('>喜用神<'))
  })
  it('原罐頭性格降級：收在預設收合的 <details> 內', () => {
    const fold = h.slice(at('data-testid="personality-fold"') - 200, at('data-testid="personality-profile"'))
    expect(fold).toMatch(/<details data-testid="personality-fold" class="group">/)
    expect(fold).not.toMatch(/<details[^>]*open/)
  })
  it('未設定 Key：客觀關鍵標籤＋兩顆主按鈕（複製 Prompt、設定 Key），沒有空框', () => {
    const card = h.slice(at('data-testid="ai-reading"'), at('data-testid="personality-fold"'))
    for (const label of ['日主', '月令', '主要刑沖', '喜用方向']) expect(card).toContain(`>${label}</dt>`)
    expect(card).toContain('一鍵複製專業論命 Prompt')
    expect(card).toContain('設定自己的 API Key（站內直接解盤）')
    expect(card).not.toContain('data-testid="ai-output"')
    expect(card).not.toContain('data-testid="ai-generate"')
    // 複製按鈕是主按鈕樣式（與設定按鈕同等醒目）
    expect(card).toMatch(/data-variant="default"[^>]*data-testid="copy-pro-prompt"|data-testid="copy-pro-prompt"[^>]*data-variant="default"/)
  })
  it('來源標示：AI 全局綜合解讀（可能依特殊格局覆核）＋僅供參考聲明', () => {
    expect(h).toContain('AI 全局綜合解讀（可能依特殊格局覆核上方規則初判）')
    expect(h).toContain('AI 解讀僅供參考，客觀四柱以上方排盤表為準')
  })
  it('客觀結構層完整保留：四柱、五行、喜用神、大運', () => {
    for (const s of ['>四柱<', '>五行分布<', '>喜用神<', '>大運<']) expect(h).toContain(s)
  })
  it('時辰不明的人一樣有 AI 卡片', () => {
    expect(renderToStaticMarkup(<SingleView person={refs[2]} />)).toContain('data-testid="ai-reading"')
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
    const h = renderToStaticMarkup(<AiReadingCard title="T" action="A" request={singleRequest(refs[0])} scope="s" keyTags={[]} />)
    expect(h).toContain('data-mode="single"')
    expect(h).toContain('data-phase="idle"')
  })
  it('頁首狀態燈：未設定', () => {
    expect(renderToStaticMarkup(<AiStatusLabel />)).toContain('未設定')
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
