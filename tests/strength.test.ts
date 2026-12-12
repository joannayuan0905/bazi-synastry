import { describe, expect, it } from 'vitest'
import { computeChart, type BirthInput } from '../src/lib/bazi'
import { STRENGTH_THRESHOLDS, STRENGTH_WEIGHTS, WU_XING } from '../src/lib/rules'
import { FAVOR_ROLES, analyzeStrength, groupFor, monthStatus } from '../src/lib/strength'

const base: BirthInput = {
  date: '2000-01-01', time: '12:00', timeUnknown: false, gender: 'male',
  longitude: 120, tzOffset: 8, useTrueSolar: false, ziMode: 'late23',
}
const chart = (date: string, time: string) =>
  computeChart({ ...base, date, time, timeUnknown: time === '' }, new Date('2026-06-01'))
const pillars = (c: ReturnType<typeof chart>) => c.pillars.map((p) => p.gan + p.zhi).join(' ')

describe('旺相休囚死與十神類別', () => {
  it('當令者旺、令生者相、生令者休、剋令者囚、令剋者死', () => {
    // 寅月（木當令）
    expect(monthStatus('木', '寅')).toBe('旺')
    expect(monthStatus('火', '寅')).toBe('相')
    expect(monthStatus('水', '寅')).toBe('休')
    expect(monthStatus('金', '寅')).toBe('囚')
    expect(monthStatus('土', '寅')).toBe('死')
    // 辰戌丑未以土論
    expect(monthStatus('土', '戌')).toBe('旺')
    expect(monthStatus('水', '戌')).toBe('死')
  })
  it('以日主五行判斷五類十神', () => {
    expect(groupFor('木', '木')).toBe('比劫')
    expect(groupFor('木', '水')).toBe('印')
    expect(groupFor('木', '火')).toBe('食傷')
    expect(groupFor('木', '土')).toBe('財')
    expect(groupFor('木', '金')).toBe('官殺')
  })
})

describe('喜用神：典型命例', () => {
  it('極旺：癸水生子月、金水滿盤 → 身強極旺，印重取財（火）為用，附從格提醒', () => {
    const c = chart('1981-12-11', '16:30')
    expect(pillars(c)).toBe('辛酉 庚子 癸亥 庚申')
    const s = analyzeStrength(c)
    expect(s.verdict).toBe('身強')
    expect(s.extreme).toBe('極旺')
    expect(s.score).toBeGreaterThanOrEqual(STRENGTH_THRESHOLDS.extremeHigh)
    expect(s.monthStatus).toBe('旺')
    expect(s.yong).toBe('火')
    expect(s.ji).toBe('金') // 印星最重為忌
    expect(s.notes.join()).toContain('從旺格')
  })

  it('極弱：癸水生丑月、天干無比印 → 身弱極弱，用神落在金水（印比）', () => {
    const c = chart('1980-01-11', '06:30')
    expect(pillars(c)).toBe('己未 丁丑 癸未 乙卯')
    const s = analyzeStrength(c)
    expect(s.verdict).toBe('身弱')
    expect(s.extreme).toBe('極弱')
    expect(['金', '水']).toContain(s.yong)
    expect(['金', '水']).toContain(s.xi)
    expect(s.ji).toBe('土') // 官殺最重
  })

  it('中和：甲木生辰月，分數落在門檻之間並標示偏向', () => {
    const s = analyzeStrength(chart('1984-04-20', '16:30'))
    expect(s.verdict).toBe('中和')
    expect(s.score).toBeGreaterThan(STRENGTH_THRESHOLDS.weak)
    expect(s.score).toBeLessThan(STRENGTH_THRESHOLDS.strong)
    expect(s.lean).toBe('偏強')
  })

  it('冬生調候：庚金生丑月、火僅少量 → 調候優先，火升為用神', () => {
    const c = chart('1980-01-28', '08:30')
    expect(pillars(c)).toBe('己未 丁丑 庚子 庚辰')
    const s = analyzeStrength(c)
    expect(s.verdict).toBe('身強')
    expect(s.tiaohou?.need).toBe('火')
    expect(s.tiaohou?.applied).toBe(true)
    expect(s.yong).toBe('火')
    expect(s.steps.find((x) => x.title === '調候')?.detail).toContain('調候為急')
  })

  it('夏生調候：己土生巳月身強 → 取水為用神', () => {
    const s = analyzeStrength(chart('1980-05-06', '10:30'))
    expect(s.tiaohou?.need).toBe('水')
    expect(s.yong).toBe('水')
  })

  it('冬生身弱：調候只升為喜神，用神仍以扶身為先', () => {
    const s = analyzeStrength(chart('1981-01-07', '10:30'))
    expect(s.verdict).toBe('身弱')
    expect(s.xi).toBe('火')
    expect(['水', '木']).toContain(s.yong)
  })
})

describe('喜用神：結構與決定性', () => {
  const samples = [
    ['1981-12-11', '16:30'], ['1980-01-11', '06:30'], ['1984-04-20', '16:30'], ['1980-01-28', '08:30'],
    ['1992-05-12', '08:30'], ['1990-11-03', '23:20'], ['1949-10-01', '15:00'], ['2000-01-01', '12:00'],
  ]

  it('五行各被指派一個角色，五種角色各出現一次', () => {
    for (const [d, t] of samples) {
      const s = analyzeStrength(chart(d, t))
      expect(Object.keys(s.roles).sort()).toEqual([...WU_XING].sort())
      expect(Object.values(s.roles).sort()).toEqual([...FAVOR_ROLES].sort())
      expect(s.roles[s.yong]).toBe('用神')
      expect(s.roles[s.ji]).toBe('忌神')
    }
  })

  it('身強時忌神屬同黨（比劫／印），身弱時忌神屬異黨', () => {
    for (const [d, t] of samples) {
      const s = analyzeStrength(chart(d, t))
      const g = s.groupOf[s.ji]
      if (s.verdict === '身強') expect(['比劫', '印']).toContain(g)
      if (s.verdict === '身弱') expect(['食傷', '財', '官殺']).toContain(g)
    }
  })

  it('分數 = clamp(基準 + 得令 + 得地 + 得勢)，逐步依據齊全', () => {
    for (const [d, t] of samples) {
      const s = analyzeStrength(chart(d, t))
      const raw = Math.round(STRENGTH_WEIGHTS.base + s.components.deLing + s.components.deDi + s.components.deShi)
      expect(Math.abs(s.score - Math.max(0, Math.min(100, raw)))).toBeLessThanOrEqual(1)
      expect(s.steps.map((x) => x.title)).toEqual(['得令', '得地', '得勢', '判定', '取用', '調候'])
      expect(s.steps.every((x) => x.detail.length > 5)).toBe(true)
    }
  })

  it('決定性：兩次獨立排盤結果完全相同', () => {
    for (const [d, t] of samples) {
      const a = analyzeStrength(chart(d, t))
      const b = analyzeStrength(chart(d, t))
      expect(b).toEqual(a)
    }
  })

  it('時辰不明：仍可推算，標註精度較低並列出 12 時柱的分數範圍', () => {
    const s = analyzeStrength(chart('1988-08-20', ''))
    expect(s.precision).toBe('low')
    expect(s.unknownTimeRange).toBeDefined()
    expect(s.unknownTimeRange!.min).toBeLessThanOrEqual(s.unknownTimeRange!.max)
    expect(s.notes.join()).toContain('時辰不明')
    expect(s.yong).toBeTruthy()
  })
})
