/**
 * v1.4：兩人合盤方向 A（關係視角各自契合度、結論、速查、下方 3 頁）＋單人喜用神補仇神。
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LensSections, PairView, type LensSection } from '../src/components/PairView'
import { StrengthCard } from '../src/components/StrengthCard'
import { computeChart } from '../src/lib/bazi'
import { yongshenGuide, type SummaryPart } from '../src/lib/favorGuide'
import { lensScore, lensView } from '../src/lib/lensView'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { LENS_IDS, type LensId } from '../src/lib/relationshipLens'
import { analyzeStrength } from '../src/lib/strength'
import { analyzePair, type PersonRef } from '../src/lib/synastry'
import { randomCharts } from './calibration'

const now = new Date('2026-06-01')
const refs: PersonRef[] = SAMPLE_PEOPLE.map((p) => ({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), now) }))
const r = analyzePair(refs[0], refs[1])
const noop = () => {}
const page = (lens: LensId) => renderToStaticMarkup(<PairView r={r} lens={lens} onLensChange={noop} tab="natal" onTabChange={noop} year={2026} onYearChange={noop} onSaveReport={noop} />)
const text = (h: string) => h.replace(/<[^>]+>/g, '')
/** 取 data-testid 元素的內文（到同層下一個 testid 為止的粗略切片） */
const seg = (h: string, id: string, end: string) => h.slice(h.indexOf(`data-testid="${id}"`), h.indexOf(end, h.indexOf(`data-testid="${id}"`)))
const openTag = (h: string, id: string) => [...h.matchAll(new RegExp(`<[a-z0-9]+ [^>]*data-testid="${id}"[^>]*>`, 'g'))].map((m) => m[0])

const JARGON = /[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]{2}(合|沖|刑|害|半合|六合)|夫妻宮|正財|偏財|正官|七殺|劫財|比肩|食神|傷官|正印|偏印/
const pairs = [
  ...refs.flatMap((a, i) => refs.slice(i + 1).map((b) => analyzePair(a, b))),
  ...randomCharts(40, 14).reduce<ReturnType<typeof analyzePair>[]>((acc, c, i, all) => (i % 2 ? [...acc, analyzePair({ id: `x${i - 1}`, name: `範例・甲${i}`, chart: all[i - 1] }, { id: `x${i}`, name: `範例・乙${i}`, chart: c })] : acc), []),
]

describe('四個視角各自的契合度', () => {
  it('範例・小安 × 範例・阿哲：4 個分數彼此不同；所有範例組合都不會 4 個一樣', () => {
    const scores = LENS_IDS.map((l) => lensScore(r, l))
    expect(new Set(scores).size, scores.join(',')).toBe(4)
    for (const p of pairs.slice(0, 3)) expect(new Set(LENS_IDS.map((l) => lensScore(p, l))).size).toBeGreaterThan(1)
    for (const p of pairs) for (const l of LENS_IDS) expect(lensScore(p, l)).toBeGreaterThanOrEqual(0)
  })

  it('切換視角：分數、結論、五行互補速查、下方相處重點同步換；干支綜合分不變', () => {
    const parts = LENS_IDS.map((l) => {
      const h = page(l)
      const v = lensView(r, l)
      const score = /data-testid="lens-score"[^>]*>(\d+)</.exec(h)![1]
      expect(Number(score)).toBe(v.score)
      expect(h).toContain(`>${v.conclusion}<`)
      expect(openTag(h, 'lens-hero')[0]).toContain(`data-lens="${l}"`)
      expect(openTag(h, 'lens-sections')[0]).toContain(`data-lens="${l}"`)
      expect(h).toContain(`干支綜合分 <span class="font-semibold text-foreground">${r.score}</span>／100`)
      return { score, conclusion: v.conclusion, quick: text(seg(h, 'lens-quick', '</aside>')), focus: text(seg(h, 'lens-sections', 'data-section="friction"')) }
    })
    for (const k of ['score', 'conclusion', 'quick', 'focus'] as const) expect(new Set(parts.map((x) => x[k])).size, k).toBe(4)
  })

  it('下方 line Tabs 3 頁，預設相處重點；左 2/3 合拍＋右 1/3 #FAFAFA 最容易踩到的點，手機堆疊', () => {
    const h = page('partner')
    const tabs = openTag(h, 'section-tab')
    expect(tabs.map((t) => /data-section="(\w+)"/.exec(t)![1])).toEqual(['focus', 'friction', 'detail'])
    expect(text(h)).toMatch(/相處重點互動摩擦與避雷五行與十神對照/)
    expect(tabs.filter((t) => t.includes('aria-selected="true"'))[0]).toContain('data-section="focus"')
    expect(h).toMatch(/data-variant="line"[^>]*>[^]*data-testid="section-tab"/)
    const panel = openTag(h, 'section-panel').find((t) => !t.includes('hidden'))!
    expect(panel).toContain('md:grid-cols-3')
    expect(panel).not.toMatch(/(^|\s)grid-cols-/)
    expect(openTag(h, 'lens-good')[0]).toContain('md:col-span-2')
    expect(openTag(h, 'lens-focus')[0]).toMatch(/bg-aside[^"]*md:col-span-1/)
    expect(openTag(h, 'lens-quick')[0]).toContain('bg-aside')
    expect(h).toContain('你們合拍的地方')
    expect(h).toContain('最容易踩到的點')
    expect(h).toContain('可以這樣做')
    for (const s of ['friction', 'detail'] as LensSection[]) {
      const x = renderToStaticMarkup(<LensSections r={r} lens="partner" initial={s} />)
      expect(openTag(x, 'section-panel').find((t) => !t.includes('hidden'))).toContain(`data-section="${s}"`)
      if (s === 'friction') for (const l of LENS_IDS) expect(lensView(r, l).frictions.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('「干支綜合分」在結論卡底部折疊列：預設收合、標「不隨視角變動」，展開才是合沖明細', () => {
    const htmls = LENS_IDS.map(page)
    for (const h of htmls) {
      const tag = openTag(h, 'pair-score')[0]
      expect(tag).toMatch(/^<details/)
      expect(tag).not.toContain('open')
      const fold = seg(h, 'pair-score', '</details>')
      expect(fold.indexOf('不隨視角變動')).toBeLessThan(fold.indexOf('</summary>'))
      expect(fold.indexOf('干支綜合分')).toBeLessThan(fold.indexOf('</summary>'))
      expect(fold.slice(fold.indexOf('</summary>'))).toMatch(/戊癸合/)
      expect(h.indexOf('data-testid="pair-score"')).toBeGreaterThan(h.indexOf('data-testid="lens-quick"'))
    }
    expect(new Set(htmls.map((h) => seg(h, 'pair-score', '</details>'))).size).toBe(1)
  })

  it('Segmented、Tabs、標籤一律中性灰階，不帶五行色', () => {
    const h = page('business')
    for (const t of [...openTag(h, 'lens-tabs'), ...openTag(h, 'section-tab'), ...openTag(h, 'lens-tag'), ...openTag(h, 'lens-invariant')]) {
      expect(t).not.toMatch(/style="[^"]*(wx-|color|background)/)
      expect(t).not.toMatch(/wx-|destructive|red-|green-|amber-|yellow-|emerald-|blue-/)
    }
  })
})

describe('白話去術語＋名字去「範例・」', () => {
  it('結論、速查、相處重點、互動摩擦與避雷：零干支合沖組合字與十神／宮位名詞，人名不帶「範例・」', () => {
    for (const p of pairs)
      for (const l of LENS_IDS) {
        const v = lensView(p, l)
        const prose = [v.conclusion, v.focusTip, ...v.cautions, ...v.quick.map((q) => q.text), ...[...v.highlights, v.focus, ...v.frictions].flatMap((b) => [b.answer, b.tip ?? ''])]
        for (const t of prose) {
          expect(t, `${l}: ${t}`).not.toMatch(JARGON)
          expect(t).not.toContain('範例・')
        }
      }
  })

  it('畫面上的主 prose 區也乾淨；術語只留在折疊明細與「五行與十神對照」', () => {
    for (const l of LENS_IDS) {
      const h = page(l)
      const main = [seg(h, 'lens-conclusion', '</p>'), seg(h, 'lens-quick', '</aside>'), seg(h, 'lens-sections', 'data-section="friction"')].map(text).join('')
      expect(main).not.toMatch(JARGON)
      expect(main).not.toContain('範例・')
      expect(main).toMatch(/小安|阿哲/)
      const fr = text(seg(renderToStaticMarkup(<LensSections r={r} lens={l} initial="friction" />), 'section-tab', 'data-section="detail"'))
      expect(fr).not.toMatch(JARGON)
      expect(fr).not.toContain('範例・')
    }
    const detail = renderToStaticMarkup(<LensSections r={r} lens="partner" initial="detail" />)
    expect(text(detail)).toMatch(/正財|正官/)
    expect(page('partner')).toContain('範例・小安')
  })
})

describe('單人喜用神：補仇神（次要少碰）', () => {
  const summaryText = (parts: SummaryPart[]) => parts.map((p) => (typeof p === 'string' ? p : `${p.element}（${p.role}）`)).join('')

  it('範例人物：總結點名忌神與仇神；速查兩組；少碰欄忌神主避、細線下仇神次避', () => {
    for (const ref of refs) {
      const s = analyzeStrength(ref.chart)
      const g = yongshenGuide(s, ref.chart.hasTime)
      expect(summaryText(g.summary)).toContain(`${s.ji}（忌神）`)
      expect(summaryText(g.summary)).toContain(`${s.chou}（仇神）`)
      const h = renderToStaticMarkup(<StrengthCard chart={ref.chart} />)
      const boost = seg(h, 'roles-boost', '</dl>')
      const avoid = seg(h, 'roles-avoid', '</dl>')
      expect(text(boost)).toMatch(/補能量多靠近用神.*喜神/)
      expect(text(avoid)).toMatch(/少碰減消耗忌神.*仇神/)
      const side = seg(h, 'scene-avoid', '</section>')
      expect(text(side)).toMatch(/忌神・主避[^]*仇神・次避/)
      expect(side).toMatch(/data-testid="scene-item-minor"[^>]*border-t border-divider/)
      const minor = seg(side, 'scene-item-minor', '</li>')
      expect(minor).toContain(g.scenes[0].avoidMinor!.title)
      expect(minor).not.toContain('scene-chip')
    }
  })

  it('仇神與忌神同五行時去重：少碰只列 1 條、總結只點名 1 次', () => {
    const g = yongshenGuide({ yong: '水', xi: '木', ji: '金', chou: '金', verdict: '身弱' }, true)
    for (const sc of g.scenes) expect(sc.avoidMinor).toBeNull()
    expect(summaryText(g.summary).match(/金（/g)).toHaveLength(1)
    const d = yongshenGuide({ yong: '水', xi: '木', ji: '金', chou: '土', verdict: '身弱' }, true)
    for (const sc of d.scenes) expect(sc.avoidMinor).toMatchObject({ element: '土', role: '仇神' })
  })

  it('時辰不明（O-5）：仍不顯示分數、保留提示，且一樣列出忌神與仇神', () => {
    const ref = refs.find((x) => !x.chart.hasTime)!
    const h = renderToStaticMarkup(<StrengthCard chart={ref.chart} />)
    expect(h).not.toContain('data-testid="strength-score"')
    expect(h).toContain('data-testid="strength-no-score"')
    expect(text(seg(h, 'roles-avoid', '</dl>'))).toMatch(/忌神.*仇神/)
  })
})
