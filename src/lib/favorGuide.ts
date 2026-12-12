/**
 * 喜用神日常小建議：純規則文案庫（5 五行 × 3 面向 × 2 極性），不呼叫 LLM。
 * 用神 → 工作節奏（補）、喜神 → 人際能量（補）、忌神 → 生活習慣（收）。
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

export const UNKNOWN_TIME_NOTE = '出生時辰不明，僅供參考'

export interface GuideTip {
  facet: Facet
  element: WuXing
  polarity: Polarity
  text: string
}

export function favorGuide(s: Pick<StrengthResult, 'yong' | 'xi' | 'ji'>, hasTime: boolean): { tips: GuideTip[]; note: string | null } {
  const plan: [Facet, WuXing, Polarity][] = [
    ['工作節奏', s.yong, 'favorable'],
    ['人際能量', s.xi, 'favorable'],
    ['生活習慣', s.ji, 'unfavorable'],
  ]
  return {
    tips: plan.map(([facet, element, polarity]) => ({ facet, element, polarity, text: FAVOR_GUIDE[element][facet][polarity] })),
    note: hasTime ? null : UNKNOWN_TIME_NOTE,
  }
}
