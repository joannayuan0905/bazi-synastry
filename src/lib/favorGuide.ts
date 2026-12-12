/**
 * 喜用神日常小建議：純規則文案庫，不呼叫 LLM。
 *  - FAVOR_GUIDE（5 五行 × 3 面向 × 2 極性）：本命性格與關係視角仍在引用，保留不動。
 *  - favorSummary（v1.2）：喜用神卡片用「一段白話總結＋依身強／身弱／中和唯一一組 3–5 條做法」，UI 不再顯示面向分類。
 */
import type { WuXing } from './rules'
import type { StrengthResult } from './strength'

export const FACETS = ['工作節奏', '人際能量', '生活習慣'] as const
export type Facet = (typeof FACETS)[number]
export type Polarity = 'favorable' | 'unfavorable'

export const FAVOR_GUIDE: Record<WuXing, Record<Facet, Record<Polarity, string>>> = {
  木: {
    工作節奏: {
      favorable: '每週一花 10 分鐘寫下這週要推進的一件事，做完就打勾，讓進度看得見。',
      unfavorable: '同時開太多計畫時先砍掉一件，只留最重要的兩件往前推。',
    },
    人際能量: {
      favorable: '約朋友一起學新東西或散步，讓關係跟著一起成長。',
      unfavorable: '對方沒開口問，就先聽、不急著幫他規劃下一步。',
    },
    生活習慣: {
      favorable: '多接觸綠色植物：早上散步一小段，或在桌上放一盆小盆栽。',
      unfavorable: '睡前一小時停止排新計畫，別讓「再多做一件」的衝勁吃掉休息。',
    },
  },
  火: {
    工作節奏: {
      favorable: '把成果說出來：每週向同事或主管簡短分享一次進度。',
      unfavorable: '情緒上來時先別回訊息，等 20 分鐘再決定要不要說。',
    },
    人際能量: {
      favorable: '主動表達欣賞，一句具體的稱讚就能讓互動熱起來。',
      unfavorable: '熱鬧的行程一週排一個就好，留一晚給自己安靜充電。',
    },
    生活習慣: {
      favorable: '多曬太陽，做會讓身體發熱的運動，例如快走、跳舞。',
      unfavorable: '少熬夜、少辛辣與咖啡因，晚上把燈光調暗一點。',
    },
  },
  土: {
    工作節奏: {
      favorable: '建立固定流程或檢查清單，讓事情一步一步落地。',
      unfavorable: '手上同時超過三件事，就主動請人分擔一件，別全部自己扛。',
    },
    人際能量: {
      favorable: '當那個守約、準時的人；和重要的人約好固定的見面或通話時間。',
      unfavorable: '不必每次都當和事佬，偶爾讓別人自己處理他們的問題。',
    },
    生活習慣: {
      favorable: '三餐定時、作息規律，週末動手做一頓飯或整理一下家裡。',
      unfavorable: '每坐一小時起身走動一下，也定期清掉用不到的東西。',
    },
  },
  金: {
    工作節奏: {
      favorable: '收工前排好明天最重要的三件事，做決定時給自己設期限。',
      unfavorable: '標準放寬一點，先完成再求完美；對同事的要求說得軟一些。',
    },
    人際能量: {
      favorable: '練習清楚說「好」和「不好」，界線明確反而讓人放心。',
      unfavorable: '指正別人之前先說一句肯定，避免話太直讓人覺得被否定。',
    },
    生活習慣: {
      favorable: '定期整理桌面與衣櫃，讓環境簡潔有條理。',
      unfavorable: '別對自己太嚴格，行程裡留一段沒有目標的空白時間。',
    },
  },
  水: {
    工作節奏: {
      favorable: '排一段不被打擾的思考時間，先把想法寫下來再整理成方案。',
      unfavorable: '想太多時設個決定期限，時間到就先選一個開始做。',
    },
    人際能量: {
      favorable: '多聽多聊，和不同領域的人交流能帶來新點子。',
      unfavorable: '別在訊息裡反覆揣測對方的意思，有疑問就直接問一句。',
    },
    生活習慣: {
      favorable: '多喝水，有空到水邊走走，睡前留一點時間放空。',
      unfavorable: '少滑手機到深夜，資訊吃太多時就出門動一動。',
    },
  },
}

export const UNKNOWN_TIME_NOTE = '出生時辰不明，喜用神與做法僅供參考'

export type StrengthType = '身弱' | '身強' | '中和'

export const ACTION_HEADING: Record<StrengthType, string> = {
  身弱: '身弱的人可以這麼做：',
  身強: '身強的人可以這麼做：',
  中和: '能量中和的人可以這麼做：',
}

/** 補用神／喜神的日常做法（每條 ≤ 32 字） */
export const BOOST_ACTION: Record<WuXing, [string, string]> = {
  木: ['早上散步十分鐘，或在辦公桌放一盆小植物。', '每週一寫下這週要推進的一件事，做完就打勾。'],
  火: ['早上出門曬 10 分鐘太陽，或快走流點汗。', '每週跟主管或同事簡短分享一次進度。'],
  土: ['三餐定時、固定時間上床，作息先穩下來。', '手上的事列成檢查清單，一步一步做完。'],
  金: ['每天收工前整理桌面，列好明天要做的三件事。', '想拒絕時直接說「這次不行」，不用拐彎。'],
  水: ['每天留 30 分鐘不被打擾，先把想法寫下來。', '多喝水，下班到河堤或公園走一段放空。'],
}

/** 忌神偏多時要收的習慣（每條 ≤ 32 字） */
export const AVOID_ACTION: Record<WuXing, string> = {
  木: '同時開太多計畫時，先砍掉一件再往前推。',
  火: '情緒上來時先別回訊息，等 20 分鐘再決定。',
  土: '手上超過三件事，就主動請同事分擔一件。',
  金: '別對自己太嚴格，行程裡留一段沒目標的空白。',
  水: '想太多時設個決定期限，時間到就先選一個。',
}

/** 依身強弱的節奏建議（每條 ≤ 32 字） */
export const RHYTHM_ACTION: Record<StrengthType, string> = {
  身弱: '待辦清單每天只抓 3 件最重要的，累了先休息。',
  身強: '多接需要動手的任務，把多出來的力氣用在產出上。',
  中和: '維持現在的作息，一次只調整一個小習慣就好。',
}

export interface FavorAction {
  text: string
  /** 對應的五行（節奏建議沒有） */
  element: WuXing | null
  kind: 'boost' | 'avoid' | 'rhythm'
}

/** 白話總結的片段：字串或「五行＋角色」，UI 依此套五行色 */
export type SummaryPart = string | { element: WuXing; role: '用神' | '喜神' | '忌神' }

export interface FavorSummary {
  type: StrengthType
  summary: SummaryPart[]
  heading: string
  actions: FavorAction[]
  note: string | null
}

const toType = (v: string): StrengthType => (v === '身強' || v === '身弱' ? v : '中和')

export const summaryText = (parts: SummaryPart[]) => parts.map((p) => (typeof p === 'string' ? p : `${p.element}（${p.role}）`)).join('')

/** 依「主用神 2 條 → 喜神 1 條 → 忌神 1 條 → 身強弱節奏 1 條」選取，去重後固定 3–5 條 */
export function favorSummary(s: Pick<StrengthResult, 'yong' | 'xi' | 'ji' | 'verdict'>, hasTime: boolean): FavorSummary {
  const type = toType(s.verdict)
  const y = { element: s.yong, role: '用神' } as const
  const x = { element: s.xi, role: '喜神' } as const
  const j = { element: s.ji, role: '忌神' } as const
  const twoFavor: SummaryPart[] = s.xi === s.yong ? [y] : [y, '和', x]
  const summary: SummaryPart[] =
    type === '身弱'
      ? ['你的命盤目前偏身弱，能量底子比較薄，最需要', ...twoFavor, '來幫你充電提氣；', j, '已經夠重，再加壓容易覺得喘不過氣。']
      : type === '身強'
        ? ['你的命盤目前偏身強，能量底子夠足，適合靠', ...twoFavor, '把多出來的力氣用出去；', j, '再加只會更滿，容易變得固執或過勞。']
        : ['你的命盤能量算平衡，', ...twoFavor, '是讓你更順手的加分項；', j, '多了容易打破平衡，留意別過量。']
  const raw: FavorAction[] = [
    { text: BOOST_ACTION[s.yong][0], element: s.yong, kind: 'boost' },
    { text: BOOST_ACTION[s.yong][1], element: s.yong, kind: 'boost' },
    { text: BOOST_ACTION[s.xi][0], element: s.xi, kind: 'boost' },
    { text: AVOID_ACTION[s.ji], element: s.ji, kind: 'avoid' },
    { text: RHYTHM_ACTION[type], element: null, kind: 'rhythm' },
  ]
  const seen = new Set<string>()
  const actions = raw.filter((a) => (seen.has(a.text) ? false : (seen.add(a.text), true))).slice(0, 5)
  return { type, summary, heading: ACTION_HEADING[type], actions, note: hasTime ? null : UNKNOWN_TIME_NOTE }
}
