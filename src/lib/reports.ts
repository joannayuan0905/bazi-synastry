/**
 * 已存合盤報告：把當下的結果存成快照（模式、人物出生資料、年份、分數、重點摘要）。
 * 存在 IndexedDB「bazi-synastry」的「reports」store；這裡的 IDB 層刻意保持很薄，
 * 命名、摘要等邏輯都是純函式，方便測試。
 */
import { ENGINE_VERSION, computeChart } from './bazi'
import { REPORTS_STORE, withStore } from './idb'
import { analyzePairYear, TONE_LABEL } from './liunian'
import { newId, normalizePerson, toBirthInput, type Person } from './people'
import type { ViewMode } from './share'
import { analyzeGroup, analyzePair, type GroupResult, type PairResult } from './synastry'

export type ReportMode = Exclude<ViewMode, 'single'>

export interface SavedReport {
  id: string
  name: string
  note: string
  createdAt: number
  mode: ReportMode
  year: number
  /** 人物出生資料快照（之後編輯人物不影響已存報告） */
  people: Person[]
  /** 雙人／流年：命盤參考契合度；群組：兩兩平均 */
  score: number
  summary: string[]
  /** 存檔時的引擎版本；舊報告（未標）視為 1 */
  engineVersion: number
}

export const MODE_LABEL: Record<ReportMode, string> = { pair: '命盤合盤', liunian: '流年合盤', group: '群組合盤' }

export function defaultReportName(names: string[], mode: ReportMode, year: number): string {
  if (mode === 'group') return `${names.slice(0, 3).join('、')}${names.length > 3 ? ` 等 ${names.length} 人` : ''} 群組合盤`
  const pair = names.slice(0, 2).join(' × ')
  return mode === 'liunian' ? `${pair} ${year} 流年合盤` : `${pair} 合盤`
}

const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`)

/** 雙人／流年報告的重點摘要（3–5 行） */
export function pairSummary(r: PairResult, mode: 'pair' | 'liunian', year: number): string[] {
  const lines: string[] = [`參考契合度 ${r.score} / 100`]
  const { ab, ba } = r.dayMaster
  lines.push(`日主互看：${ab.from}看${ab.to}為${ab.tenGod}；${ba.from}看${ba.to}為${ba.tenGod}`)
  if (mode === 'liunian') {
    const y = analyzePairYear(r.a, r.b, year)
    lines.push(`${year} ${y.gz.ganZhi}年整體節奏：${TONE_LABEL[y.tone]}（兩人合計 ${fmt(y.score)}）`)
    const hard = y.months.filter((m) => m.tone === 'tension').map((m) => `${m.ganZhi}月`)
    if (hard.length) lines.push(`需多留意：${hard.join('、')}`)
  } else {
    const top = r.items
      .filter((i) => i.kind !== 'cap' && i.rule !== 'dayMaster')
      .sort((x, y) => Math.abs(y.points) - Math.abs(x.points))
      .slice(0, 3)
    for (const it of top) lines.push(`${fmt(it.points)} ${it.category}：${it.label}`)
  }
  if (r.spouseNotes[0]) lines.push(r.spouseNotes[0])
  return lines
}

export function groupSummary(g: GroupResult): string[] {
  const sorted = [...g.pairs].sort((a, b) => b.score - a.score)
  const lines = [`平均參考契合度 ${g.average}`]
  if (sorted.length) {
    const best = sorted[0]
    const worst = sorted[sorted.length - 1]
    lines.push(`最高：${best.a.name} × ${best.b.name}（${best.score}）`)
    if (worst !== best) lines.push(`最低：${worst.a.name} × ${worst.b.name}（${worst.score}）`)
  }
  lines.push(g.missing.length ? `群組偏弱：${g.missing.join('、')}` : '群組五行沒有明顯缺項')
  return lines
}

export function createReport(input: Omit<SavedReport, 'id' | 'createdAt' | 'engineVersion'>, now = Date.now()): SavedReport {
  return {
    ...input,
    engineVersion: ENGINE_VERSION,
    id: newId(),
    name: input.name.trim() || '未命名報告',
    note: input.note.trim(),
    createdAt: now,
    people: input.people.map((p) => ({ ...p, tags: [] })),
  }
}

/** 讀回 DB 的資料再驗證一次（舊版或損壞資料直接略過） */
export function normalizeReport(raw: unknown): SavedReport | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<SavedReport>
  if (typeof r.id !== 'string' || typeof r.name !== 'string') return null
  if (r.mode !== 'pair' && r.mode !== 'liunian' && r.mode !== 'group') return null
  if (!Array.isArray(r.people) || r.people.length < 2) return null
  return {
    id: r.id,
    name: r.name,
    note: typeof r.note === 'string' ? r.note : '',
    createdAt: Number(r.createdAt) || 0,
    mode: r.mode,
    year: Number(r.year) || new Date().getFullYear(),
    people: r.people.map((p) => normalizePerson(p)),
    score: Number(r.score) || 0,
    summary: Array.isArray(r.summary) ? r.summary.filter((x): x is string => typeof x === 'string') : [],
    engineVersion: Number(r.engineVersion) || 1,
  }
}

/** 舊版引擎存的報告：用目前引擎依人物快照重算分數與摘要 */
export function recomputeReport(r: SavedReport, now = new Date()): SavedReport {
  const refs = r.people.map((p) => ({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), now) }))
  if (r.mode === 'group') {
    const g = analyzeGroup(refs)
    return { ...r, score: g.average, summary: groupSummary(g), engineVersion: ENGINE_VERSION }
  }
  const pr = analyzePair(refs[0], refs[1])
  return { ...r, score: pr.score, summary: pairSummary(pr, r.mode, r.year), engineVersion: ENGINE_VERSION }
}

/** 新的在前 */
export const sortReports = (list: SavedReport[]) => [...list].sort((a, b) => b.createdAt - a.createdAt)

/* ───────────── IndexedDB（薄層） ───────────── */

export async function listReports(): Promise<SavedReport[]> {
  const all = await withStore<unknown[]>(REPORTS_STORE, 'readonly', (s) => s.getAll())
  return sortReports(all.map(normalizeReport).filter((x): x is SavedReport => x !== null))
}

export const putReport = (r: SavedReport) => withStore(REPORTS_STORE, 'readwrite', (s) => s.put(r)).then(() => undefined)

export const deleteReport = (id: string) => withStore(REPORTS_STORE, 'readwrite', (s) => s.delete(id)).then(() => undefined)
