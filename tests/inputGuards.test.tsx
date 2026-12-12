/**
 * DS-1（姓名 20 字＋title 全名）、DS-4（出生年 1900–2100）、DS-3（共鳴圖 NaN 防護）、盲測雷達 aria-label。
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SingleView } from '../src/components/SingleView'
import { ResonanceChart, ResonanceLegend } from '../src/components/charts'
import { MiniChart } from '../src/components/shared'
import { computeChart } from '../src/lib/bazi'
import { blindResult } from '../src/lib/blind'
import { cleanName, isSupportedBirthDate, normalizePerson, parseImport, toBirthInput, validatePersonForm } from '../src/lib/people'
import { blindResonance, pairSeries, radarPolygon, resonanceAriaLabel } from '../src/lib/resonance'
import { BIRTH_YEAR_ERROR, NAME_MAX_LEN } from '../src/lib/rules'
import type { WuXing } from '../src/lib/rules'

const LONG = '很長的名字'.repeat(20) // 100 字
const form = (date: string, extra: Partial<{ name: string; time: string; timeUnknown: boolean }> = {}) => ({ name: '小安', time: '08:00', timeUnknown: false, date, ...extra })
const imp = (people: unknown[]) => parseImport(JSON.stringify({ people }))

describe('DS-4：出生年範圍 1900–2100', () => {
  it('表單：1900-01-01、2100-12-31 可以存；1899、2101 拒收並顯示「僅支援 1900–2100 年出生」', () => {
    expect(validatePersonForm(form('1900-01-01'))).toBe('')
    expect(validatePersonForm(form('2100-12-31'))).toBe('')
    expect(BIRTH_YEAR_ERROR).toBe('僅支援 1900–2100 年出生')
    expect(validatePersonForm(form('1899-12-31'))).toBe(BIRTH_YEAR_ERROR)
    expect(validatePersonForm(form('2101-01-01'))).toBe(BIRTH_YEAR_ERROR)
  })

  it('表單：不存在的日期、時間空白仍有對應錯誤', () => {
    expect(validatePersonForm(form('1990-02-30'))).toBe('請輸入完整的出生日期')
    expect(validatePersonForm(form('1990-02-03', { time: '' }))).toContain('時辰不明')
    expect(validatePersonForm(form('1990-02-03', { time: '', timeUnknown: true }))).toBe('')
  })

  it('邊界年份可以排盤、算本命與大運，不拋錯', () => {
    for (const [date, time] of [['1900-01-01', '00:10'], ['1900-01-01', ''], ['2100-12-31', '23:50'], ['2100-12-31', '']] as const) {
      const p = normalizePerson({ id: date + time, name: '邊界', date, time, useTrueSolar: true, longitude: 121.5 })
      const chart = computeChart(toBirthInput(p))
      const html = renderToStaticMarkup(<SingleView person={{ id: p.id, name: p.name, chart }} />)
      expect(html).not.toMatch(/NaN|undefined/)
    }
  })

  it('匯入：範圍外（1899、2101）與不合法日期會被略過並回報筆數，其餘照常匯入', () => {
    const r = imp([
      { name: '一九〇〇', date: '1900-01-01' },
      { name: '太早', date: '1899-12-31' },
      { name: '二一〇〇', date: '2100-12-31', time: '10:00' },
      { name: '太晚', date: '2101-01-01' },
      { name: '壞日期', date: '1990-13-40' },
    ])
    expect(r.people.map((p) => p.name)).toEqual(['一九〇〇', '二一〇〇'])
    expect(r.skipped).toBe(3)
  })

  it('匯入：全部超出範圍 → 整份拒絕，訊息寫出支援範圍', () => {
    expect(() => imp([{ name: '太早', date: '1800-01-01' }])).toThrow(BIRTH_YEAR_ERROR)
  })

  it('isSupportedBirthDate', () => {
    expect(isSupportedBirthDate('1900-01-01')).toBe(true)
    expect(isSupportedBirthDate('2100-12-31')).toBe(true)
    expect(isSupportedBirthDate('1899-12-31')).toBe(false)
    expect(isSupportedBirthDate('2101-01-01')).toBe(false)
    expect(isSupportedBirthDate(19900101)).toBe(false)
  })
})

describe('DS-1：姓名截到 20 字，畫面用 title 呈現全名', () => {
  it('表單儲存與匯入都 trim 後截到 20 字', () => {
    expect(NAME_MAX_LEN).toBe(20)
    expect(cleanName(`  ${LONG}  `)).toBe(LONG.slice(0, 20))
    expect(imp([{ name: `  ${LONG}`, date: '1990-01-01' }]).people[0].name).toBe(LONG.slice(0, 20))
    // 以字元計：emoji 不會被切成半個
    expect([...cleanName('😀'.repeat(30))]).toHaveLength(20)
  })

  it('含 HTML 的姓名只當文字顯示（不會變成標籤）', () => {
    const name = cleanName('<img src=x onerror=alert(1)>')
    const p = normalizePerson({ id: 'x', name, date: '1990-01-01', time: '08:00' })
    const html = renderToStaticMarkup(<SingleView person={{ id: p.id, name: p.name, chart: computeChart(toBirthInput(p)) }} />)
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })

  it('個人頁標題、命盤小卡、共鳴圖例都帶 title 全名', () => {
    const name = LONG.slice(0, 20)
    const chart = computeChart(toBirthInput(normalizePerson({ id: 'a', name, date: '1990-01-01', time: '08:00' })))
    expect(renderToStaticMarkup(<SingleView person={{ id: 'a', name, chart }} />)).toContain(`title="${name}"`)
    expect(renderToStaticMarkup(<MiniChart name={name} chart={chart} />)).toContain(`title="${name}"`)
    const series = pairSeries(name, chart.shares, '阿哲', chart.shares)
    const legend = renderToStaticMarkup(<ResonanceLegend series={series} />)
    expect(legend).toContain(`title="${name}"`)
  })
})

describe('DS-3：共鳴圖數值防護', () => {
  const zero = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 }
  const bad = [
    ['全 0', zero, zero],
    ['單一五行 100%', { ...zero, 火: 1 }, zero],
    ['缺一個鍵', { 木: 0.2, 火: 0.3, 土: 0.1, 金: 0.4 } as Record<WuXing, number>, { ...zero, 水: 0.5 }],
    ['NaN／Infinity', { ...zero, 木: Number.NaN, 火: Number.POSITIVE_INFINITY }, { ...zero, 金: 0.3 }],
  ] as const

  for (const [label, a, b] of bad) {
    it(`${label}：雷達 points 與長條都沒有 NaN，值夾在 0–1`, () => {
      const series = pairSeries('甲', a, '乙', b)
      for (const s of series) {
        for (const v of Object.values(s.values)) {
          expect(Number.isFinite(v)).toBe(true)
          expect(v).toBeGreaterThanOrEqual(0)
          expect(v).toBeLessThanOrEqual(1)
        }
        expect(radarPolygon({ cx: 80, cy: 85, radius: 58 }, s.values)).not.toMatch(/NaN/)
      }
      const html = renderToStaticMarkup(<ResonanceChart series={series} rows={[]} layout="responsive" ariaLabel="x" />)
      expect(html).not.toMatch(/NaN|undefined/)
    })
  }

  it('雷達 points：缺鍵或 NaN 畫在中心點', () => {
    expect(radarPolygon({ cx: 80, cy: 85, radius: 58 }, {})).toBe(Array(5).fill('80,85').join(' '))
  })
})

describe('盲測頁雷達 SVG 本身有 aria-label', () => {
  it('svg 帶 role="img" 與 aria-label（寫出雙方名稱，不寫數值）', () => {
    const mk = (date: string) => computeChart({ date, time: '08:00', timeUnknown: false, gender: 'female', longitude: 121.5, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true })
    const r = blindResult(mk('1992-05-12'), mk('1990-11-03'))
    const chart = blindResonance(r, '小安')
    const html = renderToStaticMarkup(<ResonanceChart series={chart.series} rows={chart.rows} layout="side" ariaLabel={resonanceAriaLabel(chart.series, chart.rows)} />)
    const svg = html.match(/<svg[^>]*data-testid="resonance-radar"[^>]*>/)?.[0] ?? html.match(/<svg[^>]*aria-label="五行雷達圖[^>]*>/)?.[0]
    expect(svg).toBeTruthy()
    expect(svg).toContain('role="img"')
    expect(svg).toMatch(/aria-label="五行雷達圖：你（實線）與小安（虛線）/)
    expect(svg).not.toMatch(/\d+%/)
  })
})
