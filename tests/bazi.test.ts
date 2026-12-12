import { describe, expect, it } from 'vitest'
import {
  GAN,
  ZHI,
  computeChart,
  equationOfTime,
  longitudeCorrection,
  naYin,
  tenGod,
  toTrueSolarTime,
  type BirthInput,
} from '../src/lib/bazi'

const base: BirthInput = {
  date: '2000-01-01',
  time: '12:00',
  timeUnknown: false,
  gender: 'male',
  longitude: 120,
  tzOffset: 8,
  useTrueSolar: false,
  ziMode: 'late23',
}
const pillars = (over: Partial<BirthInput>) =>
  computeChart({ ...base, ...over }, new Date('2026-06-01')).pillars.map((p) => p.gan + p.zhi)

/** 與 lunar-typescript 無關的獨立日柱算法：儒略日數 (JDN + 49) mod 60，甲子 = 0 */
function jdn(y: number, m: number, d: number) {
  const a = Math.floor((14 - m) / 12)
  const yy = y + 4800 - a
  const mm = m + 12 * a - 3
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045
}
function independentDayPillar(y: number, m: number, d: number) {
  const i = (jdn(y, m, d) + 49) % 60
  return GAN[i % 10] + ZHI[i % 12]
}

describe('四柱：公認案例交叉核對', () => {
  it('2000-01-01 12:00 → 己卯 丙子 戊午 戊午', () => {
    expect(pillars({})).toEqual(['己卯', '丙子', '戊午', '戊午'])
  })

  it('1949-10-01 15:00（開國大典）→ 己丑 癸酉 甲子 壬申', () => {
    expect(pillars({ date: '1949-10-01', time: '15:00' })).toEqual(['己丑', '癸酉', '甲子', '壬申'])
  })

  it('1893-12-26 辰時（毛澤東，史料廣泛引用）→ 癸巳 甲子 丁酉 甲辰', () => {
    expect(pillars({ date: '1893-12-26', time: '08:00' })).toEqual(['癸巳', '甲子', '丁酉', '甲辰'])
  })

  it('2024 立春（02-04 16:27）前後：年柱月柱切換', () => {
    expect(pillars({ date: '2024-02-04', time: '16:00' }).slice(0, 3)).toEqual(['癸卯', '乙丑', '戊戌'])
    expect(pillars({ date: '2024-02-04', time: '17:00' }).slice(0, 3)).toEqual(['甲辰', '丙寅', '戊戌'])
  })

  it('1984 立春（02-04 23:19）前後：癸亥年 → 甲子年', () => {
    expect(pillars({ date: '1984-02-04', time: '22:00' }).slice(0, 2)).toEqual(['癸亥', '乙丑'])
    expect(pillars({ date: '1984-02-05', time: '10:00' }).slice(0, 2)).toEqual(['甲子', '丙寅'])
  })

  it('日柱與獨立儒略日算法一致（60 組日期）', () => {
    for (let i = 0; i < 60; i++) {
      const t = Date.UTC(1901, 0, 1) + i * 1987 * 86400000
      const dt = new Date(t)
      const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate()
      const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      expect(pillars({ date })[2], date).toBe(independentDayPillar(y, m, d))
    }
  })
})

describe('子時換日', () => {
  it('23:00 換日（預設，lunar sect=1）：2000-01-01 23:30 日柱算隔天 己未，時柱 甲子', () => {
    expect(pillars({ time: '23:30', ziMode: 'late23' })).toEqual(['己卯', '丙子', '己未', '甲子'])
  })
  it('00:00 換日（lunar sect=2）：日柱仍為當天 戊午，時柱取隔天子時 甲子', () => {
    expect(pillars({ time: '23:30', ziMode: 'midnight00' })).toEqual(['己卯', '丙子', '戊午', '甲子'])
  })
  it('22:59 兩種派別結果相同（亥時）', () => {
    expect(pillars({ time: '22:59', ziMode: 'late23' })).toEqual(pillars({ time: '22:59', ziMode: 'midnight00' }))
  })
})

describe('時辰不明', () => {
  it('只排三柱、不 crash、大運標註為估算', () => {
    const c = computeChart({ ...base, date: '1988-08-20', time: '', timeUnknown: true })
    expect(c.pillars.map((p) => p.key)).toEqual(['year', 'month', 'day'])
    expect(c.hasTime).toBe(false)
    expect(c.yun.approximate).toBe(true)
    expect(c.yun.daYun.length).toBeGreaterThan(5)
    expect(c.warnings.some((w) => w.includes('時辰不明'))).toBe(true)
  })
  it('節氣交接當天時辰不明會提出警告（1995-02-04 立春）', () => {
    const c = computeChart({ ...base, date: '1995-02-04', time: '', timeUnknown: true })
    expect(c.warnings.some((w) => w.includes('節氣交接'))).toBe(true)
  })
})

describe('真太陽時', () => {
  it('經度修正：每度 4 分鐘，以時區標準經線為基準', () => {
    expect(longitudeCorrection(121.56, 8)).toBeCloseTo(6.24, 5)
    expect(longitudeCorrection(114.17, 8)).toBeCloseTo(-23.32, 5)
    expect(longitudeCorrection(139.69, 9)).toBeCloseTo(18.76, 5)
    expect(longitudeCorrection(120, 8)).toBe(0)
  })
  it('均時差接近天文曆公認值（±0.7 分）', () => {
    expect(equationOfTime(2023, 11, 3)).toBeCloseTo(16.4, 0) // 年度最大值附近
    expect(equationOfTime(2023, 2, 11)).toBeCloseTo(-14.2, 0) // 年度最小值附近
    expect(Math.abs(equationOfTime(2023, 4, 15))).toBeLessThan(0.7) // 約為 0
    expect(equationOfTime(2023, 7, 26)).toBeCloseTo(-6.5, 0)
  })
  it('換算後時間 = 鐘錶時間 + 經度修正 + 均時差', () => {
    const r = toTrueSolarTime({ year: 1990, month: 2, day: 11, hour: 13, minute: 20, second: 0 }, 114.17, 8)
    expect(r.totalMinutes).toBeCloseTo(-23.32 + r.eotMinutes, 6)
    expect(r.solar.hour).toBe(12)
    expect(r.solar.minute).toBeGreaterThanOrEqual(41)
    expect(r.solar.minute).toBeLessThanOrEqual(43)
  })
  it('香港 13:20 套用真太陽時後由未時退回午時', () => {
    const off = computeChart({ ...base, date: '1990-02-11', time: '13:20', longitude: 114.17 })
    const on = computeChart({ ...base, date: '1990-02-11', time: '13:20', longitude: 114.17, useTrueSolar: true })
    expect(off.pillars[3].zhi).toBe('未')
    expect(on.pillars[3].zhi).toBe('午')
  })
  it('真太陽時可跨日：香港 1990-01-01 00:05 → 1989-12-31 23 點多', () => {
    const r = toTrueSolarTime({ year: 1990, month: 1, day: 1, hour: 0, minute: 5, second: 0 }, 114.17, 8)
    expect(r.solar.year).toBe(1989)
    expect(r.solar.month).toBe(12)
    expect(r.solar.day).toBe(31)
    expect(r.solar.hour).toBe(23)
  })
})

describe('十神、納音、五行', () => {
  it('十神', () => {
    expect(tenGod('甲', '庚')).toBe('七殺')
    expect(tenGod('甲', '辛')).toBe('正官')
    expect(tenGod('戊', '壬')).toBe('偏財')
    expect(tenGod('丙', '丁')).toBe('劫財')
    expect(tenGod('癸', '庚')).toBe('正印')
    expect(tenGod('己', '辛')).toBe('食神')
  })
  it('納音', () => {
    expect(naYin('甲', '子')).toBe('海中金')
    expect(naYin('戊', '午')).toBe('天上火')
    expect(naYin('癸', '亥')).toBe('大海水')
  })
  it('五行權重：2000-01-01 12:00 加總正確', () => {
    const c = computeChart(base)
    // 天干 己丙戊戊；地支 卯(乙1) 子(癸1×1.5 月令) 午(丁1 己0.5) 午(丁1 己0.5)
    expect(c.elements).toEqual({ 木: 1, 火: 3, 土: 4, 金: 0, 水: 1.5 })
    const shares = Object.values(c.shares).reduce((a, b) => a + b, 0)
    expect(shares).toBeCloseTo(1, 6)
  })
})
