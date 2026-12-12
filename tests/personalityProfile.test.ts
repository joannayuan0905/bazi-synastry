import { describe, expect, it } from 'vitest'
import { computeChart, tenGodGroupCounts, type Chart } from '../src/lib/bazi'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { PERSONALITY_NOTES } from '../src/lib/personalityCopy'
import { SECTION_TITLES, dominantTenGod, monthPattern, natalRelations, personalityProfile, tenGodWeights } from '../src/lib/personalityProfile'
import { PERSONALITY_RULES } from '../src/lib/rules'
import { analyzeStrength } from '../src/lib/strength'

const now = new Date('2026-06-01')
const mk = (date: string, time: string) =>
  computeChart({ date, time, timeUnknown: !time, gender: 'female', longitude: 121.56, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true }, now)
const gz = (c: Chart) => c.pillars.map((p) => p.gan + p.zhi).join(' ')

/** §2.3 示意命盤：癸酉・甲子・丙戌・己亥 */
const EXAMPLE = mk('1993-12-31', '22:00')

function randomCharts(n: number, seed = 11): Chart[] {
  let x = seed
  const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647
  return Array.from({ length: n }, () => {
    const y = 1940 + Math.floor(rnd() * 80)
    const m = 1 + Math.floor(rnd() * 12)
    const d = 1 + Math.floor(rnd() * 28)
    const unknown = rnd() < 0.2
    const h = Math.floor(rnd() * 24)
    return mk(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, unknown ? '' : `${String(h).padStart(2, '0')}:15`)
  })
}

describe('§2.3 示意命盤（AC-09 (5)）', () => {
  it('引擎實排為癸酉・甲子・丙戌・己亥', () => {
    expect(gz(EXAMPLE)).toBe('癸酉 甲子 丙戌 己亥')
  })
  it('月令正官格（子中癸水透年干）、日主丙火・身弱、主導十神正官', () => {
    const p = personalityProfile(EXAMPLE)
    expect(p.pattern).toMatchObject({ name: '正官格', tenGod: '正官', source: '透干', stem: '癸', revealedAt: 'year', label: '月令正官格（癸水透年干）' })
    expect(p.dayMasterLabel).toBe('日主丙火・身弱')
    expect(p.dominant?.tenGod).toBe('正官')
    expect(p.dominant?.group).toBe('官殺')
  })
  it('雷點含酉戌害（年支×夫妻宮）', () => {
    const pit = personalityProfile(EXAMPLE).sections[2]
    expect(pit.points.some((x) => x.startsWith('酉戌害（年支×夫妻宮）'))).toBe(true)
    expect(pit.basis.some((b) => b.term.includes('酉戌害'))).toBe(true)
  })
})

describe('monthPattern（AC-09 (5)）', () => {
  it('本氣透干：未月己土透月干 → 正官格', () => {
    const c = mk('1993-07-10', '18:30')
    expect(gz(c)).toBe('癸酉 己未 壬辰 己酉')
    expect(monthPattern(c)).toMatchObject({ name: '正官格', source: '透干', stem: '己', revealedAt: 'month' })
  })
  it('中氣透干：亥月中氣甲木透年干（本氣壬未透）', () => {
    const c = mk('2004-11-11', '08:30')
    expect(gz(c)).toBe('甲申 乙亥 甲午 戊辰')
    const p = monthPattern(c)
    expect(p).toMatchObject({ source: '透干', stem: '甲', revealedAt: 'year' })
    expect(c.pillars[1].hiddenGan.indexOf(p.stem)).toBe(1)
  })
  it('餘氣透干：未月餘氣乙木透年干', () => {
    const c = mk('1995-07-20', '15:30')
    expect(gz(c)).toBe('乙亥 癸未 壬子 戊申')
    const p = monthPattern(c)
    expect(p).toMatchObject({ name: '傷官格', source: '透干', stem: '乙', revealedAt: 'year' })
    expect(c.pillars[1].hiddenGan.indexOf(p.stem)).toBe(2)
  })
  it('都沒透：取本氣，顯示「月令{十神}當令」', () => {
    const c = mk('1950-12-09', '05:30')
    expect(gz(c)).toBe('庚寅 戊子 戊寅 乙卯')
    expect(monthPattern(c)).toMatchObject({ name: '正財格', source: '本氣', stem: '癸', label: '月令正財當令' })
    expect(monthPattern(c).revealedAt).toBeUndefined()
  })
  it('建祿格：月支本氣為比肩', () => {
    const c = mk('2005-10-04', '12:30')
    expect(gz(c)).toBe('乙酉 乙酉 辛酉 甲午')
    expect(monthPattern(c)).toMatchObject({ name: '建祿格', tenGod: '比肩', source: '祿刃' })
    expect(monthPattern(c).label.startsWith('月令建祿格')).toBe(true)
  })
  it('月刃格：月支本氣為劫財', () => {
    const c = mk('1994-05-21', '10:30')
    expect(gz(c)).toBe('甲戌 己巳 丁未 乙巳')
    expect(monthPattern(c)).toMatchObject({ name: '月刃格', tenGod: '劫財', source: '祿刃' })
  })
  it('時辰不明不看時干：有時辰時戊土透時干，時辰不明時改判其他', () => {
    const withTime = mk('1975-04-27', '13:30')
    expect(monthPattern(withTime)).toMatchObject({ name: '正官格', revealedAt: 'time' })
    const noTime = mk('1975-04-27', '')
    const p = monthPattern(noTime)
    expect(p.revealedAt).not.toBe('time')
    expect(personalityProfile(noTime).notes).toContain(PERSONALITY_NOTES.noTime)
  })
  it('隨機 300 張命盤：label 一律含「月令{十神}格」或「{十神}當令」，時辰不明從不透時干', () => {
    for (const c of randomCharts(300)) {
      const p = monthPattern(c)
      expect(p.label).toMatch(/^月令(比肩|劫財|食神|傷官|偏財|正財|七殺|正官|偏印|正印|建祿|月刃)(格|當令)/)
      if (!c.hasTime) expect(p.revealedAt).not.toBe('time')
    }
  })
})

describe('tenGodWeights（AC-09 (5)）', () => {
  it('各類權重加總與 tenGodGroupCounts 一致；佔比總和為 1', () => {
    for (const c of [...randomCharts(200, 3), EXAMPLE]) {
      const counts = tenGodGroupCounts(c)
      const { byTenGod, byGroup } = tenGodWeights(c)
      const total = byTenGod.reduce((s, x) => s + x.weight, 0)
      for (const g of Object.keys(counts)) {
        const w = byTenGod.filter((x) => x.group === g).reduce((s, x) => s + x.weight, 0)
        expect(w).toBeCloseTo(counts[g], 9)
        expect(byGroup[g as keyof typeof byGroup]).toBeCloseTo(counts[g] / total, 9)
      }
      expect(byTenGod).toHaveLength(10)
      expect(byTenGod.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1, 9)
    }
  })
})

describe('主導／過旺門檻邊界（AC-09 (5)）', () => {
  const share = tenGodWeights(EXAMPLE).byGroup.官殺
  it('類別佔比剛好等於 dominantShare → 主導；高一點點 → 十神分佈平均', () => {
    expect(dominantTenGod(EXAMPLE, undefined, { ...PERSONALITY_RULES, dominantShare: share })?.group).toBe('官殺')
    expect(dominantTenGod(EXAMPLE, undefined, { ...PERSONALITY_RULES, dominantShare: share + 0.001 })).toBeNull()
    const flat = personalityProfile(EXAMPLE, undefined, { ...PERSONALITY_RULES, dominantShare: share + 0.001 })
    expect(flat.dominant).toBeNull()
    expect(flat.sections[0].points[2]).toBe(PERSONALITY_NOTES.balanced)
  })
  it('類別佔比剛好等於 overloadShare → 進雷點；高一點點 → 不進', () => {
    const on = personalityProfile(EXAMPLE, undefined, { ...PERSONALITY_RULES, overloadShare: share })
    expect(on.sections[2].points[0]).toMatch(/^官殺過旺/)
    const off = personalityProfile(EXAMPLE, undefined, { ...PERSONALITY_RULES, overloadShare: share + 0.001 })
    expect(off.sections[2].points.some((x) => x.includes('官殺過旺'))).toBe(false)
  })
  it('預設門檻：主導與過旺判定與佔比一致（隨機 300 張）', () => {
    for (const c of randomCharts(300, 5)) {
      const { byGroup } = tenGodWeights(c)
      const max = Math.max(...Object.values(byGroup))
      const p = personalityProfile(c)
      expect(p.dominant === null).toBe(max < PERSONALITY_RULES.dominantShare - 1e-9)
      const overloaded = Object.entries(byGroup).filter(([, v]) => v >= PERSONALITY_RULES.overloadShare - 1e-9)
      for (const [g] of overloaded) {
        expect(p.sections[2].basis.some((b) => b.term.startsWith(`${g}類佔比`))).toBe(true)
        expect(p.sections[2].points.some((x) => /過旺（約 \d+%）/.test(x))).toBe(true)
      }
    }
  })
})

describe('natalRelations（AC-09 (5)）', () => {
  it('只回沖／刑／害，不含合', () => {
    for (const c of randomCharts(300, 9)) {
      for (const n of natalRelations(c)) {
        expect(['stemClash', 'clash', 'harm', 'punish']).toContain(n.relation.type)
        expect(n.relation.tone).toBe('tension')
        expect(n.relation.label).not.toMatch(/合/)
      }
    }
  })
  it('時辰不明只比對 3 組柱位，不碰時柱', () => {
    for (const c of randomCharts(200, 13).filter((x) => !x.hasTime)) for (const n of natalRelations(c)) expect(n.pillars).not.toContain('time')
  })
  it('示意命盤：年支酉 × 日支戌 六害', () => {
    expect(natalRelations(EXAMPLE).some((n) => n.relation.label === '酉戌害' && n.pillars.join() === 'year,day')).toBe(true)
  })
})

describe('personalityProfile 結構（AC-09 (2)(3)）', () => {
  it('恆 3 個子區塊、標題固定、各 1–3 句、各有命理依據；命名列格式正確', () => {
    const charts = [...randomCharts(200, 17), ...SAMPLE_PEOPLE.map((p) => computeChart(toBirthInput(p), now)), EXAMPLE]
    for (const c of charts) {
      const p = personalityProfile(c)
      expect(p.sections.map((s) => s.title)).toEqual([...SECTION_TITLES])
      expect(p.sections.map((s) => s.key)).toEqual(['nature', 'strengths', 'pitfalls'])
      for (const s of p.sections) {
        expect(s.points.length).toBeGreaterThanOrEqual(1)
        expect(s.points.length).toBeLessThanOrEqual(PERSONALITY_RULES.maxPoints)
        for (const pt of s.points) expect(pt.trim().length).toBeGreaterThan(4)
        expect(s.basis.length).toBeGreaterThanOrEqual(1)
        for (const b of s.basis) {
          expect(b.term).toMatch(/日主|月令|格|十神|用神|喜神|忌神|沖|刑|害|比肩|劫財|食神|傷官|偏財|正財|七殺|正官|偏印|正印|身強|身弱|中和|類/)
          expect(b.plain.length).toBeGreaterThan(2)
        }
      }
      expect(p.dayMasterLabel).toMatch(/^日主[甲乙丙丁戊己庚辛壬癸][木火土金水]・(身強|身弱|中和偏強|中和偏弱)$/)
      expect(p.pattern.label).toMatch(/月令.+(格|當令)/)
      expect(p.hook).toMatch(/^你像[春夏秋冬]天的.+——.+。$/)
    }
  })
  it('時辰不明：身強弱那句加註「（時辰不明，僅供參考）」', () => {
    const c = computeChart(toBirthInput(SAMPLE_PEOPLE[2]), now)
    expect(analyzeStrength(c).precision).toBe('low')
    expect(personalityProfile(c).sections[0].points[1]).toContain(PERSONALITY_NOTES.lowPrecision)
  })
  it('極旺／極弱：只出提示，不判從格、專旺', () => {
    const extreme = randomCharts(400, 21).filter((c) => analyzeStrength(c).extreme)
    expect(extreme.length).toBeGreaterThan(0)
    for (const c of extreme) {
      const p = personalityProfile(c)
      expect(p.notes).toContain(PERSONALITY_NOTES.extreme)
      expect(p.pattern.name).not.toMatch(/從|專旺/)
      expect(p.sections).toHaveLength(3)
    }
  })
  it('同一命盤每次產出完全相同（無隨機、無時間相依）', () => {
    for (const c of randomCharts(50, 23)) {
      const a = personalityProfile(c, analyzeStrength(c))
      const b = personalityProfile(computeChart(c.input, new Date('2030-01-01')))
      expect(JSON.stringify(b)).toBe(JSON.stringify(a))
    }
  })
})
