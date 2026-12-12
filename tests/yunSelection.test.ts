import { describe, expect, it } from 'vitest'
import { computeChart, type BirthInput } from '../src/lib/bazi'
import { defaultSelection, isAtDefault, liuNianOf, reduceYun, selectionView, yearGanZhi } from '../src/lib/yunSelection'

const base: BirthInput = {
  date: '1990-05-17', time: '08:30', timeUnknown: false, gender: 'female',
  longitude: 121.5, tzOffset: 8, useTrueSolar: false, ziMode: 'late23',
}
const NOW = new Date('2026-12-12T04:00:00Z')

describe('大運／流年選擇狀態', () => {
  const yun = computeChart(base, NOW).yun

  it('預設選中目前大運與目前流年', () => {
    expect(yun.current).toBeDefined()
    const s = defaultSelection(yun)
    expect(s).toEqual({ daYunIndex: yun.current!.index, year: 2026 })
    expect(isAtDefault(yun, s)).toBe(true)
  })

  it('立春前仍屬上一個流年（沿用 currentLiuNianYear）', () => {
    const y = computeChart(base, new Date('2027-01-20T04:00:00Z')).yun
    expect(y.currentYear).toBe(2026)
    const s = defaultSelection(y)
    expect(selectionView(y, s).liuNianItem.year).toBe(2026)
  })

  it('目前大運的 10 年流年與 lunar-typescript 一致', () => {
    expect(liuNianOf(yun.current!)).toEqual(yun.liuNian)
  })

  it('選另一步大運 → 流年清單換成該步的 10 年，可回到目前', () => {
    const next = yun.daYun.find((d) => d.index === yun.current!.index + 1)!
    let s = reduceYun(yun, defaultSelection(yun), { type: 'selectDaYun', index: next.index })
    const v = selectionView(yun, s)
    expect(v.daYun).toBe(next)
    expect(v.liuNian.map((l) => l.year)).toEqual(Array.from({ length: 10 }, (_, i) => next.startYear + i))
    expect(v.liuNian.every((l) => l.ganZhi === yearGanZhi(l.year))).toBe(true)
    expect(s.year).toBe(next.startYear)
    expect(v.atDefault).toBe(false)

    s = reduceYun(yun, s, { type: 'selectYear', year: next.startYear + 3 })
    expect(s.year).toBe(next.startYear + 3)
    expect(reduceYun(yun, s, { type: 'selectYear', year: 1900 })).toBe(s)
    expect(reduceYun(yun, s, { type: 'selectDaYun', index: 999 })).toBe(s)

    s = reduceYun(yun, s, { type: 'reset' })
    expect(s).toEqual(defaultSelection(yun))
    expect(isAtDefault(yun, s)).toBe(true)
  })

  it('過去的大運預設停在該步最後一年；只換流年也算離開目前', () => {
    const prev = yun.daYun.find((d) => d.index === yun.current!.index - 1)!
    expect(reduceYun(yun, defaultSelection(yun), { type: 'selectDaYun', index: prev.index }).year).toBe(prev.endYear)
    const otherYear = yun.current!.startYear === 2026 ? 2027 : yun.current!.startYear
    const other = reduceYun(yun, defaultSelection(yun), { type: 'selectYear', year: otherYear })
    expect(other.year).toBe(otherYear)
    expect(isAtDefault(yun, other)).toBe(false)
  })

  it('起運前：沒有目前大運時預設第一步大運與其第一年', () => {
    const baby = computeChart({ ...base, date: '2026-03-01', gender: 'male' }, NOW).yun
    expect(baby.current).toBeUndefined()
    const s = defaultSelection(baby)
    expect(s.daYunIndex).toBe(baby.daYun[0].index)
    expect(s.year).toBe(baby.daYun[0].startYear)
    const v = selectionView(baby, s)
    expect(v.liuNian).toHaveLength(10)
    expect(v.atDefault).toBe(true)
    const moved = reduceYun(baby, s, { type: 'selectDaYun', index: baby.daYun[2].index })
    expect(isAtDefault(baby, moved)).toBe(false)
    expect(reduceYun(baby, moved, { type: 'reset' })).toEqual(s)
  })

  it('任一年干支與 (年 − 4) mod 60 一致，超出 2099 也可用', () => {
    expect(yearGanZhi(1984)).toBe('甲子')
    expect(yearGanZhi(2026)).toBe('丙午')
    expect(yearGanZhi(2104)).toBe('甲子')
  })
})
