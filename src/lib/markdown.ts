/**
 * AI 輸出用的極簡 Markdown 解析：只認標題、段落、條列、引言、分隔線、粗體、斜體、行內程式碼。
 * 輸出是純資料（字串樹），由 React 以文字節點渲染，raw HTML 永遠只是字面文字；連結與圖片只留文字，不產生外連。
 */
export type Inline = { t: 'text'; v: string } | { t: 'strong'; c: Inline[] } | { t: 'em'; c: Inline[] } | { t: 'code'; v: string }

export type Block =
  | { t: 'h'; level: 2 | 3 | 4; c: Inline[] }
  | { t: 'p'; c: Inline[] }
  | { t: 'ul'; items: Inline[][] }
  | { t: 'ol'; start: number; items: Inline[][] }
  | { t: 'quote'; c: Inline[] }
  | { t: 'hr' }

/** 連結 [字](網址) 與圖片 ![字](網址) 只保留文字 */
const stripLinks = (s: string) => s.replace(/!?\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1')

export function parseInline(src: string): Inline[] {
  const s = stripLinks(src)
  const out: Inline[] = []
  const re = /`([^`]+)`|\*\*(.+?)\*\*|__(.+?)__|\*([^*\s][^*]*?)\*/g
  let last = 0
  for (const m of s.matchAll(re)) {
    if (m.index > last) out.push({ t: 'text', v: s.slice(last, m.index) })
    if (m[1] !== undefined) out.push({ t: 'code', v: m[1] })
    else if (m[2] !== undefined || m[3] !== undefined) out.push({ t: 'strong', c: parseInline(m[2] ?? m[3]) })
    else out.push({ t: 'em', c: parseInline(m[4]) })
    last = m.index + m[0].length
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) })
  return out
}

const UL = /^\s*[-*+]\s+(.*)$/
const OL = /^\s*(\d+)[.)]\s+(.*)$/

export function parseMarkdown(md: string): Block[] {
  const blocks: Block[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) blocks.push({ t: 'p', c: parseInline(para.join(' ')) })
    para = []
  }
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim() || /^```/.test(line.trim())) {
      flush()
      continue
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
    if (h) {
      flush()
      blocks.push({ t: 'h', level: Math.min(4, Math.max(2, h[1].length)) as 2 | 3 | 4, c: parseInline(h[2]) })
      continue
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush()
      blocks.push({ t: 'hr' })
      continue
    }
    const q = /^\s*>\s?(.*)$/.exec(line)
    if (q) {
      flush()
      blocks.push({ t: 'quote', c: parseInline(q[1]) })
      continue
    }
    const ul = UL.exec(line)
    const ol = OL.exec(line)
    if (ul || ol) {
      flush()
      const items: Inline[][] = []
      const re = ul ? UL : OL
      const start = ol ? Number(ol[1]) : 1
      for (; i < lines.length; i++) {
        const m = re.exec(lines[i])
        if (!m) break
        items.push(parseInline(ul ? m[1] : m[2]))
      }
      i--
      blocks.push(ul ? { t: 'ul', items } : { t: 'ol', start, items })
      continue
    }
    para.push(line.trim())
  }
  flush()
  return blocks
}
