import { describe, expect, it } from 'vitest'
import { GAN, ZHI, computeChart, type BirthInput, type Chart } from '../src/lib/bazi'
import { DOMAIN_KEYS, DOMAIN_LABEL, explainFortune, FORTUNE_DISCLAIMER, type FortuneReading } from '../src/lib/fortune'
import { analyzeStrength } from '../src/lib/strength'

const base: BirthInput = {
  date: '1990-05-17', time: '08:30', timeUnknown: false, gender: 'female',
  longitude: 121.5, tzOffset: 8, useTrueSolar: false, ziMode: 'late23',
}
const NOW = new Date('2026-12-12T04:00:00Z')

/** 固定種子的亂數，讓「隨機命盤」可重現 */
function rng(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
}
function randomCharts(n: number, seed = 7): Chart[] {
  const r = rng(seed)
  const pad = (x: number) => String(x).padStart(2, '0')
  return Array.from({ length: n }, () => {
    const timeUnknown = r() < 0.15
    return computeChart(
      {
        ...base,
        date: `${1930 + Math.floor(r() * 90)}-${pad(1 + Math.floor(r() * 12))}-${pad(1 + Math.floor(r() * 28))}`,
        time: timeUnknown ? '' : `${pad(Math.floor(r() * 24))}:${pad(Math.floor(r() * 60))}`,
        timeUnknown,
        gender: r() < 0.5 ? 'male' : 'female',
      },
      NOW,
    )
  })
}
const JIAZI = Array.from({ length: 60 }, (_, i) => GAN[i % 10] + ZHI[i % 12])
const allText = (f: FortuneReading) =>
  [f.scene, f.outlook, ...f.relations.flatMap((r) => [r.label, r.where, r.text]), f.headline, ...Object.values(f.domains), f.disclaimer].join('\n')

const charts = randomCharts(60)

describe('白話運勢解說 explainFortune', () => {
  it('多組隨機命盤 × 60 甲子 × 大運／流年：0 例外、零「合化」、三項提醒齊全', () => {
    let n = 0
    for (const c of charts)
      for (const gz of JIAZI)
        for (const kind of ['大運', '流年'] as const) {
          const f = explainFortune(c, gz, kind)
          const t = allText(f)
          expect(t).not.toContain('合化')
          expect(t).not.toMatch(/加密|技術上看不到/)
          for (const k of DOMAIN_KEYS) expect(f.domains[k].length).toBeGreaterThan(5)
          expect(['favorable', 'neutral', 'pressure']).toContain(f.tone)
          n++
        }
    expect(n).toBe(charts.length * 120)
  })

  it('內容包含日主與天干、地支十神', () => {
    const c = computeChart(base, NOW)
    for (const kind of ['大運', '流年'] as const) {
      const f = explainFortune(c, '丙午', kind)
      expect(f.scene).toContain(c.dayMaster)
      expect(f.scene).toContain(`「${f.ganTenGod}」`)
      expect(f.ganTenGod).toBe('偏財') // 壬日主見丙
      expect(f.zhiTenGod).toBe('正財') // 午本氣丁
      expect(f.disclaimer).toBe(FORTUNE_DISCLAIMER)
      expect(f.disclaimer).toContain('特殊格局')
    }
  })

  it('依喜忌判斷語氣：干支都是用喜神＝順勢支持期，都是忌仇神＝壓力警戒期，文字不同', () => {
    const good: FortuneReading[] = []
    const bad: FortuneReading[] = []
    for (const c of charts) {
      const st = analyzeStrength(c)
      for (const gz of JIAZI) {
        const f = explainFortune(c, gz, '流年')
        if (f.relations.length) continue
        const roles = [st.roles[f.favor.gan.element], st.roles[f.favor.zhi.element]]
        if (roles.every((r) => r === '用神' || r === '喜神')) good.push(f)
        if (roles.every((r) => r === '忌神' || r === '仇神')) bad.push(f)
      }
    }
    expect(good.length).toBeGreaterThan(0)
    expect(bad.length).toBeGreaterThan(0)
    for (const f of good) {
      expect(f.tone).toBe('favorable')
      expect(f.outlook).toContain('順勢支持期')
      expect(f.headline).toContain('可以主動一點')
    }
    for (const f of bad) {
      expect(f.tone).toBe('pressure')
      expect(f.outlook).toContain('壓力警戒期')
      expect(f.headline).toContain('留喘氣空間')
      expect(f.domains.work).toMatch(/壓力|工作量/)
    }
  })

  it('不同十神、不同日主有不同文字', () => {
    const c = computeChart(base, NOW)
    const byGan = GAN.map((g) => explainFortune(c, `${g}${ZHI[GAN.indexOf(g) % 12]}`, '大運'))
    expect(new Set(byGan.map((f) => f.ganTenGod)).size).toBe(10)
    expect(new Set(byGan.map((f) => f.scene)).size).toBe(10)
    expect(new Set(byGan.map((f) => f.domains.work)).size).toBeGreaterThanOrEqual(10)
    const dms = new Map<string, string>()
    for (const ch of charts) dms.set(ch.dayMaster, explainFortune(ch, '甲子', '大運').scene)
    expect(new Set(dms.values()).size).toBe(dms.size)
  })

  it('天干五合只寫「甲己合」', () => {
    const c = charts.find((x) => x.pillars.some((p) => p.gan === '己'))!
    const f = explainFortune(c, '甲子', '流年')
    expect(f.relations.map((r) => r.label)).toContain('甲己合')
  })

  it('原局關係去重：同一對地支只講一次（寅申沖兼刑、多柱同支合併）', () => {
    const c = charts.find((x) => x.pillars.some((p) => p.zhi === '申'))!
    const f = explainFortune(c, '壬寅', '流年')
    const labels = f.relations.map((r) => r.label)
    expect(labels).toContain('寅申沖（兼刑）')
    expect(labels.filter((l) => l.startsWith('寅申'))).toHaveLength(1)
    expect(new Set(labels).size).toBe(labels.length)

    const twin = charts.find((x) => new Set(x.pillars.map((p) => p.zhi)).size < x.pillars.length)!
    const dup = twin.pillars.find((p, i) => twin.pillars.findIndex((q) => q.zhi === p.zhi) !== i)!.zhi
    const clashZhi = ZHI[(ZHI.indexOf(dup as (typeof ZHI)[number]) + 6) % 12]
    const g = explainFortune(twin, `${GAN[ZHI.indexOf(clashZhi) % 2 === 0 ? 0 : 1]}${clashZhi}`, '流年')
    const hit = g.relations.filter((r) => r.label.startsWith(`${clashZhi}${dup}沖`))
    expect(hit).toHaveLength(1)
    expect(hit[0].where.split('、').length).toBeGreaterThanOrEqual(2)
  })

  it('夫妻宮被引動時，關係提醒會點出', () => {
    const c = computeChart(base, NOW) // 日支午
    const f = explainFortune(c, '甲子', '流年')
    expect(f.relations.some((r) => r.label === '子午沖' && r.where.includes('日支'))).toBe(true)
    expect(f.domains.love).toContain('伴侶')
    expect(f.domains.health).toContain('臨時打亂')
  })

  it('干支格式錯誤會拋出', () => {
    expect(() => explainFortune(computeChart(base, NOW), '甲甲', '流年')).toThrow()
  })

  it('v1.2：每筆大運與流年都有 ≤ 24 字開頭總結＋固定四面向（各 1–2 句）', () => {
    expect(Object.values(DOMAIN_LABEL)).toEqual(['工作方面要注意什麼', '人際關係方面要注意什麼', '感情運方面要注意什麼', '健康方面要注意什麼'])
    for (const c of charts.slice(0, 20))
      for (const gz of JIAZI)
        for (const kind of ['大運', '流年'] as const) {
          const f = explainFortune(c, gz, kind)
          expect([...f.headline].length, f.headline).toBeLessThanOrEqual(24)
          for (const k of DOMAIN_KEYS) {
            const n = f.domains[k].split('。').filter((x) => x.trim()).length
            expect(n, f.domains[k]).toBeGreaterThanOrEqual(1)
            expect(n, f.domains[k]).toBeLessThanOrEqual(2)
          }
        }
  })

  it('v1.2 H-2：大運與流年同干支時，四面向文字不完全相同', () => {
    for (const c of charts.slice(0, 10))
      for (const gz of JIAZI) {
        const d = explainFortune(c, gz, '大運')
        const l = explainFortune(c, gz, '流年')
        expect(JSON.stringify(d.domains)).not.toBe(JSON.stringify(l.domains))
        expect(d.domains.people).not.toBe(l.domains.people)
      }
  })
})
