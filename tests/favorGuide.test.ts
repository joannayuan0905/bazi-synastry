import { describe, expect, it } from 'vitest'
import { pairTakeaways } from '../src/lib/explanations'
import { FACETS, FAVOR_GUIDE, UNKNOWN_TIME_NOTE, favorGuide } from '../src/lib/favorGuide'
import { WU_XING } from '../src/lib/rules'
import { analyzeStrength } from '../src/lib/strength'
import { analyzePair } from '../src/lib/synastry'
import { randomCharts } from './calibration'

const BANNED = /合化|加密|技術上看不到/

describe('favorGuide 規則庫', () => {
  it('5 五行 × 3 面向 × 2 極性皆有文案，且彼此不重複、零「合化」', () => {
    const all = WU_XING.flatMap((el) => FACETS.flatMap((f) => [FAVOR_GUIDE[el][f].favorable, FAVOR_GUIDE[el][f].unfavorable]))
    expect(all).toHaveLength(30)
    for (const t of all) {
      expect(t.trim().length).toBeGreaterThan(10)
      expect(t).not.toMatch(BANNED)
    }
    expect(new Set(all).size).toBe(30)
  })

  it('每種用神／喜神／忌神組合都輸出 3 則：工作節奏補用神、人際能量補喜神、生活習慣收忌神', () => {
    for (const yong of WU_XING)
      for (const ji of WU_XING) {
        const xi = WU_XING[(WU_XING.indexOf(yong) + 1) % 5]
        const { tips, note } = favorGuide({ yong, xi, ji }, true)
        expect(tips.map((t) => t.facet)).toEqual([...FACETS])
        expect(tips[0]).toMatchObject({ element: yong, polarity: 'favorable', text: FAVOR_GUIDE[yong].工作節奏.favorable })
        expect(tips[1]).toMatchObject({ element: xi, polarity: 'favorable', text: FAVOR_GUIDE[xi].人際能量.favorable })
        expect(tips[2]).toMatchObject({ element: ji, polarity: 'unfavorable', text: FAVOR_GUIDE[ji].生活習慣.unfavorable })
        expect(note).toBeNull()
      }
  })

  it('出生時辰不明時附註「出生時辰不明，僅供參考」', () => {
    expect(UNKNOWN_TIME_NOTE).toBe('出生時辰不明，僅供參考')
    expect(favorGuide({ yong: '木', xi: '水', ji: '金' }, false).note).toBe(UNKNOWN_TIME_NOTE)
  })

  it('隨機命盤：一律 3 則、零「合化」', () => {
    for (const c of randomCharts(80, 7)) {
      const { tips } = favorGuide(analyzeStrength(c), c.hasTime)
      expect(tips).toHaveLength(3)
      for (const t of tips) expect(t.text).not.toMatch(BANNED)
    }
  })
})

describe('pairTakeaways 合盤三句摘要', () => {
  it('隨機合盤：亮點／卡關／建議三句齊全、白話、零「合化」', () => {
    const charts = randomCharts(30, 11)
    for (let i = 0; i + 1 < charts.length; i += 2) {
      const r = analyzePair({ id: 'a', name: 'A', chart: charts[i] }, { id: 'b', name: 'B', chart: charts[i + 1] })
      const t = pairTakeaways(r)
      expect(t.highlight).toMatch(/^亮點/)
      expect(t.friction).toMatch(/^卡關/)
      expect(t.advice).toMatch(/^建議：.{8,}/)
      for (const s of Object.values(t)) expect(s).not.toMatch(BANNED)
    }
  })

  it('亮點取加分最多、卡關取扣分最多的項目', () => {
    const [a, b] = randomCharts(2, 3)
    const r = analyzePair({ id: 'a', name: 'A', chart: a }, { id: 'b', name: 'B', chart: b })
    const ranked = r.items.filter((i) => i.rule && i.points !== 0).sort((x, y) => y.points - x.points)
    const t = pairTakeaways(r)
    if (ranked[0]?.points > 0) expect(t.highlight).toContain(ranked[0].category)
    const last = ranked.at(-1)
    if (last && last.points < 0) expect(t.friction).toContain(last.category)
  })
})
