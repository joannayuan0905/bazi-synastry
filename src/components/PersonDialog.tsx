import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { CITY_PRESETS, computeChart, fmtLocal, pillarString } from '@/lib/bazi'
import { YEAR_FIX_HINT, birthYearIssue, cleanName, cleanTags, fieldForError, newId, toBirthInput, validatePersonForm, type Person } from '@/lib/people'
import { BIRTH_YEAR_RANGE, NAME_MAX_LEN } from '@/lib/rules'
import { TagEditor } from './TagEditor'

const blank = (): Person => ({
  id: newId(),
  name: '',
  gender: 'female',
  date: '1995-01-01',
  time: '12:00',
  timeUnknown: false,
  cityId: 'taipei',
  longitude: 121.56,
  tzOffset: 8,
  useTrueSolar: true,
  ziMode: 'late23',
  tags: [],
  note: '',
  createdAt: Date.now(),
})

/** 出生日期欄：年份超出範圍時欄位標紅、緊貼欄位下方顯示錯誤 */
export function BirthDateField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const issue = birthYearIssue(value)
  return (
    <div className="grid gap-2">
      <Label htmlFor="pd-date">陽曆出生日期</Label>
      <Input
        id="pd-date"
        type="date"
        min={`${BIRTH_YEAR_RANGE.min}-01-01`}
        max={`${BIRTH_YEAR_RANGE.max}-12-31`}
        value={value}
        aria-invalid={issue ? true : undefined}
        aria-describedby={issue ? 'pd-date-error' : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {issue && (
        <p id="pd-date-error" data-testid="date-error" role="alert" className="text-xs text-destructive">
          {issue}
        </p>
      )}
    </div>
  )
}

/** 預覽四柱：年份不合法時不排盤，改提示先修正年份 */
export function BirthPreview({ p }: { p: Person }) {
  if (birthYearIssue(p.date)) {
    return (
      <p data-testid="preview-blocked" className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
        {YEAR_FIX_HINT}
      </p>
    )
  }
  let preview = ''
  let solarNote = ''
  try {
    const c = computeChart(toBirthInput(p))
    preview = pillarString(c)
    if (c.tzCorrection) solarNote = `${c.tzCorrection.note}。`
    if (c.trueSolar) {
      const t = c.trueSolar
      solarNote += `真太陽時 ${fmtLocal(t.solar)}（經度 ${t.longitudeMinutes >= 0 ? '+' : ''}${t.longitudeMinutes.toFixed(1)} 分、均時差 ${t.eotMinutes >= 0 ? '+' : ''}${t.eotMinutes.toFixed(1)} 分）`
    }
  } catch {
    return null
  }
  return (
    <div data-testid="birth-preview" className="rounded-md border border-dashed px-3 py-2 text-sm">
      <span className="text-muted-foreground">預覽四柱：</span>
      <span className="tracking-wider">{preview}</span>
      {solarNote && <div className="mt-1 text-xs text-muted-foreground">{solarNote}</div>}
    </div>
  )
}

/** 儲存列（sticky 在表單底部）：驗證錯誤顯示在儲存鈕正上方，不用捲動就看得到 */
export function PersonFormFooter({ error, onCancel, onSave }: { error: string; onCancel: () => void; onSave: () => void }) {
  return (
    <DialogFooter data-testid="person-form-footer" className="sticky bottom-0 z-10 -mb-4 grid grid-cols-[auto_1fr] gap-2 bg-popover sm:flex sm:items-center">
      {error && (
        <p data-testid="form-error" role="alert" className="col-span-2 text-sm font-medium text-destructive sm:mr-auto">
          {error}
        </p>
      )}
      <Button variant="ghost" className="h-11 sm:h-8" onClick={onCancel}>取消</Button>
      <Button className="h-11 text-base sm:h-8 sm:text-sm" onClick={onSave}>儲存</Button>
    </DialogFooter>
  )
}

export function PersonDialog({
  open,
  onOpenChange,
  initial,
  onSave,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  initial: Person | null
  onSave: (p: Person) => void
}) {
  const [p, setP] = useState<Person>(initial ?? blank())
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (open) {
      setP(initial ? { ...initial } : blank())
      setSubmitted(false)
    }
  }, [open, initial])

  const set = <K extends keyof Person>(k: K, v: Person[K]) => setP((x) => ({ ...x, [k]: v }))

  // 按過一次儲存後，錯誤隨輸入即時更新，修好就自動消失
  const error = submitted ? validatePersonForm(p) : ''

  const submit = () => {
    const err = validatePersonForm(p)
    if (err) {
      setSubmitted(true)
      const el = document.getElementById(fieldForError(err) ?? '')
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      el?.focus({ preventScroll: true })
      return
    }
    const name = cleanName(p.name)
    onSave({ ...p, tags: cleanTags(p.tags), name, sample: initial?.sample && initial.name === name ? initial.sample : false })
  }

  const city = CITY_PRESETS.find((c) => c.id === p.cityId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">{initial ? '編輯人物' : '新增人物'}</DialogTitle>
          <DialogDescription>資料只存在這台裝置的瀏覽器中。</DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 py-1">
          <div className="grid grid-cols-[1fr_auto] items-end gap-4">
            <div className="grid gap-2">
              <Label htmlFor="pd-name">暱稱</Label>
              <Input id="pd-name" value={p.name} maxLength={NAME_MAX_LEN} onChange={(e) => set('name', e.target.value)} placeholder="例如：小安" />
            </div>
            <RadioGroup value={p.gender} onValueChange={(v) => set('gender', v as Person['gender'])} className="flex h-9 items-center gap-4">
              <label className="flex items-center gap-1.5 text-sm"><RadioGroupItem value="female" />女</label>
              <label className="flex items-center gap-1.5 text-sm"><RadioGroupItem value="male" />男</label>
            </RadioGroup>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <BirthDateField value={p.date} onChange={(v) => set('date', v)} />
            <div className="grid gap-2">
              <Label htmlFor="pd-time">出生時間</Label>
              <Input id="pd-time" type="time" value={p.time} disabled={p.timeUnknown} onChange={(e) => set('time', e.target.value)} />
            </div>
          </div>
          <label className="-mt-2 flex items-center gap-2 text-sm">
            <Checkbox checked={p.timeUnknown} onCheckedChange={(v) => set('timeUnknown', v === true)} />
            時辰不明（只排年、月、日三柱）
          </label>

          <div className="grid gap-2">
            <Label>出生地</Label>
            <Select
              value={p.cityId}
              onValueChange={(id) => {
                const c = CITY_PRESETS.find((x) => x.id === id)!
                setP((x) => ({ ...x, cityId: id, longitude: id === 'custom' ? x.longitude : c.longitude, tzOffset: id === 'custom' ? x.tzOffset : c.tzOffset }))
              }}
            >
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CITY_PRESETS.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                    {c.id !== 'custom' && <span className="text-muted-foreground"> {c.longitude}°E</span>}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 進階設定：預設收合；不懂的人照預設值即可 */}
          <details data-testid="advanced-settings" className="group rounded-md border">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 gap-y-0.5 px-3 py-2.5 text-sm select-none [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden className="size-3.5 text-muted-foreground transition-transform group-open:rotate-90" />
              <span className="font-medium">進階設定</span>
              <span className="min-w-0 text-xs text-muted-foreground">真太陽時、子時換日、經度、時區（不確定就用預設）</span>
            </summary>
            <div className="grid gap-5 border-t px-3 pt-3 pb-4">
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-2">
                  <Label htmlFor="pd-lon">經度 °E</Label>
                  <Input
                    id="pd-lon"
                    type="number"
                    step="0.01"
                    disabled={p.cityId !== 'custom'}
                    value={p.longitude}
                    onChange={(e) => set('longitude', Number(e.target.value))}
                  />
                </div>
                <div className="grid gap-2">
                  <Label>時區</Label>
                  <Select value={String(p.tzOffset)} disabled={p.cityId !== 'custom'} onValueChange={(v) => set('tzOffset', Number(v))}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="8">UTC+8</SelectItem>
                      <SelectItem value="9">UTC+9</SelectItem>
                      <SelectItem value="7">UTC+7</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <p className="col-span-2 text-xs text-muted-foreground">選「自訂」出生地時才能改經度與時區。</p>
              </div>

              <div className="flex items-start justify-between gap-4">
                <div className="text-sm">
                  <div className="font-medium">套用真太陽時</div>
                  <div className="text-xs text-muted-foreground">
                    依出生地經度把鐘錶時間換成當地太陽的時間（以 {city?.id === 'custom' ? `UTC+${p.tzOffset}` : `UTC+${city?.tzOffset}`} 的標準經線 {p.tzOffset * 15}°E 為準）。
                  </div>
                </div>
                <Switch checked={p.useTrueSolar} onCheckedChange={(v) => set('useTrueSolar', v)} disabled={p.timeUnknown} aria-label="套用真太陽時" />
              </div>

              <div className="grid gap-2">
                <Label>子時換日</Label>
                <RadioGroup value={p.ziMode} onValueChange={(v) => set('ziMode', v as Person['ziMode'])} className="grid gap-2">
                  <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="late23" />23:00 換日（晚子時算隔天日柱，預設）</label>
                  <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="midnight00" />00:00 換日（23 點仍算當天日柱）</label>
                </RadioGroup>
              </div>
            </div>
          </details>

          <div className="grid gap-2">
            <Label htmlFor="pd-tag">標籤</Label>
            <TagEditor id="pd-tag" tags={p.tags} onChange={(t) => set('tags', t)} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="pd-note">備註</Label>
            <Textarea id="pd-note" rows={2} value={p.note} onChange={(e) => set('note', e.target.value)} />
          </div>

          <BirthPreview p={p} />
        </div>

        {/* 儲存列固定在表單底部：手機上不用捲到最下面才按得到；錯誤也放這裡 */}
        <PersonFormFooter error={error} onCancel={() => onOpenChange(false)} onSave={submit} />
      </DialogContent>
    </Dialog>
  )
}
