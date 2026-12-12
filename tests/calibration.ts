import { computeChart, type Chart } from '../src/lib/bazi'
import { analyzePair } from '../src/lib/synastry'

/** 線性同餘亂數：固定種子 → 固定結果 */
export function lcg(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function randomCharts(n: number, seed: number): Chart[] {
  const rnd = lcg(seed)
  const start = Date.UTC(1950, 0, 1)
  const span = 60 * 365.25 * 86400000
  const now = new Date('2026-06-01')
  return Array.from({ length: n }, () => {
    const d = new Date(start + Math.floor(rnd() * span))
    const hh = String(Math.floor(rnd() * 24)).padStart(2, '0')
    const mm = String(Math.floor(rnd() * 60)).padStart(2, '0')
    return computeChart(
      {
        date: d.toISOString().slice(0, 10),
        time: `${hh}:${mm}`,
        timeUnknown: false,
        gender: rnd() < 0.5 ? 'male' : 'female',
        longitude: 120,
        tzOffset: 8,
        useTrueSolar: false,
        ziMode: 'late23',
      },
      now,
    )
  })
}

export function scoreStats(charts: Chart[]) {
  const scores: number[] = []
  const catHits = new Map<string, number>()
  for (let i = 0; i < charts.length; i++)
    for (let j = i + 1; j < charts.length; j++) {
      const r = analyzePair({ id: 'a', name: 'A', chart: charts[i] }, { id: 'b', name: 'B', chart: charts[j] })
      scores.push(r.score)
      for (const c of new Set(r.items.filter((x) => x.kind !== 'cap').map((x) => x.category))) catHits.set(c, (catHits.get(c) ?? 0) + 1)
    }
  const sorted = [...scores].sort((a, b) => a - b)
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
  const mean = scores.reduce((s, x) => s + x, 0) / scores.length
  const sd = Math.sqrt(scores.reduce((s, x) => s + (x - mean) ** 2, 0) / scores.length)
  const categoryRate = Object.fromEntries([...catHits].map(([k, v]) => [k, v / scores.length]))
  return {
    scores,
    mean,
    sd,
    p5: q(0.05),
    p25: q(0.25),
    p50: q(0.5),
    p75: q(0.75),
    p95: q(0.95),
    within50to80: scores.filter((x) => x >= 50 && x <= 80).length / scores.length,
    categoryRate,
  }
}
