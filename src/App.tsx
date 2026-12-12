import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, Download, GripVertical, Link2, Menu, Moon, Pencil, Plus, QrCode, Search, Sparkles, Sun, Trash2, TriangleAlert, Upload, UserRound, Users, X } from 'lucide-react'
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { TOASTER_PROPS, toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Toaster } from '@/components/ui/sonner'
import { AiSettingsPanel, AiStatusLabel } from '@/components/AiSettings'
import { BlindPage } from '@/components/BlindPage'
import { BlindQrFullscreen } from '@/components/BlindQr'
import { GroupView } from '@/components/GroupView'
import { PairView, type PairTab } from '@/components/PairView'
import { PersonDialog } from '@/components/PersonDialog'
import { ReportsSheet, SaveReportDialog, type SaveDraft } from '@/components/Reports'
import { SingleView } from '@/components/SingleView'
import { TagChip } from '@/components/TagEditor'
import { SelfBadge, copyText } from '@/components/shared'
import { AiSettingsContext } from '@/lib/aiHooks'
import { ENGINE_VERSION, computeChart, type Chart } from '@/lib/bazi'
import {
  allTags,
  blindQrTarget,
  exportJson,
  filterPeople,
  loadPeople,
  mergeImport,
  mergePeople,
  onboardingHint,
  parseImport,
  personViewKey,
  savePeople,
  selectionAfterSave,
  setSelf,
  toBirthInput,
  upsertPerson,
  type Person,
  type StorageKind,
  type Tag,
} from '@/lib/people'
import { defaultLens, type LensId } from '@/lib/relationshipLens'
import { createReport, defaultReportName, groupSummary, pairSummary, putReport, recomputeReport, type SavedReport } from '@/lib/reports'
import { BIRTH_YEAR_ERROR, LIUNIAN_DEFAULT_YEAR } from '@/lib/rules'
import { buildBlindUrl, buildShareUrl, modeFor, parseBlindHash, parseShareHash, type ViewMode } from '@/lib/share'
import { analyzeGroup, analyzePair, type PersonRef } from '@/lib/synastry'
import { applyTheme, readTheme, type Theme } from '@/lib/theme'
import { reorderOnDrop, withinListBounds } from '@/lib/dragBounds'
import { cn } from '@/lib/utils'

const SELECTED_KEY = 'bazi-synastry:selected'
const ONBOARD_KEY = 'bazi-synastry:onboard-dismissed'

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

/**
 * 頁首按鈕：手機上圖示下方加短標籤（長輩也看得懂），sm 以上圖示＋完整文字並排。
 * 手機點擊區至少 44×44px。
 */
function HeaderAction({
  icon,
  short,
  full,
  className,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { icon: React.ReactNode; short: string; full?: string }) {
  return (
    <Button
      variant="ghost"
      className={cn(
        'h-11 min-w-11 flex-col gap-0.5 px-1.5 text-xs leading-none font-normal sm:h-8 sm:min-w-0 sm:flex-row sm:gap-1.5 sm:px-2 sm:text-sm sm:font-medium',
        className,
      )}
      {...props}
    >
      {icon}
      <span className={cn(full && 'sm:hidden')}>{short}</span>
      {full && <span className="hidden sm:inline">{full}</span>}
      {children}
    </Button>
  )
}

/** 暫時檢視：開啟分享連結或已存報告時，用快照中的人物渲染，不寫入人物清單 */
interface TempView {
  kind: 'share' | 'report'
  title: string
  mode: ViewMode
  year: number
  people: Person[]
  /** 舊版引擎存的報告已重算：原分數 → 新分數 */
  recomputed?: { from: number; to: number }
}

function clearHash() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
}

function chartsFor(list: Person[]) {
  const m = new Map<string, Chart | Error>()
  for (const p of list) {
    try {
      m.set(p.id, computeChart(toBirthInput(p)))
    } catch (e) {
      m.set(p.id, e as Error)
    }
  }
  return m
}

function readSelected(): string[] | null {
  try {
    const s = localStorage.getItem(SELECTED_KEY)
    const v = s ? (JSON.parse(s) as unknown) : null
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null
  } catch {
    return null
  }
}

export default function App() {
  const [hash, setHash] = useState(() => location.hash)
  const [theme, setTheme] = useState<Theme>(readTheme)
  useEffect(() => applyTheme(theme), [theme])
  useEffect(() => {
    const h = () => setHash(location.hash)
    window.addEventListener('hashchange', h)
    return () => window.removeEventListener('hashchange', h)
  }, [])
  // 盲測連結：直接進落地頁，不載入人物清單（也就不會塞範例人物）
  const blind = useMemo(() => parseBlindHash(hash), [hash])
  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))

  return (
    <>
      {blind ? (
        <BlindPage
          link={blind}
          theme={theme}
          onToggleTheme={toggleTheme}
          onExit={() => {
            clearHash()
            setHash('')
          }}
        />
      ) : (
        <Dashboard theme={theme} onToggleTheme={toggleTheme} />
      )}
      <Toaster {...TOASTER_PROPS} theme={theme} />
    </>
  )
}

/**
 * 側欄人物列：只有按住左側把手才能拖（滑鼠、鍵盤 Space＋↑↓、手機長按 250ms），點列的其他地方維持勾選。
 * 拖曳中被拖的列 60% 不透明，並在新位置畫一條 2px 前景色插入線。
 */
function SortablePersonRow({ id, name, draggable, className, children }: { id: string; name: string; draggable: boolean; className: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !draggable })
  return (
    <li
      ref={setNodeRef}
      data-testid="sidebar-person"
      data-person-id={id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        className,
        'relative',
        isDragging && 'z-10 opacity-60 before:absolute before:inset-x-1 before:-top-[3px] before:h-0.5 before:rounded-full before:bg-foreground',
      )}
    >
      {draggable && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          data-testid="drag-handle"
          {...attributes}
          {...listeners}
          aria-label={`拖曳排序 ${name}`}
          title="按住拖曳排序"
          className="-mr-1.5 -ml-1.5 flex h-10 w-7 shrink-0 lg:h-7 lg:w-5 cursor-grab touch-none items-center justify-center rounded-sm text-faint hover:text-foreground focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing"
        >
          <GripVertical className="size-3.5" />
        </button>
      )}
      {children}
    </li>
  )
}

function Dashboard({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const [people, setPeople] = useState<Person[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [storage, setStorage] = useState<StorageKind>('indexeddb')
  const [loaded, setLoaded] = useState(false)
  const [editing, setEditing] = useState<Person | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState<Person | null>(null)
  const [confirmSamples, setConfirmSamples] = useState(false)
  const [onboardDismissed, setOnboardDismissed] = useState(() => readFlag(ONBOARD_KEY))
  const [sheetOpen, setSheetOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [tagFilter, setTagFilter] = useState<Tag[]>([])
  const [pairTab, setPairTab] = useState<PairTab>('natal')
  const [year, setYear] = useState(LIUNIAN_DEFAULT_YEAR)
  const [temp, setTemp] = useState<TempView | null>(null)
  const [qrOpen, setQrOpen] = useState(false)
  const [reportsOpen, setReportsOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const aiSettings = useMemo(() => ({ open: () => setAiOpen(true) }), [])
  const [saveDraft, setSaveDraft] = useState<SaveDraft | null>(null)
  const [lensPick, setLensPick] = useState<{ key: string; lens: LensId } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const loadedPeople = useRef<Person[] | null>(null)
  const collision = useMemo(() => withinListBounds(), [])
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const enterTemp = useCallback((t: TempView) => {
    setTemp(t)
    setPairTab(t.mode === 'liunian' ? 'liunian' : 'natal')
    setYear(t.year)
    window.scrollTo({ top: 0 })
  }, [])

  // 分享連結：載入時與 hash 改變時解析；格式錯誤 → toast 並忽略
  useEffect(() => {
    const handle = () => {
      const res = parseShareHash(location.hash)
      // 上一頁或手動清掉 hash：離開分享檢視，回到自己的人物清單（已存報告不靠 hash，不受影響）
      if (!res) {
        setTemp((t) => (t?.kind === 'share' ? null : t))
        return
      }
      if (!res.ok) {
        toast.error('無法開啟分享連結', { description: res.error })
        clearHash()
        return
      }
      enterTemp({ kind: 'share', title: '分享的命盤', ...res.state })
    }
    handle()
    window.addEventListener('hashchange', handle)
    return () => window.removeEventListener('hashchange', handle)
  }, [enterTemp])

  useEffect(() => {
    loadPeople().then(({ people, storage, issue }) => {
      loadedPeople.current = people
      setPeople(people)
      setStorage(storage)
      if (issue === 'corrupt')
        toast.error('本機的人物資料讀不出來', { description: '原本的資料已原封保留並另存一份，不會被清掉；可以用「匯入 JSON」還原備份。', duration: 10000 })
      else if (issue === 'repaired') toast('部分人物資料有缺漏，已自動修正', { description: '修正前的原始資料已另存一份。' })
      const saved = readSelected()
      setSelected(saved ? saved.filter((id) => people.some((p) => p.id === id)) : people.slice(0, 1).map((p) => p.id))
      setLoaded(true)
    })
  }, [])

  // 剛載入的清單不寫回：載入失敗時畫面是空清單，寫回會把原本的資料蓋掉
  useEffect(() => {
    if (!loaded || people === loadedPeople.current) return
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

  const charts = useMemo(() => chartsFor(people), [people])
  const tempCharts = useMemo(() => (temp ? chartsFor(temp.people) : null), [temp])

  const refs: PersonRef[] = useMemo(() => {
    const src = temp ? temp.people : people.filter((p) => selected.includes(p.id))
    const cm = temp ? tempCharts! : charts
    return src.flatMap((p) => {
      const c = cm.get(p.id)
      return c && !(c instanceof Error) ? [{ id: p.id, name: p.name, chart: c }] : []
    })
  }, [temp, tempCharts, people, selected, charts])

  /** 目前畫面上的人物（出生資料），分享與存報告都用它 */
  const viewPeople = useMemo(() => {
    const src = temp ? temp.people : people
    return refs.map((r) => src.find((p) => p.id === r.id)!).filter(Boolean)
  }, [refs, temp, people])

  const pair = useMemo(() => (refs.length === 2 ? analyzePair(refs[0], refs[1]) : null), [refs])
  // 關係視角：換了一組人就回到預設（依對方標籤）；切換只換解讀層，pair 不重算
  const pairKey = `${temp ? 'temp:' : ''}${refs.map((r) => r.id).join('|')}`
  const lens: LensId =
    lensPick && lensPick.key === pairKey ? lensPick.lens : viewPeople.length === 2 ? defaultLens(viewPeople[0], viewPeople[1]) : 'partner'
  const pairTags = useMemo(() => ({ a: viewPeople[0]?.tags, b: viewPeople[1]?.tags }), [viewPeople])
  const group = useMemo(() => (refs.length >= 3 ? analyzeGroup(refs) : null), [refs])
  const mode = modeFor(refs.length, pairTab === 'liunian')

  const visible = useMemo(() => filterPeople(people, query, tagFilter), [people, query, tagFilter])
  const filtering = query.trim() !== '' || tagFilter.length > 0

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) return
    setPeople((l) => reorderOnDrop(l, String(active.id), String(over.id)))
  }
  const nameOf = (id: string | number) => people.find((p) => p.id === id)?.name ?? ''
  const posOf = (id: string | number) => people.findIndex((p) => p.id === id) + 1
  const announcements: Announcements = {
    onDragStart: ({ active }) => `已拿起 ${nameOf(active.id)}，目前在第 ${posOf(active.id)} 位。`,
    onDragOver: ({ over }) => (over ? `已移到第 ${posOf(over.id)} 位` : '不在清單範圍內'),
    onDragEnd: ({ active, over }) => (over ? `已放下 ${nameOf(active.id)}，在第 ${posOf(over.id)} 位` : `已取消拖曳，${nameOf(active.id)} 回到原位`),
    onDragCancel: ({ active }) => `已取消拖曳，${nameOf(active.id)} 回到原位`,
  }
  const tagOptions = useMemo(() => allTags(people), [people])

  const share = async () => {
    if (!viewPeople.length) return
    const url = buildShareUrl({ mode, year, people: viewPeople }, location.href)
    await copyText(url)
    toast.success('已複製分享連結', {
      duration: 8000,
      description: (
        <span className="block space-y-1">
          <span data-testid="share-birth-warning" className="flex items-start gap-1.5 border-l-2 border-destructive/70 pl-2 font-medium text-foreground">
            <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0 text-destructive" />
            連結內含出生資料（日期、時間、出生地），只傳給你信任的人。
          </span>
          <span className="block">對方開啟即可看到同樣的畫面；不經過任何伺服器。</span>
        </span>
      ),
    })
  }

  const closeTemp = () => {
    setTemp(null)
    clearHash()
  }

  const keepTemp = () => {
    if (!temp) return
    const { people: next, added, existing } = mergePeople(people, temp.people)
    setPeople(next)
    setSelected([...existing, ...added].map((p) => p.id))
    toast.success(`已存入 ${added.length} 位人物`, existing.length ? { description: `${existing.length} 位已在清單中，未重複新增` } : undefined)
    closeTemp()
  }

  const openSave = () => {
    if (mode === 'single') return
    const names = viewPeople.map((p) => p.name)
    const summary = group ? groupSummary(group) : pair ? pairSummary(pair, mode === 'liunian' ? 'liunian' : 'pair', year) : []
    setSaveDraft({
      mode,
      year,
      people: viewPeople,
      score: group ? group.average : (pair?.score ?? 0),
      summary,
      name: defaultReportName(names, mode, year),
    })
  }

  const doSave = async (name: string, note: string) => {
    if (!saveDraft) return
    const { mode, year, people, score, summary } = saveDraft
    try {
      await putReport(createReport({ mode, year, people, score, summary, name, note }))
      toast.success('已儲存報告', { description: name })
      setSaveDraft(null)
    } catch (e) {
      toast.error('儲存失敗', { description: (e as Error).message })
    }
  }

  const openReport = (r: SavedReport) => {
    setReportsOpen(false)
    let recomputed: TempView['recomputed']
    if (r.engineVersion !== ENGINE_VERSION) {
      try {
        const fresh = recomputeReport(r)
        recomputed = { from: r.score, to: fresh.score }
        putReport(fresh).catch(() => undefined)
      } catch {
        /* 人物資料損壞：照舊開啟，畫面會顯示資料錯誤 */
      }
    }
    enterTemp({ kind: 'report', title: r.name, mode: r.mode, year: r.year, people: r.people, recomputed })
  }

  const toggle = (id: string, on: boolean) => {
    // 在分享／報告檢視中改勾選 → 回到自己的人物清單
    if (temp) closeTemp()
    setSelected((s) => (on ? [...s.filter((x) => x !== id), id] : s.filter((x) => x !== id)))
  }

  const save = (p: Person) => {
    const isNew = !editing
    setPeople((list) => upsertPerson(list, p))
    // 第一位真實人物：只看他的單人命盤，不自動跟範例配成合盤
    setSelected((s) => selectionAfterSave(people, s, p, isNew))
    // 在分享／報告的暫時檢視中編輯清單人物：回到自己的清單，畫面才會是剛存的資料
    if (temp) closeTemp()
    setDialogOpen(false)
    // 手機：存檔後收起人物清單，直接看到命盤
    setSheetOpen(false)
    toast.success(isNew ? '已新增' : '已更新')
  }

  const clearSamples = () => {
    const ids = people.filter((p) => p.sample).map((p) => p.id)
    setPeople((l) => l.filter((p) => !p.sample))
    setSelected((s) => s.filter((id) => !ids.includes(id)))
    setConfirmSamples(false)
    toast('已刪除範例人物')
  }

  const dismissOnboard = () => {
    setOnboardDismissed(true)
    try {
      localStorage.setItem(ONBOARD_KEY, '1')
    } catch {
      /* ignore */
    }
  }

  const remove = (id: string) => {
    setPeople((l) => l.filter((x) => x.id !== id))
    setSelected((s) => s.filter((x) => x !== id))
  }

  const toggleSelf = (p: Person) => {
    setPeople((l) => setSelf(l, p.isSelf ? null : p.id))
    toast.success(p.isSelf ? `已取消「${p.name}」的本人標記` : `已把「${p.name}」設為本人`)
  }

  const qrTarget = useMemo(() => blindQrTarget(people, temp ? [] : viewPeople.map((p) => p.id)), [people, temp, viewPeople])
  const selfPerson = qrTarget.kind === 'self' ? qrTarget.person : null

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
      const { people: list, skipped } = parseImport(await file.text())
      setPeople((cur) => mergeImport(cur, list))
      toast.success(`已匯入 ${list.length} 位人物`, skipped ? { description: `略過 ${skipped} 位：出生日期有誤，或不在支援範圍（${BIRTH_YEAR_ERROR}）` } : undefined)
    } catch (e) {
      toast.error(`匯入失敗：${(e as Error).message}`)
    }
  }

  const list = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-1 pb-3">
        <div className="text-[13px] font-semibold">
          人物 <span className="font-normal text-muted-foreground">({people.length})</span>
          <span className="ml-2 text-xs font-normal text-muted-foreground">已選 {selected.length}</span>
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

      {people.length > 0 && (
        <div className="space-y-2 px-1 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋名字或標籤"
              aria-label="搜尋人物"
              className="h-8 bg-card pl-8 text-sm shadow-none"
            />
            {query && (
              <button type="button" aria-label="清除搜尋" onClick={() => setQuery('')} className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="依標籤篩選">
            {tagOptions.map((t) => {
              const on = tagFilter.includes(t)
              return (
                <TagChip key={t} active={on} className="h-6 px-1.5 text-xs" onClick={() => setTagFilter((f) => (on ? f.filter((x) => x !== t) : [...f, t]))}>
                  {t}
                </TagChip>
              )
            })}
          </div>
        </div>
      )}

      {filtering && visible.length > 0 && <p className="px-1 pb-1.5 text-xs text-muted-foreground">清除篩選後可拖曳排序</p>}
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragEnd={onDragEnd}
        accessibility={{ announcements, screenReaderInstructions: { draggable: '按空白鍵拿起，上下鍵移動，再按空白鍵放下；按 Esc 取消。' } }}
      >
      <SortableContext items={visible.map((p) => p.id)} strategy={verticalListSortingStrategy}>
      <ul data-dnd-bounds className="-mx-1 flex-1 space-y-1 overflow-y-auto" aria-label="人物清單">
        {visible.map((p) => {
          const c = charts.get(p.id)
          const on = selected.includes(p.id)
          return (
            <SortablePersonRow
              key={p.id}
              id={p.id}
              name={p.name}
              draggable={!filtering}
              className={cn(
                'group flex items-center gap-3 rounded-lg border px-2.5 py-2 transition-colors',
                on ? 'border-border bg-sidebar-accent' : 'border-transparent hover:bg-sidebar-accent/70',
              )}
            >
              <Checkbox id={`sel-${p.id}`} checked={on} onCheckedChange={(v) => toggle(p.id, v === true)} aria-label={`選取 ${p.name}`} />
              <label htmlFor={`sel-${p.id}`} className="min-w-0 flex-1 cursor-pointer">
                <div className="flex items-baseline gap-1.5 overflow-hidden">
                  <span className="max-w-full shrink-0 truncate text-[13px] font-medium" title={p.name}>{p.name}</span>
                  {p.isSelf && <SelfBadge />}
                  {p.tags.length > 0 && <span className="min-w-0 truncate text-xs text-muted-foreground">{p.tags.join('・')}</span>}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {c instanceof Error || !c ? '資料錯誤' : `${c.dayMaster}${c.dayMasterWuXing}日主・${p.date}${p.timeUnknown ? '・時辰不明' : ''}`}
                </div>
              </label>
              <div className="flex shrink-0 opacity-70 group-hover:opacity-100 max-lg:opacity-100">
                <Button
                  size="icon"
                  variant="ghost"
                  className={cn('size-10 lg:size-7', p.isSelf && 'text-foreground')}
                  data-testid="set-self"
                  data-person-id={p.id}
                  aria-pressed={!!p.isSelf}
                  aria-label={p.isSelf ? `取消「${p.name}」的本人標記` : `把「${p.name}」設為本人`}
                  title={p.isSelf ? '取消本人' : '設為本人'}
                  onClick={() => toggleSelf(p)}
                >
                  <UserRound className={cn('size-3.5', p.isSelf && 'fill-current')} />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-10 lg:size-7"
                  aria-label={`編輯 ${p.name}`}
                  onClick={() => {
                    setEditing(p)
                    setDialogOpen(true)
                  }}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button size="icon" variant="ghost" className="size-10 lg:size-7" aria-label={`刪除 ${p.name}`} onClick={() => setDeleting(p)}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </SortablePersonRow>
          )
        })}
        {loaded && people.length === 0 && <li className="px-2 py-6 text-center text-sm text-muted-foreground">尚無人物，點「新增」開始。</li>}
        {people.length > 0 && visible.length === 0 && (
          <li className="px-2 py-6 text-center text-sm text-muted-foreground">
            沒有符合的人物。
            <button type="button" className="ml-1 underline underline-offset-2" onClick={() => { setQuery(''); setTagFilter([]) }}>
              清除篩選
            </button>
          </li>
        )}
      </ul>
      </SortableContext>
      </DndContext>

      <div className="mt-3 space-y-2 border-t pt-3">
        {hasSamples && (
          <Button
            variant="ghost"
            size="sm"
            data-testid="clear-samples"
            className="h-10 w-full justify-start text-muted-foreground lg:h-8"
            onClick={() => setConfirmSamples(true)}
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
        <p className="px-1 text-xs text-muted-foreground">
          {storage === 'memory' ? '這個瀏覽器無法保存資料，關掉頁面後會清空；記得匯出備份。' : '資料只存在這台裝置的瀏覽器裡，不需登入、不會上傳。'}
        </p>
      </div>
    </div>
  )

  let main: React.ReactNode
  if (!loaded) main = null
  else if (refs.length === 0)
    main = (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <p className="text-2xl">勾選一位人物開始</p>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
          勾 1 人看命盤，勾 2 人看合盤，勾 3 人以上看群組矩陣。
        </p>
        <Button variant="outline" className="mt-6 lg:hidden" onClick={() => setSheetOpen(true)}>
          <Users className="size-4" />
          開啟人物清單
        </Button>
      </div>
    )
  else if (refs.length === 1) {
    const own = temp ? undefined : people.find((p) => p.id === refs[0].id)
    const src = own ?? temp?.people.find((p) => p.id === refs[0].id)
    const hint = own ? onboardingHint(people, own.id, onboardDismissed) : null
    main = (
      <>
        {hint && own && (
          <div data-testid="onboarding-hint" role="status" className="mb-6 rounded-[10px] border bg-card px-4 py-3 text-sm">
            <p className="font-medium">「{own.name}」的命盤已建立，現在只顯示這一位。</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {hint.setSelf && '如果這是你自己，設為本人後「我的盲測 QR」會用這張命盤。'}
              {hint.setSelf && hint.clearSamples && ' '}
              {hint.clearSamples && '清單裡的範例人物用不到了，可以一鍵清掉。'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {hint.setSelf && (
                <Button size="sm" variant="outline" className="h-9 gap-1" onClick={() => toggleSelf(own)}>
                  <UserRound className="size-3.5" />
                  這是我，設為本人
                </Button>
              )}
              {hint.clearSamples && (
                <Button size="sm" variant="outline" className="h-9 gap-1" onClick={() => setConfirmSamples(true)}>
                  <Trash2 className="size-3.5" />
                  清掉範例人物
                </Button>
              )}
              <Button size="sm" variant="ghost" className="h-9" onClick={dismissOnboard}>知道了</Button>
            </div>
          </div>
        )}
        <SingleView key={src ? personViewKey(src) : refs[0].id} person={refs[0]} tags={src?.tags} self={own && { isSelf: !!own.isSelf, onToggle: () => toggleSelf(own) }} />
      </>
    )
  }
  else if (pair)
    main = (
      <PairView
        r={pair}
        lens={lens}
        onLensChange={(l) => setLensPick({ key: pairKey, lens: l })}
        tab={pairTab}
        onTabChange={setPairTab}
        year={year}
        onYearChange={setYear}
        onSaveReport={openSave}
        tags={pairTags}
      />
    )
  else if (group) main = <GroupView g={group} onSaveReport={openSave} />

  const banner = temp && (
    <div role="status" className="mb-6 flex flex-col gap-3 rounded-[10px] border bg-card px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-medium">{temp.kind === 'share' ? '你正在查看分享的命盤' : `你正在查看已存報告「${temp.title}」`}</p>
        <p className="text-xs text-muted-foreground">
          {temp.kind === 'share' ? '這些人物只是暫時顯示，尚未存進你的清單。' : '報告為儲存當時的人物快照，不會影響你的清單。'}
        </p>
        {temp.recomputed && (
          <p className="mt-1 text-xs text-foreground">
            已用最新算法重新計算（分數 {temp.recomputed.from} → {temp.recomputed.to}）
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={keepTemp}>存入我的人物清單</Button>
        <Button size="sm" variant="ghost" onClick={closeTemp} className="gap-1">
          <X className="size-3.5" />
          {temp.kind === 'share' ? '關閉分享' : '關閉報告'}
        </Button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b bg-card">
        <div className="flex min-h-12 flex-wrap items-center gap-x-3 px-3 sm:px-6">
          <HeaderAction className="lg:hidden" icon={<Menu className="size-5 sm:size-4" />} short="人物" full="人物清單" aria-label="人物清單" onClick={() => setSheetOpen(true)} />
          <h1 className="shrink-0 py-2 text-base font-semibold tracking-[0.06em]">
            八字<span className="mx-0.5 text-faint">・</span>合盤
          </h1>
          <span className="hidden text-xs text-muted-foreground lg:inline">排盤與干支互動參考</span>
          <div data-testid="header-actions" className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-0.5 sm:gap-1.5">
            <span className="mr-1 hidden rounded-md border bg-card px-2 py-0.5 text-xs md:inline">
              {refs.length === 0 ? '未選取' : mode === 'single' ? '個人' : mode === 'pair' ? '雙人' : mode === 'liunian' ? '雙人・流年' : `群組 ${refs.length} 人`}
            </span>
            <HeaderAction icon={<Link2 className="size-4" />} short="分享" full="複製分享連結" onClick={share} disabled={!refs.length} aria-label="複製分享連結（內含出生資料）" title="複製分享連結：連結內含出生資料" />
            <HeaderAction
              data-testid="blind-qr-button"
              icon={<QrCode className="size-4" />}
              short="盲測"
              full="我的盲測 QR"
              onClick={() => setQrOpen(true)}
              disabled={!loaded}
              aria-label="我的盲測 QR"
              title={selfPerson ? `以本人「${selfPerson.name}」產生盲測 QR` : '請先指定你自己的命盤'}
            />
            <HeaderAction icon={<Bookmark className="size-4" />} short="報告" full="已存報告" onClick={() => setReportsOpen(true)} aria-label="已存報告" />
            <HeaderAction
              data-testid="ai-settings-button"
              icon={<Sparkles className="size-4" />}
              short="AI"
              full="AI 設定"
              className="relative"
              onClick={() => setAiOpen(true)}
              title="AI 設定：用自己的 API Key 站內解盤"
            >
              <AiStatusLabel className="text-xs font-normal text-muted-foreground" />
            </HeaderAction>
            <HeaderAction
              data-testid="theme-toggle"
              icon={theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
              short={theme === 'dark' ? '淺色' : '深色'}
              className="sm:size-8 sm:px-0 [&>span:last-child]:sm:hidden"
              aria-label={theme === 'dark' ? '切換為淺色' : '切換為深色'}
              title={theme === 'dark' ? '切換為淺色' : '切換為深色'}
              onClick={onToggleTheme}
            />
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className="hidden w-72 shrink-0 border-r bg-sidebar lg:block">
          <div className="sticky top-12 h-[calc(100vh-3rem)] px-3 py-4">{list}</div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-6xl">
            {banner}
            <AiSettingsContext.Provider value={aiSettings}>{main}</AiSettingsContext.Provider>
          </div>
        </main>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="top" className="max-h-[85vh] bg-sidebar p-4">
          <SheetHeader className="p-0 pb-2">
            <SheetTitle>人物清單</SheetTitle>
            <SheetDescription>勾選人數決定顯示模式</SheetDescription>
          </SheetHeader>
          <div className="h-[min(62vh,520px)]">{list}</div>
        </SheetContent>
      </Sheet>

      <PersonDialog open={dialogOpen} onOpenChange={setDialogOpen} initial={editing} onSave={save} />

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="break-all">刪除「{deleting?.name}」？</DialogTitle>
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

      <Dialog open={confirmSamples} onOpenChange={setConfirmSamples}>
        <DialogContent className="sm:max-w-sm" data-testid="confirm-clear-samples">
          <DialogHeader>
            <DialogTitle>刪除所有範例人物？</DialogTitle>
            <DialogDescription>
              會從清單移除 {people.filter((p) => p.sample).length} 位「範例・」開頭的人物，你自己新增的人物不受影響。刪除後無法復原。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmSamples(false)}>取消</Button>
            <Button variant="destructive" onClick={clearSamples}>刪除範例人物</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SaveReportDialog draft={saveDraft} onOpenChange={(o) => !o && setSaveDraft(null)} onSave={doSave} />
      <ReportsSheet open={reportsOpen} onOpenChange={setReportsOpen} onOpen={openReport} />
      <AiSettingsPanel open={aiOpen} onOpenChange={setAiOpen} />
      {qrOpen && (
        <BlindQrFullscreen
          target={qrTarget}
          buildUrl={(p) => buildBlindUrl(p, location.href)}
          onSetSelf={(p) => setPeople((l) => setSelf(l, p.id))}
          onClose={() => setQrOpen(false)}
        />
      )}
    </div>
  )
}
