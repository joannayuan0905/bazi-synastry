/**
 * v1.2.1 體驗優化＋QA 修正：
 *  - O-5 編輯切「時辰不明」後分數清空、顯示時辰不明狀態
 *  - 首次新增真實人物只顯示本人單盤（不自動配範例）＋新手引導
 *  - O-4 喜用神總結 2–3 句
 *  - 盲測同柱沖合並存的白話說明（不洩漏干支）
 *  - C-2 喜用神／忌神後天生活對應
 *  - src 與 dist 文案零禁用字、零開發者用語
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PairDetail } from '../src/components/PairDetail'
import { PersonalityCard } from '../src/components/PersonalityCard'
import { SingleView } from '../src/components/SingleView'
import { StrengthCard } from '../src/components/StrengthCard'
import { GAN, ZHI, computeChart } from '../src/lib/bazi'
import { blindResult, coexistNote } from '../src/lib/blind'
import { explainFortune } from '../src/lib/fortune'
import { liuNianGanZhi } from '../src/lib/liunian'
import {
  LIFE_FACETS,
  LIFE_GUIDE,
  NO_TIME_SCORE_NOTE,
  favorSummary,
  lifeGuide,
  sentencesOf,
  strengthHeadline,
  summaryText,
} from '../src/lib/favorGuide'
import { SAMPLE_PEOPLE, onboardingHint, personViewKey, selectionAfterSave, toBirthInput, upsertPerson, type Person } from '../src/lib/people'
import { WU_XING } from '../src/lib/rules'
import { analyzeStrength } from '../src/lib/strength'
import { analyzePair } from '../src/lib/synastry'
import { randomCharts } from './calibration'

const now = new Date('2026-06-01')
const chartOf = (p: Person) => computeChart(toBirthInput(p), now)
const ref = (p: Person) => ({ id: p.id, name: p.name, chart: chartOf(p) })

const realPerson = (over: Partial<Person> = {}): Person => ({
  id: 'me',
  name: '我',
  gender: 'female',
  date: '1994-03-18',
  time: '09:40',
  timeUnknown: false,
  cityId: 'taipei',
  longitude: 121.56,
  tzOffset: 8,
  useTrueSolar: true,
  ziMode: 'late23',
  tags: [],
  note: '',
  createdAt: 10,
  ...over,
})

describe('O-5：編輯切「時辰不明」並儲存後，分數立即清空並顯示時辰不明', () => {
  const before = SAMPLE_PEOPLE[0]
  const after: Person = { ...before, timeUnknown: true }

  it('原本有時辰：顯示「XX 分」', () => {
    const h = renderToStaticMarkup(<StrengthCard chart={chartOf(before)} />)
    expect(h).toMatch(/data-testid="strength-score"[^>]*>\d+ 分</)
    expect(h).not.toContain('data-testid="strength-no-score"')
  })

  it('儲存後（upsertPerson → 重新排盤）：沒有任何分數，顯示時辰不明提示', () => {
    const list = upsertPerson(SAMPLE_PEOPLE, after)
    const edited = list.find((p) => p.id === before.id)!
    const h = renderToStaticMarkup(<StrengthCard chart={chartOf(edited)} />)
    expect(h).not.toContain('data-testid="strength-score"')
    expect(h).not.toMatch(/>\d+ 分</)
    expect(h).toContain(`data-testid="strength-no-score"`)
    expect(h).toContain(NO_TIME_SCORE_NOTE)
    expect(h).toContain('出生時辰不明，喜用神與做法僅供參考')
    // 本命性格的命理依據也不再帶分數
    const pc = renderToStaticMarkup(<PersonalityCard chart={chartOf(edited)} />)
    expect(pc).not.toMatch(/（\d+ 分）/)
    expect(pc).toContain('時辰不明，不顯示分數')
  })

  it('根因重現：三柱與四柱分數、身強弱完全相同的命盤（約 5%），舊版畫面看起來「沒刷新」；新版一定不同', () => {
    const same = randomCharts(300, 5).filter((c) => {
      if (!c.hasTime) return false
      const a = analyzeStrength(c)
      const b = analyzeStrength(computeChart({ ...c.input, timeUnknown: true }, now))
      return a.score === b.score && a.verdict === b.verdict
    })
    expect(same.length).toBeGreaterThan(0)
    for (const c of same.slice(0, 5)) {
      const withTime = renderToStaticMarkup(<StrengthCard chart={c} />)
      const noTime = renderToStaticMarkup(<StrengthCard chart={computeChart({ ...c.input, timeUnknown: true }, now)} />)
      expect(withTime).toContain('data-testid="strength-score"')
      expect(noTime).not.toContain('data-testid="strength-score"')
      expect(noTime).toContain(NO_TIME_SCORE_NOTE)
    }
  })

  it('strengthHeadline 純函式：只看 hasTime，不看先前狀態', () => {
    expect(strengthHeadline({ score: 62 }, true)).toEqual({ score: 62, notice: null })
    expect(strengthHeadline({ score: 62 }, false)).toEqual({ score: null, notice: NO_TIME_SCORE_NOTE })
  })

  it('命盤畫面 key 含時辰欄位：切時辰不明、改時間、改子時派別都會換 key（整個畫面重新掛載）', () => {
    const k = personViewKey(before)
    expect(personViewKey(after)).not.toBe(k)
    expect(personViewKey({ ...before, time: '09:30' })).not.toBe(k)
    expect(personViewKey({ ...before, ziMode: 'midnight00' })).not.toBe(k)
    expect(personViewKey({ ...before, useTrueSolar: false })).not.toBe(k)
    // 只改名字或標籤不換 key
    expect(personViewKey({ ...before, name: '改名' } as Person)).toBe(k)
  })

  it('編輯不改勾選', () => {
    expect(selectionAfterSave(SAMPLE_PEOPLE, ['sample-1'], after, false)).toEqual(['sample-1'])
  })
})

describe('首次新增：只顯示本人單盤，不自動跟範例配成合盤', () => {
  it('清單只有範例、已勾範例・小安 → 新增第一位真實人物後只勾他', () => {
    const me = realPerson()
    const sel = selectionAfterSave(SAMPLE_PEOPLE, ['sample-1'], me, true)
    expect(sel).toEqual(['me'])
    // 畫面上就是單人命盤
    const html = renderToStaticMarkup(<SingleView person={ref(me)} />)
    expect(html).toContain('個人命盤')
    expect(html).not.toContain('範例・小安')
  })

  it('空清單新增第一位 → 只勾他', () => {
    expect(selectionAfterSave([], [], realPerson(), true)).toEqual(['me'])
  })

  it('已有真實人物後再新增 → 沿用舊行為（接在勾選後面）', () => {
    const list = [...SAMPLE_PEOPLE, realPerson()]
    expect(selectionAfterSave(list, ['me'], realPerson({ id: 'b' }), true)).toEqual(['me', 'b'])
  })

  it('新手引導：看自己新增的人時提示「設為本人」與「清掉範例」，看範例或已完成就不顯示', () => {
    const me = realPerson()
    const list = [...SAMPLE_PEOPLE, me]
    expect(onboardingHint(list, 'me', false)).toEqual({ setSelf: true, clearSamples: true })
    expect(onboardingHint(list, 'sample-1', false)).toBeNull()
    expect(onboardingHint(list, 'me', true)).toBeNull()
    expect(onboardingHint([{ ...me, isSelf: true }, ...SAMPLE_PEOPLE], 'me', false)).toEqual({ setSelf: false, clearSamples: true })
    expect(onboardingHint([{ ...me, isSelf: true }], 'me', false)).toBeNull()
  })
})

describe('O-4：喜用神白話總結 2–3 句，具體、不重複', () => {
  it('所有身強弱 × 用喜忌組合：2–3 句，句子各不相同，且點名具體做法', () => {
    for (const verdict of ['身弱', '身強', '中和'] as const)
      for (const yong of WU_XING)
        for (const xi of WU_XING)
          for (const ji of WU_XING) {
            const text = summaryText(favorSummary({ yong, xi, ji, verdict }, true).summary)
            const ss = sentencesOf(text)
            expect(ss.length, text).toBeGreaterThanOrEqual(2)
            expect(ss.length, text).toBeLessThanOrEqual(3)
            expect(new Set(ss).size).toBe(ss.length)
            expect(text).toContain(`${yong}（用神）`)
            expect(text).toContain(`${ji}（忌神）`)
          }
  })

  it('範例人物的卡片上真的是 2–3 句', () => {
    for (const p of SAMPLE_PEOPLE) {
      const h = renderToStaticMarkup(<StrengthCard chart={chartOf(p)} />)
      const seg = h.split('data-testid="favor-summary"')[1].split('</p>')[0].replace(/<[^>]+>/g, '')
      const n = sentencesOf(seg).length
      expect(n, seg).toBeGreaterThanOrEqual(2)
      expect(n, seg).toBeLessThanOrEqual(3)
    }
  })
})

describe('盲測：同一柱沖合並存時補白話說明，維持零干支', () => {
  it('coexistNote：日柱同時有合與沖 → 說明天干、地支分開作用', () => {
    const n = coexistNote(['你們日柱與日柱有合', '你們日柱與日柱有沖（兼刑）'])
    expect(n).toContain('日柱同時有「合」也有「沖」')
    expect(n).toMatch(/天干.*地支/)
    expect(coexistNote(['你們日柱與日柱有沖'])).toBeNull()
    expect(coexistNote(['你們年柱與月柱有合', '你們日柱與日柱有沖'])).toBeNull()
    // 兼合也算
    expect(coexistNote(['你們日柱與月柱有沖', '你們日柱與時柱有害（兼合）'])).toContain('日柱')
  })

  it('隨機命盤中真的出現並存時，結果帶說明，且說明不含任何干支字', () => {
    const charts = randomCharts(400, 17)
    let found = 0
    for (let i = 0; i + 1 < charts.length; i += 2) {
      const r = blindResult(charts[i], charts[i + 1])
      const day = r.details.filter((d) => d.includes('日柱'))
      const both = day.some((d) => /有合|兼合|、合/.test(d)) && day.some((d) => /有沖|兼沖|、沖/.test(d))
      if (both) {
        found++
        expect(r.coexist).toContain('日柱')
      }
      if (r.coexist) for (const ch of [...GAN, ...ZHI]) expect(r.coexist).not.toContain(ch)
    }
    expect(found).toBeGreaterThan(0)
  })
})

/* ───────── 跨區塊不重複句（B-3） ───────── */

const SPLIT = /[。！？；\n]/
const sentences = (texts: string[]) =>
  texts
    .flatMap((t) => t.split(SPLIT))
    .map((x) => x.replace(/^[^：]{1,16}：/, '').trim())
    .filter((x) => [...x].length >= 6)

function threeBlocks(c: ReturnType<typeof computeChart>) {
  const s = analyzeStrength(c)
  const personality = renderToStaticMarkup(<PersonalityCard chart={c} />).replace(/<[^>]+>/g, '\n')
  const fs = favorSummary(s, c.hasTime)
  const lg = lifeGuide(s, c.hasTime)
  const favor = [summaryText(fs.summary), ...fs.actions.map((a) => a.text), ...lg.facets.flatMap((f) => [...f.boost.map((b) => b.text), f.avoid.text])]
  const health: string[] = []
  for (let y = 2018; y <= 2035; y++) health.push(explainFortune(c, liuNianGanZhi(y).ganZhi, '流年').domains.health)
  return { personality: sentences([personality]), favor: sentences(favor), health: sentences(health) }
}

/** 模板句的招牌片段：最多只能出現在一個區塊 */
const TEMPLATE_PHRASES = ['30 分鐘', '三件事', '臨時打亂', '每坐一小時', '曬 10 分鐘', '先砍掉一件']

describe('B-3：本命性格／喜用神建議／流年健康，沒有完全相同的句子跨區塊重複', () => {
  // 範例人物＋10 種日主各一個（隨機命盤中挑）
  const pool = randomCharts(400, 23)
  const byDm = new Map<string, ReturnType<typeof computeChart>>()
  for (const c of pool) if (!byDm.has(c.dayMaster)) byDm.set(c.dayMaster, c)
  const charts = [...SAMPLE_PEOPLE.map(chartOf), ...byDm.values()]

  it('涵蓋範例人物與 10 種日主', () => {
    expect(byDm.size).toBe(10)
  })

  it.each(charts.map((c, i) => [i, c] as const))('命盤 #%i', (_, c) => {
    const b = threeBlocks(c)
    const names = ['personality', 'favor', 'health'] as const
    for (const x of names)
      for (const y of names) {
        if (x >= y) continue
        const shared = b[x].filter((t) => b[y].includes(t))
        expect(shared, `${x} × ${y}`).toEqual([])
      }
    for (const ph of TEMPLATE_PHRASES) {
      const hits = names.filter((n) => b[n].some((t) => t.includes(ph)))
      expect(hits.length, ph).toBeLessThanOrEqual(1)
    }
  })

})

/* ───────── C-2：喜用神／忌神後天生活對應 ───────── */

describe('C-2：喜用神／忌神的後天生活對應', () => {
  it('每個五行都有 4 個面向 × 補／避，非空、不重複、不出現「父母」與先天條件', () => {
    const all: string[] = []
    for (const el of WU_XING)
      for (const pol of ['boost', 'avoid'] as const)
        for (const f of LIFE_FACETS) {
          const t = LIFE_GUIDE[el][pol][f]
          expect(t.length, `${el}/${pol}/${f}`).toBeGreaterThan(15)
          expect(t).not.toMatch(/父母|爸媽|出身|家世|天生|遺傳|長相|血型|合化|加密|技術上看不到/)
          all.push(t)
        }
    expect(all).toHaveLength(40)
    expect(new Set(all).size).toBe(40)
  })

  it('lifeGuide：固定 4 面向，用神必列、喜神不同時另列、忌神一條；時辰不明加註', () => {
    const g = lifeGuide({ yong: '火', xi: '木', ji: '水' }, true)
    expect(g.facets.map((f) => f.key)).toEqual([...LIFE_FACETS])
    for (const f of g.facets) {
      expect(f.boost.map((b) => b.element)).toEqual(['火', '木'])
      expect(f.avoid.element).toBe('水')
    }
    expect(g.note).toBeNull()
    expect(lifeGuide({ yong: '火', xi: '火', ji: '水' }, false).facets[0].boost).toHaveLength(1)
    expect(lifeGuide({ yong: '火', xi: '火', ji: '水' }, false).note).toBe('出生時辰不明，喜用神與做法僅供參考')
  })

  it('與本命性格、流年文字零重複句（範例人物＋隨機命盤）', () => {
    for (const c of [...SAMPLE_PEOPLE.map(chartOf), ...randomCharts(40, 31)]) {
      const s = analyzeStrength(c)
      const life = sentences(lifeGuide(s, c.hasTime).facets.flatMap((f) => [...f.boost.map((b) => b.text), f.avoid.text]))
      const personality = sentences([renderToStaticMarkup(<PersonalityCard chart={c} />).replace(/<[^>]+>/g, '\n')])
      const fortune: string[] = []
      for (let y = 2020; y <= 2032; y++) {
        const r = explainFortune(c, liuNianGanZhi(y).ganZhi, '流年')
        fortune.push(r.headline, ...Object.values(r.domains), r.scene, r.outlook)
      }
      const ft = sentences(fortune)
      expect(life.filter((t) => personality.includes(t))).toEqual([])
      expect(life.filter((t) => ft.includes(t))).toEqual([])
    }
  })

  it('畫面：喜用神卡片內有 4 個面向，時辰不明照舊加註', () => {
    const h = renderToStaticMarkup(<StrengthCard chart={chartOf(SAMPLE_PEOPLE[0])} />)
    expect(h).toContain('喜用神／忌神的後天生活對應')
    expect((h.match(/data-testid="favor-life-facet"/g) ?? []).length).toBe(4)
    for (const label of ['適合的工作與產業方向', '適合共事的同事與合作夥伴', '人際與伴侶相處的互補提示', '日常環境與小選擇']) expect(h).toContain(label)
    expect(h).not.toContain('父母')
    const n = renderToStaticMarkup(<StrengthCard chart={chartOf(SAMPLE_PEOPLE[2])} />)
    const life = n.split('data-testid="favor-life"')[1]
    expect(life).toContain('出生時辰不明，喜用神與做法僅供參考')
  })
})

describe('合盤：刑沖合害清單預設收合', () => {
  it('PairDetail 的干支互動清單包在 <details>（未加 open）', () => {
    const [a, b] = SAMPLE_PEOPLE.slice(0, 2).map(ref)
    const h = renderToStaticMarkup(<PairDetail r={analyzePair(a, b)} />)
    const m = /<details data-testid="relations-list"([^>]*)>/.exec(h)
    expect(m).not.toBeNull()
    expect(m![1]).not.toContain('open')
  })
})

/* ───────── 文案掃描：禁用字與開發者用語 ───────── */

describe('v1.2.1 追加：五行狀態標籤中性灰階、金用亮金填色', () => {
  it('合盤五行共鳴長條的狀態標籤全是 muted 灰底＋細框，不帶紅黃綠或五行色', () => {
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
      const [a, b] = [SAMPLE_PEOPLE[i], SAMPLE_PEOPLE[j]].map(ref)
      const h = renderToStaticMarkup(<PairDetail r={analyzePair(a, b)} />)
      const tags = [...h.matchAll(/<span class="([^"]*)" data-emphasis="\w+">/g)]
      expect(tags.length).toBeGreaterThan(0)
      for (const m of tags) {
        expect(m[1]).toContain('bg-muted')
        expect(m[1]).toContain('border-border')
        expect(m[1]).not.toMatch(/destructive|red-|green-|amber-|yellow-|emerald-/)
      }
    }
  })
  it('單人五行分布：標籤無 style 色、金長條用 --wx-metal-fill、金字用 --wx-metal', () => {
    const p = SAMPLE_PEOPLE[0]
    const h = renderToStaticMarkup(<SingleView person={ref(p)} />)
    expect(h).not.toMatch(/data-testid="element-level"[^>]*style=/)
    const row = h.slice(h.indexOf('data-testid="element-row-金"'))
    expect(row).toContain('background:var(--wx-metal-fill)')
    expect(row).toMatch(/style="color:var\(--wx-metal\)">金</)
  })
})

function walk(dir: string, exts: RegExp): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p, exts) : exts.test(n) ? [p] : []
  })
}

const BANNED = ['合化', '加密', '技術上看不到']
const DEV_TERMS = ['lunar-typescript 分鐘精度法', '分鐘精度法', '交節時刻為北京時間', '北京時間', '回 Dashboard', '新版引擎']

describe('src 與輸出文案零禁用字', () => {
  const src = walk(join(import.meta.dirname, '../src'), /\.(ts|tsx|css)$/)

  it('src 全部檔案（含註解）：零「合化」「加密」「技術上看不到」', () => {
    for (const f of src) for (const w of BANNED) expect(readFileSync(f, 'utf8').includes(w), `${f}：${w}`).toBe(false)
  })

  it('src 使用者看得到的字串：零開發者用語', () => {
    for (const f of src) {
      const code = readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      for (const w of DEV_TERMS) expect(code.includes(w), `${f}：${w}`).toBe(false)
    }
  })

  it('渲染輸出（單人命盤、合盤明細）零禁用字', () => {
    const [a, b, c] = SAMPLE_PEOPLE.map(ref)
    const html = [
      renderToStaticMarkup(<SingleView person={a} />),
      renderToStaticMarkup(<SingleView person={c} />),
      renderToStaticMarkup(<PairDetail r={analyzePair(a, b)} />),
    ].join('')
    for (const w of [...BANNED, ...DEV_TERMS]) expect(html, w).not.toContain(w)
  })

  it.skipIf(!existsSync(join(import.meta.dirname, '../dist')))('dist（build 後）零禁用字', () => {
    for (const f of walk(join(import.meta.dirname, '../dist'), /\.(js|html|css)$/))
      for (const w of BANNED) expect(readFileSync(f, 'utf8').includes(w), `${f}：${w}`).toBe(false)
  })
})
