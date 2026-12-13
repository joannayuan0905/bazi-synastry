/**
 * AC-07 用語檢查＋AC-08 不退步的靜態掃描。
 *  - 「合」後面緊接「化」的二字詞：src/、dist/、本規格全文 0 筆
 *  - 資料保護類技術術語（BANNED_TERMS，依 BRIEF.md X-08「Phase 1 不准宣稱加密或技術上看不到」補齊）：使用者看得到的字串 0 筆
 *  - 新的解讀模組：零網路、零 LLM、不 import prompt.ts、不 import React
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { computeChart, type Chart } from '../src/lib/bazi'
import * as explanations from '../src/lib/explanations'
import * as favorGuide from '../src/lib/favorGuide'
import * as elementTraitCopy from '../src/lib/elementTraitCopy'
import { DOMAIN_KEYS, MONEY, MONEY_TONE, explainFortune } from '../src/lib/fortune'
import { analyzeStrength } from '../src/lib/strength'
import * as lensCopy from '../src/lib/lensCopy'
import * as personalityCopy from '../src/lib/personalityCopy'
import { personalityProfile } from '../src/lib/personalityProfile'
import { LENS_IDS, elementRows, relationshipLens, resonanceConclusion, toResonanceRows } from '../src/lib/relationshipLens'
import { analyzePair } from '../src/lib/synastry'

const ROOT = new URL('..', import.meta.url).pathname
/** 「合」接「化」：用字元組合，避免本檔自己出現這個詞 */
const HE_HUA = new RegExp('合化')
const BANNED_TERMS = ['加密', '技術上看不到', '技術上無法看到', '端對端', '端到端', '零知識', 'E2EE', '雜湊', '去識別化', '匿名化處理', '不可逆', '金鑰'] as const

function walk(dir: string, exts: RegExp): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p, exts) : exts.test(f) ? [p] : []
  })
}
const read = (p: string) => readFileSync(p, 'utf8')
/** 去掉註解，只留程式與字串（使用者看得到的字串都在這裡） */
const stripComments = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const strings = (mod: object) => JSON.stringify(mod, (_k, v) => (typeof v === 'function' ? v.toString() : v))

describe('AC-07：用語檢查', () => {
  const srcFiles = walk(join(ROOT, 'src'), /\.(ts|tsx|css)$/)
  const distFiles = walk(join(ROOT, 'dist'), /\.(js|html|css)$/)

  it('src/ 全部檔案（含註解）：「合」接「化」、加密、技術上看不到 0 筆', () => {
    expect(srcFiles.length).toBeGreaterThan(30)
    for (const f of srcFiles) {
      const t = read(f)
      expect(HE_HUA.test(t), f).toBe(false)
      expect(t, f).not.toMatch(/加密|技術上看不到/)
    }
  })
  it('dist/（若已 build）：同樣 0 筆', () => {
    for (const f of distFiles) {
      const t = read(f)
      expect(HE_HUA.test(t), f).toBe(false)
      expect(t, f).not.toMatch(/加密|技術上看不到/)
    }
  })
  it('SYNASTRY_SPEC.md 全文：「合」接「化」0 筆', () => {
    const spec = join(ROOT, 'SYNASTRY_SPEC.md')
    if (existsSync(spec)) expect(HE_HUA.test(read(spec))).toBe(false)
  })
  it('元件字串與文案表（personalityCopy、lensCopy、explanations、favorGuide）：BANNED_TERMS 0 筆', () => {
    const ui = srcFiles.filter((f) => /\.tsx$/.test(f)).map((f) => [f, stripComments(read(f))] as const)
    const tables = [
      ['personalityCopy', strings(personalityCopy)],
      ['lensCopy', strings(lensCopy)],
      ['explanations', strings(explanations)],
      ['favorGuide', strings(favorGuide)],
    ] as const
    for (const [name, text] of [...ui, ...tables]) {
      for (const term of BANNED_TERMS) expect(text.includes(term), `${name}：${term}`).toBe(false)
      expect(HE_HUA.test(text), name).toBe(false)
    }
  })

  it('隨機命盤：本命性格、4 視角答案、五行共鳴解讀全部 0 筆禁用詞，且命理原詞旁都有白話', () => {
    let seed = 99
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const charts: Chart[] = Array.from({ length: 40 }, () => {
      const y = 1950 + Math.floor(rnd() * 60)
      const m = 1 + Math.floor(rnd() * 12)
      const d = 1 + Math.floor(rnd() * 28)
      const h = Math.floor(rnd() * 24)
      const unknown = rnd() < 0.25
      return computeChart(
        { date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, time: unknown ? '' : `${String(h).padStart(2, '0')}:00`, timeUnknown: unknown, gender: 'male', longitude: 121.5, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true },
        new Date('2026-06-01'),
      )
    })
    for (let i = 0; i < charts.length; i++) {
      const p = personalityProfile(charts[i])
      const r = analyzePair({ id: 'a', name: '小安', chart: charts[i] }, { id: 'b', name: '阿哲', chart: charts[(i + 7) % charts.length] })
      const rows = elementRows(r)
      const all = JSON.stringify([p, LENS_IDS.map((l) => relationshipLens(r, l)), toResonanceRows(rows, '小安', '阿哲'), resonanceConclusion(rows, '小安', '阿哲')])
      expect(HE_HUA.test(all)).toBe(false)
      for (const term of BANNED_TERMS) expect(all.includes(term), term).toBe(false)
      for (const s of p.sections) for (const b of s.basis) expect(b.plain.trim().length).toBeGreaterThan(0)
      for (const l of LENS_IDS) for (const b of relationshipLens(r, l).blocks) for (const x of b.basis) expect(x.plain.trim().length).toBeGreaterThan(0)
    }
  })
})

describe('AC-08：不退步的靜態檢查', () => {
  const PURE = ['personalityProfile.ts', 'personalityCopy.ts', 'relationshipLens.ts', 'lensCopy.ts', 'resonance.ts']
  it('新的解讀模組：沒有 fetch／網路／LLM，也不 import prompt.ts、React', () => {
    for (const f of PURE) {
      const t = stripComments(read(join(ROOT, 'src/lib', f)))
      expect(t, f).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|import\(|anthropic|openai|https?:\/\//i)
      expect(t, f).not.toMatch(/from ['"]\.\/prompt['"]|from ['"]react|from ['"]react-dom/)
      expect(t, f).not.toMatch(/\bdocument\.|\bwindow\./)
    }
  })
  it('全專案只剩 ResonanceChart 一套雙人雷達：grep 不到 ElementCompare 與 BlindPage 內部 Radar', () => {
    const files = walk(join(ROOT, 'src'), /\.(ts|tsx)$/)
    for (const f of files) {
      const t = read(f)
      expect(t, f).not.toMatch(/ElementCompare/)
      if (f.endsWith('BlindPage.tsx')) {
        expect(t).not.toMatch(/function Radar|<polygon|<svg width="150"/)
        expect(t).toMatch(/<ResonanceChart[\s\S]*layout="side"/)
      }
      if (f.endsWith('PairDetail.tsx')) expect(t).toMatch(/<ResonanceChart[\s\S]*layout="responsive"/)
    }
    const dashed = files.filter((f) => /strokeDasharray=\{?['"]3 2['"]|'3 2'/.test(read(f)))
    expect(dashed.map((f) => f.replace(ROOT, ''))).toEqual(['src/components/charts.tsx'])
  })
  it('側標不再出現「朱紅箭頭」', () => {
    for (const f of walk(join(ROOT, 'src'), /\.(ts|tsx)$/)) expect(read(f), f).not.toContain('朱紅箭頭')
  })
  it('vite.config.ts 維持 base: process.env.VITE_BASE ?? \'./\'', () => {
    expect(read(join(ROOT, 'vite.config.ts'))).toContain("base: process.env.VITE_BASE ?? './'")
  })
  it('ENGINE_VERSION 維持 2', async () => {
    const { ENGINE_VERSION } = await import('../src/lib/bazi')
    expect(ENGINE_VERSION).toBe(2)
  })
})

describe('v1.2 五條文案規則（AC-03～AC-05）', () => {
  const ABSOLUTE = /一定|必然|註定|絕對會|肯定會|必有/
  const JARGON = /分論|旺衰|沖剋|喜忌參半|合化/
  const HEALING = /傾聽內心|擁抱變化|善待自己|活在當下|宇宙安排/
  const RAW = /日主|用神|忌神|仇神|閒神|比肩|劫財|食神|傷官|偏財|正財|七殺|正官|偏印|正印|夫妻宮|刑|沖|天干|地支/
  const WHO = /同事|主管|家人|伴侶|另一半|朋友|長輩/
  const WHAT = /吃飯|早午餐|散步|走走|打電話|喝杯咖啡|傳訊息|傳文字|一對一|聚餐|講好|聊/
  const HONEST = /看不出特定對象/
  const GAN = '甲乙丙丁戊己庚辛壬癸'
  const ZHI = '子丑寅卯辰巳午未申酉戌亥'
  const JIAZI = Array.from({ length: 60 }, (_, i) => GAN[i % 10] + ZHI[i % 12])
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const charts: Chart[] = Array.from({ length: 12 }, (_, i) => {
    const y = 1960 + Math.floor(rnd() * 50)
    const m = 1 + Math.floor(rnd() * 12)
    const d = 1 + Math.floor(rnd() * 28)
    return computeChart(
      { date: y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'), time: i % 4 === 0 ? '' : '09:00', timeUnknown: i % 4 === 0, gender: i % 2 ? 'male' : 'female', longitude: 121.5, tzOffset: 8, useTrueSolar: false, ziMode: 'late23', taiwan: true },
      new Date('2026-06-01'),
    )
  })

  it('大運／流年開頭與四面向：零絕對斷言、零未解釋術語、零空泛療癒句、零命理原詞；流年不寫「今年」', () => {
    for (const c of charts)
      for (const gz of JIAZI)
        for (const kind of ['大運', '流年'] as const) {
          const f = explainFortune(c, gz, kind)
          for (const t of [f.headline, ...DOMAIN_KEYS.map((k) => f.domains[k]), f.money]) {
            expect(t, t).not.toMatch(ABSOLUTE)
            expect(t, t).not.toMatch(JARGON)
            expect(t, t).not.toMatch(HEALING)
            expect(t, t).not.toMatch(RAW)
            if (kind === '流年') expect(t, t).not.toMatch(/今年|明年/)
          }
        }
  })

  it('財運資源字典（MONEY、MONEY_TONE）：零絕對斷言、零術語、零空泛療癒句、零命理原詞，流年不寫「今年」', () => {
    const all = [...Object.values(MONEY), ...Object.values(MONEY_TONE.大運), ...Object.values(MONEY_TONE.流年)]
    expect(all).toHaveLength(16)
    for (const t of all) {
      expect(t, t).not.toMatch(ABSOLUTE)
      expect(t, t).not.toMatch(JARGON)
      expect(t, t).not.toMatch(HEALING)
      expect(t, t).not.toMatch(RAW)
    }
    for (const t of Object.values(MONEY_TONE.流年)) expect(t, t).not.toMatch(/今年|明年/)
  })

  it('流年：人際與感情面向都寫出具體對象＋具體做法，或誠實寫明看不出特定對象', () => {
    for (const c of charts)
      for (const gz of JIAZI) {
        const f = explainFortune(c, gz, '流年')
        for (const t of [f.domains.people, f.domains.love]) {
          if (HONEST.test(t)) continue
          expect(t, t).toMatch(WHO)
          expect(t, t).toMatch(WHAT)
        }
      }
  })

  it('五行性格說明與喜用神做法：零絕對斷言、零禁詞、≤ 45 字', () => {
    const traits = Object.values(elementTraitCopy.ELEMENT_TRAIT_COPY).flatMap((r) => Object.values(r))
    expect(traits).toHaveLength(15)
    for (const t of traits) {
      expect([...t].length, t).toBeLessThanOrEqual(45)
      expect(t).not.toMatch(ABSOLUTE)
      expect(t).not.toMatch(JARGON)
      expect(t).not.toMatch(HEALING)
    }
    for (const c of charts) {
      const g = favorGuide.yongshenGuide(analyzeStrength(c), c.hasTime)
      const summary = g.summary.map((p) => (typeof p === 'string' ? p : p.element)).join('')
      for (const t of [summary, ...g.scenes.flatMap((sc) => [...sc.boost, sc.avoid].flatMap((it) => [it.title, it.tip]))]) {
        expect(t).not.toMatch(ABSOLUTE)
        expect(t).not.toMatch(JARGON)
        expect(t).not.toMatch(HEALING)
      }
    }
  })
})
