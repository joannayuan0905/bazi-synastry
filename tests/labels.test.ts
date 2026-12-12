import { describe, expect, it } from 'vitest'
import { computeChart, PILLAR_LABEL, type Chart, type Pillar, type PillarKey } from '../src/lib/bazi'
import { personTransit } from '../src/lib/liunian'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { stemRelations } from '../src/lib/relations'
import { analyzePair, type PersonRef } from '../src/lib/synastry'

const now = new Date('2026-06-01')
const ref = (id: string, name: string, chart: Chart): PersonRef => ({ id, name, chart })
const sample = (i: number) => {
  const p = SAMPLE_PEOPLE[i]
  return ref(p.id, p.name, computeChart(toBirthInput(p), now))
}
const short = (k: PillarKey) => PILLAR_LABEL[k].replace('柱', '')

/** 解析「A時干 × B時干」→ 兩方的柱位與干支部位 */
function parseWhere(where: string, a: string, b: string) {
  const m = where.match(new RegExp(`^${a}(年|月|日|時)(干|支) × ${b}(年|月|日|時)(干|支)$`))
  if (!m) throw new Error(`無法解析位置：${where}`)
  const key = (s: string) => (['year', 'month', 'day', 'time'] as const).find((k) => short(k) === s)!
  return { ka: key(m[1]), part: m[2] as '干' | '支', kb: key(m[3]) }
}

const charOf = (c: Chart, k: PillarKey, part: '干' | '支') => {
  const p = c.pillars.find((x) => x.key === k) as Pillar
  return part === '干' ? p.gan : p.zhi
}

describe('合盤明細：柱位標籤必須對應雙方實際的柱位', () => {
  const a = sample(0) // 範例・小安：壬申 乙巳 戊子 丙辰
  const b = sample(1) // 範例・阿哲：庚午 丙戌 癸酉 壬子

  it('範例四柱如預期（避免測試建立在錯誤前提上）', () => {
    expect(a.chart.pillars.map((p) => p.gan + p.zhi)).toEqual(['壬申', '乙巳', '戊子', '丙辰'])
    expect(b.chart.pillars.map((p) => p.gan + p.zhi)).toEqual(['庚午', '丙戌', '癸酉', '壬子'])
  })

  it('小安時干丙 × 阿哲時干壬 → 標為「時干 × 時干」，字序為丙壬', () => {
    const r = analyzePair(a, b)
    const it = r.items.find((x) => x.rule === 'stemClash' && x.where === `${a.name}時干 × ${b.name}時干`)
    expect(it).toBeDefined()
    expect(it!.label).toBe('丙壬沖')
    expect(r.items.some((x) => x.where === `${a.name}時干 × ${b.name}月干` && x.rule === 'stemClash')).toBe(false)
  })

  it('小安年干壬 × 阿哲月干丙 → 「年干 × 月干」，字序為壬丙（a 方在前）', () => {
    const r = analyzePair(a, b)
    const it = r.items.find((x) => x.rule === 'stemClash' && x.where === `${a.name}年干 × ${b.name}月干`)
    expect(it?.label).toBe('壬丙沖')
  })

  it('每一條干支明細：位置欄指到的字，正好是 label 的前兩個字（雙向皆成立）', () => {
    for (const [x, y] of [
      [a, b],
      [b, a],
      [a, sample(2)],
      [sample(2), b],
    ]) {
      const r = analyzePair(x, y)
      const rel = r.items.filter((i) => i.where.includes(' × '))
      expect(rel.length).toBeGreaterThan(0)
      for (const it of rel) {
        const { ka, part, kb } = parseWhere(it.where, x.name, y.name)
        expect(it.label.slice(0, 2), `${it.text}`).toBe(charOf(x.chart, ka, part) + charOf(y.chart, kb, part))
      }
    }
  })

  it('stemRelations 的字序跟隨參數順序', () => {
    expect(stemRelations('壬', '丙')[0].label).toBe('壬丙沖')
    expect(stemRelations('丙', '壬')[0].label).toBe('丙壬沖')
    expect(stemRelations('己', '甲')[0].label).toBe('己甲合化土')
  })

  it('流年：位置欄的柱位與字和命局一致', () => {
    const t = personTransit(a, { gan: '壬', zhi: '午', ganZhi: '壬午' }, '流年')
    for (const h of t.hits) {
      const p = a.chart.pillars.find((x) => x.key === h.target)!
      const ch = h.part === '干' ? p.gan : p.zhi
      expect(h.where).toBe(`流年${h.part === '干' ? '壬' : '午'} × ${short(h.target)}${h.part}${ch}`)
    }
    expect(t.hits.some((h) => h.target === 'time' && h.relation.label === '壬丙沖')).toBe(true)
  })
})
