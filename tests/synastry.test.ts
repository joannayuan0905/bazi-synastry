import { describe, expect, it } from 'vitest'
import { computeChart, type BirthInput } from '../src/lib/bazi'
import { SCORE_BASELINE, CATEGORY_CAPS } from '../src/lib/rules'
import { analyzeGroup, analyzePair, type PersonRef } from '../src/lib/synastry'
import { buildGroupPrompt, buildPairPrompt } from '../src/lib/prompt'

const base: BirthInput = {
  date: '2000-01-01', time: '12:00', timeUnknown: false, gender: 'male',
  longitude: 120, tzOffset: 8, useTrueSolar: false, ziMode: 'late23',
}
const now = new Date('2026-06-01')
const person = (id: string, over: Partial<BirthInput>): PersonRef => ({
  id, name: id, chart: computeChart({ ...base, ...over }, now),
})

// 1949-10-01 甲子日；1949-10-06 己巳日；1949-10-07 庚午日
const jiaZi = person('甲', { date: '1949-10-01', time: '15:00' })
const jiSi = person('己', { date: '1949-10-06', time: '15:00', gender: 'female' })
const gengWu = person('庚', { date: '1949-10-07', time: '15:00', gender: 'female' })

describe('合盤規則', () => {
  it('甲日主 × 己日主：日干五合 +8，並雙向十神互看', () => {
    const r = analyzePair(jiaZi, jiSi)
    expect(r.items.some((i) => i.text.startsWith('+8 日干五合（甲己合化土'))).toBe(true)
    expect(r.dayMaster.ab.tenGod).toBe('正財') // 甲看己
    expect(r.dayMaster.ba.tenGod).toBe('正官') // 己看甲
  })

  it('甲子日 × 庚午日：日干相沖 -5、日支六沖 -6（夫妻宮標註）', () => {
    const r = analyzePair(jiaZi, gengWu)
    expect(r.items.some((i) => i.text.startsWith('-5 日干相沖（甲庚沖'))).toBe(true)
    const spouse = r.items.find((i) => i.category === '日支六沖')
    expect(spouse?.points).toBe(-6)
    expect(spouse?.spouse).toBe(true)
    expect(r.spouseNotes.join()).toContain('子午沖')
  })

  it('分數 = clamp(基準 + 明細加總)，且落在 0–100', () => {
    for (const [x, y] of [[jiaZi, jiSi], [jiaZi, gengWu], [jiSi, gengWu]] as const) {
      const r = analyzePair(x, y)
      const sum = r.items.reduce((s, i) => s + i.points, 0)
      expect(r.rawScore).toBe(SCORE_BASELINE + sum)
      expect(r.score).toBe(Math.max(0, Math.min(100, Math.round(SCORE_BASELINE + sum))))
    }
  })

  it('類別封頂：同類（非日柱）加減分總和不超過上限', () => {
    const r = analyzePair(jiaZi, gengWu)
    const byCat = new Map<string, number>()
    for (const i of r.items) byCat.set(i.category, (byCat.get(i.category) ?? 0) + i.points)
    for (const [cat, sum] of byCat) if (CATEGORY_CAPS[cat] !== undefined) expect(Math.abs(sum)).toBeLessThanOrEqual(CATEGORY_CAPS[cat])
  })

  it('決定性：相同輸入兩次結果完全一致，且 A×B 與 B×A 分數相同', () => {
    const a = person('A', { date: '1992-05-12', time: '08:30', useTrueSolar: true, longitude: 121.56 })
    const b = person('B', { date: '1990-11-03', time: '23:20', gender: 'female' })
    const r1 = analyzePair(a, b)
    const r2 = analyzePair(a, b)
    expect(r1.items.map((i) => i.text)).toEqual(r2.items.map((i) => i.text))
    expect(r1.score).toBe(r2.score)
    expect(analyzePair(b, a).score).toBe(r1.score)
    expect(r1.items.map((i) => i.text)).toMatchSnapshot()
  })

  it('五行互補：一方偏弱、另一方偏旺時加分並寫明誰補誰', () => {
    const a = person('A', { date: '1992-05-12', time: '08:30' })
    const b = person('B', { date: '1990-11-03', time: '23:20' })
    const r = analyzePair(a, b)
    for (const c of r.complements) {
      const giver = c.giver === 'A' ? a : b
      const recv = c.receiver === 'A' ? a : b
      expect(giver.chart.strong).toContain(c.element)
      expect(recv.chart.weak).toContain(c.element)
      expect(r.items.some((i) => i.text.includes(`${c.giver} 補 ${c.receiver} 的${c.element}`))).toBe(true)
    }
  })

  it('時辰不明者也能合盤（只比三柱）', () => {
    const u = person('U', { date: '1988-08-20', time: '', timeUnknown: true })
    const r = analyzePair(jiaZi, u)
    expect(r.items.every((i) => !i.where.includes('U時'))).toBe(true)
    expect(r.score).toBeGreaterThanOrEqual(0)
  })
})

describe('群組', () => {
  it('N×N 矩陣對稱、對角為空、角色與五行加總', () => {
    const g = analyzeGroup([jiaZi, jiSi, gengWu])
    expect(g.pairs).toHaveLength(3)
    expect(g.matrix[0][0]).toBeNull()
    expect(g.matrix[0][1]).toBe(g.matrix[1][0])
    const total = Object.values(g.groupShares).reduce((a, b) => a + b, 0)
    expect(total).toBeCloseTo(1, 6)
    expect(g.roles).toHaveLength(3)
    expect(g.average).toBe(Math.round(g.pairs.reduce((s, p) => s + p.score, 0) / 3))
  })

  it('AI Prompt 含命盤、分數明細與五行資料', () => {
    const g = analyzeGroup([jiaZi, jiSi, gengWu])
    const p = buildGroupPrompt(g)
    expect(p).toContain('群組五行')
    expect(p).toContain('甲子')
    const pp = buildPairPrompt(g.pairs[0])
    expect(pp).toContain('參考契合度')
    expect(pp).toContain(g.pairs[0].items[0].text)
  })
})
