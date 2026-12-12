import { describe, expect, it } from 'vitest'
import { computeChart, type BirthInput } from '../src/lib/bazi'
import { SCORE_BASELINE, CATEGORY_CAPS, FAVOR_WEIGHTS } from '../src/lib/rules'
import { analyzeStrength } from '../src/lib/strength'
import { analyzeGroup, analyzePair, type PersonRef } from '../src/lib/synastry'
import { aliasPair } from '../src/lib/llmPayload'
import { buildGroupPrompt, buildPairPrompt, buildSinglePrompt } from '../src/lib/prompt'
import { randomCharts, scoreStats } from './calibration'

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
    expect(r.items.some((i) => i.text.startsWith('+8 日干五合（甲己合・'))).toBe(true)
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

describe('喜用神互補（分數明細）', () => {
  const a = person('小安', { date: '1992-05-12', time: '08:30', gender: 'female' })
  const b = person('阿哲', { date: '1990-11-03', time: '23:20' })

  it('對方偏旺的五行為自己的用神／喜神加分、忌神扣分，明細寫明誰補誰', () => {
    for (const [x, y] of [[a, b], [jiaZi, gengWu], [jiSi, gengWu], [jiaZi, jiSi]] as const) {
      const r = analyzePair(x, y)
      for (const m of r.favorMatches) {
        const giver = m.giver === x.name ? x : y
        const recv = m.receiver === x.name ? x : y
        expect(giver.chart.strong).toContain(m.element)
        expect(analyzeStrength(recv.chart).roles[m.element]).toBe(m.role)
        const expected = m.role === '用神' ? FAVOR_WEIGHTS.givesYong : m.role === '喜神' ? FAVOR_WEIGHTS.givesXi : FAVOR_WEIGHTS.givesJi
        expect(m.points).toBe(expected)
      }
      const fav = r.items.filter((i) => i.kind === 'favor')
      expect(fav).toHaveLength(r.favorMatches.length)
    }
  })

  it('範例：阿哲命局旺水，補小安的喜神（+3），文字格式固定', () => {
    const r = analyzePair(a, b)
    expect(r.items.map((i) => i.text)).toContain(`+${FAVOR_WEIGHTS.givesXi} 喜用互補（阿哲補小安的喜神：水）`)
  })

  it('分數明細決定性：所有範例配對兩次計算的明細文字、分數完全一致', () => {
    for (const [x, y] of [[a, b], [jiaZi, gengWu], [jiSi, gengWu]] as const) {
      const r1 = analyzePair(x, y)
      const r2 = analyzePair(x, y)
      expect(r2.items).toEqual(r1.items)
      expect(r2.favorMatches).toEqual(r1.favorMatches)
      expect(analyzePair(y, x).score).toBe(r1.score)
    }
  })

  it('喜用互補、忌神加重有類別上限', () => {
    expect(CATEGORY_CAPS['喜用互補']).toBeGreaterThan(0)
    expect(CATEGORY_CAPS['忌神加重']).toBeGreaterThan(0)
  })
})

describe('分數校準（固定種子隨機配對）', () => {
  it('120 人兩兩配對：平均 60–70，八成以上落在 50–80', () => {
    const s = scoreStats(randomCharts(120, 20260101))
    expect(s.scores).toHaveLength(7140)
    expect(s.mean).toBeGreaterThanOrEqual(60)
    expect(s.mean).toBeLessThanOrEqual(70)
    expect(s.within50to80).toBeGreaterThanOrEqual(0.8)
    expect(s.p5).toBeGreaterThanOrEqual(45)
    expect(s.p95).toBeLessThanOrEqual(88)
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
    // 互動明細以「甲方／乙方」代稱寫入，真名只在 subject_meta
    expect(pp).toContain(aliasPair(g.pairs[0]).items[0].text)
    expect(p).toContain('自動喜用神')
  })

  it('三種 Prompt 都含喜用神；雙人 Prompt 選了流年時加入流年與流月重點', () => {
    expect(buildSinglePrompt(jiaZi)).toContain('自動喜用神（規則推算）')
    expect(buildSinglePrompt(jiaZi)).toContain('用神')
    const r = analyzePair(jiaZi, jiSi)
    expect(buildPairPrompt(r)).not.toContain('流年合盤')
    const withYear = buildPairPrompt(r, 2027)
    expect(withYear).toContain('2027 丁未年 流年合盤')
    expect(withYear).toContain('2027 年相處節奏提醒')
    expect(withYear).toContain('壬寅月')
  })
})
