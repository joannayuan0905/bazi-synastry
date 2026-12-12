/**
 * AC-01：切換關係視角只換解讀層，不重算八字、不重跑 analyzePair。
 * 以 spy 包住 analyzePair 與 computeChart，算好一次 PairResult 後切換 4 個視角（含 SSR 渲染 LensHero／LensSections 與視角分數），兩者呼叫次數都是 0。
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/synastry', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../src/lib/synastry')>()
  return { ...mod, analyzePair: vi.fn(mod.analyzePair) }
})
vi.mock('../src/lib/bazi', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../src/lib/bazi')>()
  return { ...mod, computeChart: vi.fn(mod.computeChart) }
})

const { analyzePair } = await import('../src/lib/synastry')
const { computeChart } = await import('../src/lib/bazi')
const { SAMPLE_PEOPLE, toBirthInput } = await import('../src/lib/people')
const { LENS_IDS, relationshipLens, pairSignals, elementRows } = await import('../src/lib/relationshipLens')
const { lensView } = await import('../src/lib/lensView')
const { LensHero, LensSections } = await import('../src/components/PairView')

describe('AC-01：切換視角不重算', () => {
  it('relationshipLens／lensView／pairSignals／elementRows 與 LensHero／LensSections 渲染：analyzePair、computeChart 各 0 次', () => {
    const now = new Date('2026-06-01')
    const refs = SAMPLE_PEOPLE.slice(0, 2).map((p) => ({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), now) }))
    const r = analyzePair(refs[0], refs[1])
    vi.mocked(analyzePair).mockClear()
    vi.mocked(computeChart).mockClear()
    const htmls: string[] = []
    for (const lens of [...LENS_IDS, ...LENS_IDS]) {
      relationshipLens(r, lens)
      lensView(r, lens)
      pairSignals(r)
      elementRows(r)
      htmls.push(renderToStaticMarkup(<><LensHero r={r} lens={lens} /><LensSections r={r} lens={lens} /></>))
    }
    expect(analyzePair).toHaveBeenCalledTimes(0)
    expect(computeChart).toHaveBeenCalledTimes(0)
    // 換視角後分數與相處重點跟著換；干支綜合分數字不變
    for (const lens of LENS_IDS) {
      const h = htmls[LENS_IDS.indexOf(lens)]
      expect(h).toContain(`data-testid="lens-score" class="tabular text-5xl font-bold tracking-tight">${lensView(r, lens).score}<`)
      for (const b of lensView(r, lens).highlights) expect(h).toContain(b.question.replace('&', '&amp;'))
      expect(h).toContain(`干支綜合分 <span class="font-semibold text-foreground">${r.score}</span>／100`)
    }
    expect(new Set(htmls.slice(0, 4)).size).toBe(4)
  })
})
