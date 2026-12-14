/**
 * AC-06：全站唯一一套五行色票（index.css 的 --wx-*）。
 * 色值直接從 index.css 讀出，用 WCAG 公式實算（淺底 #FFFFFF／#F5F6F8／#F1F3F6、深底 #18191D／#0E0F11／#1E2025）：
 * 淺色金字為拍板例外（白底約 2.47:1），以鎖定色碼斷言；其餘四色與深色五色維持 ≥ 4.5:1。
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WX_COLOR, WX_FILL } from '../src/components/charts'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
const block = (sel: string) => {
  const i = css.indexOf(`${sel} {`)
  return css.slice(i, css.indexOf('}', i))
}
const vars = (sel: string) => Object.fromEntries([...block(sel).matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2].toUpperCase()]))
const LIGHT = vars(':root')
const DARK = vars('.dark')
const KEYS = ['wx-wood', 'wx-fire', 'wx-earth', 'wx-metal', 'wx-water'] as const

const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const hsl = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d) h = max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4)
  return { h: (h + 360) % 360, s, l }
}

describe('五行色票（AC-06）', () => {
  it('對比公式本身正確（黑白 21:1、同色 1:1）', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5)
  })
  it('index.css 淺色與深色都定義了 5 個 --wx-*', () => {
    for (const k of KEYS) {
      expect(LIGHT[k], k).toMatch(/^#[0-9A-F]{6}$/)
      expect(DARK[k], k).toMatch(/^#[0-9A-F]{6}$/)
    }
  })
  it('背景色與 index.css 一致（白卡、頁底、選取底；深色卡、深色頁底、深色選取底）', () => {
    expect([LIGHT.card, LIGHT.background, LIGHT.muted]).toEqual(['#FFFFFF', '#F5F6F8', '#F1F3F6'])
    expect([DARK.card, DARK.background, DARK.muted]).toEqual(['#18191D', '#0E0F11', '#1E2025'])
  })
  for (const k of KEYS) {
    // 淺色金字：拍板例外，只設 ≥ 2.2 下限護欄（防止再被調淡）
    const lightMin = k === 'wx-metal' ? 2.2 : 4.5
    it(`${k}：淺色對 3 種淺底 ≥ ${lightMin}:1、深色對 3 種深底 ≥ 4.5:1`, () => {
      for (const bg of ['#FFFFFF', '#F5F6F8', '#F1F3F6']) expect(contrast(LIGHT[k], bg), `${LIGHT[k]} on ${bg}`).toBeGreaterThanOrEqual(lightMin)
      for (const bg of ['#18191D', '#0E0F11', '#1E2025']) expect(contrast(DARK[k], bg), `${DARK[k]} on ${bg}`).toBeGreaterThanOrEqual(4.5)
    })
  }
  it('金字色碼鎖定（喬安那拍板 B）', () => {
    expect(LIGHT['wx-metal']).toBe('#D49B00')
    expect(DARK['wx-metal']).toBe('#F5C518')
  })
  it('金＝暖黃深琥珀、土＝焦糖褐：色相落在暖色區，且兩者一眼分得出來；白底沒有淡黃字（亮度 ≤ 0.45）', () => {
    for (const theme of [LIGHT, DARK]) {
      const metal = hsl(theme['wx-metal'])
      const earth = hsl(theme['wx-earth'])
      expect(metal.h).toBeGreaterThanOrEqual(35)
      expect(metal.h).toBeLessThanOrEqual(55)
      expect(earth.h).toBeGreaterThanOrEqual(15)
      expect(earth.h).toBeLessThan(35)
      expect(metal.h - earth.h).toBeGreaterThanOrEqual(10)
      expect(metal.s).toBeGreaterThan(0.5)
    }
    expect(hsl(LIGHT['wx-metal']).l).toBeLessThanOrEqual(0.45)
  })
  it('v1.2.1 金土拉開：金字色相 ≥ 43°、土 ≤ 25°，相差 ≥ 20°；金填色為亮金黃', () => {
    for (const theme of [LIGHT, DARK]) {
      expect(hsl(theme['wx-metal']).h).toBeGreaterThanOrEqual(43)
      expect(hsl(theme['wx-earth']).h).toBeLessThanOrEqual(25)
      expect(hsl(theme['wx-metal']).h - hsl(theme['wx-earth']).h).toBeGreaterThanOrEqual(20)
      const fill = hsl(theme['wx-metal-fill'])
      expect(fill.h).toBeGreaterThanOrEqual(40)
      expect(fill.h).toBeLessThanOrEqual(52)
      expect(fill.s).toBeGreaterThan(0.85)
      expect(fill.l).toBeGreaterThan(0.45)
      // 填色和土要一眼分開：亮度差 ≥ 3:1
      expect(contrast(theme['wx-metal-fill'], theme['wx-earth'])).toBeGreaterThanOrEqual(theme === LIGHT ? 3 : 1.8)
    }
    // 深色模式亮金填色在三種深底都 ≥ 3:1（圖形元素門檻）
    for (const bg of ['#18191D', '#0E0F11', '#1E2025']) expect(contrast(DARK['wx-metal-fill'], bg)).toBeGreaterThanOrEqual(3)
  })
  it('WX_FILL：金指向 --wx-metal-fill，其餘與 WX_COLOR 相同', () => {
    expect(WX_FILL).toEqual({ ...WX_COLOR, 金: 'var(--wx-metal-fill)' })
  })
  it('WX_COLOR 只引用 --wx-* 變數，不另寫色碼', () => {
    expect(WX_COLOR).toEqual({ 木: 'var(--wx-wood)', 火: 'var(--wx-fire)', 土: 'var(--wx-earth)', 金: 'var(--wx-metal)', 水: 'var(--wx-water)' })
  })
  it('DESIGN.md 色表與 index.css 同步', () => {
    const md = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8')
    const names = { 'wx-wood': '木', 'wx-fire': '火', 'wx-earth': '土', 'wx-metal': '金', 'wx-water': '水' } as const
    for (const k of KEYS) expect(md).toMatch(new RegExp(`\\| ${names[k]} \\| \`${LIGHT[k]}\` \\| \`${DARK[k]}\` \\|`, 'i'))
  })
})
