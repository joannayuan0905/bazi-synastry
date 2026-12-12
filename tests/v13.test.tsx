/**
 * v1.3 方向 A：喜用神場景 Tabs＋關鍵詞膠囊、手機 Toast 只留 1 則、大運／流年健康結尾去重、淺灰底灰字對比。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { toast as sonner } from 'sonner'
import { describe, expect, it } from 'vitest'
import { StrengthCard } from '../src/components/StrengthCard'
import { computeChart, type Chart } from '../src/lib/bazi'
import { SCENES, SCENE_GUIDE, sentencesOf, yongshenGuide } from '../src/lib/favorGuide'
import { HEALTH_EXTRA, explainFortune } from '../src/lib/fortune'
import { liuNianGanZhi } from '../src/lib/liunian'
import { SAMPLE_PEOPLE, toBirthInput } from '../src/lib/people'
import { WU_XING } from '../src/lib/rules'
import { analyzeStrength } from '../src/lib/strength'
import { TOASTER_PROPS, TOAST_DURATION, TOAST_ID, toast } from '../src/lib/toast'
import { randomCharts } from './calibration'

const now = new Date('2026-06-01')
const charts = SAMPLE_PEOPLE.map((p) => computeChart(toBirthInput(p), now))
const xiaoAn = charts[SAMPLE_PEOPLE.findIndex((p) => p.name === '範例・小安')]
const card = (c: Chart, scene?: (typeof SCENES)[number]) => renderToStaticMarkup(<StrengthCard chart={c} initialScene={scene} />)
const count = (h: string, re: RegExp) => (h.match(re) ?? []).length
/** 取出某個 data-testid 元素的開始標籤 */
const tags = (h: string, id: string) => [...h.matchAll(new RegExp(`<[a-z0-9]+ [^>]*data-testid="${id}"[^>]*>`, 'g'))].map((m) => m[0])
const activePanel = (h: string) => h.slice(h.indexOf('data-state="active" data-orientation="horizontal" role="tabpanel"'), h.indexOf('data-testid="scene-previews"'))

describe('喜用神上半：一句總結＋五行速查，砍掉 5 條微行動', () => {
  it('沒有舊的做法清單；速查分補能量（用神／喜神）與少碰（忌神／仇神），各帶五行圓點與五行字', () => {
    for (const c of charts) {
      const h = card(c)
      expect(h).not.toContain('favor-actions')
      expect(h).not.toContain('favor-heading')
      const roles = h.slice(h.indexOf('data-testid="strength-roles"'), h.indexOf('data-testid="favor-scenes"'))
      for (const r of ['用神', '喜神', '忌神', '仇神']) expect(roles).toContain(`>${r}<`)
      expect(count(roles, /style="background:var\(--wx-/g)).toBe(4)
      expect(count(roles, /style="color:var\(--wx-/g)).toBe(4)
    }
  })
})

describe('場景 Tabs', () => {
  it('4 個場景 tab，順序固定，一次只有 1 個 active、只渲染 1 個場景內容', () => {
    for (const scene of SCENES) {
      const h = card(xiaoAn, scene)
      const tabs = tags(h, 'scene-tab')
      expect(tabs.map((t) => /data-scene="(\w+)"/.exec(t)![1])).toEqual([...SCENES])
      expect(h).toMatch(/<button[^>]*role="tab"/)
      expect(tabs.filter((t) => t.includes('aria-selected="true"'))).toHaveLength(1)
      expect(tabs.find((t) => t.includes('aria-selected="true"'))).toContain(`data-scene="${scene}"`)
      const panels = tags(h, 'scene-panel')
      expect(panels).toHaveLength(4)
      expect(panels.filter((t) => !t.includes('hidden'))).toHaveLength(1)
      expect(panels.find((t) => !t.includes('hidden'))).toContain(`data-scene="${scene}"`)
      expect(count(h, /data-testid="scene-boost"/g)).toBe(1)
      expect(count(h, /data-testid="scene-avoid"/g)).toBe(1)
    }
  })

  it('不對稱版面：md 以上左 2/3 多靠近、右 1/3 少碰（#FAFAFA 底），手機單欄堆疊', () => {
    const h = card(xiaoAn)
    const panel = tags(h, 'scene-panel').find((t) => !t.includes('hidden'))!
    expect(panel).toContain('md:grid-cols-3')
    expect(panel).not.toMatch(/(^|\s)grid-cols-/)
    const [boost] = tags(h, 'scene-boost')
    const [avoid] = tags(h, 'scene-avoid')
    expect(boost).toContain('md:col-span-2')
    expect(avoid).toContain('md:col-span-1')
    expect(avoid).toContain('bg-aside')
    expect(h.indexOf('data-testid="scene-boost"')).toBeLessThan(h.indexOf('data-testid="scene-avoid"'))
    expect(h).toContain('多靠近・補能量')
    expect(h).toContain('少碰・減消耗')
    const css = readFileSync(join(import.meta.dirname, '../src/index.css'), 'utf8')
    expect(css).toMatch(/:root\s*{[^}]*--aside: #FAFAFA;/)
    expect(css).toMatch(/\.dark\s*{[^}]*--aside: #[0-9A-F]{6};/)
  })

  it('每條項目：粗體行動標題＋中性灰關鍵詞膠囊＋一句具體實作', () => {
    for (const c of charts)
      for (const scene of SCENES) {
        const p = activePanel(card(c, scene))
        const items = p.split('data-testid="scene-item"').slice(1)
        expect(items.length).toBeGreaterThanOrEqual(2)
        for (const it of items) {
          expect(it).toMatch(/<h5 data-testid="scene-title" class="[^"]*font-semibold[^"]*">[^<]{6,}<\/h5>/)
          expect(count(it, /data-testid="scene-chip"/g)).toBeGreaterThanOrEqual(2)
          const tip = /data-testid="scene-tip"[^>]*>([^<]+)</.exec(it)![1]
          expect(sentencesOf(tip), tip).toHaveLength(1)
        }
      }
  })

  it('底部 3 個其他場景預覽，可點擊（button），不含目前場景', () => {
    for (const scene of SCENES) {
      const h = card(xiaoAn, scene)
      const previews = tags(h, 'scene-preview')
      expect(previews).toHaveLength(3)
      for (const t of previews) expect(t).toMatch(/^<button type="button"/)
      expect(previews.map((t) => /data-scene="(\w+)"/.exec(t)![1])).toEqual(SCENES.filter((s) => s !== scene))
    }
  })

  it('五行彩色只在圓點與五行字；膠囊、狀態標籤、Tab、預覽一律中性灰階', () => {
    for (const c of charts) {
      const h = card(c)
      for (const m of h.matchAll(/style="color:var\(--wx-[a-z]+\)">([^<]*)</g)) expect(WU_XING).toContain(m[1])
      for (const m of h.matchAll(/<span([^>]*)style="background:var\(--wx-[a-z-]+\)"/g)) expect(m[1]).toContain('size-1.5 shrink-0 rounded-full')
      const neutral = [...tags(h, 'scene-chip'), ...tags(h, 'strength-verdict'), ...tags(h, 'scene-tab'), ...tags(h, 'scene-preview')]
      expect(neutral.length).toBeGreaterThan(8)
      for (const t of neutral) {
        expect(t).not.toContain('style=')
        expect(t).not.toMatch(/wx-|destructive|red-|green-|amber-|yellow-|emerald-|blue-/)
      }
      for (const t of tags(h, 'scene-chip')) expect(t).toMatch(/border-border bg-card .*text-foreground/)
      expect(tags(h, 'strength-verdict')[0]).toContain('bg-muted')
    }
  })
})

describe('場景文案：同場景用神 vs 喜神明顯不同', () => {
  const chars = (s: string) => new Set([...s.replace(/[，、。「」？]/g, '')])
  const overlap = (a: string, b: string) => {
    const [x, y] = [chars(a), chars(b)]
    return [...x].filter((ch) => y.has(ch)).length / Math.min(x.size, y.size)
  }

  it('任兩個五行在同一場景：標題、實作句不同，膠囊零重疊，用字重疊 < 50%', () => {
    for (const scene of SCENES)
      for (const a of WU_XING)
        for (const b of WU_XING) {
          if (a === b) continue
          const [x, y] = [SCENE_GUIDE[a].boost[scene], SCENE_GUIDE[b].boost[scene]]
          expect(x.title).not.toBe(y.title)
          expect(x.tip).not.toBe(y.tip)
          expect(x.chips.filter((t) => y.chips.includes(t)), `${scene} ${a}/${b}`).toEqual([])
          expect(overlap(x.title, y.title), `${x.title} / ${y.title}`).toBeLessThan(0.5)
          expect(overlap(x.tip, y.tip), `${x.tip} / ${y.tip}`).toBeLessThan(0.5)
        }
  })

  it('實際命盤：每個場景的用神與喜神項目標題、膠囊、實作句都不同', () => {
    let both = 0
    for (const c of [...charts, ...randomCharts(30, 41)])
      for (const sc of yongshenGuide(analyzeStrength(c), c.hasTime).scenes) {
        if (sc.boost.length < 2) continue
        both++
        const [y, x] = sc.boost
        expect([y.role, x.role]).toEqual(['用神', '喜神'])
        expect(y.title).not.toBe(x.title)
        expect(y.tip).not.toBe(x.tip)
        expect(y.chips.filter((t) => x.chips.includes(t))).toEqual([])
      }
    expect(both).toBeGreaterThan(0)
  })
})

describe('Toast：同時最多 1 則、停留約 2 秒、不擋手機底部', () => {
  it('Toaster 設定：visibleToasts=1、2–2.5 秒、頂端置中', () => {
    expect(TOASTER_PROPS.visibleToasts).toBe(1)
    expect(TOAST_DURATION).toBeGreaterThanOrEqual(2000)
    expect(TOAST_DURATION).toBeLessThanOrEqual(2500)
    expect(TOASTER_PROPS.duration).toBe(TOAST_DURATION)
    expect(TOASTER_PROPS.position).toBe('top-center')
  })

  it('連續新增＋設為本人：新的取代舊的，佇列裡永遠只有 1 則', () => {
    toast.success('已新增')
    toast.success('已新增')
    toast.success('已把「我」設為本人')
    toast('已刪除範例人物')
    toast.error('匯入失敗')
    const live = sonner.getToasts().filter((t) => !('dismiss' in t && t.dismiss))
    expect(live).toHaveLength(1)
    expect(live[0].id).toBe(TOAST_ID)
    expect((live[0] as { title?: unknown }).title).toBe('匯入失敗')
  })

  it('src 只透過 @/lib/toast 發提示，不直接呼叫 sonner', () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))
    for (const f of walk(join(import.meta.dirname, '../src')).filter((f) => /\.tsx?$/.test(f) && !/lib\/toast\.ts$|ui\/sonner\.tsx$/.test(f)))
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/import \{[^}]*\btoast\b[^}]*\} from 'sonner'/)
  })
})

describe('大運 vs 流年健康：同一命盤結尾句零重複', () => {
  const split = (t: string) => t.split(/[。；]/).map((x) => x.trim()).filter(Boolean)

  /** 每步大運 × 大運期間每個流年 */
  function pairs(c: Chart) {
    const out: { dy: string; ln: string; year: number }[] = []
    for (const d of c.yun.daYun.slice(0, 9)) {
      const dy = explainFortune(c, d.ganZhi, '大運').domains.health
      for (let y = Math.max(d.startYear, 1901); y <= Math.min(d.endYear, 2099); y++) out.push({ dy, ln: explainFortune(c, liuNianGanZhi(y).ganZhi, '流年').domains.health, year: y })
    }
    return out
  }

  it('回報案例：範例・小安 2026 流年與當時大運的健康欄結尾不同', () => {
    const d = xiaoAn.yun.daYun.find((x) => x.startYear <= 2026 && 2026 <= x.endYear)!
    const dy = explainFortune(xiaoAn, d.ganZhi, '大運').domains.health
    const ln = explainFortune(xiaoAn, liuNianGanZhi(2026).ganZhi, '流年').domains.health
    expect(split(dy).at(-1)).not.toBe(split(ln).at(-1))
    expect(ln).not.toContain('搬動重物、長途通勤前先暖身，睡前拉拉筋')
  })

  it('範例人物＋多個隨機命盤：任何大運與其期間流年，健康欄沒有任何一句相同', () => {
    const sample = [...charts, ...randomCharts(40, 53)]
    let extras = 0
    for (const c of sample)
      for (const { dy, ln, year } of pairs(c)) {
        expect(split(dy).filter((s) => split(ln).includes(s)), `${c.input.date} ${year}`).toEqual([])
        if (dy.length > 40 && ln.length > 40) extras++
      }
    expect(extras).toBeGreaterThan(0)
  })

  it('句庫：大運與流年的額外提醒各自獨立、互不相同', () => {
    const dy = Object.values(HEALTH_EXTRA.大運)
    const ln = Object.values(HEALTH_EXTRA.流年)
    expect(dy.filter((t) => ln.includes(t))).toEqual([])
    for (const a of dy) for (const b of ln) expect(split(a).filter((s) => split(b).includes(s))).toEqual([])
  })
})

describe('淺灰底上的灰字：#4B5563 才過 WCAG AA', () => {
  const css = readFileSync(join(import.meta.dirname, '../src/index.css'), 'utf8')
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
    return (x + 0.05) / (y + 0.05)
  }
  const light = css.slice(css.indexOf(':root {'), css.indexOf('.dark {'))
  const token = (name: string) => new RegExp(`--${name}: (#[0-9A-F]{6});`).exec(light)![1]

  it('#6B7280 在 #F1F3F6／#F5F6F8 上不到 4.5，改用的灰在三種淺灰底上都 ≥ 4.5', () => {
    expect(ratio('#6B7280', '#F1F3F6')).toBeLessThan(4.5)
    expect(ratio('#6B7280', '#F5F6F8')).toBeLessThan(4.5)
    const gray = token('muted-foreground-on-gray')
    expect(gray).toBe('#4B5563')
    for (const bg of [token('muted'), token('background'), token('aside')]) expect(ratio(gray, bg), bg).toBeGreaterThanOrEqual(4.5)
  })

  it('淺灰表面（頁底、側欄、muted 底、少碰欄）改用較深的灰，白色卡片恢復原色', () => {
    const gray = /:is\(([^)]*)\)\s*{\s*--muted-foreground: var\(--muted-foreground-on-gray\);/.exec(css)![1]
    for (const sel of ['body', '.bg-background', '.bg-sidebar', '.bg-muted', '.bg-aside']) expect(gray).toContain(sel)
    const card = /:is\(([^)]*)\)\s*{\s*--muted-foreground: var\(--muted-foreground-on-card\);/.exec(css)![1]
    for (const sel of ['.bg-card', '.bg-popover']) expect(card).toContain(sel)
  })
})
