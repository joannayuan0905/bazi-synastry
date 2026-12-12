import { describe, expect, it } from 'vitest'
import { computeChart } from '../src/lib/bazi'
import {
  DAY_MASTER_EXPLANATIONS,
  ELEMENT_FLAVOR,
  FAVOR_ROLE_TEXT,
  FOCUS_TEXT,
  PUNISH_FLAVOR,
  RULE_EXPLANATIONS,
  TEN_GODS,
  TEN_GOD_YEAR_THEME,
  TRANSIT_RELATION_TEXT,
  explainItem,
  monthAdvice,
  yearRhythm,
  type Explanation,
} from '../src/lib/explanations'
import { analyzePairYear } from '../src/lib/liunian'
import { RELATION_TYPES, type PunishKind } from '../src/lib/relations'
import { WU_XING } from '../src/lib/rules'
import { FAVOR_ROLES } from '../src/lib/strength'
import { RULE_KEYS, analyzePair, type ScoreItem } from '../src/lib/synastry'
import { randomCharts } from './calibration'

const FIELDS: (keyof Explanation)[] = ['meaning', 'highlight', 'friction', 'advice']
const filled = (e: Explanation | undefined, name: string) => {
  expect(e, name).toBeDefined()
  for (const f of FIELDS) expect(e![f]?.trim().length, `${name}.${f}`).toBeGreaterThan(8)
}

describe('白話文案涵蓋率', () => {
  it('日主互看：十種十神都有四段文案', () => {
    for (const tg of TEN_GODS) filled(DAY_MASTER_EXPLANATIONS[tg], tg)
  })

  it.each(RULE_KEYS.filter((k) => k !== 'dayMaster'))('規則類型 %s 有四段文案', (k) => {
    filled(RULE_EXPLANATIONS[k as Exclude<typeof k, 'dayMaster'>], k)
  })

  it('所有干支關係類型都屬於 RULE_KEYS，且流年流月文案齊全', () => {
    for (const t of RELATION_TYPES) {
      expect(RULE_KEYS).toContain(t)
      expect(TRANSIT_RELATION_TEXT[t]?.length).toBeGreaterThan(8)
    }
  })

  it('相刑四種、五行五種、喜忌五種、十神流年主題、焦點文案皆非空', () => {
    for (const k of ['無恩之刑', '恃勢之刑', '無禮之刑', '自刑'] as PunishKind[]) expect(PUNISH_FLAVOR[k].length).toBeGreaterThan(8)
    for (const el of WU_XING) expect(ELEMENT_FLAVOR[el].length).toBeGreaterThan(3)
    for (const r of FAVOR_ROLES) expect(FAVOR_ROLE_TEXT[r].length).toBeGreaterThan(3)
    for (const tg of TEN_GODS) expect(TEN_GOD_YEAR_THEME[tg].length).toBeGreaterThan(8)
    for (const f of Object.values(FOCUS_TEXT)) expect(f.length).toBeGreaterThan(8)
  })

  it('實際合盤：60 人隨機兩兩配對（1,770 組）中出現過的每一條明細（含封頂）都能取得非空文案', () => {
    const charts = randomCharts(60, 99)
    const seen = new Set<string>()
    for (let i = 0; i < charts.length; i++)
      for (let j = i + 1; j < charts.length; j++) {
        const r = analyzePair({ id: 'a', name: 'A', chart: charts[i] }, { id: 'b', name: 'B', chart: charts[j] })
        for (const it of r.items) {
          const key = `${it.rule}:${it.detail ?? ''}:${it.spouse}`
          if (seen.has(key)) continue
          seen.add(key)
          const e = explainItem(it)
          filled(e, key)
          if (it.spouse) expect(e.extra.join()).toContain('日柱')
          if (it.rule === 'punish') expect(e.extra.join()).toContain('刑')
        }
      }
    // 隨機樣本中應涵蓋所有規則類型
    const rules = new Set([...seen].map((k) => k.split(':')[0]))
    for (const k of RULE_KEYS) expect(rules, k).toContain(k)
    expect(rules).toContain('null') // 封頂調整
  })

  it('封頂調整與未知十神也不會回傳空白', () => {
    const cap: ScoreItem = { category: '地支六沖', kind: 'cap', rule: null, points: 2, label: 'x', where: '', spouse: false, text: '' }
    filled(explainItem(cap), 'cap')
  })

  it('流年節奏提醒與流月建議皆非空', () => {
    const c = computeChart({ date: '1992-05-12', time: '08:30', timeUnknown: false, gender: 'female', longitude: 120, tzOffset: 8, useTrueSolar: false, ziMode: 'late23' })
    const d = computeChart({ date: '1990-11-03', time: '23:20', timeUnknown: false, gender: 'male', longitude: 120, tzOffset: 8, useTrueSolar: false, ziMode: 'late23' })
    for (const year of [2026, 2027, 2028]) {
      const y = analyzePairYear({ id: 'a', name: '甲', chart: c }, { id: 'b', name: '乙', chart: d }, year)
      expect(yearRhythm(y).length).toBeGreaterThanOrEqual(2)
      for (const m of y.months) expect(monthAdvice(m).length).toBeGreaterThan(10)
    }
  })
})
