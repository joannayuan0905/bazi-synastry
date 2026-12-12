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
