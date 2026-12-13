/**
 * AI 解盤匯出：複製／下載 .md 的檔名與 Markdown 內容（純函式）。
 * 日期一律用台灣時間（UTC+8，現行無夏令時間）。
 */
import { PROVIDERS, type ProviderId } from './llmConfig'
import { LENS_LABEL, type LensId } from './relationshipLens'

export interface ReadingExport {
  names: string[]
  lens?: LensId
  provider: ProviderId
  model: string
  createdAt: number
  text: string
  /** 輸出被截斷：.md 標題下註明內容不完整 */
  truncated?: boolean
}

const TW_OFFSET_MS = 8 * 3600_000
const twStamp = (ms: number) => new Date(ms + TW_OFFSET_MS).toISOString()
const NAME_SEGMENT_MAX = 30

/** 移除 / \ : * ? " < > | 與控制字元，每段限長（以字元計，emoji 不切半） */
// oxlint-disable-next-line no-control-regex
const unsafe = (s: string) => s.replace(/[/\\:*?"<>|\u0000-\u001f\u007f]/g, '').trim()
const segment = (s: string) => [...unsafe(s)].slice(0, NAME_SEGMENT_MAX).join('').trim() || '未命名'

export function readingFileName(r: Pick<ReadingExport, 'names' | 'lens' | 'createdAt'>): string {
  const date = twStamp(r.createdAt).slice(0, 10)
  const parts = r.lens ? ['八字合盤', ...r.names.map(segment), LENS_LABEL[r.lens]] : ['八字解盤', segment(r.names[0] ?? '')]
  return `${[...parts, date].join('-')}.md`
}

export function readingMarkdown(r: ReadingExport): string {
  const title = r.lens ? `八字合盤：${r.names.join(' × ')}・${LENS_LABEL[r.lens]}視角` : `八字解盤：${r.names[0] ?? ''}`
  const time = twStamp(r.createdAt).slice(0, 16).replace('T', ' ')
  return [`# ${title}`, '', ...(r.truncated ? ['> 本篇輸出被截斷，內容不完整', ''] : []), `- 模型：${PROVIDERS[r.provider].label} ${r.model}`, `- 時間：${time}（台灣時間）`, '', '---', '', r.text.trim(), ''].join('\n')
}
