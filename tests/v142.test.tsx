/**
 * v1.4.2：Eva 複測（6145f16）N-1、R-1、M-2 修正。
 * M-2 「五行與十神對照」分頁內每一句／每段 <p>／箭頭標籤最多出現 1 次；
 * N-1 同盤（同頻型）時相處重點與最容易踩到的點不寫單向「誰補誰／誰耗誰」，改寫旺弱同步；
 * R-1 「相處重點」↔「五行與十神對照」零逐字重複，且「相處重點」↔「互動摩擦與避雷」維持零重複。
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LensSections, type LensSection } from '../src/components/PairView'
import { PillarTable } from '../src/components/shared'
import { computeChart } from '../src/lib/bazi'
import { lensView } from '../src/lib/lensView'
import { SAMPLE_PEOPLE, toBirthInput, type Person } from '../src/lib/people'
import { LENS_IDS, elementRows, pairSignals, toResonanceRows, type LensId } from '../src/lib/relationshipLens'
import { analyzePair, type PairResult } from '../src/lib/synastry'
import { randomCharts } from './calibration'

const now = new Date('2026-06-01')
const person = (name: string, date: string, time: string, extra: Partial<Person> = {}): Person => ({
  id: name, name, gender: 'female', date, time, timeUnknown: false, cityId: 'taipei', longitude: 121.56, tzOffset: 8,
  useTrueSolar: true, ziMode: 'late23', tags: [], note: '', createdAt: 0, ...extra,
})
const chartOf = (p: Person) => computeChart(toBirthInput(p), now)
const refOf = (p: Person) => ({ id: p.id, name: p.name, chart: chartOf(p) })
const pairOf = (a: Person, b: Person) => analyzePair({ ...refOf(a), id: `${a.id}-a` }, { ...refOf(b), id: `${b.id}-b` })

const xiaomei = person('小美', '1994-03-15', '09:30')
const ahao = person('阿豪', '1991-10-08', '20:15', { gender: 'male' })
/** QA 報告的主案例：兩人都旺金、兩人都缺水 */
const qaPair = pairOf(xiaomei, ahao)
const twins = pairOf(person('雙胞甲', '1993-06-18', '10:20'), person('雙胞乙', '1993-06-18', '10:20'))
const twinsNoTime = pairOf(person('未知甲', '1988-02-02', '12:00', { timeUnknown: true }), person('未知乙', '1988-02-02', '12:00', { timeUnknown: true }))

/** QA 用的人物（同 Eva 的 11 人名單思路：含同盤、時辰不明、單向、雙向） */
const roster = [
  xiaomei,
  ahao,
  person('雙胞甲', '1993-06-18', '10:20'),
  person('未知甲', '1988-02-02', '12:00', { timeUnknown: true }),
  person('阿甲', '1990-05-12', '08:30', { gender: 'male' }),
  person('阿乙', '1985-11-03', '23:40'),
  person('阿丙', '2000-02-29', '06:00', { gender: 'male' }),
  person('阿丁', '1978-08-08', '12:00', { timeUnknown: true }),
  person('阿戊', '1999-07-20', '03:10'),
]
const rosterPairs = roster.flatMap((a, i) => roster.slice(i + 1).map((b) => pairOf(a, b)))
const samplePairs = SAMPLE_PEOPLE.map(refOf).flatMap((a, i, all) => all.slice(i + 1).map((b) => analyzePair(a, b)))
const random = randomCharts(60, 142)
const randomPairs = random.reduce<PairResult[]>((acc, c, i, all) => (i % 2 ? [...acc, analyzePair({ id: `r${i - 1}`, name: `甲${i}`, chart: all[i - 1] }, { id: `r${i}`, name: `乙${i}`, chart: c })] : acc), [])
const pairs: PairResult[] = [qaPair, twins, twinsNoTime, ...rosterPairs, ...samplePairs, ...randomPairs]

/** 同年同月同日同時辰（同盤）：QA 案例＋另外 4 組，含時辰不明 */
const mirrorPairs: PairResult[] = [
  twins,
  twinsNoTime,
  pairOf(person('同甲', '1990-05-12', '08:30'), person('同乙', '1990-05-12', '08:30', { gender: 'male' })),
  pairOf(person('同丙', '1985-11-03', '23:40'), person('同丁', '1985-11-03', '23:40')),
  pairOf(person('同戊', '2000-02-29', '06:00'), person('同己', '2000-02-29', '06:00')),
  pairOf(person('同庚', '1978-08-08', '12:00', { timeUnknown: true }), person('同辛', '1978-08-08', '12:00', { timeUnknown: true })),
]

const ent = (h: string) => h.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const text = (h: string) => ent(h.replace(/<[^>]+>/g, ''))
const activePanel = (h: string) => {
  const i = h.search(/<div[^>]*data-state="active"[^>]*data-testid="section-panel"|<div[^>]*data-testid="section-panel"[^>]*data-state="active"/)
  return h.slice(i)
}
/** 分頁內的每一段文字（<p>），去掉「可以這樣做：」前綴 */
const paragraphs = (h: string) => [...activePanel(h).matchAll(/<p[^>]*>([^]*?)<\/p>/g)].map((m) => text(m[1]).replace(/^可以這樣做：/, '').trim()).filter(Boolean)
const cjk = (x: string) => (x.match(/[一-鿿]/g) ?? []).length
/**
 * 分頁內的每一句：每個標籤內的文字各自一段，再以 。！？； 與換行切分。
 * 只計「句子」：至少 8 個漢字，或帶方向箭頭的標籤（例「阿豪→小美 補到用神」）；
 * 「年／月」「劫財」「+3」這類表格格子、以及「小美 25%・阿豪 8%」數值列不算句子。
 */
const sentences = (h: string) =>
  ent(activePanel(h).replace(/<[^>]+>/g, '\n'))
    .split(/[。！？；\n]/)
    .map((x) => x.replace(/^可以這樣做：/, '').replace(/\s+/g, ' ').trim())
    .filter((x) => (cjk(x) >= 8 || x.includes('→')) && !/^\S+ \d+%・\S+ \d+%$/.test(x))
const dupes = (xs: string[]) => [...new Set(xs.filter((x, i) => xs.indexOf(x) !== i))]
const renderCache = new Map<string, string>()
const section = (r: PairResult, lens: LensId, s: LensSection) => {
  const k = `${pairs.indexOf(r)}|${mirrorPairs.indexOf(r)}|${r.a.name}|${r.b.name}|${lens}|${s}`
  if (!renderCache.has(k)) renderCache.set(k, renderToStaticMarkup(<LensSections r={r} lens={lens} initial={s} />))
  return renderCache.get(k)!
}
const label = (r: PairResult, l: LensId) => `${r.a.name}×${r.b.name} ${l}`

const ONE_WAY = /剛好是.*最需要|正好是.*最容易被耗|誰補誰|誰耗誰/
const BANNED = /合化|加密|技術上看不到/

describe('測試組合', () => {
  it('60 組以上，含 QA 案例、同盤、時辰不明、範例人物與隨機組合', () => {
    expect(pairs.length).toBeGreaterThanOrEqual(60)
    expect(pairSignals(qaPair).bothStrong).toContain('金')
    expect(pairSignals(qaPair).sharedLack).toContain('水')
    for (const r of mirrorPairs) expect(pairSignals(r).mirror, `${r.a.name}×${r.b.name}`).toBe(true)
    expect(mirrorPairs.filter((r) => !r.a.chart.hasTime).length).toBeGreaterThanOrEqual(2)
  })
})

describe('M-2 「五行與十神對照」分頁內每句只出現一次', () => {
  it('60+ 組 × 4 視角：所有句子與 <p> 段落都不重複', () => {
    for (const r of [...pairs, ...mirrorPairs])
      for (const l of LENS_IDS) {
        const h = section(r, l, 'detail')
        const s = sentences(h)
        expect(s.length).toBeGreaterThan(10)
        expect(dupes(s), label(r, l)).toEqual([])
        expect(dupes(paragraphs(h).filter((p) => cjk(p) >= 4)), label(r, l)).toEqual([])
      }
  })

  it('QA 案例小美 × 阿豪：依據欄的喜用／忌神白話與「喜用神對照」卡片不同句，卡片每種角色的白話只寫一次', () => {
    const h = activePanel(section(qaPair, 'partner', 'detail'))
    const all = text(h)
    for (const m of ['正是你的用神', '是你的喜神', '剛好是你的忌神']) expect(all.split(m).length - 1, m).toBe(1)
    expect(all.split('建議：把自己的界線和恢復方式說清楚').length - 1).toBe(1)
    const basis = text(h.slice(h.indexOf('data-testid="lens-basis"'), h.indexOf('</dl>')))
    expect(basis).toMatch(/喜用互補：阿豪補小美的用神：金/)
    expect(basis).toMatch(/忌神加重/)
    expect(basis).not.toContain('對方命局中旺的五行')
  })

  it('十神白話只在「日主雙向互看」出現；兩人互看十神相同時合成一列', () => {
    const all = text(activePanel(section(qaPair, 'partner', 'detail')))
    expect(all).toContain('劫財')
    expect(all.split('像競爭夥伴，有義氣也容易爭主導權').length - 1).toBe(1)
    expect(all).toContain('互看都是「劫財」')
  })

  it('「阿豪→小美」箭頭標籤帶角色或五行，同方向兩列也不會一字不差', () => {
    const rows = toResonanceRows(elementRows(qaPair), '小美', '阿豪').map((x) => x.status).filter((x) => x.includes('→'))
    expect(rows).toEqual(expect.arrayContaining(['阿豪→小美 補到用神', '阿豪→小美 補到喜神']))
    for (const r of pairs) {
      const st = toResonanceRows(elementRows(r), r.a.name, r.b.name).map((x) => x.status).filter((x) => x.includes('→'))
      expect(dupes(st), `${r.a.name}×${r.b.name}`).toEqual([])
    }
  })

  it('命理名詞仍看得到：對照分頁有喜用神／忌神／十神，命盤表有藏干／納音', () => {
    for (const r of [qaPair, twins])
      for (const l of LENS_IDS) {
        const all = text(activePanel(section(r, l, 'detail')))
        expect(all).toMatch(/用神|喜神/)
        expect(all).toMatch(/忌神/)
        expect(all).toMatch(/劫財|比肩|正財|正官|七殺|食神|傷官|偏財|正印|偏印/)
        expect(all).not.toMatch(BANNED)
      }
    const table = text(renderToStaticMarkup(<PillarTable chart={qaPair.a.chart} />))
    expect(table).toContain('藏干')
    expect(table).toContain('納音')
  })
})

describe('N-1 同盤（同頻型）不寫單向誰補誰／誰耗誰', () => {
  it('資料層：highlights／focus／focusTip／frictions 都沒有單向句，且有同頻敘述', () => {
    for (const r of mirrorPairs)
      for (const l of LENS_IDS) {
        const v = lensView(r, l)
        expect(v.tag).toBe('同頻型')
        const all = [...v.highlights, v.focus, ...v.frictions].flatMap((b) => [b.answer, b.tip ?? '']).concat(v.focusTip)
        for (const t of all) expect(t, `${label(r, l)}: ${t}`).not.toMatch(ONE_WAY)
        expect(all.join(''), label(r, l)).toMatch(/旺弱同步|節奏一致/)
      }
  })

  it('畫面：「相處重點」整頁（含最容易踩到的點）沒有單向句，且有同頻敘述', () => {
    for (const r of mirrorPairs)
      for (const l of LENS_IDS) {
        const h = section(r, l, 'focus')
        const focusAside = text(h.slice(h.indexOf('data-testid="lens-focus"'), h.indexOf('</aside>')))
        expect(focusAside).toContain('最容易踩到的點')
        for (const p of paragraphs(h)) expect(p, `${label(r, l)}: ${p}`).not.toMatch(ONE_WAY)
        expect(focusAside, label(r, l)).not.toMatch(ONE_WAY)
        expect(text(activePanel(h)), label(r, l)).toMatch(/旺弱同步|節奏一致/)
      }
  })

  it('1993-06-18 10:20 雙胞：伴侶「最容易踩到的點」寫兩人一起累，不寫誰的金耗誰', () => {
    const v = lensView(twins, 'partner')
    expect(v.focus.answer).not.toMatch(/雙胞甲.*雙胞乙|雙胞乙.*雙胞甲/)
    const coworker = lensView(twins, 'coworker')
    expect([...coworker.highlights, coworker.focus].map((b) => b.answer).join('')).not.toContain('最吃不消')
  })

  it('同盤的五行與十神對照也不畫單向箭頭', () => {
    for (const r of mirrorPairs) {
      expect(toResonanceRows(elementRows(r), r.a.name, r.b.name).some((x) => x.status.includes('→'))).toBe(false)
      // 依據欄、五行共鳴與喜用神對照（底部「分數明細」是逐條原始計分，不在此列）
      const h = activePanel(section(r, 'partner', 'detail'))
      const all = text(h.slice(0, h.indexOf('data-testid="score-breakdown"')))
      expect(all).toContain('一樣旺')
      expect(all).not.toMatch(new RegExp(`${r.a.name}補${r.b.name}|${r.b.name}補${r.a.name}`))
    }
  })

  it('不同盤的單向句維持（QA 案例仍點名阿豪補小美）', () => {
    const a = lensView(qaPair, 'partner').highlights.map((b) => b.answer).join('')
    expect(a).toContain('阿豪很旺的金剛好是小美最需要的能量')
  })
})

describe('R-1 相處重點 ↔ 五行與十神對照、相處重點 ↔ 互動摩擦與避雷：零逐字重複', () => {
  it('60+ 組 × 4 視角：句子集合不相交', () => {
    for (const r of [...pairs, ...mirrorPairs])
      for (const l of LENS_IDS) {
        const focus = new Set(sentences(section(r, l, 'focus')))
        expect(focus.size).toBeGreaterThan(0)
        const detail = sentences(section(r, l, 'detail')).filter((x) => focus.has(x))
        const friction = sentences(section(r, l, 'friction')).filter((x) => focus.has(x))
        expect(detail, `${label(r, l)} 相處重點↔五行與十神對照`).toEqual([])
        expect(friction, `${label(r, l)} 相處重點↔互動摩擦與避雷`).toEqual([])
      }
  })

  it('60+ 組 × 4 視角：<p> 段落也不相交', () => {
    for (const r of [...pairs, ...mirrorPairs])
      for (const l of LENS_IDS) {
        const focus = new Set(paragraphs(section(r, l, 'focus')))
        for (const s of ['detail', 'friction'] as LensSection[]) for (const p of paragraphs(section(r, l, s))) expect(focus.has(p), `${label(r, l)} ${s}: ${p}`).toBe(false)
      }
  })

  it('QA 案例：「兩人都缺水／都旺金」在兩個分頁換不同說法（相處重點寫日常做法、對照寫命盤結構）', () => {
    const focus = text(activePanel(section(qaPair, 'partner', 'focus')))
    const detail = text(activePanel(section(qaPair, 'partner', 'detail')))
    expect(focus).not.toContain('研究、溝通協調容易沒人做')
    expect(detail).not.toContain('研究、溝通協調容易沒人做')
    expect(focus.split('兩人都缺水').length - 1).toBe(1)
    expect(detail.split('兩人都缺水').length - 1).toBe(1)
    expect(detail).toContain('兩張命盤')
  })
})
