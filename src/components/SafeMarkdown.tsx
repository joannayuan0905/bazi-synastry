import { Fragment, useMemo } from 'react'
import { parseMarkdown, type Inline } from '@/lib/markdown'

function Inlines({ c }: { c: Inline[] }) {
  return c.map((x, i) => {
    if (x.t === 'text') return <Fragment key={i}>{x.v}</Fragment>
    if (x.t === 'code') return <code key={i} className="rounded-sm bg-muted px-1 text-[0.9em]">{x.v}</code>
    if (x.t === 'strong') return <strong key={i} className="font-semibold"><Inlines c={x.c} /></strong>
    return <em key={i}><Inlines c={x.c} /></em>
  })
}

/** AI 輸出一律經 parseMarkdown 轉成 React 文字節點，raw HTML 只會顯示成字面文字 */
export function SafeMarkdown({ text, className }: { text: string; className?: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text])
  return (
    <div className={className}>
      {blocks.map((b, i) => {
        if (b.t === 'h') {
          const H = b.level === 2 ? 'h4' : 'h5'
          return <H key={i} className="mt-5 border-b border-divider pb-1 text-[15px] font-semibold first:mt-0"><Inlines c={b.c} /></H>
        }
        if (b.t === 'p') return <p key={i} className="mt-2 leading-relaxed"><Inlines c={b.c} /></p>
        if (b.t === 'quote') return <blockquote key={i} className="mt-2 border-l-2 border-faint pl-3 text-muted-foreground"><Inlines c={b.c} /></blockquote>
        if (b.t === 'hr') return <hr key={i} className="my-4 border-divider" />
        const items = b.items.map((it, j) => <li key={j} className="leading-relaxed"><Inlines c={it} /></li>)
        return b.t === 'ul' ? (
          <ul key={i} className="mt-2 list-disc space-y-1 pl-5">{items}</ul>
        ) : (
          <ol key={i} start={b.start} className="mt-2 list-decimal space-y-1 pl-5">{items}</ol>
        )
      })}
    </div>
  )
}
