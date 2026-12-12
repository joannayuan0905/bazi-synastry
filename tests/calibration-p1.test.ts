import { describe, expect, it } from 'vitest'
import { ENGINE_VERSION, computeChart, type BirthInput, type Chart } from '../src/lib/bazi'
import { liuNianGanZhi, personTransit } from '../src/lib/liunian'
import { branchRelations, mergeRelations, stemRelations, STEM_COMBOS } from '../src/lib/relations'
import { SYNASTRY_WEIGHTS as W } from '../src/lib/rules'
import { analyzePair, type PersonRef } from '../src/lib/synastry'
import { randomCharts } from './calibration'

const taipei: BirthInput = {
  date: '2000-01-01', time: '12:00', timeUnknown: false, gender: 'male',
  longitude: 121.56, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true,
}
const chart = (over: Partial<BirthInput>, now = new Date('2026-06-01')) => computeChart({ ...taipei, ...over }, now)
const gz = (c: Chart) => c.pillars.map((p) => p.gan + p.zhi)

describe('AC-01／X-01：交節用 UTC+8 鐘錶瞬間，真太陽時只影響日柱、時柱', () => {
  it('2024-02-04 16:30 台北開真太陽時 → 甲辰年、丙寅月（真太陽時約 16:22，仍判在立春 16:27 之後）', () => {
    const c = chart({ date: '2024-02-04', time: '16:30', useTrueSolar: true })
    expect(c.trueSolar!.solar.minute).toBeLessThan(27)
    expect(gz(c).slice(0, 2)).toEqual(['甲辰', '丙寅'])
  })
  it('非 UTC+8 地點先換成 UTC+8：東京 17:30 = 北京 16:30 → 甲辰；東京 17:20 = 16:20 → 癸卯', () => {
    const tokyo = { longitude: 139.69, tzOffset: 9, taiwan: false, date: '2024-02-04' }
    expect(gz(chart({ ...tokyo, time: '17:30' })).slice(0, 2)).toEqual(['甲辰', '丙寅'])
    expect(gz(chart({ ...tokyo, time: '17:20' })).slice(0, 2)).toEqual(['癸卯', '乙丑'])
    expect(gz(chart({ ...tokyo, time: '17:30', useTrueSolar: true })).slice(0, 2)).toEqual(['甲辰', '丙寅'])
  })
  it('真太陽時仍會改變時柱（香港 13:20 → 午時）', () => {
    const hk = { longitude: 114.17, taiwan: false, date: '1990-02-11', time: '13:20' }
    expect(chart(hk).pillars[3].zhi).toBe('未')
    expect(chart({ ...hk, useTrueSolar: true }).pillars[3].zhi).toBe('午')
  })
})

describe('AC-02／X-02：台灣日治 UTC+9 與夏令時間自動修正', () => {
  it('1975-07-01 12:30 台北 → 夏令修正 −1 小時，時柱以 11:30 計', () => {
    const c = chart({ date: '1975-07-01', time: '12:30' })
    expect(c.tzCorrection?.note).toBe('已依台灣夏令時間修正 −1 小時')
    expect([c.used.hour, c.used.minute]).toEqual([11, 30])
    expect(c.pillars[3].gan + c.pillars[3].zhi).toBe(chart({ date: '1975-07-01', time: '11:30', taiwan: false }).pillars[3].gan + '午')
  })
  it('1940-05-01 12:00 台北 → 日治 UTC+9 修正，以 11:00 計', () => {
    const c = chart({ date: '1940-05-01', time: '12:00' })
    expect(c.tzCorrection?.kind).toBe('jst')
    expect(c.tzCorrection?.note).toContain('UTC+9')
    expect([c.used.hour, c.used.minute]).toEqual([11, 0])
  })
  it('1990 年出生、或出生地不在台灣：不修正', () => {
    expect(chart({ date: '1990-07-01', time: '12:30' }).tzCorrection).toBeUndefined()
    expect(chart({ date: '1975-07-01', time: '12:30', taiwan: false }).tzCorrection).toBeUndefined()
  })
  it('夏令修正也影響交節：1975-08-08 立秋（11:44:53）當天 12:30 夏令鐘錶 = 11:30 標準時，仍在立秋前', () => {
    expect(chart({ date: '1975-08-08', time: '12:30' }).pillars[1].zhi).toBe('未')
    expect(chart({ date: '1975-08-08', time: '12:30', taiwan: false }).pillars[1].zhi).toBe('申')
  })
})

describe('AC-03／X-03：天干五合只寫「〇〇合」', () => {
  it('五組五合都不寫合化', () => {
    for (const [a, b] of STEM_COMBOS) {
      expect(stemRelations(a, b)[0].label).toBe(`${a}${b}合`)
      expect(stemRelations(b, a)[0].label).toBe(`${b}${a}合`)
    }
  })
  it('隨機合盤的所有明細與摘要都沒有「合化」', () => {
    const cs = randomCharts(30, 7)
    for (let i = 0; i < cs.length - 1; i++) {
      const r = analyzePair({ id: 'a', name: 'A', chart: cs[i] }, { id: 'b', name: 'B', chart: cs[i + 1] })
      expect(r.items.map((x) => x.text).join()).not.toContain('合化')
    }
  })
})

/** 找出日支為 zhi 的日期（12:00） */
function dayWithZhi(zhi: string, from = Date.UTC(2000, 0, 1)): string {
  for (let i = 0; i < 60; i++) {
    const date = new Date(from + i * 86400000).toISOString().slice(0, 10)
    if (chart({ date }).pillars[2].zhi === zhi) return date
  }
  throw new Error(zhi)
}
const ref = (id: string, c: Chart): PersonRef => ({ id, name: id, chart: c })

describe('AC-04／X-04：刑沖合害去重', () => {
  it('mergeRelations：寅申沖兼刑只取沖；巳申合兼刑取淨值；寅巳害兼刑取一項', () => {
    const pts = (r: { type: string }) => ({ clash: -6, punish: -4, sixCombo: 6, harm: -4 })[r.type] ?? 0
    expect(mergeRelations(branchRelations('寅', '申'), pts)).toMatchObject({ points: -6, relation: { type: 'clash', label: '寅申沖（兼刑）' } })
    expect(mergeRelations(branchRelations('丑', '未'), pts)).toMatchObject({ points: -6, relation: { label: '丑未沖（兼刑）' } })
    expect(mergeRelations(branchRelations('巳', '申'), pts)).toMatchObject({ points: 2, relation: { type: 'sixCombo', label: '巳申合（兼刑）' } })
    expect(mergeRelations(branchRelations('寅', '巳'), pts)).toMatchObject({ points: -4, relation: { type: 'harm', label: '寅巳害（兼刑）' } })
    expect(mergeRelations(branchRelations('子', '午'), pts)?.relation.label).toBe('子午沖')
  })

  it('日支寅 × 日支申：明細只 1 行，文字「寅申沖（兼刑）」，扣分 = 單一日支六沖', () => {
    const a = ref('A', chart({ date: dayWithZhi('寅') }))
    const b = ref('B', chart({ date: dayWithZhi('申') }))
    const r = analyzePair(a, b)
    const rows = r.items.filter((i) => i.where === 'A日支 × B日支')
    expect(rows).toHaveLength(1)
    expect(rows[0].label).toBe('寅申沖（兼刑）')
    expect(rows[0].points).toBe(W.branchClashSpouse)
  })

  it('日支巳 × 日支申：有加有減取淨值算一項', () => {
    const r = analyzePair(ref('A', chart({ date: dayWithZhi('巳') })), ref('B', chart({ date: dayWithZhi('申') })))
    const rows = r.items.filter((i) => i.where === 'A日支 × B日支')
    expect(rows).toHaveLength(1)
    expect(rows[0].label).toBe('巳申合（兼刑）')
    expect(rows[0].points).toBe(W.branchSixComboSpouse + W.branchPunishSpouse)
  })

  it('隨機合盤：每一對地支（同一個位置）最多一行', () => {
    const cs = randomCharts(40, 11)
    for (let i = 0; i < cs.length - 1; i++) {
      const r = analyzePair(ref('A', cs[i]), ref('B', cs[i + 1]))
      const where = r.items.filter((x) => x.where.includes('支 ×')).map((x) => x.where)
      expect(new Set(where).size).toBe(where.length)
    }
  })

  it('流年也去重：流年寅 × 日支申只算沖', () => {
    const p = ref('A', chart({ date: dayWithZhi('申') }))
    const hits = personTransit(p, { gan: '甲', zhi: '寅', ganZhi: '甲寅' }, '流年').hits.filter((h) => h.target === 'day' && h.part === '支')
    expect(hits).toHaveLength(1)
    expect(hits[0].relation.label).toBe('寅申沖（兼刑）')
    expect(hits[0].points).toBe(-3)
  })
})

describe('AC-05／X-05：大運以精確交運日切換，流年以立春切換', () => {
  const at = (ymd: string, hm = '12:00') => new Date(`${ymd}T${hm}:00+08:00`)
  const shift = (ymd: string, days: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
  const birth = { date: '1990-05-12', time: '08:30', useTrueSolar: true }

  it('交運日是起運時刻每十年同月同日', () => {
    const c = chart(birth)
    const starts = c.yun.daYun.map((d) => d.start)
    expect(starts[0].slice(0, 10)).toBe(c.yun.startSolar)
    for (let i = 1; i < starts.length; i++) {
      expect(Number(starts[i].slice(0, 4)) - Number(starts[i - 1].slice(0, 4))).toBe(10)
      expect(starts[i].slice(4)).toBe(starts[0].slice(4))
    }
  })

  it('換運年 Y：交運日前一天顯示前一步，後一天顯示新的一步', () => {
    const daYun = chart(birth).yun.daYun
    for (const k of [1, 2, 3]) {
      const day = daYun[k].start.slice(0, 10)
      expect(chart(birth, at(shift(day, -1))).yun.current?.index, `${day} 前一天`).toBe(daYun[k - 1].index)
      expect(chart(birth, at(shift(day, 1))).yun.current?.index, `${day} 後一天`).toBe(daYun[k].index)
    }
  })

  it('與國曆年份無關：交運年 1 月 20 日仍是前一步（舊算法會錯成新的一步）', () => {
    const daYun = chart(birth).yun.daYun
    const y = daYun[2].start.slice(0, 4)
    expect(chart(birth, at(`${y}-01-20`)).yun.current?.index).toBe(daYun[1].index)
  })

  it('起運前沒有目前大運', () => {
    const c = chart(birth, at('1991-01-01'))
    expect(c.yun.current).toBeUndefined()
  })

  it('目前流年：Y-01-20 是前一年，Y-02-10 是新的一年', () => {
    expect(chart(birth, at('2026-01-20')).yun.currentYear).toBe(2025)
    expect(chart(birth, at('2026-02-10')).yun.currentYear).toBe(2026)
    expect(liuNianGanZhi(chart(birth, at('2026-02-10')).yun.currentYear).ganZhi).toBe('丙午')
  })

  it('立春當天依時刻切換（2026 立春約 02-04 04:02）', () => {
    expect(chart(birth, at('2026-02-04', '03:30')).yun.currentYear).toBe(2025)
    expect(chart(birth, at('2026-02-04', '04:30')).yun.currentYear).toBe(2026)
  })
})

describe('AC-06／X-06：晚子時兩派日柱並列', () => {
  it('23:30 出生：並列 23:00 換日（隔天）與 00:00 換日（當天），標出目前採用哪派', () => {
    const late = chart({ time: '23:30', taiwan: false, longitude: 120 })
    expect(late.ziDual).toEqual({ late23: '己未', midnight00: '戊午', active: 'late23' })
    expect(gz(late)[2]).toBe('己未')
    const mid = chart({ time: '23:30', taiwan: false, longitude: 120, ziMode: 'midnight00' })
    expect(mid.ziDual?.active).toBe('midnight00')
    expect(gz(mid)[2]).toBe('戊午')
  })
  it('22:59 與 00:00 出生不並列', () => {
    expect(chart({ time: '22:59' }).ziDual).toBeUndefined()
    expect(chart({ time: '00:00' }).ziDual).toBeUndefined()
  })
  it('真太陽時把 22:50 推進 23 點（11 月均時差 +16 分）：同樣並列，並提示跨過子時交界', () => {
    const c = chart({ date: '2000-11-03', time: '22:50', useTrueSolar: true })
    expect(c.used.hour).toBe(23)
    expect(c.ziDual).toBeDefined()
    expect(c.warnings.some((w) => w.includes('跨過子時交界') && w.includes('兩派日柱'))).toBe(true)
  })
  it('真太陽時把 23:05 拉回 22 點（2 月均時差 −14 分）：不並列，提示已不在晚子時', () => {
    const c = chart({ date: '2000-02-11', time: '23:05', useTrueSolar: true })
    expect(c.used.hour).toBe(22)
    expect(c.ziDual).toBeUndefined()
    expect(c.warnings.some((w) => w.includes('已不在晚子時'))).toBe(true)
  })
})

describe('引擎版本', () => {
  it('命盤帶 ENGINE_VERSION', () => {
    expect(chart({}).engineVersion).toBe(ENGINE_VERSION)
    expect(ENGINE_VERSION).toBeGreaterThan(1)
  })
})
