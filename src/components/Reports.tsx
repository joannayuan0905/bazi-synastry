import { useEffect, useState } from 'react'
import { FolderOpen, Trash2 } from 'lucide-react'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { deleteReport, listReports, MODE_LABEL, type ReportMode, type SavedReport } from '@/lib/reports'
import type { Person } from '@/lib/people'

export interface SaveDraft {
  mode: ReportMode
  year: number
  people: Person[]
  score: number
  summary: string[]
  /** 預設報告名稱 */
  name: string
}

export function SaveReportDialog({
  draft,
  onOpenChange,
  onSave,
}: {
  draft: SaveDraft | null
  onOpenChange: (o: boolean) => void
  onSave: (name: string, note: string) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (draft) {
      setName(draft.name)
      setNote('')
    }
  }, [draft])

  return (
    <Dialog open={!!draft} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>儲存報告</DialogTitle>
          <DialogDescription>存下目前的結果快照，之後可在「已存報告」重新開啟。</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            await onSave(name, note)
            setBusy(false)
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="rp-name">報告名稱</Label>
            <Input id="rp-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="rp-note">備註（選填）</Label>
            <Textarea id="rp-note" rows={2} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="例如：討論搬家時間前先看一下" />
          </div>
          {draft && (
            <ul className="space-y-0.5 rounded-md border px-3 py-2 text-xs text-muted-foreground">
              {draft.summary.slice(0, 4).map((l) => (
                <li key={l} className="truncate">{l}</li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>取消</Button>
            <Button type="submit" disabled={busy || !name.trim()}>儲存</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const fmtDate = (t: number) => {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function ReportsSheet({ open, onOpenChange, onOpen }: { open: boolean; onOpenChange: (o: boolean) => void; onOpen: (r: SavedReport) => void }) {
  const [list, setList] = useState<SavedReport[] | null>(null)
  const [deleting, setDeleting] = useState<SavedReport | null>(null)

  useEffect(() => {
    if (!open) return
    let alive = true
    listReports()
      .then((l) => alive && setList(l))
      .catch(() => {
        if (alive) setList([])
        toast.error('無法讀取已存報告')
      })
    return () => {
      alive = false
    }
  }, [open])

  const remove = async (r: SavedReport) => {
    try {
      await deleteReport(r.id)
      setList((l) => (l ?? []).filter((x) => x.id !== r.id))
      toast('已刪除報告', { description: r.name })
    } catch {
      toast.error('刪除失敗')
    }
    setDeleting(null)
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-full gap-0 bg-background sm:max-w-md">
          <SheetHeader className="border-b">
            <SheetTitle>已存報告</SheetTitle>
            <SheetDescription>報告只存在這台裝置的瀏覽器裡，不會上傳。</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-4 py-3">
            {list === null ? null : list.length === 0 ? (
              <div className="py-16 text-center text-sm text-muted-foreground">
                <p>還沒有已存報告。</p>
                <p className="mt-1 text-xs">在雙人、流年或群組畫面按「儲存報告」，就會出現在這裡。</p>
              </div>
            ) : (
              <ul className="divide-y divide-divider">
                {list.map((r) => (
                  <li key={r.id} className="py-3">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{r.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground tabular">
                          {MODE_LABEL[r.mode]}・{fmtDate(r.createdAt)}
                        </p>
                      </div>
                      <div className="text-right leading-none">
                        <span className="text-xl font-bold tabular text-foreground">{r.score}</span>
                        <span className="ml-0.5 text-[11px] text-muted-foreground">{r.mode === 'group' ? '平均' : '/ 100'}</span>
                      </div>
                    </div>
                    {r.note && <p className="mt-1.5 text-xs leading-relaxed whitespace-pre-wrap">{r.note}</p>}
                    {r.summary[1] && <p className="mt-1 truncate text-xs text-muted-foreground">{r.summary[r.mode === 'liunian' ? 2 : 1]}</p>}
                    <div className="mt-2 flex gap-1.5">
                      <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs shadow-none" onClick={() => onOpen(r)}>
                        <FolderOpen className="size-3.5" />
                        開啟
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs text-muted-foreground" onClick={() => setDeleting(r)} aria-label={`刪除報告 ${r.name}`}>
                        <Trash2 className="size-3.5" />
                        刪除
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>刪除報告「{deleting?.name}」？</DialogTitle>
            <DialogDescription>刪除後無法復原。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(null)}>取消</Button>
            <Button variant="destructive" onClick={() => deleting && remove(deleting)}>刪除</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
