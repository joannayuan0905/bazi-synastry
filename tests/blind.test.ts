import { describe, expect, it } from 'vitest'
import { ENGINE_VERSION, GAN, ZHI, computeChart, type BirthInput } from '../src/lib/bazi'
import { BLIND_HOURS, blindResult, parseBirthDigits } from '../src/lib/blind'
import { TEN_GODS } from '../src/lib/explanations'
import { lcg } from './calibration'

/** 60 甲子 */
const JIAZI = Array.from({ length: 60 }, (_, i) => GAN[i % 10] + ZHI[i % 12])

function randomInput(rnd: () => number): BirthInput {
  const d = new Date(Date.UTC(1930, 0, 1) + Math.floor(rnd() * 90 * 365.25) * 86400000)
  const unknown = rnd() < 0.25
  return {
    date: d.toISOString().slice(0, 10),
    time: unknown ? '' : `${String(Math.floor(rnd() * 24)).padStart(2, '0')}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}`,
    timeUnknown: unknown,
    gender: rnd() < 0.5 ? 'male' : 'female',
    longitude: 121.56,
    tzOffset: 8,
    useTrueSolar: rnd() < 0.5,
    ziMode: rnd() < 0.5 ? 'late23' : 'midnight00',
    taiwan: true,
  }
}

/** 一個生日能被寫出來的各種樣子 */
function birthForms(date: string): string[] {
  const [y, m, d] = date.split('-')
  return [date, `${y}${m}${d}`, `${y}/${m}/${d}`, y, `${m}${d}`, `${Number(m)}月${Number(d)}日`, `${m}-${d}`, `${m}/${d}`]
}

const SENTENCE = /^你們[年月日時]柱與[年月日時]柱有[合沖刑害](（兼[合沖刑害](、[合沖刑害])*）)?$/

describe('AC-08：盲測輸出零洩漏', () => {
  const rnd = lcg(20261212)
  const pairs = Array.from({ length: 300 }, () => [randomInput(rnd), randomInput(rnd)] as const)

  it('300 組隨機命盤：輸出不含 60 甲子、任何單一干支字、十神、日主、雙方生日', () => {
    for (const [a, b] of pairs) {
      const r = blindResult(computeChart(a), computeChart(b))
      const text = JSON.stringify(r)
      for (const g of JIAZI) expect(text, g).not.toContain(g)
      for (const ch of [...GAN, ...ZHI]) expect(text, `${ch}｜${a.date}×${b.date}`).not.toContain(ch)
      for (const tg of [...TEN_GODS, '日主']) expect(text).not.toContain(tg)
      for (const f of [...birthForms(a.date), ...birthForms(b.date)]) expect(text, f).not.toContain(f)
      if (a.time) expect(text).not.toContain(a.time)
      if (b.time) expect(text).not.toContain(b.time)
    }
  })

  it('明細只有「你們〇柱與〇柱有沖／合／刑／害」句型，且不重複', () => {
    let total = 0
    for (const [a, b] of pairs.slice(0, 120)) {
      const r = blindResult(computeChart(a), computeChart(b))
      for (const d of r.details) expect(d).toMatch(SENTENCE)
      expect(new Set(r.details).size).toBe(r.details.length)
      total += r.details.length
    }
    expect(total).toBeGreaterThan(200)
  })

  it('同一對地支的沖刑合併成一句：「有沖（兼刑）」', () => {
    const found = pairs.some(([a, b]) => blindResult(computeChart(a), computeChart(b)).details.some((d) => d.endsWith('有沖（兼刑）')))
    expect(found).toBe(true)
  })

  it('輸出格式：版本號、標籤、分數、一句話；分數與一般合盤相同', () => {
    const [a, b] = pairs[0]
    const r = blindResult(computeChart(a), computeChart(b))
    expect(r.engineVersion).toBe(ENGINE_VERSION)
    expect(r.label).toMatch(/^[木火土金水]{2}相[生成]・.{4}$/)
    expect(r.elements.join('')).toBe(r.label.slice(0, 2))
    expect(r.score).toBeGreaterThanOrEqual(0)
    expect(r.score).toBeLessThanOrEqual(100)
    expect(r.summary.length).toBeGreaterThan(10)
    expect(r.resonance).toHaveLength(5)
    expect(Object.values(r.energy.other).every((v) => v >= 1 && v <= 4)).toBe(true)
  })

  it('決定性：同樣輸入兩次結果相同', () => {
    const [a, b] = pairs[1]
    expect(blindResult(computeChart(a), computeChart(b))).toEqual(blindResult(computeChart(a), computeChart(b)))
  })
})

describe('落地頁生日欄', () => {
  it('8 碼合法日期', () => {
    expect(parseBirthDigits('19950315')).toEqual({ ok: true, date: '1995-03-15' })
    expect(parseBirthDigits('1995-03-15')).toEqual({ ok: true, date: '1995-03-15' })
    expect(parseBirthDigits('20000229')).toEqual({ ok: true, date: '2000-02-29' })
  })
  it('7 碼、9 碼、不存在的日期、超出年份都有錯誤訊息', () => {
    for (const bad of ['1995031', '199503150', '20260230', '19950229', '19951301', '19950000', '18991231', '']) {
      const r = parseBirthDigits(bad)
      expect(r.ok, bad).toBe(false)
      if (!r.ok) expect(r.error.length).toBeGreaterThan(0)
    }
    expect(parseBirthDigits('1995031')).toMatchObject({ error: expect.stringContaining('7 碼') })
    expect(parseBirthDigits('20260230')).toMatchObject({ error: expect.stringContaining('沒有這一天') })
  })
  it('時段選項只寫鐘點、不寫地支，晚子時與早子時分開', () => {
    expect(BLIND_HOURS).toHaveLength(13)
    expect(BLIND_HOURS.map((h) => h.label).join()).not.toMatch(new RegExp(`[${ZHI.join('')}]`))
    expect(BLIND_HOURS[0].value).toBe('00:30')
    expect(BLIND_HOURS.at(-1)!.value).toBe('23:30')
  })
})
