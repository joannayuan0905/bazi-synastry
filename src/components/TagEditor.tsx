import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { TAG_MAX_LEN, TAG_PRESETS, cleanTags, type Tag } from '@/lib/people'
import { cn } from '@/lib/utils'

/** 中性外框小籤：選中＝實心中性色 */
export function TagChip({
  active,
  children,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-md border px-2 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none',
        active ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** 編輯人物的標籤：預設四個可切換，另可輸入自訂標籤（Enter 或「加入」） */
export function TagEditor({ id, tags, onChange }: { id?: string; tags: Tag[]; onChange: (t: Tag[]) => void }) {
  const [draft, setDraft] = useState('')
  const custom = tags.filter((t) => !TAG_PRESETS.includes(t))
  const toggle = (t: Tag) => onChange(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])
  const add = () => {
    const v = draft.trim()
    if (!v) return
    onChange(cleanTags([...tags, v]))
    setDraft('')
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-1.5">
        {TAG_PRESETS.map((t) => (
          <TagChip key={t} active={tags.includes(t)} onClick={() => toggle(t)}>
            {t}
          </TagChip>
        ))}
        {custom.map((t) => (
          <TagChip key={t} active onClick={() => toggle(t)} aria-label={`移除標籤 ${t}`}>
            {t}
            <X className="size-3 opacity-70" />
          </TagChip>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          maxLength={TAG_MAX_LEN}
          placeholder="自訂標籤，例如：大學同學"
          className="h-8 text-sm"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              add()
            }
          }}
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border px-2.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          加入
        </button>
      </div>
    </div>
  )
}
