import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Menu, Pencil, Plus, Trash2, Upload, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Toaster } from '@/components/ui/sonner'
import { GroupView } from '@/components/GroupView'
import { PairView } from '@/components/PairView'
import { PersonDialog } from '@/components/PersonDialog'
import { SingleView } from '@/components/SingleView'
import { computeChart, type Chart } from '@/lib/bazi'
import { exportJson, loadPeople, parseImport, savePeople, toBirthInput, type Person, type StorageKind } from '@/lib/people'
import { analyzeGroup, analyzePair, type PersonRef } from '@/lib/synastry'
import { cn } from '@/lib/utils'

const SELECTED_KEY = 'bazi-synastry:selected'

function readSelected(): string[] | null {
  try {
    const s = localStorage.getItem(SELECTED_KEY)
    return s ? (JSON.parse(s) as string[]) : null
  } catch {
    return null
  }
}

export default function App() {
  const [people, setPeople] = useState<Person[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [storage, setStorage] = useState<StorageKind>('indexeddb')
  const [loaded, setLoaded] = useState(false)
  const [editing, setEditing] = useState<Person | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState<Person | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadPeople().then(({ people, storage }) => {
      setPeople(people)
      setStorage(storage)
      const saved = readSelected()
      setSelected(saved ? saved.filter((id) => people.some((p) => p.id === id)) : people.slice(0, 1).map((p) => p.id))
      setLoaded(true)
    })
  }, [])

  useEffect(() => {
    if (!loaded) return
    savePeople(people, storage)
  }, [people, storage, loaded])

  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(SELECTED_KEY, JSON.stringify(selected))
    } catch {
      /* ignore */
    }
  }, [selected, loaded])

  const charts = useMemo(() => {
    const m = new Map<string, Chart | Error>()
    for (const p of people) {
      try {
        m.set(p.id, computeChart(toBirthInput(p)))
      } catch (e) {
        m.set(p.id, e as Error)
      }
    }
    return m
  }, [people])

  const refs: PersonRef[] = useMemo(
    () =>
      people
        .filter((p) => selected.includes(p.id))
        .flatMap((p) => {
          const c = charts.get(p.id)
          return c && !(c instanceof Error) ? [{ id: p.id, name: p.name, chart: c }] : []
        }),
    [people, selected, charts],
  )

  const toggle = (id: string, on: boolean) => setSelected((s) => (on ? [...s.filter((x) => x !== id), id] : s.filter((x) => x !== id)))

  const save = (p: Person) => {
    setPeople((list) => (list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p]))
    if (!editing) setSelected((s) => [...s, p.id])
    setDialogOpen(false)
    toast.success(editing ? '已更新' : '已新增')
  }

  const remove = (id: string) => {
    setPeople((l) => l.filter((x) => x.id !== id))
    setSelected((s) => s.filter((x) => x !== id))
  }

  const hasSamples = people.some((p) => p.sample)

  const doExport = () => {
    const blob = new Blob([exportJson(people)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `bazi-people-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const doImport = async (file: File) => {
    try {
      const list = parseImport(await file.text())
      setPeople((cur) => {
        const map = new Map(cur.map((p) => [p.id, p]))
        for (const p of list) map.set(p.id, p)
        return [...map.values()]
      })
      toast.success(`已匯入 ${list.length} 位人物`)
    } catch (e) {
      toast.error(`匯入失敗：${(e as Error).message}`)
    }
  }

  const list = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-1 pb-3">
        <div className="text-sm">
          人物 <span className="text-muted-foreground">({people.length})</span>
          <span className="ml-2 text-xs text-muted-foreground">已選 {selected.length}</span>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="gap-1"
          onClick={() => {
            setEditing(null)
            setDialogOpen(true)
          }}
        >
          <Plus className="size-3.5" />
          新增
        </Button>
      </div>

      <ul className="-mx-1 flex-1 space-y-0.5 overflow-y-auto">
        {people.map((p) => {
          const c = charts.get(p.id)
          const on = selected.includes(p.id)
          return (
            <li
              key={p.id}
              className={cn('group flex items-center gap-3 rounded-sm px-2 py-2 transition-colors', on ? 'bg-accent' : 'hover:bg-accent/50')}
            >
              <Checkbox id={`sel-${p.id}`} checked={on} onCheckedChange={(v) => toggle(p.id, v === true)} aria-label={`選取 ${p.name}`} />
              <label htmlFor={`sel-${p.id}`} className="min-w-0 flex-1 cursor-pointer">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm">{p.name}</span>
                  {p.tags.map((t) => (
                    <span key={t} className="shrink-0 rounded-sm border px-1 text-[10px] leading-4 text-muted-foreground">{t}</span>
                  ))}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {c instanceof Error || !c ? '資料錯誤' : `${c.dayMaster}${c.dayMasterWuXing}日主・${p.date}${p.timeUnknown ? '・時辰不明' : ''}`}
                </div>
              </label>
              <div className="flex shrink-0 opacity-60 group-hover:opacity-100">
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  aria-label={`編輯 ${p.name}`}
                  onClick={() => {
                    setEditing(p)
                    setDialogOpen(true)
                  }}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button size="icon" variant="ghost" className="size-7" aria-label={`刪除 ${p.name}`} onClick={() => setDeleting(p)}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </li>
          )
        })}
        {loaded && people.length === 0 && <li className="px-2 py-6 text-center text-sm text-muted-foreground">尚無人物，點「新增」開始。</li>}
      </ul>

      <div className="mt-3 space-y-2 border-t pt-3">
        {hasSamples && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-muted-foreground"
            onClick={() => {
              const ids = people.filter((p) => p.sample).map((p) => p.id)
              setPeople((l) => l.filter((p) => !p.sample))
              setSelected((s) => s.filter((id) => !ids.includes(id)))
              toast('已刪除範例人物')
            }}
          >
            <Trash2 className="size-3.5" />
            一鍵刪除範例人物
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" onClick={doExport} disabled={!people.length}>
            <Download className="size-3.5" />
            匯出 JSON
          </Button>
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="size-3.5" />
            匯入 JSON
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) doImport(f)
            e.target.value = ''
          }}
        />
        <p className="px-1 text-[11px] text-muted-foreground">
          資料存在本機 {storage === 'indexeddb' ? 'IndexedDB' : storage === 'localstorage' ? 'localStorage' : '記憶體（無法保存）'}，不需登入。
        </p>
      </div>
    </div>
  )

  let main: React.ReactNode
  if (!loaded) main = null
  else if (refs.length === 0)
    main = (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <p className="font-serif-tc text-2xl">勾選一位人物開始</p>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
          勾 1 人看命盤，勾 2 人看合盤，勾 3 人以上看群組矩陣。
        </p>
        <Button variant="outline" className="mt-6 lg:hidden" onClick={() => setSheetOpen(true)}>
          <Users className="size-4" />
          開啟人物清單
        </Button>
      </div>
    )
  else if (refs.length === 1) main = <SingleView person={refs[0]} />
  else if (refs.length === 2) main = <PairView r={analyzePair(refs[0], refs[1])} />
  else main = <GroupView g={analyzeGroup(refs)} />

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="人物清單" onClick={() => setSheetOpen(true)}>
            <Menu className="size-5" />
          </Button>
          <h1 className="font-serif-tc text-lg tracking-[0.15em]">
            八字<span className="text-cinnabar">・</span>合盤
          </h1>
          <span className="hidden text-xs text-muted-foreground sm:inline">排盤與干支互動參考</span>
          <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <span className="hidden sm:inline">模式</span>
            <span className="rounded-sm border px-2 py-0.5 text-foreground">
              {refs.length <= 1 ? '個人' : refs.length === 2 ? '雙人' : `群組 ${refs.length} 人`}
            </span>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className="hidden w-72 shrink-0 border-r bg-sidebar/60 lg:block">
          <div className="sticky top-14 h-[calc(100vh-3.5rem)] p-4">{list}</div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-12">
          <div className="mx-auto max-w-6xl">{main}</div>
        </main>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="top" className="max-h-[85vh] bg-background p-4">
          <SheetHeader className="p-0 pb-2">
            <SheetTitle className="font-serif-tc">人物清單</SheetTitle>
            <SheetDescription>勾選人數決定顯示模式</SheetDescription>
          </SheetHeader>
          <div className="h-[min(62vh,520px)]">{list}</div>
        </SheetContent>
      </Sheet>

      <PersonDialog open={dialogOpen} onOpenChange={setDialogOpen} initial={editing} onSave={save} />

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>刪除「{deleting?.name}」？</DialogTitle>
            <DialogDescription>刪除後無法復原，建議先匯出 JSON 備份。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(null)}>取消</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deleting) remove(deleting.id)
                setDeleting(null)
              }}
            >
              刪除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Toaster position="bottom-center" />
    </div>
  )
}
