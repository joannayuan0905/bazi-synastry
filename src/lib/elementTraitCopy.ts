/**
 * 五行分布白話性格說明：純規則文案（5 五行 × 偏旺／偏弱／均衡 = 15 組），不呼叫 LLM。
 * 狀態門檻沿用 rules.ts 的 WEAK_SHARE／STRONG_SHARE。
 */
import { STRONG_SHARE, WEAK_SHARE, type WuXing } from './rules'

export type ElementLevel = 'high' | 'low' | 'balanced'

export const ELEMENT_LEVEL_LABEL: Record<ElementLevel, string> = {
  high: '偏旺',
  low: '偏弱',
  balanced: '均衡',
}

export const ELEMENT_TRAIT_COPY: Record<WuXing, Record<ElementLevel, string>> = {
  木: {
    high: '想法多、愛往前衝，計畫開得快，但容易同時開太多線，收尾比較吃力。',
    low: '比較少主動開新局，習慣照既有方式做，遇到要拍板時容易猶豫。',
    balanced: '有想做的事也願意配合別人，計畫開得出來，也收得回來。',
  },
  火: {
    high: '點子快、反應直接，急起來容易一口氣衝太快，事後才覺得累。',
    low: '做事偏向冷靜觀望，不愛硬撐場面，但容易拖到最後一刻才啟動。',
    balanced: '該表達時說得出口，冷靜下來也能收住脾氣，節奏算穩。',
  },
  土: {
    high: '穩重可靠，答應的事會做到，但習慣照舊，要改變時比較固執。',
    low: '想法跳得快、彈性大，但作息和計畫容易鬆散，需要外在提醒。',
    balanced: '做事有自己的步調，扛得住責任，也不至於死守老方法。',
  },
  金: {
    high: '果斷、講規矩，標準訂得高，對人對己容易顯得嚴格或不講情面。',
    low: '個性隨和好商量，但遇到要拒絕或下決定時，容易拖著不講。',
    balanced: '有原則也願意讓步，該說不的時候說得出口，不會太硬。',
  },
  水: {
    high: '腦筋靈活、很會察言觀色，但容易想太多，情緒跟著心思起伏。',
    low: '做事直來直往、比較少轉彎，遇到臨時變化時容易一下卡住。',
    balanced: '能想得深也能動手做，遇到變化會調整，不太鑽牛角尖。',
  },
}

/** 命盤裡幾乎沒有這個五行時（< 1%）補的一句 */
export const ZERO_NOTE = '命盤裡幾乎沒有這個五行，可以靠後天習慣補。'

/** 永遠回傳三態之一：0% 必為 low，NaN／非數字 fallback balanced */
export function elementLevel(share: number): ElementLevel {
  if (typeof share !== 'number' || !Number.isFinite(share)) return 'balanced'
  if (share < WEAK_SHARE) return 'low'
  if (share > STRONG_SHARE) return 'high'
  return 'balanced'
}

export function elementTrait(el: WuXing, share: number): { level: ElementLevel; label: string; text: string; note: string | null } {
  const level = elementLevel(share)
  return {
    level,
    label: ELEMENT_LEVEL_LABEL[level],
    text: ELEMENT_TRAIT_COPY[el][level],
    note: level === 'low' && share < 0.01 ? ZERO_NOTE : null,
  }
}
