/**
 * v1.4.1：QA 報告 B-1～B-5 修正。
 * B-1 320px 下方分頁不位移／不切字；B-2 年份超出範圍的錯誤看得到、預覽四柱隱藏；
 * B-3 「相處重點」與「互動摩擦與避雷」零逐字重複；B-4 粗體警示句不出現用神／喜神／忌神；
 * B-5 同盤不標互補型、單向箭頭不寫「互相」。
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LensHero, LensSections, type LensSection } from '../src/components/PairView'
import { BirthDateField, BirthPreview, PersonFormFooter } from '../src/components/PersonDialog'
import { computeChart } from '../src/lib/bazi'
import { lensView } from '../src/lib/lensView'
import { SAMPLE_PEOPLE, YEAR_FIX_HINT, birthYearIssue, fieldForError, toBirthInput, type Person } from '../src/lib/people'
import { LENS_IDS, pairSignals, type LensId } from '../src/lib/relationshipLens'
import { BIRTH_YEAR_ERROR } from '../src/lib/rules'
import { analyzePair, type PairResult } from '../src/lib/synastry'
import { randomCharts } from './calibration'

const now = new Date('2026-06-01')
const person = (name: string, date: string, time: string, extra: Partial<Person> = {}): Person => ({
  id: name, name, gender: 'female', date, time, timeUnknown: false, cityId: 'taipei', longitude: 121.56, tzOffset: 8,
  useTrueSolar: true, ziMode: 'late23', tags: [], note: '', createdAt: 0, ...extra,
})
const chartOf = (p: Person) => computeChart(toBirthInput(p), now)
const pairOf = (a: Person, b: Person) => analyzePair({ id: `${a.id}-a`, name: a.name, chart: chartOf(a) }, { id: `${b.id}-b`, name: b.name, chart: chartOf(b) })

const xiaomei = person('小美', '1994-03-15', '09:30')
const ahao = person('阿豪', '1991-10-08', '20:15', { gender: 'male' })
/** QA 報告的主案例：兩人都旺金 */
const qaPair = pairOf(xiaomei, ahao)
/** 同年同月同日同時辰 */
const twins = pairOf(person('雙胞甲', '1993-06-18', '10:20'), person('雙胞乙', '1993-06-18', '10:20'))
const twinsNoTime = pairOf(person('未知甲', '1988-02-02', '12:00', { timeUnknown: true }), person('未知乙', '1988-02-02', '12:00', { timeUnknown: true }))

const sampleRefs = SAMPLE_PEOPLE.map((p) => ({ id: p.id, name: p.name, chart: chartOf(p) }))
const random = randomCharts(120, 41)
const randomPairs = random.reduce<PairResult[]>((acc, c, i, all) => (i % 2 ? [...acc, analyzePair({ id: `r${i - 1}`, name: `甲${i}`, chart: all[i - 1] }, { id: `r${i}`, name: `乙${i}`, chart: c })] : acc), [])
const pairs: PairResult[] = [
  qaPair,
  twins,
  twinsNoTime,
  ...sampleRefs.flatMap((a, i) => sampleRefs.slice(i + 1).map((b) => analyzePair(a, b))),
  ...randomPairs,
]

const text = (h: string) => h.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
const openTag = (h: string, id: string) => [...h.matchAll(new RegExp(`<[a-z0-9]+ [^>]*data-testid="${id}"[^>]*>`, 'g'))].map((m) => m[0])
const activePanel = (h: string) => {
  const i = h.search(/<div[^>]*data-state="active"[^>]*data-testid="section-panel"|<div[^>]*data-testid="section-panel"[^>]*data-state="active"/)
  return h.slice(i)
}
/** 分頁內的每一段文字（<p>），去掉「可以這樣做：」前綴 */
const paragraphs = (h: string) => [...activePanel(h).matchAll(/<p[^>]*>([^]*?)<\/p>/g)].map((m) => text(m[1]).replace(/^可以這樣做：/, '').trim()).filter(Boolean)
const section = (r: PairResult, lens: LensId, s: LensSection) => renderToStaticMarkup(<LensSections r={r} lens={lens} initial={s} />)

const BANNED = /合化|加密|技術上看不到/
const ROLE_TERMS = /用神|喜神|忌神/

describe('B-2 年份超出 1900–2100：錯誤看得到、預覽四柱隱藏', () => {
  it('birthYearIssue 只在日期完整且超出範圍時報錯', () => {
    expect(birthYearIssue('1899-12-31')).toBe(BIRTH_YEAR_ERROR)
    expect(birthYearIssue('2101-01-01')).toBe(BIRTH_YEAR_ERROR)
    expect(birthYearIssue('1900-01-01')).toBe('')
    expect(birthYearIssue('2100-12-31')).toBe('')
    expect(birthYearIssue('')).toBe('')
  })

  it.each(['1899-12-31', '2101-01-01'])('%s：不顯示預覽四柱，改顯示請修正年份', (date) => {
    const h = renderToStaticMarkup(<BirthPreview p={person('測', date, '12:00')} />)
    expect(h).not.toContain('預覽四柱：')
    expect(h).not.toContain('data-testid="birth-preview"')
    expect(h).toContain('data-testid="preview-blocked"')
    expect(text(h)).toContain(YEAR_FIX_HINT)
  })

  it('改回合法年份後預覽四柱恢復', () => {
    for (const date of ['1900-01-01', '1995-01-01', '2100-12-31']) {
      const h = renderToStaticMarkup(<BirthPreview p={person('測', date, '12:00')} />)
      expect(h).toContain('預覽四柱：')
      expect(h).not.toContain('preview-blocked')
    }
  })

  it('日期欄標紅並在欄位正下方顯示錯誤（role=alert，aria-describedby 指向錯誤）', () => {
    const bad = renderToStaticMarkup(<BirthDateField value="1899-12-31" onChange={() => {}} />)
    expect(openTag(bad, 'date-error')[0]).toContain('role="alert"')
    expect(text(bad)).toContain(BIRTH_YEAR_ERROR)
    expect(bad).toMatch(/<input[^>]*aria-invalid="true"[^>]*aria-describedby="pd-date-error"/)
    const ok = renderToStaticMarkup(<BirthDateField value="1995-01-01" onChange={() => {}} />)
    expect(ok).not.toContain('aria-invalid="')
    expect(ok).not.toContain('date-error')
  })

  it('按儲存失敗：錯誤顯示在固定的儲存列裡、儲存鈕旁；並捲動聚焦到出錯欄位', () => {
    const h = renderToStaticMarkup(<PersonFormFooter error={BIRTH_YEAR_ERROR} onCancel={() => {}} onSave={() => {}} />)
    const footer = openTag(h, 'person-form-footer')[0]
    expect(footer).toContain('sticky')
    expect(h.indexOf('data-testid="form-error"')).toBeGreaterThan(h.indexOf('data-testid="person-form-footer"'))
    expect(h.indexOf('data-testid="form-error"')).toBeLessThan(h.indexOf('儲存'))
    expect(openTag(h, 'form-error')[0]).toMatch(/role="alert"[^>]*text-destructive|text-destructive[^>]*role="alert"/)
    expect(renderToStaticMarkup(<PersonFormFooter error="" onCancel={() => {}} onSave={() => {}} />)).not.toContain('form-error')
    expect(fieldForError(BIRTH_YEAR_ERROR)).toBe('pd-date')
    expect(fieldForError('請輸入暱稱')).toBe('pd-name')
    expect(fieldForError('請輸入出生時間，或勾選「時辰不明」')).toBe('pd-time')
    expect(fieldForError('')).toBeNull()
  })
})

describe('B-3 相處重點 vs 互動摩擦與避雷：零逐字重複段落', () => {
  it('組合涵蓋「兩人同五行都旺」與同盤', () => {
    expect(pairSignals(qaPair).bothStrong).toContain('金')
    expect(pairs.filter((p) => pairSignals(p).bothStrong.length > 0).length).toBeGreaterThanOrEqual(5)
    expect(pairSignals(twins).mirror).toBe(true)
  })

  it('資料層：避雷分頁的每段 answer／tip 都不在相處重點出現，分頁內也不自我重複', () => {
    for (const r of pairs)
      for (const l of LENS_IDS) {
        const v = lensView(r, l)
        const focusSide = new Set([...v.highlights, v.focus].flatMap((b) => [b.answer, b.tip ?? '']).concat(v.focusTip).filter(Boolean))
        const fr = v.frictions.flatMap((b) => [b.answer, b.tip ?? '']).filter(Boolean)
        expect(v.frictions.length, `${r.a.name}×${r.b.name} ${l}`).toBeGreaterThanOrEqual(2)
        for (const t of fr) expect(focusSide.has(t), `${l}: ${t}`).toBe(false)
        expect(new Set(fr).size).toBe(fr.length)
        expect(new Set(v.frictions.map((b) => b.question)).size).toBe(v.frictions.length)
      }
  })

  it('畫面：兩個分頁渲染出的 <p> 段落集合完全不相交（QA 案例＋範例＋隨機組合）', () => {
    for (const r of [qaPair, twins, ...pairs.slice(3, 20)])
      for (const l of LENS_IDS) {
        const focus = new Set(paragraphs(section(r, l, 'focus')))
        const fr = paragraphs(section(r, l, 'friction'))
        expect(focus.size).toBeGreaterThan(0)
        expect(fr.length).toBeGreaterThan(0)
        for (const p of fr) expect(focus.has(p), `${r.a.name}×${r.b.name} ${l}: ${p}`).toBe(false)
      }
  })

  it('「兩人都旺金…」只出現一次；避雷分頁不再有正面的感情溫度與「也留意」重列', () => {
    const all = LENS_IDS.flatMap((l) => [text(activePanel(section(qaPair, l, 'focus'))), text(activePanel(section(qaPair, l, 'friction')))])
    const partnerFocus = all[0]
    const partnerFriction = all[1]
    expect(partnerFocus.split('兩人都旺金').length - 1).toBe(1)
    expect(partnerFriction).not.toContain('兩人都旺金')
    expect(partnerFriction).not.toContain('感情溫度')
    expect(partnerFriction).not.toContain('也留意')
    expect(section(qaPair, 'partner', 'friction')).not.toContain('lens-cautions')
  })

  it('避雷內容會隨視角換說法，不是同一份罐頭文', () => {
    for (const r of [qaPair, ...pairs.slice(3, 10)]) {
      const per = LENS_IDS.map((l) => lensView(r, l).frictions.map((b) => `${b.question}${b.answer}`).join('|'))
      expect(new Set(per).size, `${r.a.name}×${r.b.name}`).toBeGreaterThan(1)
    }
  })
})

describe('B-5 互補的說法和速查箭頭一致', () => {
  it('同年同月同日同時辰：標同頻型、不標互補型，速查不畫互給的箭頭', () => {
    for (const r of [twins, twinsNoTime])
      for (const l of LENS_IDS) {
        const v = lensView(r, l)
        expect(v.tag).toBe('同頻型')
        expect(v.conclusion).not.toMatch(/互補|互相|彼此/)
        expect(v.quick).toEqual([])
        const h = renderToStaticMarkup(<LensHero r={r} lens={l} />)
        expect(openTag(h, 'lens-tag').length).toBe(1)
        expect(text(h)).not.toContain('互補型')
        expect(h).not.toContain('lens-quick-item')
        expect(text(h)).toContain('兩人命盤相同')
      }
  })

  it('速查方向決定白話：單向不寫「互相／彼此／互補」，雙向兩邊都有箭頭，沒有就不談互補', () => {
    const seen = { mutual: 0, oneway: 0, none: 0 }
    for (const r of pairs)
      for (const l of LENS_IDS) {
        const v = lensView(r, l)
        const givers = new Set(v.quick.map((q) => q.giver))
        seen[v.quickDirection]++
        if (v.quickDirection === 'oneway') {
          expect(givers.size).toBe(1)
          expect(v.conclusion, v.conclusion).not.toMatch(/互相|彼此|互補/)
          expect(v.tag).not.toBe('互補型')
        } else if (v.quickDirection === 'mutual') {
          expect(givers.size).toBe(2)
        } else {
          expect(v.quick.length).toBe(0)
          expect(v.tag).not.toBe('互補型')
          expect(v.conclusion).not.toMatch(/互相補|補到彼此|互補/)
        }
        if (v.tag === '互補型') expect(v.quickDirection).toBe('mutual')
        // 資料裡兩個方向都有時，速查也要兩個方向都畫出來
        const s = pairSignals(r)
        const allGivers = new Set([...s.favor.good, ...s.complements].map((x) => x.giver))
        if (!s.mirror && allGivers.size === 2) expect(v.quickDirection).toBe('mutual')
      }
    expect(seen.oneway).toBeGreaterThan(0)
    expect(seen.mutual).toBeGreaterThan(0)
  })

  it('QA 案例小美 × 阿豪：只有阿豪 → 小美，結論點名誰補誰，不寫「彼此」', () => {
    for (const l of ['partner', 'business', 'kin'] as LensId[]) {
      const v = lensView(qaPair, l)
      expect(v.quickDirection).toBe('oneway')
      expect(v.quick.every((q) => q.giver === '阿豪' && q.receiver === '小美')).toBe(true)
      expect(v.conclusion).toMatch(/阿豪/)
      expect(v.conclusion).not.toMatch(/互相|彼此/)
    }
  })

  it('「自己也旺、卻還需要」會補一句白話', () => {
    const a = lensView(qaPair, 'partner').highlights.map((b) => b.answer).join('')
    expect(a).toContain('小美自己的金也不少')
  })
})

describe('B-4 粗體警示句不出現用神／喜神／忌神（速查標籤維持）', () => {
  it('「最容易踩到的點」粗體句與相處重點、避雷每段都是白話', () => {
    for (const r of pairs)
      for (const l of LENS_IDS) {
        const v = lensView(r, l)
        expect(v.focus.answer, `${l}: ${v.focus.answer}`).not.toMatch(ROLE_TERMS)
        for (const b of [...v.highlights, ...v.frictions]) {
          expect(b.answer, `${l}: ${b.answer}`).not.toMatch(ROLE_TERMS)
          expect(b.tip ?? '').not.toMatch(ROLE_TERMS)
        }
        expect(v.focusTip).not.toMatch(ROLE_TERMS)
        expect(v.conclusion).not.toMatch(ROLE_TERMS)
      }
  })

  it('畫面上所有 font-semibold 的段落（醒目句）都沒有用神／喜神／忌神', () => {
    for (const r of [qaPair, ...pairs.slice(3, 20)])
      for (const l of LENS_IDS)
        for (const s of ['focus', 'friction'] as LensSection[]) {
          const h = activePanel(section(r, l, s))
          for (const m of h.matchAll(/<(p|h4|strong|b)[^>]*(font-semibold|font-bold)[^>]*>([^]*?)<\/\1>/g)) expect(text(m[3]), text(m[3])).not.toMatch(ROLE_TERMS)
        }
  })

  it('速查的用神／喜神標籤與「五行與十神對照」的術語都保留', () => {
    const quick = renderToStaticMarkup(<LensHero r={qaPair} lens="partner" />)
    expect(text(quick)).toMatch(/用神|喜神/)
    const detail = text(section(qaPair, 'partner', 'detail'))
    expect(detail).toMatch(/用神|喜神|忌神/)
    expect(detail).toMatch(/劫財|比肩|正財|正官|七殺|食神|傷官|偏財|正印|偏印/)
  })

  it('「日主互看」兩人十神相同時不重複同一句', () => {
    const detail = text(section(qaPair, 'partner', 'detail'))
    expect(detail).not.toMatch(/(像[^；。]{4,})；\1/)
  })
})

describe('B-1 320px：下方 3 頁不位移、不切左緣', () => {
  const h = section(qaPair, 'partner', 'detail')
  it('外框用 overflow-clip（不可被程式捲動），不是 overflow-hidden', () => {
    const root = openTag(h, 'lens-sections')[0]
    expect(root).toMatch(/\boverflow-clip\b/)
    expect(root).not.toMatch(/\boverflow-hidden\b/)
    expect(root).toMatch(/\bmin-w-0\b/)
  })

  it('分頁列：min-w-0、可換行；390px 以下縮字與間距，三個分頁塞得進 320px', () => {
    expect(openTag(h, 'section-tabbar')[0]).toMatch(/\bmin-w-0\b/)
    const list = h.match(/<div[^>]*role="tablist"[^>]*>/)![0]
    expect(list).toMatch(/\bflex-wrap\b/)
    expect(list).toMatch(/\bmin-w-0\b/)
    expect(list).toMatch(/\bgap-x-3\b/)
    for (const t of openTag(h, 'section-tab')) {
      expect(t).toMatch(/\btext-xs\b/)
      expect(t).toContain('min-[390px]:text-sm')
      expect(t).toMatch(/\bflex-none\b/)
    }
  })

  it('3 個面板都有 min-w-0；五行與十神對照裡的表格只在自己的容器內橫捲', () => {
    for (const s of ['focus', 'friction', 'detail'] as LensSection[]) {
      const panel = openTag(section(qaPair, 'partner', s), 'section-panel').find((t) => t.includes(`data-section="${s}"`))!
      expect(panel).toMatch(/\bmin-w-0\b/)
    }
    const tables = [...h.matchAll(/<table/g)].map((m) => m.index!)
    for (const i of tables) {
      const before = h.slice(Math.max(0, i - 200), i)
      expect(before).toMatch(/<div class="[^"]*overflow-x-auto[^"]*">\s*$/)
    }
  })
})

describe('硬規則：禁用詞', () => {
  it('所有視角的結論、速查、兩個分頁都沒有「合化」「加密」「技術上看不到」', () => {
    for (const r of pairs)
      for (const l of LENS_IDS) {
        const v = lensView(r, l)
        const all = [v.conclusion, v.quickEmpty, v.focusTip, ...v.quick.map((q) => q.text), ...[...v.highlights, v.focus, ...v.frictions].flatMap((b) => [b.question, b.answer, b.tip ?? ''])]
        for (const t of all) expect(t).not.toMatch(BANNED)
      }
  })
})
