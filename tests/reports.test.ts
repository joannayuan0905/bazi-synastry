import { describe, expect, it } from 'vitest'
import { ENGINE_VERSION, computeChart } from '../src/lib/bazi'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { createReport, defaultReportName, groupSummary, normalizeReport, pairSummary, recomputeReport, sortReports } from '../src/lib/reports'
import { analyzeGroup, analyzePair } from '../src/lib/synastry'

const now = new Date('2026-06-01')
const refs = SAMPLE_PEOPLE.map((p) => ({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), now) }))

describe('已存報告：純函式', () => {
  it('預設名稱', () => {
    expect(defaultReportName(['小安', '阿哲'], 'liunian', 2026)).toBe('小安 × 阿哲 2026 流年合盤')
    expect(defaultReportName(['小安', '阿哲'], 'pair', 2026)).toBe('小安 × 阿哲 合盤')
    expect(defaultReportName(['A', 'B', 'C'], 'group', 2026)).toBe('A、B、C 群組合盤')
    expect(defaultReportName(['A', 'B', 'C', 'D'], 'group', 2026)).toBe('A、B、C 等 4 人 群組合盤')
  })

  it('雙人摘要含分數與日主互看；流年摘要含年份干支與節奏', () => {
    const r = analyzePair(refs[0], refs[1])
    const p = pairSummary(r, 'pair', 2026)
    expect(p[0]).toBe(`參考契合度 ${r.score} / 100`)
    expect(p.some((l) => l.startsWith('日主互看'))).toBe(true)
    const l = pairSummary(r, 'liunian', 2026)
    expect(l.some((x) => x.startsWith('2026 丙午年整體節奏'))).toBe(true)
  })

  it('群組摘要', () => {
    const g = analyzeGroup(refs)
    const s = groupSummary(g)
    expect(s[0]).toBe(`平均參考契合度 ${g.average}`)
    expect(s.some((x) => x.startsWith('最高：'))).toBe(true)
  })

  it('createReport 清理名稱並移除人物標籤；normalizeReport 驗證資料', () => {
    const rep = createReport({ mode: 'pair', year: 2026, people: SAMPLE_PEOPLE.slice(0, 2), score: 71, summary: ['x'], name: '  ', note: ' 備註 ' }, 5)
    expect(rep.name).toBe('未命名報告')
    expect(rep.note).toBe('備註')
    expect(rep.createdAt).toBe(5)
    expect(rep.people.every((p) => p.tags.length === 0)).toBe(true)
    expect(normalizeReport(JSON.parse(JSON.stringify(rep)))).toEqual(rep)
    expect(normalizeReport({ ...rep, mode: 'single' })).toBeNull()
    expect(normalizeReport({ ...rep, people: [] })).toBeNull()
    expect(normalizeReport(null)).toBeNull()
  })

  it('sortReports 新的在前', () => {
    const a = { createdAt: 1 } as never
    const b = { createdAt: 3 } as never
    expect(sortReports([a, b])).toEqual([b, a])
  })

  it('R-03：報告帶引擎版本；舊報告（未標版本）視為 1，重算後換成目前版本與新分數', () => {
    const rep = createReport({ mode: 'pair', year: 2026, people: SAMPLE_PEOPLE.slice(0, 2), score: 1, summary: ['舊'], name: 'x', note: '' })
    expect(rep.engineVersion).toBe(ENGINE_VERSION)
    const { engineVersion: _drop, ...legacy } = rep
    void _drop
    const old = normalizeReport(legacy)!
    expect(old.engineVersion).toBe(1)
    const fresh = recomputeReport(old, now)
    expect(fresh.engineVersion).toBe(ENGINE_VERSION)
    expect(fresh.score).toBe(analyzePair(refs[0], refs[1]).score)
    expect(fresh.summary[0]).toBe(`參考契合度 ${fresh.score} / 100`)
    expect(fresh.id).toBe(old.id)
    const g = recomputeReport({ ...old, mode: 'group', people: SAMPLE_PEOPLE }, now)
    expect(g.score).toBe(analyzeGroup(refs).average)
  })
})
