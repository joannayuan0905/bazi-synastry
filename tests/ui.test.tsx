/**
 * 元件層驗收（renderToStaticMarkup，不需瀏覽器）：AC-01、AC-04、AC-06、AC-07(4)、AC-09、AC-10。
 */
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LensSections, PairView } from '../src/components/PairView'
import { PersonalityCard } from '../src/components/PersonalityCard'
import { SingleView } from '../src/components/SingleView'
import { YunPanel } from '../src/components/YunPanel'
import { LiuNianPanel } from '../src/components/LiuNianPanel'
import { ElementBars, ResonanceChart } from '../src/components/charts'
import { StrengthCard } from '../src/components/StrengthCard'
import { GanZhi, PillarTable, TenGodTag } from '../src/components/shared'
import { GAN_WUXING, ZHI_WUXING, computeChart } from '../src/lib/bazi'
import { blindResult } from '../src/lib/blind'
import { liuNianGanZhi } from '../src/lib/liunian'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { lensView } from '../src/lib/lensView'
import { LENS_IDS, LENS_LABEL } from '../src/lib/relationshipLens'
import { blindResonance, resonanceAriaLabel } from '../src/lib/resonance'
import { LIUNIAN_QUICK_YEARS } from '../src/lib/rules'
import { analyzePair } from '../src/lib/synastry'
import { proseName } from '../src/lib/utils'

const now = new Date('2026-06-01')
const refs = SAMPLE_PEOPLE.map((p) => ({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), now) }))
const WX_VAR: Record<string, string> = { 木: 'var(--wx-wood)', 火: 'var(--wx-fire)', 土: 'var(--wx-earth)', 金: 'var(--wx-metal)', 水: 'var(--wx-water)' }
const wxOf = (ch: string) => GAN_WUXING[ch] ?? ZHI_WUXING[ch]
const noop = () => {}

/** 取出 html 中所有帶 data-wx 的干支字：[字, data-wx, style] */
function glyphs(html: string) {
  return [...html.matchAll(/<span data-wx="([木火土金水])" style="color:([^"]+)">([^<])<\/span>/g)].map((m) => ({ wx: m[1], color: m[2], ch: m[3] }))
}
/** 依 data-testid 前綴切出每個片段（到下一個同類片段為止） */
function segments(html: string, prefix: string, end = '</button>') {
  return html.split(`data-testid="${prefix}`).slice(1).map((s) => s.slice(0, s.indexOf(end)))
}
function expectColored(seg: string, gz: string) {
  const g = glyphs(seg)
  expect(g.map((x) => x.ch).join('')).toContain(gz)
  for (const x of g) {
    expect(x.wx).toBe(wxOf(x.ch))
    expect(x.color).toBe(WX_VAR[x.wx])
  }
}

describe('AC-09：本命性格與天生格局', () => {
  it('IA v1 順序：四柱 → 五行分布 → 喜用神橫條（手機以 CSS order 排在五行前）→ 本命 AI（含規則版生活場景、性格速寫收合）→ 大運 → 流年', () => {
    const h = renderToStaticMarkup(<SingleView person={refs[0]} self={{ isSelf: false, onToggle: noop }} />)
    const at = (s: string) => h.indexOf(s)
    expect(at('>四柱<')).toBeGreaterThan(0)
    expect(at('>四柱<')).toBeLessThan(at('>五行分布<'))
    expect(at('>五行分布<')).toBeLessThan(at('>喜用神<'))
    expect(at('>喜用神<')).toBeLessThan(at('data-testid="tier-natal"'))
    expect(at('data-testid="tier-natal"')).toBeLessThan(at('data-testid="favor-scenes"'))
    expect(at('data-testid="favor-scenes"')).toBeLessThan(at('data-testid="personality-profile"'))
    expect(at('data-testid="personality-profile"')).toBeLessThan(at('>十年大運<'))
    expect(at('>十年大運<')).toBeLessThan(at('data-testid="tier-liunian"'))
    // 手機：喜用神（order-2）排在五行（order-3）之前；桌機（@4xl）五行回到第一列右欄、喜用神跨兩欄
    expect(h).toMatch(/class="[^"]*order-2 @4xl:order-3 @4xl:col-span-2[^"]*" data-testid="favor-bar"|data-testid="favor-bar" class="[^"]*order-2 @4xl:order-3 @4xl:col-span-2/)
    expect(h).toMatch(/class="[^"]*order-3 @4xl:order-2[^"]*"><div[^>]*><h3[^>]*>五行分布</)
    // 四柱之前沒有其他 Panel（只有標題列與警示）
    expect(h.slice(0, at('>四柱<')).match(/rounded-\[10px\] border bg-card/g)?.length ?? 0).toBe(1)
  })
  it('暫時檢視（沒有本人操作）一樣顯示', () => {
    const h = renderToStaticMarkup(<SingleView person={refs[2]} />)
    expect(h).toContain('data-testid="personality-profile"')
    expect(h).toContain('時辰不明：格局與十神佔比只用年、月、日三柱，僅供參考')
  })
  it('命名列＋白話總結＋3 個固定子區塊，各有收合的命理依據', () => {
    const h = renderToStaticMarkup(<PersonalityCard chart={refs[0].chart} />)
    const text = h.replace(/<[^>]+>/g, '')
    expect(text).toMatch(/日主戊土・中和偏強/)
    expect(text).toMatch(/月令偏印格/)
    expect(h).toContain('data-testid="personality-hook"')
    const titles = [...h.matchAll(/<h4 class="text-sm font-semibold">([^<]+)<\/h4>/g)].map((m) => m[1])
    expect(titles).toEqual(['核心性格與行事風格', '天生優勢與適合發展方向', '需要避免的雷點與注意事項'])
    expect(h.match(/<details/g)).toHaveLength(3)
    expect(h).not.toMatch(/<details[^>]*open/)
    expect(h).toContain('lg:grid-cols-3')
  })
})

describe('AC-01：合盤頁 4 個視角頁籤', () => {
  const r = analyzePair(refs[0], refs[1])
  const view = (lens: (typeof LENS_IDS)[number]) =>
    renderToStaticMarkup(<PairView r={r} lens={lens} onLensChange={noop} tab="natal" onTabChange={noop} year={2026} onYearChange={noop} onSaveReport={noop} />)
  it('標題下方、分數上方；文字依序為伴侶／工作同事／生意合夥／家人朋友；testid 依規格', () => {
    const h = view('coworker')
    expect(h.indexOf('data-testid="lens-tabs"')).toBeGreaterThan(h.indexOf('<h2'))
    expect(h.indexOf('data-testid="lens-tabs"')).toBeLessThan(h.indexOf('data-testid="pair-score"'))
    const tabs = [...h.matchAll(/data-testid="lens-tab-(\w+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]])
    expect(tabs).toEqual([
      ['partner', '伴侶'],
      ['coworker', '工作同事'],
      ['business', '生意合夥'],
      ['family', '家人朋友'],
    ])
    expect(tabs.map((t) => t[1])).toEqual(LENS_IDS.map((l) => LENS_LABEL[l]))
    // 一排 4 格等寬、13px，不換行
    expect(h).toMatch(/data-testid="lens-tabs"[^>]*grid[^>]*grid-cols-4|grid-cols-4[^>]*data-testid="lens-tabs"/)
    expect(h).toMatch(/text-\[13px\]/)
  })
  it('相處重點：左欄 3 段合拍、右欄 1 段最容易踩到的點；換視角內容跟著換、干支綜合分不變', () => {
    for (const lens of LENS_IDS) {
      const h = view(lens)
      const good = h.slice(h.indexOf('data-testid="lens-good"'), h.indexOf('data-testid="lens-focus"'))
      expect(good.match(/data-testid="lens-answer"/g)).toHaveLength(3)
      for (const b of lensView(r, lens).highlights) expect(good).toContain(b.question.replace('&', '&amp;'))
      expect(h).toContain(`干支綜合分 <span class="font-semibold text-foreground">${r.score}</span>／100`)
      expect(h).not.toContain('data-testid="pair-summary"')
    }
  })
})

describe('AC-04：主畫面雙人合盤的五行共鳴分佈圖', () => {
  const r = analyzePair(refs[0], refs[1])
  const h = renderToStaticMarkup(<LensSections r={r} lens="partner" initial="detail" />)
  const natal = h.slice(h.indexOf('data-section="detail"'))
  it('「五行與十神對照」頁籤第一個圖表區塊，標題「五行共鳴：你們補在哪」', () => {
    expect(natal.indexOf('五行共鳴：你們補在哪')).toBeGreaterThan(0)
    expect(natal.indexOf('五行共鳴：你們補在哪')).toBeLessThan(natal.indexOf('日主雙向互看'))
    expect(natal.indexOf('data-testid="resonance-chart"')).toBeLessThan(natal.indexOf(r.a.name + '</span><span class="text-xs text-muted-foreground">日主'))
  })
  it('雙人疊圖雷達（A 實線、B 虛線）、圖例寫兩人名字、5 列長條寫兩人百分比與狀態', () => {
    expect(natal).toMatch(/data-testid="resonance-chart" data-layout="responsive"/)
    expect(natal).toMatch(/data-series="a"[^>]*stroke="var\(--foreground\)"/)
    expect(natal).toMatch(/data-series="b"[^>]*stroke-dasharray="3 2"/)
    const legend = natal.slice(natal.indexOf('data-testid="resonance-legend"'), natal.indexOf('data-testid="resonance-chart"'))
    expect(legend).toContain(proseName(r.a.name))
    expect(legend).toContain(proseName(r.b.name))
    const rows = segments(natal, 'resonance-row"', '</li>')
    expect(rows).toHaveLength(5)
    for (const row of rows) {
      expect(row).toMatch(new RegExp(`${proseName(r.a.name)} \\d+%・${proseName(r.b.name)} \\d+%`))
      expect(row).toMatch(/data-bar="a"/)
      expect(row).toMatch(/data-bar="b"[^>]*dashed/)
    }
    // 手機上下堆疊：預設 1 欄，sm 以上才並排
    expect(natal).toMatch(/data-layout="responsive" class="grid items-center grid-cols-1[^"]*sm:grid-cols-/)
  })
  it('圖表正下方緊接白話解讀與百分比說明；沒有「朱紅箭頭」', () => {
    const i = natal.indexOf('data-testid="resonance-conclusion"')
    expect(i).toBeGreaterThan(natal.indexOf('data-testid="resonance-chart"'))
    expect(natal.slice(i)).toContain('百分比是各自命盤裡這個五行的占比，不是兩人比多少。')
    expect(h).not.toContain('朱紅箭頭')
  })
  it('黃金互補段寫出「誰的哪個五行補誰的短板、用神或喜神」', () => {
    const base = computeChart({ date: '1950-12-09', time: '05:30', timeUnknown: false, gender: 'female', longitude: 121.56, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true }, now)
    const other = computeChart({ date: '1991-01-20', time: '11:30', timeUnknown: false, gender: 'female', longitude: 121.56, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true }, now)
    const g = renderToStaticMarkup(<LensSections r={analyzePair({ id: 'a', name: '小安', chart: base }, { id: 'b', name: '阿哲', chart: other })} lens="partner" initial="detail" />)
    const c = g.slice(g.indexOf('data-testid="resonance-conclusion"'))
    expect(c).toMatch(/data-kind="golden"/)
    expect(c).toMatch(/(小安|阿哲)的[木火土金水]剛好是(小安|阿哲)最缺、也最需要的（(用神|喜神)）/)
    expect(g).toMatch(/data-emphasis="strong"[^>]*>(小安|阿哲)→(小安|阿哲) ★黃金互補/)
  })
})

describe('盲測共鳴卡用同一個元件：零干支、零生日、外觀並排', () => {
  it('layout="side"：150px 雷達＋右側 1 條長條，沒有精確比例', () => {
    const br = blindResult(computeChart({ date: '1995-03-15', time: '', timeUnknown: true, gender: 'female', longitude: 121.56, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true }, now), refs[0].chart)
    const c = blindResonance(br, 'Joanna')
    const h = renderToStaticMarkup(<ResonanceChart series={c.series} rows={c.rows} layout="side" ariaLabel={resonanceAriaLabel(c.series, c.rows)} />)
    expect(h).toMatch(/data-layout="side" class="grid items-center grid-cols-\[150px_1fr\]/)
    expect(h).toMatch(/<svg viewBox="0 0 160 166"[^>]*width="150"/)
    expect(h).not.toMatch(/data-bar="b"/)
    const text = h.replace(/<[^>]+>/g, '') + c.rows.map((x) => x.valueText).join()
    expect(text).not.toMatch(/[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]/)
    expect(text).not.toMatch(/%|1995|0315/)
  })
})

describe('AC-06：十神純五行彩色文字', () => {
  it('TenGodTag 沒有底色、圓角、內距，只有字色＋data-wx', () => {
    const h = renderToStaticMarkup(<TenGodTag label="正官" wx="水" />)
    expect(h).toContain('data-wx="水"')
    expect(h).toContain('style="color:var(--wx-water)"')
    expect(h).not.toMatch(/background|rounded|px-1/)
  })
  it('四柱：主星 14px／600、藏干 12px／400；全部十神都無底色', () => {
    const h = renderToStaticMarkup(<PillarTable chart={refs[0].chart} />)
    const tags = [...h.matchAll(/<span data-wx="([^"]+)" data-testid="ten-god" class="([^"]+)" style="([^"]+)">([^<]+)<\/span>/g)]
    expect(tags.length).toBeGreaterThan(8)
    for (const t of tags) {
      expect(t[3]).toBe(`color:${WX_VAR[t[1]]}`)
      expect(t[2]).not.toMatch(/bg-|rounded/)
    }
    const main = tags.filter((t) => /text-sm font-semibold/.test(t[2]))
    const hidden = tags.filter((t) => /text-xs font-normal/.test(t[2]))
    expect(main).toHaveLength(4) // 年、月、日（日主）、時干
    expect(hidden.length).toBe(refs[0].chart.pillars.reduce((s, p) => s + p.hiddenGan.length, 0))
  })
  it('大運／流年解說卡、本命性格區塊的十神也是 500 粗、無底色', () => {
    const y = renderToStaticMarkup(<YunPanel chart={refs[0].chart} />)
    const p = renderToStaticMarkup(<PersonalityCard chart={refs[1].chart} />) // 阿哲：主導十神偏印
    for (const h of [y, p]) {
      const tags = [...h.matchAll(/data-testid="ten-god" class="([^"]+)" style="([^"]+)"/g)]
      expect(tags.length).toBeGreaterThan(0)
      for (const t of tags) {
        expect(t[1]).toContain('font-medium')
        expect(t[2]).toMatch(/^color:var\(--wx-\w+\)$/)
      }
    }
  })
})

describe('AC-07 (4)：四柱表 5 列直接可見', () => {
  it('十神、天干、地支、藏干、納音都在表內，不包在收合裡；藏干靠上對齊', () => {
    const h = renderToStaticMarkup(<PillarTable chart={refs[1].chart} />)
    for (const row of ['十神', '天干', '地支', '藏干', '納音']) expect(h).toContain(`>${row}</th>`)
    expect(h).not.toContain('<details')
    expect(h).toMatch(/data-testid="hidden-stems" class="[^"]*align-top/)
    expect(h).toMatch(/inline-flex items-baseline justify-center gap-1 whitespace-nowrap/)
  })
})

describe('AC-10：大運／流年／流月干支五行配色', () => {
  const chart = refs[0].chart
  const y = renderToStaticMarkup(<YunPanel chart={chart} />)
  it('G1 大運卡：每個干支字有 data-wx、色＝對應 --wx-*；選中不是深色填底；已過的大運干支不透明', () => {
    const cards = segments(y, 'dayun-card-')
    expect(cards.length).toBe(Math.min(9, chart.yun.daYun.length))
    cards.forEach((seg, i) => expectColored(seg, chart.yun.daYun[i].ganZhi))
    for (const seg of cards) {
      expect(seg).not.toMatch(/bg-primary|text-primary-foreground/)
      const glyphPart = seg.slice(0, seg.indexOf('data-testid="dayun-meta"'))
      expect(glyphPart).not.toContain('opacity-55')
    }
    const selected = cards.find((s) => s.includes('aria-pressed="true"'))!
    expect(selected).toMatch(/border-2 border-foreground bg-muted/)
  })
  it('G2 流年列：干支一律五行色（不再用灰字區分）', () => {
    const items = segments(y, 'liunian-item-')
    expect(items.length).toBeGreaterThan(0)
    for (const seg of items) {
      const gz = seg.match(/aria-label="\d+ (..)年/)![1]
      expectColored(seg, gz)
      expect(seg.slice(seg.indexOf('data-testid="ganzhi"'))).not.toMatch(/^[^>]*text-muted-foreground/)
    }
  })
  it('解說卡標題（大運、流年）也走 GanZhi', () => {
    expect(segments(y, 'dayun-detail', '</h4>')[0]).toMatch(/data-testid="ganzhi"/)
    expect(segments(y, 'liunian-detail', '</h4>')[0]).toMatch(/data-testid="ganzhi"/)
  })
  const r = analyzePair(refs[0], refs[1])
  const l = renderToStaticMarkup(<LiuNianPanel r={r} year={2026} onYearChange={noop} />)
  it('G3 流年合盤標題「2026 丙午年」', () => {
    const title = l.slice(l.indexOf('<h3'), l.indexOf('</h3>'))
    expectColored(title, '丙午')
  })
  it('G4 快速年份按鈕：干支上色；選中＝bg-muted＋外框＋aria-pressed、年份 600，不是深色填底', () => {
    const btns = [...l.matchAll(/<button[^>]*data-testid="year-quick-\d+"[^>]*>[\s\S]*?<\/button>/g)].map((m) => m[0])
    expect(btns).toHaveLength(LIUNIAN_QUICK_YEARS.length)
    btns.forEach((seg, i) => expectColored(seg, liuNianGanZhi(LIUNIAN_QUICK_YEARS[i]).ganZhi))
    const sel = btns.find((s) => s.includes('aria-pressed="true"'))!
    expect(sel).toMatch(/border-foreground bg-muted/)
    expect(sel).toMatch(/tabular font-semibold/)
    for (const s of btns) expect(s).not.toMatch(/bg-primary/)
  })
  it('G5 流月節奏條地支、G6 流月表干支：全部上色', () => {
    const strip = l.slice(l.indexOf('aria-label="流月節奏"'), l.indexOf('</ol>', l.indexOf('aria-label="流月節奏"')))
    const zhis = glyphs(strip)
    expect(zhis).toHaveLength(12)
    for (const z of zhis) expect(z.wx).toBe(ZHI_WUXING[z.ch])
    const table = l.slice(l.indexOf('<tbody'), l.indexOf('</tbody>'))
    const rows = table.split('<th scope="row"').slice(1)
    expect(rows).toHaveLength(12)
    for (const row of rows) {
      const g = glyphs(row.slice(0, row.indexOf('</th>')))
      expect(g).toHaveLength(2)
      for (const x of g) expect(x.color).toBe(WX_VAR[wxOf(x.ch)])
    }
  })
  it('YunPanel、LiuNianPanel 內 grep 不到自寫的干支 style={{ color；都經由 shared.tsx 的 GanZhi', () => {
    for (const f of ['YunPanel.tsx', 'LiuNianPanel.tsx']) {
      const src = readFileSync(new URL(`../src/components/${f}`, import.meta.url), 'utf8')
      expect(src, f).not.toMatch(/style=\{\{\s*color/)
      expect(src, f).not.toMatch(/InkGanZhi|WX_COLOR/)
      expect(src, f).toMatch(/import \{[^}]*GanZhi[^}]*\} from '\.\/shared'/)
    }
  })
  it('GanZhi：一字一色，非干支字不加 data-wx', () => {
    const h = renderToStaticMarkup(<GanZhi gz="甲子年" />)
    expect(glyphs(h).map((x) => [x.ch, x.wx])).toEqual([
      ['甲', '木'],
      ['子', '水'],
    ])
    expect(h).toContain('<span>年</span>')
  })
})

describe('v1.2 微調：五行說明、喜用神單一摘要、大運流年四面向', () => {
  const chart = refs[0].chart
  it('AC-01 五行分布：每列是 button、預設收合、標籤為偏旺／偏弱／均衡且為中性灰階（v1.2.1 去彩色）；0% 不崩潰', () => {
    const h = renderToStaticMarkup(<ElementBars shares={chart.shares} scores={chart.elements} />)
    expect(h.match(/aria-expanded="false"/g)).toHaveLength(5)
    expect(h).not.toContain('data-testid="element-trait"')
    const levels = [...h.matchAll(/<span data-testid="element-level" data-level="(\w+)" class="([^"]*)"( style="[^"]*")?>([^<]+)</g)]
    expect(levels).toHaveLength(5)
    for (const m of levels) {
      expect(['偏旺', '偏弱', '均衡']).toContain(m[4])
      expect(m[3]).toBeUndefined()
      expect(m[2]).toContain('bg-muted')
      expect(m[2]).toContain('border-border')
      expect(m[2]).toMatch(/text-(foreground|muted-foreground)/)
      expect(m[2]).not.toMatch(/destructive|wx-|red|green|amber|yellow/)
    }
    const zero = renderToStaticMarkup(
      <ElementBars shares={{ 木: 0, 火: 1, 土: 0, 金: 0, 水: 0 }} scores={{ 木: 0, 火: 10, 土: 0, 金: 0, 水: 0 }} />,
    )
    expect(zero).toContain('data-level="low"')
    expect(zero).toContain('data-level="high"')
  })

  it('AC-02 喜用神：不出現抽象分類與舊的微行動清單，呈現一句總結＋用喜忌速查＋場景分頁', () => {
    for (const ref of refs) {
      const h = renderToStaticMarkup(<StrengthCard chart={ref.chart} />)
      expect(h).not.toMatch(/工作節奏|人際能量|生活節律|生活習慣/)
      expect(h).not.toContain('data-testid="favor-actions"')
      expect(h).not.toContain('的人可以這麼做')
      expect(h).toContain('data-testid="strength-roles"')
      expect(h).toContain('data-testid="favor-summary"')
      expect(h).toContain('data-testid="favor-scenes"')
    }
  })

  it('AC-06 時辰不明：喜用神摘要、大運卡、流年卡都顯示提示', () => {
    const unknown = computeChart({ ...toBirthInput(SAMPLE_PEOPLE[0]), time: '', timeUnknown: true }, now)
    const s = renderToStaticMarkup(<StrengthCard chart={unknown} />)
    expect(s).toContain('出生時辰不明，喜用神與做法僅供參考')
    // 提示在白話總結上方
    expect(s.indexOf('喜用神與做法僅供參考')).toBeLessThan(s.indexOf('data-testid="favor-summary"'))
    const y = renderToStaticMarkup(<YunPanel chart={unknown} />)
    for (const id of ['dayun-detail', 'liunian-detail']) {
      const seg = y.split('data-testid="' + id + '"')[1].split('</article>')[0]
      expect(seg, id).toMatch(/出生時辰不明，[^<]*僅供參考/)
    }
    // 有時辰的人不顯示
    expect(renderToStaticMarkup(<StrengthCard chart={chart} />)).not.toContain('時辰不明，喜用神與做法')
  })

  it('AC-03 大運與流年卡：開頭總結＋規則速覽固定五面向（IA §2.7），原始十神與互動收進「命理依據」', () => {
    const y = renderToStaticMarkup(<YunPanel chart={chart} />)
    for (const id of ['dayun-detail', 'liunian-detail']) {
      const seg = y.split('data-testid="' + id + '"')[1].split('</article>')[0]
      expect(seg).toContain('data-testid="fortune-headline"')
      const labels = [...seg.matchAll(/<dt class="font-semibold">([^<]+)<\/dt>/g)].map((m) => m[1])
      expect(labels).toEqual(['工作轉職', '財運資源', '感情婚姻', '家庭人際', '健康心態'])
      expect(seg).toMatch(/<details data-testid="fortune-basis"/)
      expect(seg.slice(0, seg.indexOf('<details'))).not.toContain('與原局的互動')
    }
  })

  it('D-2 未起運新生兒：大運與流年都正常渲染並提示尚未進入第一步大運', () => {
    const baby = computeChart({ ...toBirthInput(SAMPLE_PEOPLE[0]), date: '2026-05-01' }, now)
    const y = renderToStaticMarkup(<YunPanel chart={baby} />)
    expect(y).toContain('data-testid="liunian-detail"')
    expect(y).toContain('目前尚未進入第一步大運')
  })
})
