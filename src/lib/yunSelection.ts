/**
 * 單人大運／流年的檢視狀態（純函式，不依賴 DOM）。
 * 預設＝目前大運＋目前流年（流年以立春為界，見 currentLiuNianYear）；
 * 起運前沒有目前大運時，預設檢視第一步大運。
 */
import { GAN, ZHI, type DaYunItem, type LiuNianItem, type YunInfo } from './bazi'

export interface YunSelection {
  daYunIndex: number
  year: number
}

export type YunAction = { type: 'selectDaYun'; index: number } | { type: 'selectYear'; year: number } | { type: 'reset' }

/** 任一年的干支：(年 − 4) mod 60，不受 1901–2099 的查表範圍限制 */
export function yearGanZhi(year: number): string {
  const i = (((year - 4) % 60) + 60) % 60
  return GAN[i % 10] + ZHI[i % 12]
}

/** 某步大運的 10 個流年（年齡為虛歲，與 lunar-typescript 一致） */
export function liuNianOf(d: DaYunItem): LiuNianItem[] {
  return Array.from({ length: d.endYear - d.startYear + 1 }, (_, i) => ({
    year: d.startYear + i,
    age: d.startAge + i,
    ganZhi: yearGanZhi(d.startYear + i),
  }))
}

const findDaYun = (yun: YunInfo, index: number) => yun.daYun.find((d) => d.index === index)

/** 換大運時的預設流年：目前流年落在這步就選它，否則夾到最近的一年 */
function yearIn(d: DaYunItem, year: number): number {
  return Math.min(d.endYear, Math.max(d.startYear, year))
}

export function defaultSelection(yun: YunInfo): YunSelection {
  const d = yun.current ?? yun.daYun[0]
  return { daYunIndex: d.index, year: yearIn(d, yun.currentYear) }
}

export function reduceYun(yun: YunInfo, state: YunSelection, action: YunAction): YunSelection {
  switch (action.type) {
    case 'selectDaYun': {
      const d = findDaYun(yun, action.index)
      if (!d || d.index === state.daYunIndex) return state
      return { daYunIndex: d.index, year: yearIn(d, yun.currentYear) }
    }
    case 'selectYear': {
      const d = findDaYun(yun, state.daYunIndex)
      if (!d || action.year < d.startYear || action.year > d.endYear) return state
      return { ...state, year: action.year }
    }
    case 'reset':
      return defaultSelection(yun)
  }
}

export function isAtDefault(yun: YunInfo, s: YunSelection): boolean {
  const d = defaultSelection(yun)
  return d.daYunIndex === s.daYunIndex && d.year === s.year
}

/** 介面需要的衍生資料 */
export function selectionView(yun: YunInfo, s: YunSelection) {
  const daYun = findDaYun(yun, s.daYunIndex) ?? yun.daYun[0]
  const liuNian = liuNianOf(daYun)
  return {
    daYun,
    liuNian,
    liuNianItem: liuNian.find((l) => l.year === s.year) ?? liuNian[0],
    atDefault: isAtDefault(yun, s),
  }
}
