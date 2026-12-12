import { describe, expect, it } from 'vitest'
import { taiwanCorrection } from '../src/lib/taiwanTime'

const kind = (ymd: string, hm = '12:00') => {
  const [y, m, d] = ymd.split('-').map(Number)
  const [h, mi] = hm.split(':').map(Number)
  return taiwanCorrection(y, m, d, h, mi)?.kind ?? null
}

describe('台灣歷史時區查表（tzdata Asia/Taipei）', () => {
  it('1945：日治 UTC+9 到 09-21 01:00 結束', () => {
    expect(kind('1945-09-20')).toBe('jst')
    expect(kind('1945-09-21', '00:30')).toBe('jst')
    expect(kind('1945-09-21', '01:00')).toBeNull()
    expect(kind('1945-09-22')).toBeNull()
  })
  it('1937：10-01 起改用 UTC+9', () => {
    expect(kind('1937-09-30')).toBeNull()
    expect(kind('1937-10-01')).toBe('jst')
  })
  it('1975：04-01 ～ 10-01 夏令時間，起訖前後各一天', () => {
    expect(kind('1975-03-31')).toBeNull()
    expect(kind('1975-04-01')).toBe('dst')
    expect(kind('1975-04-02')).toBe('dst')
    expect(kind('1975-09-30')).toBe('dst')
    expect(kind('1975-10-01')).toBeNull()
    expect(kind('1975-10-02')).toBeNull()
  })
  it('1979：07-01 ～ 10-01 夏令時間，起訖前後各一天', () => {
    expect(kind('1979-06-30')).toBeNull()
    expect(kind('1979-07-01')).toBe('dst')
    expect(kind('1979-07-02')).toBe('dst')
    expect(kind('1979-09-30')).toBe('dst')
    expect(kind('1979-10-01')).toBeNull()
  })
  it('撥回時重複的 23 點取第一次出現（仍算夏令）', () => {
    expect(kind('1975-09-30', '23:30')).toBe('dst')
  })
  it('1990、2000 年沒有修正', () => {
    expect(kind('1990-07-01')).toBeNull()
    expect(kind('2000-07-01')).toBeNull()
  })

  // 只在測試裡用 Intl 交叉核對；程式本身不依賴 Intl
  const fmt = (() => {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', timeZoneName: 'longOffset' })
    } catch {
      return null
    }
  })()
  it.skipIf(!fmt)('1930–1985 每天正午與執行環境的 tzdata 一致', () => {
    for (let t = Date.UTC(1930, 0, 1, 4); t < Date.UTC(1986, 0, 1); t += 86400000) {
      const off = fmt!.formatToParts(new Date(t)).find((p) => p.type === 'timeZoneName')!.value
      const ymd = new Date(t).toISOString().slice(0, 10)
      expect(kind(ymd) !== null, `${ymd} ${off}`).toBe(off === 'GMT+09:00')
    }
  })
})
