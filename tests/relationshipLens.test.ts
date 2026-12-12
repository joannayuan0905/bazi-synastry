import { describe, expect, it } from 'vitest'
import { computeChart, type Chart } from '../src/lib/bazi'
import { RESONANCE_TEXT } from '../src/lib/lensCopy'
import { SAMPLE_PEOPLE, normalizePerson, toBirthInput } from '../src/lib/people'
import {
  LENS_IDS,
  LENS_LABEL,
  LENS_QUESTIONS,
  canonicalLabel,
  defaultLens,
  elementRows,
  pairSignals,
  relationshipLens,
  resonanceConclusion,
  toResonanceRows,
  type ElementRowKind,
} from '../src/lib/relationshipLens'
import { blindResult } from '../src/lib/blind'
import { blindResonance, pairSeries, radarPoint, radarPolygon, resonanceAriaLabel } from '../src/lib/resonance'
import { WU_XING } from '../src/lib/rules'
import { analyzePair, type PersonRef } from '../src/lib/synastry'

const now = new Date('2026-06-01')
const mk = (date: string, time: string) =>
  computeChart({ date, time, timeUnknown: !time, gender: 'female', longitude: 121.56, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true }, now)
const ref = (id: string, name: string, chart: Chart): PersonRef => ({ id, name, chart })
const sample = (i: number) => ref(SAMPLE_PEOPLE[i].id, SAMPLE_PEOPLE[i].name, computeChart(toBirthInput(SAMPLE_PEOPLE[i]), now))

/** 測試命盤：3 組範例人物＋5 組自製（以引擎實排後挑出） */
const BASE = mk('1950-12-09', '05:30')
const FIXTURES: { name: string; a: PersonRef; b: PersonRef }[] = [
  { name: '範例 小安×阿哲', a: sample(0), b: sample(1) },
  { name: '範例 小安×美玲', a: sample(0), b: sample(2) },
  { name: '範例 阿哲×美玲', a: sample(1), b: sample(2) },
  { name: '平輩', a: ref('a', '小安', BASE), b: ref('b', '阿哲', mk('2004-01-11', '08:30')) },
  { name: '生', a: ref('a', '小安', BASE), b: ref('b', '阿哲', mk('1991-01-20', '11:30')) },
  { name: '剋', a: ref('a', '小安', BASE), b: ref('b', '阿哲', mk('1993-07-10', '18:30')) },
  { name: '夫妻宮六沖', a: ref('a', '小安', BASE), b: ref('b', '阿哲', mk('2003-07-10', '14:30')) },
  { name: '黃金互補', a: ref('a', '小安', BASE), b: ref('b', '阿哲', mk('1991-01-20', '11:30')) },
]

const TERM = /日主|十神|比肩|劫財|食神|傷官|偏財|正財|七殺|正官|偏印|正印|喜用|用神|喜神|忌神|合|沖|刑|害|身強|身弱|中和|五行|偏旺|偏弱|夫妻宮|月支|年支|[木火土金水]/

describe('pairSignals：自製命盤的前提成立', () => {
  it('平輩／生／剋／夫妻宮六沖／黃金互補', () => {
    const sig = (n: string) => pairSignals(analyzePair(FIXTURES.find((f) => f.name === n)!.a, FIXTURES.find((f) => f.name === n)!.b))
    expect(sig('平輩').dm.structure).toBe('peer')
    expect(sig('生').dm.structure).toMatch(/Generates/)
    expect(sig('剋').dm.structure).toMatch(/Controls/)
    expect(sig('夫妻宮六沖').relations.some((x) => x.palace === 'spouse' && x.rule === 'clash')).toBe(true)
    expect(sig('黃金互補').favor.golden.length).toBeGreaterThan(0)
  })
  it('S1 只有 3 種結構，且互看十神成對', () => {
    const pairs: Record<string, string> = { 比肩: '比肩', 劫財: '劫財', 食神: '偏印', 傷官: '正印', 偏財: '七殺', 正財: '正官', 偏印: '食神', 正印: '傷官', 七殺: '偏財', 正官: '正財' }
    for (const f of FIXTURES) {
      const s = pairSignals(analyzePair(f.a, f.b))
      expect(pairs[s.dm.ab]).toBe(s.dm.ba)
    }
  })
  it('依位置判斷給予方：與 PairResult 的 favorMatches／complements 一一對應', () => {
    for (const f of FIXTURES) {
      const r = analyzePair(f.a, f.b)
      const s = pairSignals(r)
      const nm = (side: 'a' | 'b') => (side === 'a' ? r.a.name : r.b.name)
      expect(s.complements.map((c) => `${c.element}${nm(c.giver)}${nm(c.receiver)}`).sort()).toEqual(r.complements.map((c) => `${c.element}${c.giver}${c.receiver}`).sort())
      expect([...s.favor.good, ...s.favor.ji].map((m) => `${m.element}${nm(m.giver)}${nm(m.receiver)}${m.role}`).sort()).toEqual(
        r.favorMatches.map((m) => `${m.element}${m.giver}${m.receiver}${m.role}`).sort(),
      )
    }
  })
  it('canonicalLabel：干支字序依表序，交換兩人後不變', () => {
    expect(canonicalLabel('戌卯合', 'sixCombo')).toBe('卯戌合')
    expect(canonicalLabel('卯戌合', 'sixCombo')).toBe('卯戌合')
    expect(canonicalLabel('壬丙沖', 'stemClash')).toBe('丙壬沖')
    expect(canonicalLabel('申寅沖（兼刑）', 'clash')).toBe('寅申沖（兼刑）')
    expect(canonicalLabel('申子辰三合水局', 'trine')).toBe('申子辰三合水局')
  })
})

describe('relationshipLens（AC-02）：4 視角 × 8 組命盤', () => {
  for (const f of FIXTURES) {
    it(f.name, () => {
      const r = analyzePair(f.a, f.b)
      const results = LENS_IDS.map((l) => relationshipLens(r, l))
      for (const res of results) {
        expect(res.blocks).toHaveLength(4)
        expect(res.blocks.map((b) => b.question)).toEqual(LENS_QUESTIONS[res.lens])
        for (const b of res.blocks) {
          expect(b.answer.trim().length, `${res.lens} ${b.question}`).toBeGreaterThan(4)
          expect(b.answer).not.toMatch(/undefined|null|NaN/)
          if (!b.fromDefault) expect(b.basis.length, `${res.lens} ${b.question}`).toBeGreaterThanOrEqual(1)
          for (const x of b.basis) {
            expect(x.term).toMatch(TERM)
            expect(x.plain.trim().length).toBeGreaterThan(2)
          }
        }
      }
      // 同一組人換視角，至少 3 個 block 的 question 不同
      for (let i = 0; i < results.length; i++)
        for (let j = i + 1; j < results.length; j++) {
          const diff = results[i].blocks.filter((b, k) => b.question !== results[j].blocks[k].question).length
          expect(diff).toBeGreaterThanOrEqual(3)
        }
    })
  }

  it('交換 A／B 後答案只有人名互換（角色綁在人身上：同一句話，或對稱平手時只差人名）', () => {
    for (const f of FIXTURES) {
      const r1 = analyzePair(f.a, f.b)
      const r2 = analyzePair(f.b, f.a)
      const [A, B] = [f.a.name, f.b.name]
      const swap = (t: string | null) => t && t.split(A).map((x) => x.split(B).join('\u0000')).join(B).split('\u0000').join(A)
      for (const l of LENS_IDS) {
        const x = relationshipLens(r1, l).blocks
        const y = relationshipLens(r2, l).blocks
        x.forEach((b, i) => {
          expect([b.answer, swap(b.answer)], `${f.name} ${l} ${b.question}`).toContain(y[i].answer)
          expect([b.tip, swap(b.tip)], `${f.name} ${l} ${b.question} tip`).toContain(y[i].tip)
          expect(y[i].key).toBe(b.key)
          expect(y[i].tone).toBe(b.tone)
        })
      }
    }
  })

  it('兩人同名：顯示改成「名（A）／名（B）」，依位置判斷', () => {
    const r = analyzePair(ref('x', '同名', BASE), ref('y', '同名', mk('1991-01-20', '11:30')))
    const s = pairSignals(r)
    expect(s.names).toEqual({ a: '同名（A）', b: '同名（B）' })
    const all = LENS_IDS.flatMap((l) => relationshipLens(r, l).blocks.map((b) => b.answer)).join('')
    expect(all).toMatch(/同名（[AB]）/)
  })

  it('時辰不明：notes 提醒精度較低', () => {
    const r = analyzePair(sample(0), sample(2))
    expect(relationshipLens(r, 'partner').notes.some((n) => n.startsWith(`${SAMPLE_PEOPLE[2].name.replace('範例・', '')}時辰不明`))).toBe(true)
  })

  it('同一組人同一視角：結果完全相同（快取且決定性）', () => {
    const r = analyzePair(FIXTURES[4].a, FIXTURES[4].b)
    expect(relationshipLens(r, 'business')).toBe(relationshipLens(r, 'business'))
    const r2 = analyzePair(FIXTURES[4].a, FIXTURES[4].b)
    expect(JSON.stringify(relationshipLens(r2, 'business'))).toBe(JSON.stringify(relationshipLens(r, 'business')))
  })
})

describe('defaultLens／LENS_LABEL（AC-03）', () => {
  const p = (tags: string[], isSelf = false) => ({ tags, isSelf })
  it('對方標籤決定視角', () => {
    expect(defaultLens(p([], true), p(['伴侶']))).toBe('partner')
    expect(defaultLens(p([], true), p(['同事']))).toBe('coworker')
    expect(defaultLens(p([], true), p(['合夥人']))).toBe('business')
    expect(defaultLens(p([], true), p(['做生意的朋友']))).toBe('business')
    expect(defaultLens(p([], true), p(['家人']))).toBe('kin')
    expect(defaultLens(p([], true), p(['朋友']))).toBe('kin')
    expect(defaultLens(p([], true), p([]))).toBe('partner')
  })
  it('本人的標籤不列入；本人在 B 也一樣', () => {
    expect(defaultLens(p(['同事'], true), p(['家人']))).toBe('kin')
    expect(defaultLens(p(['家人']), p(['伴侶'], true))).toBe('kin')
    expect(defaultLens(p(['同事'], true), p([]))).toBe('partner')
  })
  it('兩方都不是本人：看聯集，依伴侶 → 同事 → 合夥 → 家人朋友', () => {
    expect(defaultLens(p(['朋友']), p(['同事']))).toBe('coworker')
    expect(defaultLens(p(['家人']), p(['伴侶']))).toBe('partner')
    expect(defaultLens(p(['朋友']), p(['合夥']))).toBe('business')
  })
  it('範例・小安＋範例・阿哲 → 工作同事', () => {
    expect(defaultLens(SAMPLE_PEOPLE[0], SAMPLE_PEOPLE[1])).toBe('coworker')
  })
  it('LENS_LABEL 依序為伴侶／工作同事／生意合夥／家人朋友', () => {
    expect(LENS_IDS.map((l) => LENS_LABEL[l])).toEqual(['伴侶', '工作同事', '生意合夥', '家人朋友'])
  })
})

describe('elementRows（AC-04 (7)）：每種 kind 都有案例', () => {
  const pairs: [string, string, string, string][] = [
    ['1950-12-09', '05:30', '1993-07-10', '18:30'],
    ['1950-12-09', '05:30', '1991-01-20', '11:30'],
    ['1950-12-09', '05:30', '2005-09-19', '13:30'],
    ['1975-04-27', '13:30', '1974-04-11', '10:30'],
  ]
  const all = [
    ...pairs.map(([d1, t1, d2, t2]) => analyzePair(ref('a', '小安', mk(d1, t1)), ref('b', '阿哲', mk(d2, t2)))),
    analyzePair(sample(0), sample(1)),
    analyzePair(sample(1), sample(0)),
  ]
  it('涵蓋 9 種 kind', () => {
    const kinds = new Set(all.flatMap((r) => elementRows(r).map((x) => x.kind)))
    const want: ElementRowKind[] = ['golden', 'complement', 'favorOnly', 'ji', 'bothStrong', 'bothWeak', 'aMore', 'bMore', 'even']
    for (const k of want) expect(kinds, k).toContain(k)
  })
  it('恆 5 列、木火土金水順序、判定與門檻一致', () => {
    for (const r of all) {
      const rows = elementRows(r)
      expect(rows.map((x) => x.element)).toEqual(WU_XING)
      for (const x of rows) {
        expect(x.a).toBe(r.a.chart.shares[x.element])
        if (x.kind === 'golden' || x.kind === 'complement') {
          const giver = x.giver === 'a' ? r.a.name : r.b.name
          expect(r.complements.some((c) => c.element === x.element && c.giver === giver)).toBe(true)
        }
        if (x.kind === 'golden') expect(['用神', '喜神']).toContain(x.role)
        if (x.kind === 'ji') expect(x.role).toBe('忌神')
        if (x.kind === 'bothWeak') expect(r.sharedLack).toContain(x.element)
        if (x.kind === 'aMore') expect(x.a - x.b).toBeGreaterThanOrEqual(0.1 - 1e-9)
        if (x.kind === 'bMore') expect(x.b - x.a).toBeGreaterThanOrEqual(0.1 - 1e-9)
      }
    }
  })
  it('toResonanceRows：有方向的寫人名箭頭、黃金互補 strong、忌神 warn、兩人百分比都寫出', () => {
    for (const r of all) {
      const rows = elementRows(r)
      const bars = toResonanceRows(rows, r.a.name, r.b.name)
      expect(bars).toHaveLength(5)
      bars.forEach((b, i) => {
        const x = rows[i]
        expect(b.valueText).toBe(`${r.a.name} ${Math.round(x.a * 100)}%・${r.b.name} ${Math.round(x.b * 100)}%`)
        expect(b.bars).toHaveLength(2)
        expect(Math.max(...b.bars)).toBeLessThanOrEqual(1)
        if (x.giver) expect(b.status).toContain(x.giver === 'a' ? `${r.a.name}→${r.b.name}` : `${r.b.name}→${r.a.name}`)
        expect(b.status).not.toMatch(/[←→]$/)
        expect(b.emphasis).toBe(x.kind === 'golden' ? 'strong' : x.kind === 'ji' ? 'warn' : 'normal')
        if (x.kind === 'golden') expect(b.status).toContain('★黃金互補')
      })
      expect(Math.max(...bars.flatMap((b) => b.bars))).toBeCloseTo(1, 9)
    }
  })
  it('resonanceConclusion：黃金互補寫出誰的哪個五行補誰、用神或喜神；沒命中的段不顯示', () => {
    for (const r of all) {
      const rows = elementRows(r)
      const c = resonanceConclusion(rows, r.a.name, r.b.name)
      const golden = rows.filter((x) => x.kind === 'golden')
      const kinds = c.paragraphs.map((p) => p.kind)
      expect(kinds.length).toBeLessThanOrEqual(3)
      expect(kinds.includes('golden')).toBe(golden.length > 0)
      expect(kinds.includes('bothStrong')).toBe(rows.some((x) => x.kind === 'bothStrong'))
      expect(kinds.includes('bothWeak')).toBe(rows.some((x) => x.kind === 'bothWeak'))
      for (const g of golden) {
        const text = c.paragraphs.find((p) => p.kind === 'golden')!.text
        const [giver, receiver] = g.giver === 'a' ? [r.a.name, r.b.name] : [r.b.name, r.a.name]
        expect(text).toContain(`${giver}的${g.element}剛好是${receiver}最缺、也最需要的（${g.role}）`)
      }
      if (!c.paragraphs.length) expect(c.empty).toBe(RESONANCE_TEXT.none)
      else expect(c.empty).toBeNull()
    }
  })
})

describe('五行共鳴分佈圖：純函式', () => {
  const g = { cx: 80, cy: 85, radius: 58 }
  it('雷達：木在正上方、順時針；數值夾在 0–1', () => {
    expect(radarPoint(g, 0, 1)).toEqual([80, 27])
    const [x1] = radarPoint(g, 1, 1)
    expect(x1).toBeGreaterThan(80)
    expect(radarPoint(g, 0, 2)).toEqual([80, 27])
    expect(radarPoint(g, 3, 0)).toEqual([80, 85])
    expect(radarPolygon(g, { 木: 1, 火: 1, 土: 1, 金: 1, 水: 1 }).split(' ')).toHaveLength(5)
  })
  it('合盤 series：除以兩人最大占比，A 實線、B 虛線', () => {
    const r = analyzePair(sample(0), sample(1))
    const [a, b] = pairSeries(r.a.name, r.a.chart.shares, r.b.name, r.b.chart.shares)
    expect(a.dashed).toBe(false)
    expect(b.dashed).toBe(true)
    expect(Math.max(...WU_XING.flatMap((el) => [a.values[el], b.values[el]]))).toBeCloseTo(1, 9)
    const label = resonanceAriaLabel([a, b], toResonanceRows(elementRows(r), r.a.name, r.b.name))
    expect(label).toContain(r.a.name)
    for (const el of WU_XING) expect(label).toContain(`${el}：`)
  })
  it('盲測：雷達用四級能量、長條 1 條；輸出零干支、零生日、零精確比例', () => {
    const me = mk('1995-03-15', '')
    const owner = sample(0)
    const br = blindResult(me, owner.chart)
    const c = blindResonance(br, 'Joanna')
    expect(c.series.map((s) => s.label)).toEqual(['你', 'Joanna'])
    for (const s of c.series) for (const el of WU_XING) expect([0.25, 0.5, 0.75, 1]).toContain(s.values[el])
    for (const row of c.rows) {
      expect(row.bars).toHaveLength(1)
      expect(row.valueText).toMatch(/^\d{1,3}$/)
      expect(['互補', '共振', '同缺', '平衡']).toContain(row.status)
    }
    const text = JSON.stringify(c) + resonanceAriaLabel(c.series, c.rows)
    expect(text).not.toMatch(/[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]/)
    expect(text).not.toMatch(/1995|0315|%/)
    expect(text).not.toContain(owner.chart.input.date)
  })
})

describe('HP-2：五行均衡命盤的空狀態（§7 HP-2 指定測試生日）', () => {
  const pairOf = (date: string, time: string, gender: 'female' | 'male') => {
    const p = normalizePerson({ id: 'x', name: 'x', date, time, gender })
    const c = computeChart(toBirthInput(p), now)
    return analyzePair(ref('a', '小安', c), ref('b', '阿哲', c))
  }
  it.each(['female', 'male'] as const)('1976-02-18 14:30（預設台北）兩筆合盤：5 列皆「差不多」、解讀區只剩一句空狀態（%s）', (gender) => {
    const rows = elementRows(pairOf('1976-02-18', '14:30', gender))
    expect(rows.map((x) => x.kind)).toEqual(['even', 'even', 'even', 'even', 'even'])
    const c = resonanceConclusion(rows, '小安', '阿哲')
    expect(c.paragraphs).toEqual([])
    expect(c.empty).toBe(RESONANCE_TEXT.none)
  })
  it('同生日但五行偏缺：顯示「共同盲區」是預期行為，不走空狀態（範例・阿哲 1990-11-03 23:20 自己×自己）', () => {
    const p = SAMPLE_PEOPLE[1]
    const c = computeChart(toBirthInput(p), now)
    const rows = elementRows(analyzePair(ref('a', '小安', c), ref('b', '阿哲', c)))
    expect(rows.some((x) => x.kind === 'bothWeak')).toBe(true)
    const con = resonanceConclusion(rows, '小安', '阿哲')
    expect(con.paragraphs.map((x) => x.label)).toContain('共同盲區')
    expect(con.empty).toBeNull()
  })
})
