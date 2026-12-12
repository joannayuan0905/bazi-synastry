/**
 * 兩人合盤的流年面板（LiuNianPanel／liunian.ts／yearRhythm）比照個人頁大運流年的 v1.2 標準：
 * 每個人都有開頭總結＋固定四面向、零絕對斷言與空泛療癒句、不寫死「今年」、互動建議寫出對象與做法或誠實說明。
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LiuNianPanel } from '../src/components/LiuNianPanel'
import { computeChart } from '../src/lib/bazi'
import { yearRhythm } from '../src/lib/explanations'
import { DOMAIN_LABEL } from '../src/lib/fortune'
import { analyzePairYear } from '../src/lib/liunian'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { analyzePair, type PersonRef } from '../src/lib/synastry'

const ABSOLUTE = /一定|必然|註定|絕對會|肯定會|必有/
const HEALING = /傾聽內心|擁抱變化|善待自己|活在當下|宇宙安排/
const JARGON = /分論|旺衰|沖剋|喜忌參半/
const now = new Date('2026-06-01')
const refs: PersonRef[] = SAMPLE_PEOPLE.map((p) => ({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), now) }))
const noop = () => {}
const text = (html: string) => html.replace(/<[^>]+>/g, '')

describe('LiuNianPanel：每人都有開頭總結＋四個固定生活面向', () => {
  for (const year of [2022, 2026, 2030]) {
    it(`${year}：兩人各一組 headline＋工作／人際關係／感情運／健康，沒有空白`, () => {
      const r = analyzePair(refs[0], refs[1])
      const html = renderToStaticMarkup(<LiuNianPanel r={r} year={year} onYearChange={noop} />)
      const people = html.split('data-testid="pair-liunian-person"').slice(1)
      expect(people).toHaveLength(2)
      for (const seg of people) {
        const headline = text(seg.split('data-testid="fortune-headline"')[1].split('</p>')[0].replace(/^[^>]*>/, ''))
        expect(headline.length).toBeGreaterThan(4)
        expect([...headline].length).toBeLessThanOrEqual(24)
        for (const label of Object.values(DOMAIN_LABEL)) expect(seg).toContain(label)
        const dds = [...seg.matchAll(/<dd[^>]*>([^<]*)<\/dd>/g)].map((m) => m[1])
        expect(dds).toHaveLength(4)
        for (const d of dds) {
          expect(d.trim().length).toBeGreaterThan(8)
          const sentences = d.split('。').filter((x) => x.trim())
          expect(sentences.length).toBeGreaterThanOrEqual(1)
          expect(sentences.length).toBeLessThanOrEqual(2)
        }
        // 命理依據收合在下方
        expect(seg).toContain('data-testid="pair-liunian-basis"')
      }
    })
  }

  it('選過去或未來年份：面板不出現「今年」「明年」，標題帶實際年份', () => {
    const r = analyzePair(refs[0], refs[1])
    for (const year of [2019, 2026, 2033]) {
      const t = text(renderToStaticMarkup(<LiuNianPanel r={r} year={year} onYearChange={noop} />))
      expect(t).not.toMatch(/今年|明年/)
      expect(t).toContain(`${year} 年相處節奏提醒`)
    }
  })

  it('時辰不明的人：該人區塊顯示「出生時辰不明，僅供參考」，另一人不顯示', () => {
    const r = analyzePair(refs[0], refs[2]) // 範例・美玲時辰不明
    const [a, b] = renderToStaticMarkup(<LiuNianPanel r={r} year={2026} onYearChange={noop} />).split('data-testid="pair-liunian-person"').slice(1)
    expect(a).not.toContain('liunian-time-notice')
    expect(b).toContain('出生時辰不明，僅供參考')
  })

  it('整個面板：零絕對斷言、零空泛療癒句、零未翻譯術語', () => {
    for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) {
      const r = analyzePair(refs[i], refs[j])
      for (const year of [2024, 2026, 2028]) {
        const t = text(renderToStaticMarkup(<LiuNianPanel r={r} year={year} onYearChange={noop} />))
        expect(t).not.toMatch(ABSOLUTE)
        expect(t).not.toMatch(HEALING)
        expect(t).not.toMatch(JARGON)
      }
    }
  })
})

describe('yearRhythm（相處節奏提醒）', () => {
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const charts = Array.from({ length: 10 }, (_, i) => {
    const y = 1960 + Math.floor(rnd() * 50)
    const m = 1 + Math.floor(rnd() * 12)
    const d = 1 + Math.floor(rnd() * 28)
    return computeChart(
      { date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, time: i % 3 ? '09:00' : '', timeUnknown: !(i % 3), gender: i % 2 ? 'male' : 'female', longitude: 121.5, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true },
      now,
    )
  })

  it('開頭寫出兩人名字與具體做法；有日支（夫妻宮）牽動就白話說明，沒有就誠實寫明看不出', () => {
    for (let i = 0; i < charts.length; i++)
      for (const year of [2020, 2026, 2031]) {
        const a = { id: 'a', name: '小安', chart: charts[i] }
        const b = { id: 'b', name: '阿哲', chart: charts[(i + 3) % charts.length] }
        const lines = yearRhythm(analyzePairYear(a, b, year))
        expect(lines[0]).toContain('小安')
        expect(lines[0]).toContain('阿哲')
        expect(lines[0]).toMatch(/吃頓飯|通一次電話|行事曆|講好/)
        const hasFocus = lines.some((l) => l.includes('夫妻宮'))
        if (hasFocus) for (const l of lines.filter((x) => x.includes('夫妻宮'))) expect(l).toContain('代表最親密的關係')
        else expect(lines.join('')).toContain('看不出特別牽動兩人感情')
        for (const l of lines) {
          expect(l).not.toMatch(/今年|明年/)
          expect(l).not.toMatch(ABSOLUTE)
          expect(l).not.toMatch(HEALING)
        }
      }
  })
})
