/**
 * 喜用神日常小建議：純規則文案庫，不呼叫 LLM。
 *  - FAVOR_GUIDE（5 五行 × 3 面向 × 2 極性）：本命性格與關係視角仍在引用，保留不動。
 *  - favorSummary（v1.2）：喜用神卡片用「一段白話總結（2–3 句）＋依身強／身弱／中和唯一一組 3–5 條做法」，UI 不再顯示面向分類。
 *  - lifeGuide（v1.2.1）：喜用神／忌神的後天生活對應（工作產業、合作夥伴、人際與伴侶、日常環境），只講可以自己調整的選擇。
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
      unfavorable: '雜事堆上來時先挑出能交出去的，別全部自己扛。',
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
      favorable: '收工前寫下明天的第一件事，做決定時給自己設期限。',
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

/**
 * 補用神／喜神的日常做法（每條 ≤ 32 字）。
 * v1.2.1：與本命性格、流年健康、後天生活對應各自分工，句子不跨區塊重複（tests/crossBlockDedup.test.ts）。
 */
export const BOOST_ACTION: Record<WuXing, [string, string]> = {
  木: ['午休走到有樹的地方繞一圈，或桌上養一盆綠植。', '每週挑一項新技能練一點，進度記在手機備忘。'],
  火: ['上午找空檔到戶外曬太陽，讓身體先熱起來。', '完成一件事就跟夥伴講一聲，讓成果被看見。'],
  土: ['三餐和上床時間固定下來，週末也別差太多。', '重複的工作寫成步驟表，照表做比較不耗神。'],
  金: ['下班前把桌面清空，隔天一坐下就能開工。', '答應前先想清楚，做不到就直接說「這次不行」。'],
  水: ['一週排兩個不開會的時段，專心把事情想透。', '隨身帶水壺，下班繞去河堤或公園走一段。'],
}

/** 忌神偏多時要收的習慣（每條 ≤ 32 字） */
export const AVOID_ACTION: Record<WuXing, string> = {
  木: '新計畫想開時先記進清單，等手上這件收尾再說。',
  火: '情緒上來先不回訊息，隔一段時間再決定。',
  土: '別把別人的工作默默接過來，該分出去就分。',
  金: '標準先放到八成就交出去，細節之後再修。',
  水: '資訊看到一個段落就停，先選一個方向動手。',
}

/** 依身強弱的節奏建議（每條 ≤ 32 字） */
export const RHYTHM_ACTION: Record<StrengthType, string> = {
  身弱: '每天只認領最重要的事，體力見底就先收工。',
  身強: '多接需要動手的任務，把多出來的力氣用在產出上。',
  中和: '維持現在的作息，一次只調整一個小習慣就好。',
}

/** 白話總結用：補這個五行的具體方式（接在「…來充電，」之後） */
export const ELEMENT_CHARGE: Record<WuXing, string> = {
  木: '學新東西、多接觸綠意',
  火: '曬太陽、把成果說出來',
  土: '固定作息、按步驟做事',
  金: '整理環境、把界線說清楚',
  水: '安靜思考、到水邊走走',
}

/** 白話總結用：忌神五行在日常裡的樣子 */
export const ELEMENT_DRAIN: Record<WuXing, string> = {
  木: '同時開太多新計畫',
  火: '熬夜和衝動決定',
  土: '什麼都往自己身上攬',
  金: '過度挑剔的標準',
  水: '資訊爆量和反覆空想',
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
  // 白話總結固定 2–3 句：能量底色 → 用神／喜神怎麼補 → 忌神少碰什麼（V1_2 §2.2）
  const summary: SummaryPart[] =
    type === '身弱'
      ? ['你的命盤目前偏身弱，能量底子比較薄，衝刺之後容易後勁不足。最需要', ...twoFavor, `來充電提氣，${ELEMENT_CHARGE[s.yong]}最能幫你補回來。`, j, `已經夠重，再加壓容易喘不過氣；像是${ELEMENT_DRAIN[s.ji]}，能少就少。`]
      : type === '身強'
        ? ['你的命盤目前偏身強，能量底子夠足，閒下來反而容易悶。適合靠', ...twoFavor, `把多出來的力氣用出去，${ELEMENT_CHARGE[s.yong]}都是好出口。`, j, `再加只會更滿，容易變得固執或過勞；像是${ELEMENT_DRAIN[s.ji]}，要懂得收。`]
        : ['你的命盤能量算平衡，多數時候進退有度。', ...twoFavor, `是讓你更順手的加分項，${ELEMENT_CHARGE[s.yong]}可以多安排。`, j, `多了容易打破平衡；像是${ELEMENT_DRAIN[s.ji]}，留意別過量。`]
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

/** 白話總結的句數（以「。！？」斷句），測試與 UI 共用 */
export const sentencesOf = (text: string): string[] =>
  text
    .split(/(?<=[。！？])/)
    .map((x) => x.trim())
    .filter(Boolean)

/* ───────────── v1.2.1：喜用神／忌神的後天生活對應 ───────────── */

export const LIFE_FACETS = ['work', 'partner', 'relation', 'daily'] as const
export type LifeFacet = (typeof LIFE_FACETS)[number]
export const LIFE_FACET_LABEL: Record<LifeFacet, string> = {
  work: '適合的工作與產業方向',
  partner: '適合共事的同事與合作夥伴',
  relation: '人際與伴侶相處的互補提示',
  daily: '日常環境與小選擇',
}

/**
 * 每個五行 × 4 面向 × 補（喜用）／避（忌）。
 * 只寫後天可以自己調整的選擇（工作、合作對象、相處方式、環境與習慣），不談家庭出身或任何改不了的條件。
 */
export const LIFE_GUIDE: Record<WuXing, Record<'boost' | 'avoid', Record<LifeFacet, string>>> = {
  木: {
    boost: {
      work: '適合能持續成長、累積作品的行業，例如教育訓練、內容出版、園藝景觀、新創產品；挑有學習資源的團隊。',
      partner: '找願意分享知識、有長期規劃的同事合作，跟會帶新人的前輩共事最能拉你一把。',
      relation: '跟伴侶或朋友一起報課、爬山、規劃旅行，一起「長出新東西」的相處最能補你的元氣。',
      daily: '座位和家裡多放植物、選木質家具，挑住處時離公園近一點，早上走一段路再進辦公室。',
    },
    avoid: {
      work: '少接一次開好幾條戰線、方向一直改的專案；新點子先排隊，手上的做完再開。',
      partner: '跟野心很大、什麼都想做的夥伴合作時，先講好範圍和先後順序，免得被拖著一起擴張。',
      relation: '別急著替身邊的人規劃下一步，對方沒問就先聽；相處裡給彼此留一點各自的空間。',
      daily: '書單和課程別一直加購，買新的之前先把手上那一門上完。',
    },
  },
  火: {
    boost: {
      work: '適合需要表達與曝光的工作，例如行銷公關、業務簡報、講師、餐飲、影音內容；有舞台的位置最能讓你發光。',
      partner: '找熱情、反應快、會給即時回饋的夥伴，跟願意當面稱讚人的主管共事比較有幹勁。',
      relation: '主動約伴侶或朋友去熱鬧的地方吃飯看展，把欣賞直接說出口，關係會更熱絡。',
      daily: '室內燈光調亮一點、多用暖色系，運動挑會流汗的快走、舞蹈或球類。',
    },
    avoid: {
      work: '避開長期高壓、靠情緒硬衝的環境；重要決定隔一晚再拍板。',
      partner: '跟脾氣急、愛搶話的夥伴合作時，約好用文字確認結論，別在氣頭上爭。',
      relation: '起爭執時先暫停一下再回話，重要的事別用激動的語氣講。',
      daily: '晚餐少辛辣、下午之後不碰咖啡，睡前一小時把螢幕亮度調低。',
    },
  },
  土: {
    boost: {
      work: '適合重視穩定與流程的工作，例如營運管理、行政人資、不動產、品質管理、照護服務；制度清楚的公司最能讓你安心。',
      partner: '找守時、說到做到、做事有步驟的夥伴合作，跟這種人一起推進最讓你放心。',
      relation: '跟伴侶或朋友約固定的見面時間，例如每週同一天吃飯，穩定的節奏比驚喜更能補你。',
      daily: '環境保持整潔、多用大地色系；學幾道拿手菜或照顧一盆植物，讓生活有踏實感。',
    },
    avoid: {
      work: '避開所有雜事都往你身上堆的位置；流程卡住時先找人一起拆，不要一個人悶著扛。',
      partner: '跟只想求穩、不願改變的夥伴合作時，主動排好檢討時間，免得事情原地踏步。',
      relation: '朋友之間的爭執不必每次都出面調停，讓他們自己談開。',
      daily: '少久坐、少囤東西，換季時把用不到的物品清出去，空間鬆了心也跟著鬆。',
    },
  },
  金: {
    boost: {
      work: '適合講規則與精準的工作，例如財務金融、法務合規、工程技術、品管稽核、精密製造；分工清楚的團隊最順手。',
      partner: '找講話直接、標準清楚、會把醜話說在前面的夥伴，彼此不用猜比較省力。',
      relation: '跟伴侶或朋友把期待和界線講清楚，例如家事怎麼分、什麼時候需要獨處，說開反而更親近。',
      daily: '定期整理衣櫃與抽屜，收納用白色或金屬色、越簡單越好；每週排兩次重量訓練或伸展。',
    },
    avoid: {
      work: '避開只看缺點、不斷挑錯的考核環境；交件先求完成，再求完美。',
      partner: '跟要求嚴格、批評多的夥伴共事時，先約好回饋方式，例如先講做得好的地方。',
      relation: '給意見前先說一句肯定，別用糾正代替關心。',
      daily: '週末行程別排得像軍事表，留半天沒有目標、想做什麼就做什麼。',
    },
  },
  水: {
    boost: {
      work: '適合需要資訊流動與思考的工作，例如研究分析、顧問、物流貿易、軟體資訊、旅遊業；能彈性安排時間的環境最適合你。',
      partner: '找視野廣、願意交流想法、不怕討論的夥伴，跟不同領域的人合作最容易冒出新點子。',
      relation: '跟伴侶或朋友深聊、一起旅行或去海邊走走，交換想法能讓你充飽電。',
      daily: '辦公位置選靠窗或通風的地方，家裡留一個安靜角落，睡前在那裡放空一下。',
    },
    avoid: {
      work: '避開訊息一直跳出來、資訊爆量的位置；想很久的事設一個決定期限。',
      partner: '跟點子多但不落地的夥伴合作時，每次討論都寫下「誰、何時、做什麼」。',
      relation: '心裡有疑問就直接問對方，不要自己在腦中演好幾種劇本。',
      daily: '睡前把手機放到房間外充電，滑社群先設好時間上限。',
    },
  },
}

export interface LifeItem {
  element: WuXing
  role: '用神' | '喜神' | '忌神'
  text: string
}

export interface LifeGuideFacet {
  key: LifeFacet
  label: string
  /** 用神（與不同五行的喜神）怎麼補 */
  boost: LifeItem[]
  /** 忌神怎麼避 */
  avoid: LifeItem
}

export interface LifeGuide {
  facets: LifeGuideFacet[]
  note: string | null
}

/** 喜用神／忌神 → 4 個後天生活面向（純規則；時辰不明加註僅供參考） */
export function lifeGuide(s: Pick<StrengthResult, 'yong' | 'xi' | 'ji'>, hasTime: boolean): LifeGuide {
  const favor: { element: WuXing; role: '用神' | '喜神' }[] = [{ element: s.yong, role: '用神' }]
  if (s.xi !== s.yong && s.xi !== s.ji) favor.push({ element: s.xi, role: '喜神' })
  return {
    facets: LIFE_FACETS.map((key) => ({
      key,
      label: LIFE_FACET_LABEL[key],
      boost: favor.map((f) => ({ ...f, text: LIFE_GUIDE[f.element].boost[key] })),
      avoid: { element: s.ji, role: '忌神', text: LIFE_GUIDE[s.ji].avoid[key] },
    })),
    note: hasTime ? null : UNKNOWN_TIME_NOTE,
  }
}

/* ───────────── O-5：分數顯示與時辰不明 ───────────── */

export const NO_TIME_SCORE_NOTE = '時辰不明，不顯示身強弱分數'

/**
 * 喜用神卡片標題列要顯示什麼（純函式）：時辰不明一律不給分數，只給提示。
 * 分數只由「這張命盤有沒有時辰」決定，不看任何先前的畫面狀態。
 */
export function strengthHeadline(s: Pick<StrengthResult, 'score'>, hasTime: boolean): { score: number | null; notice: string | null } {
  return hasTime ? { score: s.score, notice: null } : { score: null, notice: NO_TIME_SCORE_NOTE }
}
