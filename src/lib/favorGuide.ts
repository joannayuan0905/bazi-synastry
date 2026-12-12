/**
 * 喜用神日常小建議：純規則文案庫，不呼叫 LLM。
 *  - FAVOR_GUIDE（5 五行 × 3 面向 × 2 極性）：本命性格與關係視角仍在引用，保留不動。
 *  - yongshenGuide（v1.3 方向 A）：喜用神卡片的一句白話總結＋4 個生活場景（工作與產業、同事與合作、人際與伴侶、日常與環境），
 *    每個場景列用神／喜神「多靠近」與忌神「少碰」，只講後天可以自己調整的選擇。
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
export type FavorRole = '用神' | '喜神' | '忌神' | '仇神'

/** 一句總結用：忌神／仇神五行在日常裡的樣子（接在「少碰…的」之間） */
export const ELEMENT_DRAIN: Record<WuXing, string> = {
  木: '一直開新計畫',
  火: '熬夜和衝動',
  土: '什麼都往身上攬',
  金: '過度挑剔',
  水: '資訊爆量',
}

/** 白話總結的片段：字串或「五行＋角色」，UI 依此套五行色 */
export type SummaryPart = string | { element: WuXing; role: FavorRole }

export const SCENES = ['work', 'team', 'relation', 'daily'] as const
export type SceneKey = (typeof SCENES)[number]
export const SCENE_LABEL: Record<SceneKey, string> = {
  work: '工作與產業',
  team: '同事與合作',
  relation: '人際與伴侶',
  daily: '日常與環境',
}

/** 一條場景建議：粗體行動標題＋關鍵詞膠囊＋一句具體實作 */
export interface SceneAdvice {
  title: string
  chips: string[]
  tip: string
}

/**
 * 每個五行 × 4 場景 × 多靠近（喜用）／少碰（忌）。
 * 只寫後天可以自己調整的選擇（工作、合作對象、相處方式、環境與習慣），不談家庭出身或任何改不了的條件。
 */
export const SCENE_GUIDE: Record<WuXing, Record<'boost' | 'avoid', Record<SceneKey, SceneAdvice>>> = {
  木: {
    boost: {
      work: { title: '找能長期累積作品、有學習資源的團隊', chips: ['教育訓練', '內容出版', '園藝景觀', '新創產品'], tip: '每季挑一件成果放進作品集，看得到自己在長大。' },
      team: { title: '跟會帶人、願意分享的前輩共事', chips: ['資深導師', '讀書會夥伴', '長期規劃者'], tip: '每月約前輩吃一次午餐，帶一個卡住的問題去問。' },
      relation: { title: '一起學新東西、一起長出新習慣', chips: ['一起報課', '爬山健行', '規劃旅行'], tip: '和伴侶挑一門兩人都沒學過的課，每週一起去上。' },
      daily: { title: '讓綠意和木頭進到生活裡', chips: ['室內植物', '木質家具', '住近公園'], tip: '挑一盆好養的蕨類放在桌上，每週一固定澆水。' },
    },
    avoid: {
      work: { title: '少接方向一直改的多線專案', chips: ['同時開多案', '需求天天變'], tip: '新點子先記進待辦，手上這件結案再開。' },
      team: { title: '和什麼都想做的夥伴先講好範圍', chips: ['範圍一直擴張', '想到就加'], tip: '開工前列出這次不做的項目，雙方都看過再開始。' },
      relation: { title: '別急著替對方規劃下一步', chips: ['給太多建議', '催進度'], tip: '對方沒開口問，先回一句「你想怎麼做？」就好。' },
      daily: { title: '別一直加購課程和書單', chips: ['囤課程', '書單爆量'], tip: '買新課之前，先把手上那一門上過一半。' },
    },
  },
  火: {
    boost: {
      work: { title: '找有舞台、能被看見的位置', chips: ['行銷公關', '業務簡報', '講師', '餐飲', '影音內容'], tip: '每月主動爭取一次上台報告，把成果講給大家聽。' },
      team: { title: '找熱情、會即時回饋的夥伴', chips: ['反應快', '當面稱讚', '有活力'], tip: '開會結束前，互相講一句對方今天做得好的地方。' },
      relation: { title: '把欣賞說出口，約去熱鬧的地方', chips: ['看展', '吃新餐廳', '直接稱讚'], tip: '這週挑一件對方做的小事，當面具體謝謝他。' },
      daily: { title: '把光線和暖色帶進屋裡', chips: ['明亮燈光', '暖色布置', '流汗運動'], tip: '每週排一次會流汗的球類或舞蹈課。' },
    },
    avoid: {
      work: { title: '避開長期靠情緒硬衝的高壓環境', chips: ['救火文化', '長期加班'], tip: '重要決定隔一晚再拍板，先寫下來給自己看。' },
      team: { title: '和急性子的夥伴改用文字對結論', chips: ['愛搶話', '急性子'], tip: '吵起來先說「我整理一下再回你」，會後用訊息確認。' },
      relation: { title: '吵架時別用最激動的語氣', chips: ['氣頭上回話', '翻舊帳'], tip: '火氣上來先去倒杯水，回來再接著談。' },
      daily: { title: '晚上少辛辣、少咖啡因', chips: ['宵夜辣鍋', '下午咖啡'], tip: '下午三點以後改喝無咖啡因的茶。' },
    },
  },
  土: {
    boost: {
      work: { title: '選制度清楚、流程穩定的公司', chips: ['營運管理', '行政人資', '不動產', '品質管理', '照護服務'], tip: '把常做的工作寫成步驟表，新同事也能照著接手。' },
      team: { title: '跟守時、說到做到的人合作', chips: ['準時', '有步驟', '講信用'], tip: '合作一開始就約好每週固定的進度確認時間。' },
      relation: { title: '用固定的節奏陪伴彼此', chips: ['固定約會日', '一起煮飯', '準時回訊'], tip: '跟伴侶約好每週同一天一起吃晚餐。' },
      daily: { title: '讓家裡穩穩的、有踏實感', chips: ['大地色系', '整潔桌面', '拿手菜'], tip: '學會一道拿手菜，週末煮給自己或朋友吃。' },
    },
    avoid: {
      work: { title: '別坐在雜事全往你身上堆的位置', chips: ['什麼都接', '默默扛'], tip: '每週五列出這週接到的雜事，挑兩件分給別人。' },
      team: { title: '和只求穩的夥伴主動排檢討', chips: ['不願改變', '原地踏步'], tip: '每個月排一次檢討會，至少試一個新做法。' },
      relation: { title: '朋友吵架不必每次都出面調停', chips: ['當和事佬', '替人收尾'], tip: '朋友來抱怨時，先問他想聽建議還是只想說說。' },
      daily: { title: '少囤東西、少一直坐著', chips: ['囤貨', '久坐'], tip: '換季時把一年沒用過的東西整袋送出去。' },
    },
  },
  金: {
    boost: {
      work: { title: '選講規則、重精準的工作', chips: ['財務金融', '法務合規', '工程技術', '品管稽核', '精密製造'], tip: '每件工作先寫好驗收標準，做完逐條打勾。' },
      team: { title: '找講話直接、標準清楚的夥伴', chips: ['醜話說在前', '分工明確', '守規則'], tip: '開案時把誰負責什麼寫成一張表，大家都看得到。' },
      relation: { title: '把期待和界線好好說開', chips: ['家事分工', '獨處時間', '說清楚'], tip: '和伴侶一起排一張家事分工表，貼在冰箱上。' },
      daily: { title: '讓環境簡潔、物品各歸其位', chips: ['定期收納', '白色或金屬色', '重量訓練'], tip: '每週日睡前清一個抽屜，用不到的直接丟。' },
    },
    avoid: {
      work: { title: '避開只看缺點的挑錯文化', chips: ['一直重做', '只扣分不加分'], tip: '標準先放到八成就交件，細節之後再修。' },
      team: { title: '跟批評多的夥伴先約好回饋方式', chips: ['嚴格主管', '挑剔同事'], tip: '請對方每次先講一個做得好的地方，再講要改的。' },
      relation: { title: '別用糾正代替關心', chips: ['挑毛病', '話太直'], tip: '想提醒對方之前，先說一句你看到的努力。' },
      daily: { title: '週末別排得像軍事行程表', chips: ['行程滿檔', '對自己太嚴'], tip: '週末留半天空白，想做什麼當下再決定。' },
    },
  },
  水: {
    boost: {
      work: { title: '選資訊流動、能彈性排程的工作', chips: ['研究分析', '顧問', '軟體資訊', '物流貿易', '旅遊'], tip: '每週留兩個不開會的時段，專心把事情想透。' },
      team: { title: '找跨領域、視野廣的討論夥伴', chips: ['不同產業', '愛交流', '新觀點'], tip: '每季約一位不同行業的朋友，聽聽他最近在忙什麼。' },
      relation: { title: '深聊、一起去水邊走走', chips: ['長談', '一起旅行', '海邊散步'], tip: '和伴侶排一次河堤或海邊散步，邊走邊聊近況。' },
      daily: { title: '靠窗座位、留一個安靜角落', chips: ['通風', '安靜角落', '隨身水壺'], tip: '在家留一張靠窗的椅子，睡前在那裡放空五分鐘。' },
    },
    avoid: {
      work: { title: '避開訊息一直跳出來的位置', chips: ['訊息轟炸', '資訊爆量'], tip: '工作時關掉通知，每小時集中看一次訊息。' },
      team: { title: '和點子多不落地的夥伴寫下分工', chips: ['空談', '沒有結論'], tip: '每次討論完寫下誰、何時、做什麼，傳到群組。' },
      relation: { title: '別在心裡自己演好幾種劇本', chips: ['反覆猜測', '已讀焦慮'], tip: '心裡有疑問，就直接問對方「你剛剛是指什麼」。' },
      daily: { title: '少滑手機到深夜', chips: ['睡前滑社群', '資訊吃到飽'], tip: '睡前把手機放到房門外充電。' },
    },
  },
}

export interface SceneItem extends SceneAdvice {
  element: WuXing
  role: FavorRole
}

export interface SceneGuide {
  key: SceneKey
  label: string
  /** 用神（與不同五行的喜神）：多靠近・補能量 */
  boost: SceneItem[]
  /** 忌神：少碰・減消耗（主避） */
  avoid: SceneItem
  /** 仇神（生忌神者）：次避；與忌神同五行時為 null */
  avoidMinor: SceneItem | null
  /** 其他場景底部的一句預覽 */
  preview: string
}

export interface YongshenGuide {
  type: StrengthType
  summary: SummaryPart[]
  scenes: SceneGuide[]
  note: string | null
}

const toType = (v: string): StrengthType => (v === '身強' || v === '身弱' ? v : '中和')

/** 喜用神卡片：一句白話總結＋4 個生活場景（純規則；時辰不明加註僅供參考） */
export function yongshenGuide(s: Pick<StrengthResult, 'yong' | 'xi' | 'ji' | 'verdict'> & Partial<Pick<StrengthResult, 'chou'>>, hasTime: boolean): YongshenGuide {
  const type = toType(s.verdict)
  const favor: { element: WuXing; role: '用神' | '喜神' }[] = [{ element: s.yong, role: '用神' }]
  if (s.xi !== s.yong && s.xi !== s.ji) favor.push({ element: s.xi, role: '喜神' })
  const both: SummaryPart[] = favor.flatMap((f, i) => (i ? ['與', f] : [f]))
  const j = { element: s.ji, role: '忌神' } as const
  const c = s.chou && s.chou !== s.ji ? ({ element: s.chou, role: '仇神' } as const) : null
  const avoid: SummaryPart[] = [`，少碰${ELEMENT_DRAIN[s.ji]}的`, j, ...(c ? [`與${ELEMENT_DRAIN[c.element]}的`, c] : []), '。']
  const summary: SummaryPart[] =
    type === '身弱'
      ? ['底子偏薄、衝刺容易後勁不足，靠', ...both, '充電', ...avoid]
      : type === '身強'
        ? ['底子夠足、閒下來反而悶，靠', ...both, '把多的力氣用出去', ...avoid]
        : ['能量大致平衡，多安排', ...both, '當加分項', ...avoid]
  const scenes = SCENES.map((key) => ({
    key,
    label: SCENE_LABEL[key],
    boost: favor.map((f) => ({ ...f, ...SCENE_GUIDE[f.element].boost[key] })),
    avoid: { ...j, ...SCENE_GUIDE[s.ji].avoid[key] },
    avoidMinor: c && { ...c, ...SCENE_GUIDE[c.element].avoid[key] },
    preview: SCENE_GUIDE[s.yong].boost[key].title,
  }))
  return { type, summary, scenes, note: hasTime ? null : UNKNOWN_TIME_NOTE }
}

/** 以「。！？」斷句 */
export const sentencesOf = (text: string): string[] =>
  text
    .split(/(?<=[。！？])/)
    .map((x) => x.trim())
    .filter(Boolean)

/* ───────────── O-5：分數顯示與時辰不明 ───────────── */

export const NO_TIME_SCORE_NOTE = '時辰不明，不顯示身強弱分數'

/**
 * 喜用神卡片標題列要顯示什麼（純函式）：時辰不明一律不給分數，只給提示。
 * 分數只由「這張命盤有沒有時辰」決定，不看任何先前的畫面狀態。
 */
export function strengthHeadline(s: Pick<StrengthResult, 'score'>, hasTime: boolean): { score: number | null; notice: string | null } {
  return hasTime ? { score: s.score, notice: null } : { score: null, notice: NO_TIME_SCORE_NOTE }
}
