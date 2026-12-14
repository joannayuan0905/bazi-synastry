/**
 * IA_SPEC §3.3、§3.4、AC-09、§6 D-1：單人 12 流月純函式。
 * 只組合既有 liuYueList＋personTransit，不改底層排盤演算法。
 */
import { describe, expect, it } from 'vitest'
import { computeChart, type BirthInput } from '../src/lib/bazi'
import { SINGLE_TONE_ADVICE, singleMonthAdvice } from '../src/lib/explanations'
import { SINGLE_DOMAIN_KEYS, SINGLE_DOMAIN_LABEL, explainFortune, singleDomainText } from '../src/lib/fortune'
import { SINGLE_TONE_LABEL, analyzeSingleYear, inYearRange, liuYueList, personTransit, singleToneOf, type SingleMonth } from '../src/lib/liunian'
import { MIN_OUTPUT_TOKENS, SINGLE_MONTH_TONE } from '../src/lib/rules'
import type { PersonRef } from '../src/lib/synastry'
import { lcg, randomCharts } from './calibration'

const BANNED = /合化|化氣格|化神|合而不化/
const ABSOLUTE = /一定|必然|註定|絕對會|肯定會/
const HEALING = /傾聽內心|擁抱變化|善待自己|活在當下|宇宙安排/
const PAIR_WORDS = /兩人|對方|你們/
const TONES = new Set(['harmony', 'steady', 'tension'])

const base: BirthInput = {
  date: '1990-05-12', time: '14:30', timeUnknown: false, gender: 'female',
  longitude: 121.5, tzOffset: 8, useTrueSolar: false, ziMode: 'late23',
}
const xiaoAn: PersonRef = { id: 'a', name: '小安', chart: computeChart(base, new Date('2026-06-01')) }
const people: PersonRef[] = randomCharts(200, 20261214).map((chart, i) => ({ id: `p${i}`, name: `測試${i}`, chart }))

describe('inYearRange', () => {
  it.each([[1901, true], [2099, true], [2026, true], [1900, false], [2100, false], [2026.5, false], [Number.NaN, false]])('%s → %s', (y, ok) => {
    expect(inYearRange(y)).toBe(ok)
  })
})

describe('analyzeSingleYear：邊界（D-1）', () => {
  it('2099 → 12 個月', () => {
    const y = analyzeSingleYear(xiaoAn, 2099)
    expect(y).not.toBeNull()
    expect(y!.months).toHaveLength(12)
    expect(y!.gz.ganZhi).toBe('己未')
  })
  it('1901 → 12 個月', () => {
    expect(analyzeSingleYear(xiaoAn, 1901)!.months).toHaveLength(12)
  })
  it('2100、1900 → null，且不拋例外', () => {
    expect(() => analyzeSingleYear(xiaoAn, 2100)).not.toThrow()
    expect(() => analyzeSingleYear(xiaoAn, 1900)).not.toThrow()
    expect(analyzeSingleYear(xiaoAn, 2100)).toBeNull()
    expect(analyzeSingleYear(xiaoAn, 1900)).toBeNull()
    expect(analyzeSingleYear(xiaoAn, 2150)).toBeNull()
    expect(analyzeSingleYear(xiaoAn, 2026.5)).toBeNull()
  })
})

describe('analyzeSingleYear：內容只是既有函式的組合', () => {
  it('流月干支、交節與 liuYueList 一致；分數＝personTransit 分數', () => {
    const y = analyzeSingleYear(xiaoAn, 2026)!
    const list = liuYueList(2026)
    y.months.forEach((m, i) => {
      expect(m.ganZhi).toBe(list[i].ganZhi)
      expect(m.start).toBe(list[i].start)
      expect(m.score).toBe(personTransit(xiaoAn, list[i], '流月').score)
      expect(m.tone).toBe(singleToneOf(m.score))
    })
    expect(y.score).toBe(personTransit(xiaoAn, y.gz, '流年').score)
  })
  it('調性門檻：SINGLE_MONTH_TONE 初值 1／-1.5', () => {
    expect(SINGLE_MONTH_TONE).toEqual({ harmony: 1, tension: -1.5 })
    expect(singleToneOf(1)).toBe('harmony')
    expect(singleToneOf(0.5)).toBe('steady')
    expect(singleToneOf(-1.5)).toBe('tension')
    expect(singleToneOf(-1)).toBe('steady')
    expect(SINGLE_TONE_LABEL).toEqual({ harmony: '順', steady: '平', tension: '壓' })
  })
  it('MIN_OUTPUT_TOKENS：本命／大運 16,384、流年 32,768', () => {
    expect(MIN_OUTPUT_TOKENS).toEqual({ natal: 16384, dayun: 16384, liunian: 32768 })
  })
})

describe('AC-09：200 張隨機盤 × 1901–2099 抽 20 年', () => {
  const rnd = lcg(9)
  const years = Array.from({ length: 20 }, () => 1901 + Math.floor(rnd() * 199))
  const months: SingleMonth[] = []

  it('0 例外、每年 12 個月、tone 皆有效', () => {
    for (const p of people)
      for (const y of years) {
        let r: ReturnType<typeof analyzeSingleYear> = null
        expect(() => (r = analyzeSingleYear(p, y))).not.toThrow()
        expect(r).not.toBeNull()
        const sy = r!
        expect(sy.months).toHaveLength(12)
        expect(TONES.has(sy.tone)).toBe(true)
        for (const m of sy.months) {
          expect(TONES.has(m.tone)).toBe(true)
          months.push(m)
        }
      }
    expect(months).toHaveLength(200 * 20 * 12)
  }, 120_000)

  it('singleMonthAdvice：零「兩人／對方／你們」、零禁詞、零絕對斷言、零空泛療癒句，且以調性建議結尾', () => {
    const seen = new Set<string>()
    for (const m of months) {
      const t = singleMonthAdvice(m)
      if (seen.has(t)) continue
      seen.add(t)
      expect(t, t).not.toMatch(PAIR_WORDS)
      expect(t, t).not.toMatch(BANNED)
      expect(t, t).not.toMatch(ABSOLUTE)
      expect(t, t).not.toMatch(HEALING)
      expect(t.endsWith(SINGLE_TONE_ADVICE[m.tone]), t).toBe(true)
    }
    expect(seen.size).toBeGreaterThan(10)
  })
})

describe('singleMonthAdvice 規則', () => {
  const y = analyzeSingleYear(xiaoAn, 2026)!
  it('夫妻宮有計分的引動 → 「夫妻宮逢…」；月柱引動 → 「工作環境逢…」', () => {
    for (const m of y.months) {
      const t = singleMonthAdvice(m)
      const spouse = m.transit.hits.filter((h) => h.focus === '夫妻宮' && h.points !== 0)
      const month = m.transit.hits.filter((h) => h.focus === '月柱')
      for (const h of spouse) expect(t).toContain(`夫妻宮逢${h.relation.label}`)
      for (const h of month) expect(t).toContain(`工作環境逢${h.relation.label}`)
      if (!spouse.length && !month.length) {
        const roles = m.transit.favor.map((f) => f.role)
        if (roles.includes('用神')) expect(t).toContain('流月五行是你的用神')
        else if (roles.includes('忌神')) expect(t).toContain('流月五行是你的忌神')
        else expect(t).toBe(SINGLE_TONE_ADVICE[m.tone])
      }
    }
  })
})

describe('規則速覽 5 欄（§2.7）', () => {
  it('SINGLE_DOMAIN_KEYS 順序與標題', () => {
    expect(SINGLE_DOMAIN_KEYS).toEqual(['work', 'money', 'love', 'people', 'health'])
    expect(SINGLE_DOMAIN_KEYS.map((k) => SINGLE_DOMAIN_LABEL[k])).toEqual(['工作轉職', '財運資源', '感情婚姻', '家庭人際', '健康心態'])
  })
  it('財運欄有內容，其他欄沿用既有 domains', () => {
    const f = explainFortune(xiaoAn.chart, '乙酉', '大運')
    expect(singleDomainText(f, 'money').length).toBeGreaterThan(10)
    expect(singleDomainText(f, 'money')).toBe(f.money)
    expect(singleDomainText(f, 'people')).toBe(f.domains.people)
    expect(f.money).not.toMatch(BANNED)
  })
})
