/**
 * 台灣歷史時區小查表（不依賴瀏覽器 Intl）。
 * 資料出自 IANA tzdata 2026f 的 Asia/Taipei（以本機 `zdump -v Asia/Taipei` 逐筆核對）：
 *
 *   日治 JST（UTC+9）：1937-10-01 00:00 CST 撥快為 01:00 起，至 1945-09-21 01:00 JST 撥回 00:00 CST
 *   夏令時間（UTC+9，鐘錶撥快 1 小時）：開始日 00:00 撥到 01:00；結束日 00:00 撥回前一天 23:00
 *     1946-05-15 ～ 1946-10-01      1947-04-15 ～ 1947-11-01
 *     1948–1951 每年 05-01 ～ 10-01  1952-03-01 ～ 1952-11-01
 *     1953–1954 每年 04-01 ～ 11-01  1955–1959 每年 04-01 ～ 10-01
 *     1960–1961 每年 06-01 ～ 10-01  1974–1975 每年 04-01 ～ 10-01
 *     1979-07-01 ～ 1979-10-01
 *
 * 判斷一律用「出生證明上的鐘錶時間」。撥回時重複的那一小時（結束日前一天 23:00–23:59、
 * 1945-09-21 00:00–00:59）取第一次出現，也就是仍算夏令／JST。
 */

export const TZDATA_VERSION = '2026f'

/** [開始日, 結束日)，皆為當地鐘錶 00:00 */
const DST: [string, string][] = [
  ['1946-05-15', '1946-10-01'],
  ['1947-04-15', '1947-11-01'],
  ...[1948, 1949, 1950, 1951].map((y): [string, string] => [`${y}-05-01`, `${y}-10-01`]),
  ['1952-03-01', '1952-11-01'],
  ['1953-04-01', '1953-11-01'],
  ['1954-04-01', '1954-11-01'],
  ...[1955, 1956, 1957, 1958, 1959].map((y): [string, string] => [`${y}-04-01`, `${y}-10-01`]),
  ['1960-06-01', '1960-10-01'],
  ['1961-06-01', '1961-10-01'],
  ['1974-04-01', '1974-10-01'],
  ['1975-04-01', '1975-10-01'],
  ['1979-07-01', '1979-10-01'],
]

const JST: [string, string] = ['1937-10-01 00:00', '1945-09-21 01:00']

export type TaiwanCorrection = { kind: 'dst' | 'jst'; hours: 1; note: string }

const pad = (n: number) => String(n).padStart(2, '0')

/** 鐘錶時間若落在日治或夏令時間，回傳應減去的時數與命盤標示；否則 null */
export function taiwanCorrection(year: number, month: number, day: number, hour: number, minute: number): TaiwanCorrection | null {
  const date = `${year}-${pad(month)}-${pad(day)}`
  const stamp = `${date} ${pad(hour)}:${pad(minute)}`
  if (stamp >= JST[0] && stamp < JST[1]) return { kind: 'jst', hours: 1, note: '已依日治時期 UTC+9 修正 −1 小時' }
  if (DST.some(([s, e]) => date >= s && date < e)) return { kind: 'dst', hours: 1, note: '已依台灣夏令時間修正 −1 小時' }
  return null
}
