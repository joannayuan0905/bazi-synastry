import { describe, expect, it } from 'vitest'
import { GAN, ZHI, computeChart, type BirthInput } from '../src/lib/bazi'
import { analyzePairYear, liuNianGanZhi, liuYueList, toneOf } from '../src/lib/liunian'
import { TRANSIT_TONE } from '../src/lib/rules'
import type { PersonRef } from '../src/lib/synastry'

const base: BirthInput = {
  date: '2000-01-01', time: '12:00', timeUnknown: false, gender: 'male',
  longitude: 120, tzOffset: 8, useTrueSolar: false, ziMode: 'late23',
}
const person = (id: string, over: Partial<BirthInput>): PersonRef => ({
  id, name: id, chart: computeChart({ ...base, ...over }, new Date('2026-06-01')),
})

/** 五虎遁（與 lunar-typescript 無關）：年干 → 寅月天干 */
function wuHuDun(yearGan: string): string[] {
  const start = ((GAN.indexOf(yearGan as (typeof GAN)[number]) % 5) * 2 + 2) % 10
  return Array.from({ length: 12 }, (_, i) => GAN[(start + i) % 10] + ZHI[(2 + i) % 12])
}

describe('流年干支', () => {
  it.each([
    [2026, '丙午'], [2027, '丁未'], [2028, '戊申'], [1984, '甲子'], [1901, '辛丑'], [2099, '己未'],
  ])('%i → %s', (y, gz) => {
    expect(liuNianGanZhi(y).ganZhi).toBe(gz)
  })
  it('與 (年 − 4) mod 60 一致（1901–2099 全部）', () => {
    for (let y = 1901; y <= 2099; y++) {
      const i = (((y - 4) % 60) + 60) % 60
      expect(liuNianGanZhi(y).ganZhi).toBe(GAN[i % 10] + ZHI[i % 12])
    }
  })
  it('超出 1901–2099 會拋出錯誤', () => {
    expect(() => liuNianGanZhi(1900)).toThrow()
    expect(() => liuNianGanZhi(2100)).toThrow()
  })
})

describe('流月（節氣月）', () => {
  it('2026 丙午年：寅月起 庚寅 … 丑月 辛丑，起訖為 12 個節', () => {
    const ms = liuYueList(2026)
    expect(ms.map((m) => m.ganZhi)).toEqual(['庚寅', '辛卯', '壬辰', '癸巳', '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥', '庚子', '辛丑'])
    expect(ms.map((m) => m.jie)).toEqual(['立春', '驚蟄', '清明', '立夏', '芒種', '小暑', '立秋', '白露', '寒露', '立冬', '大雪', '小寒'])
    expect(ms[0].start.slice(0, 10)).toBe('2026-02-04')
    expect(ms[11].start.slice(0, 10)).toBe('2027-01-05')
    expect(ms[11].end.slice(0, 10)).toBe('2027-02-04')
  })

  it('每月結束時刻 = 下月開始時刻（無縫銜接）', () => {
    for (const y of [1901, 1984, 2026, 2098]) {
      const ms = liuYueList(y)
      for (let i = 0; i < 11; i++) expect(ms[i].end).toBe(ms[i + 1].start)
      // 丑月結束 = 隔年立春 = 隔年寅月開始
      expect(ms[11].end).toBe(liuYueList(y + 1)[0].start)
    }
  })

  it.each([1901, 1984, 2026, 2027, 2028, 2099])('%i 年流月干支符合五虎遁', (y) => {
    expect(liuYueList(y).map((m) => m.ganZhi)).toEqual(wuHuDun(liuNianGanZhi(y).gan))
  })

  it('節氣月邊界：交節前一分鐘與後一分鐘，排盤月柱分屬前後兩個流月', () => {
    const ms = liuYueList(2026)
    for (const i of [1, 4, 10]) {
      const m = ms[i]
      const [d, t] = m.start.split(' ')
      const [hh, mm] = t.split(':').map(Number)
      const minutes = hh * 60 + mm
      const fmt = (x: number) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`
      // 交節時刻不在 00:00–00:01 附近，前後一分鐘都在同一天
      const before = computeChart({ ...base, date: d, time: fmt(minutes - 1) }).pillars[1]
      const after = computeChart({ ...base, date: d, time: fmt(minutes + 1) }).pillars[1]
      expect(before.gan + before.zhi, `${m.jie} 前`).toBe(ms[i - 1].ganZhi)
      expect(after.gan + after.zhi, `${m.jie} 後`).toBe(m.ganZhi)
    }
  })
})

describe('流年合盤', () => {
  const a = person('A', { date: '1992-05-12', time: '08:30' }) // 日柱 戊子
  const b = person('B', { date: '1990-11-03', time: '23:20', gender: 'female' }) // 日柱 癸酉

  it('2026 丙午：流年天干十神、日支（夫妻宮）沖、月柱標記', () => {
    const y = analyzePairYear(a, b, 2026)
    expect(y.gz.ganZhi).toBe('丙午')
    expect(y.a.ganTenGod).toBe('偏印') // 戊見丙
    expect(y.b.ganTenGod).toBe('正財') // 癸見丙
    const spouse = y.a.hits.find((h) => h.focus === '夫妻宮')
    expect(spouse?.relation.type).toBe('clash') // 午沖子
    expect(spouse?.points).toBeLessThan(0)
    expect(y.b.hits.some((h) => h.focus === '月柱' && h.relation.type === 'halfTrine')).toBe(true) // 午戌半合
    expect(y.months).toHaveLength(12)
  })

  it('分數與節奏判定決定性，且月份總分 = 兩人分數加總', () => {
    const y1 = analyzePairYear(a, b, 2027)
    const y2 = analyzePairYear(a, b, 2027)
    expect(y2).toEqual(y1)
    for (const m of y1.months) {
      expect(m.score).toBeCloseTo(m.a.score + m.b.score, 6)
      expect(m.tone).toBe(toneOf(m.score))
    }
    expect(toneOf(TRANSIT_TONE.harmony)).toBe('harmony')
    expect(toneOf(TRANSIT_TONE.tension)).toBe('tension')
    expect(toneOf(0)).toBe('steady')
  })

  it('時辰不明者也能做流年合盤', () => {
    const u = person('U', { date: '1988-08-20', time: '', timeUnknown: true })
    const y = analyzePairYear(a, u, 2028)
    expect(y.gz.ganZhi).toBe('戊申')
    expect(y.b.hits.every((h) => h.target !== 'time')).toBe(true)
  })
})
