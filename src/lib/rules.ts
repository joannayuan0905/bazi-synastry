/**
 * 所有權重與門檻集中於此，UI 與文件皆由此讀取，確保計分透明。
 * 調整任何數字都會即時反映在五行分布與參考契合度分數上。
 */

export type WuXing = '木' | '火' | '土' | '金' | '水'
export const WU_XING: WuXing[] = ['木', '火', '土', '金', '水']

/* ───────────── 五行分布權重 ───────────── */

export const ELEMENT_WEIGHTS = {
  /** 每個天干（年月日時） */
  stem: 1.0,
  /** 地支本氣（藏干第一位，亦即地支本身的五行） */
  branchMain: 1.0,
  /** 藏干中氣（藏干第二位） */
  hiddenMiddle: 0.5,
  /** 藏干餘氣（藏干第三位） */
  hiddenResidual: 0.3,
  /** 月令（月支）整體乘數：月支所有權重 ×1.5 */
  monthBranchMultiplier: 1.5,
} as const

/** 五行占比低於此值視為「偏弱」 */
export const WEAK_SHARE = 0.12
/** 五行占比高於此值視為「偏旺」 */
export const STRONG_SHARE = 0.26

export const ELEMENT_WEIGHT_NOTE = [
  `天干每個 ${ELEMENT_WEIGHTS.stem} 分`,
  `地支本氣 ${ELEMENT_WEIGHTS.branchMain} 分`,
  `藏干中氣 ${ELEMENT_WEIGHTS.hiddenMiddle} 分、餘氣 ${ELEMENT_WEIGHTS.hiddenResidual} 分`,
  `月支（月令）整體 ×${ELEMENT_WEIGHTS.monthBranchMultiplier}`,
  `占比 < ${Math.round(WEAK_SHARE * 100)}% 為偏弱，> ${Math.round(STRONG_SHARE * 100)}% 為偏旺`,
]

/* ───────────── 合盤計分權重 ───────────── */

export const SCORE_BASELINE = 60

export const SYNASTRY_WEIGHTS = {
  /** 天干五合：日干對日干 */
  stemComboDay: 8,
  /** 天干五合：其他柱 */
  stemCombo: 2,
  /** 天干相沖：日干對日干 */
  stemClashDay: -5,
  /** 天干相沖：其他柱 */
  stemClash: -1,

  /** 地支六合 */
  branchSixCombo: 2,
  branchSixComboSpouse: 6,
  /** 地支三合（兩人合起來湊齊三支，且雙方都有出力） */
  branchTrine: 4,
  /** 地支半合（含中神的兩支） */
  branchHalfTrine: 1,
  branchHalfTrineSpouse: 3,
  /** 地支六沖 */
  branchClash: -2,
  branchClashSpouse: -6,
  /** 地支六害 */
  branchHarm: -1,
  branchHarmSpouse: -4,
  /** 地支相刑（含三刑任兩支、子卯刑、自刑） */
  branchPunish: -1,
  branchPunishSpouse: -4,

  /** 五行互補：一方偏弱的五行恰是另一方偏旺 */
  elementComplement: 3,
  /** 兩人同缺一種五行 */
  elementSharedLack: -2,
} as const

/** 每一類別（除日柱特別項外）的加減分上下限，避免某類規則灌爆分數 */
export const CATEGORY_CAPS: Record<string, number> = {
  天干五合: 4,
  天干相沖: 3,
  地支六合: 6,
  地支三合: 8,
  地支半合: 3,
  地支六沖: 6,
  地支六害: 3,
  地支相刑: 4,
  五行互補: 8,
  五行同缺: 4,
  喜用互補: 8,
  忌神加重: 4,
}

/** 日主十神互看：A 的日干看 B 的日干是哪一種十神 → 加減分（雙向各算一次） */
export const DAY_MASTER_TEN_GOD_POINTS: Record<string, number> = {
  正財: 3,
  正官: 3,
  正印: 2,
  食神: 2,
  偏財: 1,
  偏印: 0,
  比肩: 1,
  劫財: -1,
  傷官: -1,
  七殺: -2,
}

export const TEN_GOD_MEANING: Record<string, string> = {
  比肩: '平起平坐、像同伴，互相理解但也各有堅持',
  劫財: '像競爭夥伴，有義氣也容易爭主導權',
  食神: '在對方面前容易放鬆、自然表達與照顧',
  傷官: '容易想指點對方，有火花也有摩擦',
  偏財: '覺得對方新鮮有趣，互動較隨性',
  正財: '把對方視為踏實可依靠、願意經營的對象',
  七殺: '感受到對方的壓力與強勢，帶有挑戰感',
  正官: '尊重對方、願意遵守彼此的規矩與承諾',
  偏印: '從對方身上得到另類啟發，但未必說得清',
  正印: '覺得被對方照顧、支持與包容',
}

/** 群組角色標籤（依十神五大類結構，趣味參考） */
export const GROUP_ROLES: Record<string, { label: string; desc: string }> = {
  比劫: { label: '並肩夥伴', desc: '比劫多：重義氣、行動力強，適合一起衝' },
  食傷: { label: '點子擔當', desc: '食傷多：表達與創意豐富，帶動氣氛' },
  財: { label: '務實執行', desc: '財星多：重成果與資源，擅長落地' },
  官殺: { label: '規劃領隊', desc: '官殺多：重紀律與責任，適合定方向' },
  印: { label: '照顧智囊', desc: '印星多：體貼包容，擅長支援與思考' },
}

export const TEN_GOD_GROUP: Record<string, keyof typeof GROUP_ROLES> = {
  比肩: '比劫',
  劫財: '比劫',
  食神: '食傷',
  傷官: '食傷',
  偏財: '財',
  正財: '財',
  七殺: '官殺',
  正官: '官殺',
  偏印: '印',
  正印: '印',
}

export const SCORE_DISCLAIMER = '參考分數由固定干支規則加權計算，僅供交流與自我探索參考'

/* ───────────── 身強身弱與喜用神（strength.ts） ───────────── */

/**
 * 身強分數 = 基準 50 ＋ 得令 ＋ 得地 ＋ 得勢，限制於 0–100。
 * 同黨（比劫、印）加分，異黨（食傷、財、官殺）減分；異黨權重約為同黨的 2/3，
 * 讓五行隨機分布的命局期望值落在 50 附近（同黨占 2/5、異黨占 3/5）。
 */
export const STRENGTH_WEIGHTS = {
  base: 50,
  /** 得令：日主五行在月令的旺相休囚死（當令者旺、令生者相、生令者休、剋令者囚、令剋者死） */
  monthStatus: { 旺: 18, 相: 10, 休: -8, 囚: -11, 死: -14 } as Record<string, number>,
  /** 得地：年、日、時支藏干為比劫（通根），乘以本氣 / 中氣 / 餘氣權重 */
  rootPeer: 8,
  /** 得地：地支藏干為印星（生身之根） */
  rootSeal: 6,
  /** 地支藏干為食傷財官（洩耗剋），乘以氣位權重 */
  rootDrain: -4,
  /** 氣位權重（本氣、中氣、餘氣） */
  qi: [1, 0.5, 0.3] as readonly number[],
  /** 得勢：年、月、時干為比劫 */
  stemPeer: 7,
  /** 得勢：年、月、時干為印 */
  stemSeal: 6,
  /** 年、月、時干為食傷財官 */
  stemDrain: -4,
} as const

/** 分數門檻：≥ strong 為身強，≤ weak 為身弱，其間為中和；extreme 以上／以下另註「極旺／極弱」 */
export const STRENGTH_THRESHOLDS = { strong: 58, weak: 42, extremeHigh: 90, extremeLow: 10 } as const

/**
 * 調候（簡化《窮通寶鑑》寒暖燥濕原則）：冬月（亥子丑）需火暖局、夏月（巳午未）需水潤局。
 * 調候五行占比低於 shareBelow 時，若它原本是閒神則升為喜神；若已是喜用則註明一致。
 */
export const TIAOHOU_RULES: { months: string[]; season: string; need: WuXing; shareBelow: number }[] = [
  { months: ['亥', '子', '丑'], season: '冬', need: '火', shareBelow: 0.2 },
  { months: ['巳', '午', '未'], season: '夏', need: '水', shareBelow: 0.2 },
]

export const STRENGTH_DISCLAIMER = '自動喜用神推算為透明規則參考，與命理師人工判斷可能不同'

/* ───────────── 喜用神 × 合盤 ───────────── */

export const FAVOR_WEIGHTS = {
  /** 對方命局偏旺的五行恰為我的用神 */
  givesYong: 5,
  /** 對方命局偏旺的五行恰為我的喜神 */
  givesXi: 3,
  /** 對方命局偏旺的五行恰為我的忌神（小幅扣分） */
  givesJi: -2,
} as const

/* ───────────── 流年／流月動態合盤（liunian.ts） ───────────── */

/**
 * 流年或流月干支與個人命局的互動分數（兩人加總後判斷節奏）。
 * 日支＝夫妻宮，最能反映感情與生活步調；月柱＝家庭與工作環境。
 */
export const TRANSIT_WEIGHTS = {
  /** 流年／流月地支 × 日支 */
  dayBranch: { sixCombo: 2, halfTrine: 1.5, clash: -3, harm: -1.5, punish: -1.5 } as Record<string, number>,
  /** 流年／流月地支 × 月支 */
  monthBranch: { sixCombo: 1, halfTrine: 0.5, clash: -1.5, harm: -0.5, punish: -0.5 } as Record<string, number>,
  /** 流年／流月天干 × 日干 */
  dayStem: { stemCombo: 1.5, stemClash: -1.5 } as Record<string, number>,
  /** 流年／流月天干 × 月干 */
  monthStem: { stemCombo: 0.5, stemClash: -0.5 } as Record<string, number>,
  /** 流年／流月天干、地支五行各自對照喜用神 */
  favor: { 用神: 1, 喜神: 0.5, 閒神: 0, 仇神: -0.5, 忌神: -1 } as Record<string, number>,
} as const

/** 兩人合計 ≥ harmony 為「和諧月」，≤ tension 為「緊張月」 */
export const TRANSIT_TONE = { harmony: 2, tension: -3 } as const

/**
 * 單人流月調性門檻（IA_SPEC §0.3 P-7 初值）：單人分數約為雙人加總的一半。
 * ≥ harmony 為「順」，≤ tension 為「壓」，其間為「平」。調整前須回報 PM。
 */
export const SINGLE_MONTH_TONE = { harmony: 1, tension: -1.5 } as const

/** 單人三區 AI 深解的輸出 token 下限（IA_SPEC §0.3 P-1 方案甲；自訂端點不套用） */
export const MIN_OUTPUT_TOKENS = { natal: 16384, dayun: 16384, liunian: 32768 } as const

/** 流年選擇器 */
export const LIUNIAN_DEFAULT_YEAR = 2026
export const LIUNIAN_QUICK_YEARS = [2026, 2027, 2028]
export const YEAR_RANGE = { min: 1901, max: 2099 } as const

/** 出生年份支援範圍（新增表單、JSON 匯入、分享連結共用） */
export const BIRTH_YEAR_RANGE = { min: 1900, max: 2100 } as const
export const BIRTH_YEAR_ERROR = `僅支援 ${BIRTH_YEAR_RANGE.min}–${BIRTH_YEAR_RANGE.max} 年出生`
/** 姓名（暱稱）上限：新增與匯入時 trim 後截斷 */
export const NAME_MAX_LEN = 20

/* ───────────── 本命性格（personalityProfile.ts） ───────────── */

export const PERSONALITY_RULES = {
  /** 十神五大類佔比 ≥ 此值稱「主導」 */
  dominantShare: 0.3,
  /** 十神五大類佔比 ≥ 此值稱「過旺」，進入雷點 */
  overloadShare: 0.4,
  /** 每個子區塊最多幾句 */
  maxPoints: 3,
} as const

/* ───────────── 關係視角（relationshipLens.ts） ───────────── */

export const LENS_RULES = {
  /** 強弱分數差 ≥ 此值才判「一強一弱」（約等於 STRENGTH_THRESHOLDS 身強與身弱之間的距離） */
  strengthGap: 16,
  /** S4 去重後 points 加總 */
  toneHarmony: 4,
  toneTension: -4,
  /** 五行占比差 ≥ 此值，顯示「A 較多」（不計分） */
  elementDiff: 0.1,
} as const
