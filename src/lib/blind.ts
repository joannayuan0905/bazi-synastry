/**
 * 盲測合盤的去識別化輸出（純函式，不碰 DOM；Phase 2 Worker 直接 import）。
 * 輸入兩份命盤，輸出只含：關係標籤、分數、一句話、「你們年柱與月柱有沖」句型、粗分級的五行。
 * 不含任何干、支、十神、日主、生日；明細只讀 ScoreItem 的結構欄位（柱位、規則），不讀含干支的 label。
 */
import { ENGINE_VERSION, PILLAR_LABEL, controls, generates, type Chart, type PillarKey } from './bazi'
import { RELATION_VERB } from './relations'
import { STRONG_SHARE, WEAK_SHARE, WU_XING, type WuXing } from './rules'
import { analyzePair, type ScoreItem } from './synastry'

export type EnergyLevel = 1 | 2 | 3 | 4
export type ResonanceStatus = '互補' | '共振' | '同缺' | '平衡'

export interface BlindResult {
  engineVersion: number
  /** 例如「火土相生・默契拍檔」 */
  label: string
  /** 標籤開頭的兩個五行（兩人合計最旺的兩行），供上色 */
  elements: [WuXing, WuXing]
  score: number
  /** 一句話 */
  summary: string
  /** 只有「你們〇柱與〇柱有沖／合／刑／害」句型 */
  details: string[]
  /** 兩人合計的五行共鳴（0–100） */
  resonance: { element: WuXing; status: ResonanceStatus; value: number }[]
  /** 粗分四級的五行能量（1 偏弱 … 4 偏旺），不給精確比例 */
  energy: { self: Record<WuXing, EnergyLevel>; other: Record<WuXing, EnergyLevel> }
  tips: { sync: string; friction: string }
  /** 同一柱同時有「合」與「沖」時的白話說明（只寫柱位，不寫干支）；沒有則為 null */
  coexist: string | null
}

const ORDER: PillarKey[] = ['year', 'month', 'day', 'time']

const ARCHETYPES = {
  默契拍檔: '想法容易靠攏，相處起來不太費力；有共識時一起前進特別順。',
  火花拍檔: '彼此吸引也常有火花，合得來的地方很合，卡住時記得先停一下。',
  自在同伴: '沒有太強的拉扯，相處自在，慢慢累積默契就很舒服。',
  磨合搭檔: '有合拍也有摩擦，多說一句心裡的想法，能少很多誤會。',
  慢熟之交: '一開始不一定一拍即合，給彼此多一點時間會越來越熟。',
  挑戰組合: '節奏差異比較大，先講好分工與底線，反而能互相補位。',
} as const

const FRICTION: Record<'沖' | '刑' | '害', string> = {
  沖: '有沖代表某些地方出發點相反，意見不同時先確認目標一致，再談做法。',
  刑: '有刑代表容易在小事上互相較勁，語氣放軟一點會順很多。',
  害: '有害代表容易累積小誤會，有不舒服就早點說開。',
}

function archetype(score: number, tension: number): keyof typeof ARCHETYPES {
  const hot = tension >= 8
  if (score >= 75) return hot ? '火花拍檔' : '默契拍檔'
  if (score >= 60) return hot ? '磨合搭檔' : '自在同伴'
  return hot ? '挑戰組合' : '慢熟之交'
}

/** 兩人合計最旺的兩行，依相生／相剋方向排序：火土相生、木土相成 */
function elementPair(self: Chart, other: Chart): { elements: [WuXing, WuXing]; head: string } {
  const [x, y] = [...WU_XING].sort((p, q) => self.shares[q] + other.shares[q] - (self.shares[p] + other.shares[p]))
  if (generates(y) === x) return { elements: [y, x], head: `${y}${x}相生` }
  if (generates(x) === y) return { elements: [x, y], head: `${x}${y}相生` }
  return controls(x) === y ? { elements: [x, y], head: `${x}${y}相成` } : { elements: [y, x], head: `${y}${x}相成` }
}

const level = (s: number): EnergyLevel => (s < WEAK_SHARE ? 1 : s < 0.2 ? 2 : s <= STRONG_SHARE ? 3 : 4)
const levels = (c: Chart) => Object.fromEntries(WU_XING.map((el) => [el, level(c.shares[el])])) as Record<WuXing, EnergyLevel>

/** 一條干支明細 → 去識別化句子（柱位排序後書寫，不透露哪一方是哪一柱） */
function sentence(it: ScoreItem): string | null {
  if (!it.pillars || !it.rule || it.rule === 'dayMaster') return null
  const verb = RELATION_VERB[it.rule as keyof typeof RELATION_VERB]
  if (!verb) return null
  const [p, q] = [...it.pillars].sort((m, n) => ORDER.indexOf(m) - ORDER.indexOf(n))
  // label 只取「（兼刑）」這段，字元限定為合沖害刑
  const also = /（兼([合沖害刑、]+)）$/.exec(it.label)?.[0] ?? ''
  return `你們${PILLAR_LABEL[p]}與${PILLAR_LABEL[q]}有${verb}${also}`
}

const joinEls = (els: WuXing[]) => els.join('與')

const PILLAR_PRIORITY = ['日柱', '月柱', '年柱', '時柱'] as const

/**
 * 明細句子裡，同一柱同時出現「合」與「沖」→ 補一句白話說明為何並存（純函式，只讀句子、不碰干支）。
 * 常見情形：兩人日柱「天干相合、地支相沖」，畫面上會同時看到「日柱有合」和「日柱有沖」。
 */
export function coexistNote(details: string[]): string | null {
  const parsed = details.flatMap((d) => {
    const m = /^你們(.柱)與(.柱)有(.)(?:（兼([^）]+)）)?$/.exec(d)
    return m ? [{ pillars: [m[1], m[2]], verbs: [m[3], ...(m[4]?.split('、') ?? [])] }] : []
  })
  const hit = PILLAR_PRIORITY.find((p) => {
    const mine = parsed.filter((x) => x.pillars.includes(p))
    return mine.some((x) => x.verbs.includes('合')) && mine.some((x) => x.verbs.includes('沖'))
  })
  return hit
    ? `你們的${hit}同時有「合」也有「沖」，並不矛盾：每一柱分成上下兩半（天干、地支），兩半各自作用。上半偏想法與態度，下半偏生活與步調，所以可能聊得來、生活節奏卻容易撞。`
    : null
}

export function blindResult(self: Chart, other: Chart): BlindResult {
  const r = analyzePair({ id: 'self', name: '你', chart: self }, { id: 'other', name: '對方', chart: other })
  const rel = r.items.filter((it) => it.kind !== 'cap')
  const tension = rel.filter((it) => it.points < 0 && it.pillars).reduce((s, it) => s - it.points, 0)

  const details = [
    ...new Set(
      rel
        .filter((it) => it.pillars)
        .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
        .map(sentence)
        .filter((x): x is string => x !== null),
    ),
  ]

  const { elements, head } = elementPair(self, other)
  const type = archetype(r.score, tension)

  const resonance = WU_XING.map((element) => {
    const a = self.shares[element]
    const b = other.shares[element]
    const status: ResonanceStatus =
      (a < WEAK_SHARE && b > STRONG_SHARE) || (b < WEAK_SHARE && a > STRONG_SHARE)
        ? '互補'
        : a > STRONG_SHARE && b > STRONG_SHARE
          ? '共振'
          : a < WEAK_SHARE && b < WEAK_SHARE
            ? '同缺'
            : '平衡'
    return { element, status, value: Math.round(Math.min(1, (a + b) / 2 / 0.4) * 100) }
  })

  const give = r.complements.filter((c) => c.giver === '你').map((c) => c.element)
  const get = r.complements.filter((c) => c.giver === '對方').map((c) => c.element)
  const sync = give.length || get.length
    ? `${[give.length ? `你補對方的${joinEls(give)}` : '', get.length ? `對方補你的${joinEls(get)}` : ''].filter(Boolean).join('、')}，合作時容易互補盲區。`
    : rel.some((it) => it.pillars && it.points > 0)
      ? '你們的四柱之間有合，想法容易靠攏，一起做事默契自然。'
      : '沒有明顯的五行互補，多聊聊彼此的習慣，默契會慢慢長出來。'

  const worst = rel.filter((it) => it.pillars && it.points < 0).sort((a, b) => a.points - b.points)[0]
  const verb = worst?.rule ? RELATION_VERB[worst.rule as keyof typeof RELATION_VERB] : undefined
  const friction =
    verb && verb !== '合'
      ? FRICTION[verb]
      : r.sharedLack.length
        ? `你們都比較缺${joinEls(r.sharedLack)}，相關的事情可以找外援。`
        : '沒有明顯的摩擦點，偶爾留意彼此節奏不同就好。'

  return {
    engineVersion: ENGINE_VERSION,
    label: `${head}・${type}`,
    elements,
    score: r.score,
    summary: ARCHETYPES[type],
    details,
    resonance,
    energy: { self: levels(self), other: levels(other) },
    tips: { sync, friction },
    coexist: coexistNote(details),
  }
}

/* ───────────── 落地頁輸入 ───────────── */

export type BirthDigits = { ok: true; date: string } | { ok: false; error: string }

/** 8 碼數字生日 → YYYY-MM-DD；7/9 碼、不存在的日期、超出 1901–2099 都回傳錯誤訊息 */
export function parseBirthDigits(input: string): BirthDigits {
  const s = input.replace(/\D/g, '')
  if (s.length !== 8) return { ok: false, error: `請輸入 8 碼數字（目前 ${s.length} 碼），例如 19950315` }
  const y = Number(s.slice(0, 4))
  const m = Number(s.slice(4, 6))
  const d = Number(s.slice(6, 8))
  if (y < 1901 || y > 2099) return { ok: false, error: '年份請介於 1901–2099' }
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (m < 1 || m > 12 || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return { ok: false, error: '沒有這一天，請再確認月份和日期' }
  return { ok: true, date: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` }
}

/** 時辰選項只顯示鐘點（不寫地支）；晚子時與早子時分開，避免日柱算錯 */
export const BLIND_HOURS: { value: string; label: string }[] = [
  { value: '00:30', label: '00:00–00:59' },
  ...Array.from({ length: 11 }, (_, i) => {
    const h = 1 + i * 2
    const p = (n: number) => String(n).padStart(2, '0')
    return { value: `${p(h + 1)}:00`, label: `${p(h)}:00–${p(h + 1)}:59` }
  }),
  { value: '23:30', label: '23:00–23:59' },
]
