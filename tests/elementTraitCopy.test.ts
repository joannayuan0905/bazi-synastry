import { describe, expect, it } from 'vitest'
import { ELEMENT_TRAIT_COPY, ZERO_NOTE, elementLevel, elementTrait } from '../src/lib/elementTraitCopy'
import { STRONG_SHARE, WEAK_SHARE, WU_XING } from '../src/lib/rules'

describe('五行白話性格說明 elementTraitCopy', () => {
  it('15 組文案齊全且互不重複', () => {
    const all = WU_XING.flatMap((el) => (['high', 'low', 'balanced'] as const).map((l) => ELEMENT_TRAIT_COPY[el][l]))
    expect(all).toHaveLength(15)
    expect(new Set(all).size).toBe(15)
    for (const t of all) expect(t.trim().length).toBeGreaterThan(10)
  })
  it('D-1：0%、100%、門檻邊界與 NaN 永遠回傳三態之一', () => {
    expect(elementLevel(0)).toBe('low')
    expect(elementLevel(1)).toBe('high')
    expect(elementLevel(WEAK_SHARE)).toBe('balanced')
    expect(elementLevel(STRONG_SHARE)).toBe('balanced')
    expect(elementLevel(Number.NaN)).toBe('balanced')
    expect(elementLevel(Infinity)).toBe('balanced')
    for (const el of WU_XING) {
      const z = elementTrait(el, 0)
      expect(z).toMatchObject({ level: 'low', label: '偏弱', note: ZERO_NOTE })
      expect(z.text).toBe(ELEMENT_TRAIT_COPY[el].low)
      expect(elementTrait(el, 1)).toMatchObject({ level: 'high', label: '偏旺', note: null })
      expect(elementTrait(el, 0.2)).toMatchObject({ level: 'balanced', label: '均衡', note: null })
    }
  })
})
