/**
 * AI 解盤匯出：「下載 .md」檔名消毒、台灣日期與 Markdown 內容（標題、視角、provider/model、時間、全文）。
 */
import { describe, expect, it } from 'vitest'
import { readingFileName, readingMarkdown, type ReadingExport } from '../src/lib/readingExport'

// 2026-12-13 17:30 UTC＝台灣 12-14 01:30
const createdAt = Date.UTC(2026, 11, 13, 17, 30)
const single: ReadingExport = { names: ['小安'], provider: 'anthropic', model: 'claude-sonnet-5-5', createdAt, text: '## 一、性格\n內容\n' }
const pair: ReadingExport = { ...single, names: ['小安', '阿哲'], lens: 'partner', provider: 'gemini', model: 'gemini-2.5-pro' }

describe('檔名', () => {
  it('單人／合盤格式，日期用台灣時間', () => {
    expect(readingFileName(single)).toBe('八字解盤-小安-2026-12-14.md')
    expect(readingFileName(pair)).toBe('八字合盤-小安-阿哲-伴侶-2026-12-14.md')
    expect(readingFileName({ ...pair, lens: 'business' })).toBe('八字合盤-小安-阿哲-生意合夥-2026-12-14.md')
  })
  it('移除 / \\ : * ? " < > | 與控制字元；清空後用「未命名」；每段限長且不切半 emoji', () => {
    expect(readingFileName({ ...single, names: ['a/b\\c:d*e?f"g<h>i|j\u0000k\u001f\u007fl'] })).toBe('八字解盤-abcdefghijkl-2026-12-14.md')
    expect(readingFileName({ ...single, names: [' ../ '] })).toBe('八字解盤-..-2026-12-14.md')
    expect(readingFileName({ ...pair, names: ['<>', '\n\t'] })).toBe('八字合盤-未命名-未命名-伴侶-2026-12-14.md')
    const long = readingFileName({ ...single, names: ['😀'.repeat(50)] })
    expect(long).toBe(`八字解盤-${'😀'.repeat(30)}-2026-12-14.md`)
  })
})

describe('Markdown 內容', () => {
  it('單人：標題、provider/model、台灣時間、全文', () => {
    expect(readingMarkdown(single)).toBe(
      ['# 八字解盤：小安', '', '- 模型：Anthropic Claude claude-sonnet-5-5', '- 時間：2026-12-14 01:30（台灣時間）', '', '---', '', '## 一、性格\n內容', ''].join('\n'),
    )
  })
  it('合盤：標題含雙方與視角', () => {
    const md = readingMarkdown(pair)
    expect(md.split('\n')[0]).toBe('# 八字合盤：小安 × 阿哲・伴侶視角')
    expect(md).toContain('- 模型：Google Gemini gemini-2.5-pro')
    expect(md).toContain('## 一、性格\n內容')
  })
})
