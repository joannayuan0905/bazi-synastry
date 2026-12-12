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
  elementComplement: 5,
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
  五行互補: 12,
  五行同缺: 4,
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
