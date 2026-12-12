import { describe, expect, it } from 'vitest'
import { pairTakeaways } from '../src/lib/explanations'
import { ACTION_HEADING, FACETS, FAVOR_GUIDE, UNKNOWN_TIME_NOTE, favorSummary, summaryText } from '../src/lib/favorGuide'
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

  it('v1.2：每種身強弱 × 用神／喜神／忌神組合都輸出唯一一組 3–5 條、不重複、標題對應類型', () => {
    for (const verdict of ['身弱', '身強', '中和'] as const)
      for (const yong of WU_XING)
        for (const xi of WU_XING)
          for (const ji of WU_XING) {
            const g = favorSummary({ yong, xi, ji, verdict }, true)
            expect(g.heading).toBe(ACTION_HEADING[verdict])
            expect(g.actions.length).toBeGreaterThanOrEqual(3)
            expect(g.actions.length).toBeLessThanOrEqual(5)
            expect(new Set(g.actions.map((a) => a.text)).size).toBe(g.actions.length)
            for (const a of g.actions) expect([...a.text].length, a.text).toBeLessThanOrEqual(32)
            expect(g.note).toBeNull()
            const text = summaryText(g.summary)
            expect(text).toContain(verdict === '中和' ? '平衡' : verdict)
            expect(text).not.toMatch(/工作節奏|人際能量|生活習慣|生活節律/)
          }
    expect(ACTION_HEADING).toEqual({ 身弱: '身弱的人可以這麼做：', 身強: '身強的人可以這麼做：', 中和: '能量中和的人可以這麼做：' })
  })

  it('出生時辰不明時附註「出生時辰不明，喜用神與做法僅供參考」（V1_2 §2.2 指定文字）', () => {
    expect(UNKNOWN_TIME_NOTE).toBe('出生時辰不明，喜用神與做法僅供參考')
    expect(favorSummary({ yong: '木', xi: '水', ji: '金', verdict: '身弱' }, false).note).toBe(UNKNOWN_TIME_NOTE)
  })

  it('隨機命盤：一律 3–5 條、零「合化」', () => {
    for (const c of randomCharts(80, 7)) {
      const g = favorSummary(analyzeStrength(c), c.hasTime)
      expect(g.actions.length).toBeGreaterThanOrEqual(3)
      expect(g.actions.length).toBeLessThanOrEqual(5)
      for (const t of g.actions) expect(t.text).not.toMatch(BANNED)
      expect(summaryText(g.summary)).not.toMatch(BANNED)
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
