import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Moon, Sun } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { computeChart } from '@/lib/bazi'
import { BLIND_HOURS, blindResult, parseBirthDigits, type BlindResult, type EnergyLevel } from '@/lib/blind'
import { toBirthInput } from '@/lib/people'
import { WU_XING, type WuXing } from '@/lib/rules'
import type { BlindLink } from '@/lib/share'
import type { Theme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { WX_COLOR } from './charts'
import { copyText } from './shared'

interface Props {
  link: BlindLink
  theme: Theme
  onToggleTheme: () => void
  onExit: () => void
}

/** 朋友的生日只活在這個元件的 state：不寫 IndexedDB、localStorage，也不進網址列 */
interface Draft {
  digits: string
  hour: string
  unknown: boolean
}
const EMPTY: Draft = { digits: '', hour: '', unknown: false }

export function BlindPage({ link, theme, onToggleTheme, onExit }: Props) {
  const [result, setResult] = useState<BlindResult | null>(null)
  // 返回鍵回到輸入畫面時保留剛剛填的內容（只在記憶體）；「再測一次」才清空
  const [draft, setDraft] = useState<Draft>(EMPTY)

  // 返回鍵：從結果回到輸入畫面（history state 不帶任何生日）
  useEffect(() => {
    const back = () => setResult(null)
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])

  const show = (r: BlindResult) => {
    history.pushState({ blindResult: true }, '')
    setResult(r)
    window.scrollTo({ top: 0 })
  }
  const restart = () => {
    setDraft(EMPTY)
    if (history.state?.blindResult) history.back()
    else setResult(null)
  }

  const name = link.ok ? link.owner.name : ''
  return (
    <div className="min-h-dvh bg-background">
      <header className="flex h-[52px] items-center justify-between border-b bg-card px-5">
        <div className="flex items-center gap-2 text-[15px] font-semibold tracking-[0.02em]">
          八字・合盤
          <span className="rounded-md border px-[7px] py-0.5 text-[11px] font-medium">匿名盲測</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          data-testid="theme-toggle"
          aria-label={theme === 'dark' ? '切換為淺色' : '切換為深色'}
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>
      </header>
      <main className="mx-auto max-w-[430px] px-5">
        {!link.ok ? (
          <div className="pt-16 text-center">
            <p className="text-lg font-semibold">這個盲測連結打不開</p>
            <p className="mt-2 text-sm text-muted-foreground">{link.error}</p>
            <Button variant="outline" className="mt-6" onClick={onExit}>回 Dashboard</Button>
          </div>
        ) : result ? (
          <ResultView r={result} name={name} onRestart={restart} onExit={onExit} />
        ) : (
          <BlindForm name={name} owner={link.owner} draft={draft} onDraft={setDraft} onDone={show} />
        )}
      </main>
    </div>
  )
}

interface FormProps {
  name: string
  owner: Extract<BlindLink, { ok: true }>['owner']
  draft: Draft
  onDraft: (d: Draft) => void
  onDone: (r: BlindResult) => void
}

function BlindForm({ name, owner, draft, onDraft, onDone }: FormProps) {
  const { digits, hour, unknown } = draft
  const [error, setError] = useState('')
  const busy = useRef(false)
  const ownerChart = useMemo(() => computeChart(toBirthInput(owner)), [owner])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (busy.current) return
    const parsed = parseBirthDigits(digits)
    if (!parsed.ok) return setError(parsed.error)
    busy.current = true
    try {
      const time = unknown ? '' : hour
      const me = computeChart({
        date: parsed.date,
        time,
        timeUnknown: !time,
        gender: 'female',
        longitude: 121.56,
        tzOffset: 8,
        useTrueSolar: false,
        ziMode: 'late23',
        taiwan: true,
      })
      onDone(blindResult(me, ownerChart))
    } catch {
      setError('這個日期算不出來，請再確認一次')
      busy.current = false
    }
  }

  return (
    <form onSubmit={submit} noValidate className="pt-8 pb-10">
      <h1 className="glyph truncate text-[24px] leading-tight tracking-[0.04em]">和 {name} 盲測合盤</h1>
      <p className="mt-2 text-[13px] text-muted-foreground">畫面上不會顯示你的生日和八字</p>

      <label htmlFor="blind-birth" className="mt-8 block text-sm font-semibold">你的生日</label>
      <p id="blind-birth-hint" className="mt-0.5 text-xs text-muted-foreground">8 碼數字，例如 19950315</p>
      <input
        id="blind-birth"
        data-testid="blind-birth-input"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        placeholder="YYYYMMDD"
        value={digits}
        aria-invalid={!!error}
        aria-describedby={error ? 'blind-birth-error' : 'blind-birth-hint'}
        onChange={(e) => {
          onDraft({ ...draft, digits: e.target.value.replace(/\D/g, '') })
          setError('')
        }}
        className={cn(
          'mt-2 h-14 w-full rounded-[10px] border bg-card px-4 text-2xl tracking-[0.18em] tabular outline-none placeholder:text-faint focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
          error && 'border-destructive',
        )}
      />
      {error && (
        <p id="blind-birth-error" role="alert" className="mt-1.5 text-[13px] text-destructive">
          {error}
        </p>
      )}

      <label htmlFor="blind-hour" className="mt-6 block text-sm font-semibold">
        出生時間<span className="ml-1 font-normal text-muted-foreground">選填</span>
      </label>
      <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
        <select
          id="blind-hour"
          value={unknown ? '' : hour}
          disabled={unknown}
          onChange={(e) => onDraft({ ...draft, hour: e.target.value })}
          className="h-12 min-w-0 rounded-[10px] border bg-card px-3 text-[15px] disabled:text-faint"
        >
          <option value="">{unknown ? '不知道時辰' : '選擇時段'}</option>
          {BLIND_HOURS.map((h) => (
            <option key={h.value} value={h.value}>{h.label}</option>
          ))}
        </select>
        <button
          type="button"
          data-testid="blind-unknown-hour"
          aria-pressed={unknown}
          onClick={() => onDraft({ ...draft, unknown: !unknown })}
          className={cn(
            'h-12 rounded-[10px] border px-4 text-[15px] font-medium transition-colors',
            unknown ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted',
          )}
        >
          不知道時辰
        </button>
      </div>

      <Button type="submit" data-testid="blind-submit" className="mt-8 h-12 w-full rounded-[10px] text-[15px] font-semibold shadow-none">
        看我們合不合
      </Button>
      <p className="mt-3 text-center text-xs text-muted-foreground">結果只顯示關係標籤、分數和一句話。</p>
    </form>
  )
}

/* ───────────── 結果：方案 C 共鳴卡 ───────────── */

const CENTER = { x: 80, y: 85 }
const RADIUS = 58
const point = (i: number, r: number) => {
  const a = (-90 + i * 72) * (Math.PI / 180)
  return `${(CENTER.x + r * Math.cos(a)).toFixed(1)},${(CENTER.y + r * Math.sin(a)).toFixed(1)}`
}
const ring = (k: number) => WU_XING.map((_, i) => point(i, RADIUS * k)).join(' ')
const poly = (lv: Record<WuXing, EnergyLevel>) => WU_XING.map((el, i) => point(i, (RADIUS * lv[el]) / 4)).join(' ')
const LABEL_POS = [
  [80, 18],
  [148, 66],
  [124, 151],
  [36, 151],
  [12, 66],
]

function Radar({ r, name }: { r: BlindResult; name: string }) {
  return (
    <svg width="150" height="156" viewBox="0 0 160 166" fill="none" role="img" aria-label={`五行雷達圖：你與${name}`}>
      <g stroke="var(--border)" strokeWidth="0.75">
        {[1, 0.66, 0.33].map((k) => <polygon key={k} points={ring(k)} />)}
        {WU_XING.map((_, i) => {
          const [x, y] = point(i, RADIUS).split(',')
          return <line key={i} x1={CENTER.x} y1={CENTER.y} x2={x} y2={y} />
        })}
      </g>
      <polygon points={poly(r.energy.other)} stroke="var(--muted-foreground)" strokeWidth="1.25" strokeDasharray="3 2" strokeLinejoin="round" />
      <polygon points={poly(r.energy.self)} stroke="var(--foreground)" strokeWidth="1.5" strokeLinejoin="round" />
      <g fill="var(--foreground)">
        {WU_XING.map((el, i) => {
          const [x, y] = point(i, (RADIUS * r.energy.self[el]) / 4).split(',')
          return <circle key={el} cx={x} cy={y} r="2" />
        })}
      </g>
      <g className="glyph" fontSize="14" textAnchor="middle">
        {WU_XING.map((el, i) => (
          <text key={el} x={LABEL_POS[i][0]} y={LABEL_POS[i][1]} fill={WX_COLOR[el]}>{el}</text>
        ))}
      </g>
    </svg>
  )
}

function ResultView({ r, name, onRestart, onExit }: { r: BlindResult; name: string; onRestart: () => void; onExit: () => void }) {
  const [open, setOpen] = useState(false)
  const [save, setSave] = useState<'idle' | 'ask' | 'done'>('idle')
  const [e0, e1] = r.elements
  const rest = r.label.slice(2)

  const copy = async () => {
    await copyText(`你 × ${name}｜${r.label}｜契合度 ${r.score} / 100\n${r.summary}`)
    setSave('done')
    toast.success('已複製結果文字', { description: '只有標籤、分數和一句話，沒有生日。' })
  }

  return (
    <div className="pb-6">
      <div data-testid="blind-result-card">
        <section className="mt-[22px] flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] text-muted-foreground">你 × {name}</div>
            <h1 className="glyph mt-1 text-[24px] leading-[1.3] tracking-[0.04em] whitespace-nowrap">
              <span style={{ color: WX_COLOR[e0] }}>{e0}</span>
              <span style={{ color: WX_COLOR[e1] }}>{e1}</span>
              {rest}
            </h1>
          </div>
          <div className="flex-none text-right">
            <div className="text-[11px] text-muted-foreground">契合度</div>
            <div className="flex items-baseline gap-[3px]">
              <span className="text-[40px] leading-none font-bold tracking-[-0.02em] tabular text-foreground">{r.score}</span>
              <span className="text-[13px] text-muted-foreground">/ 100</span>
            </div>
          </div>
        </section>
        <p className="mt-3 border-l-2 pl-2.5 text-[13px] leading-[1.7]">{r.summary}</p>

        <section className="mt-5 rounded-[10px] border bg-card px-4 pt-4 pb-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">五行共鳴</h2>
            <div className="flex gap-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-[5px]">
                <svg width="16" height="6" aria-hidden><line x1="0" y1="3" x2="16" y2="3" stroke="var(--foreground)" strokeWidth="1.5" /></svg>你
              </span>
              <span className="flex max-w-[7rem] items-center gap-[5px]">
                <svg width="16" height="6" aria-hidden className="shrink-0"><line x1="0" y1="3" x2="16" y2="3" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="3 2" /></svg>
                <span className="truncate">{name}</span>
              </span>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-[150px_1fr] items-center gap-3.5">
            <Radar r={r} name={name} />
            <ul className="flex flex-col gap-[13px]">
              {r.resonance.map((x) => (
                <li key={x.element}>
                  <div className="flex items-baseline justify-between text-xs">
                    <span>
                      <span className="glyph mr-1.5 text-sm" style={{ color: WX_COLOR[x.element] }}>{x.element}</span>
                      <span className="font-medium">{x.status}</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular">{x.value}</span>
                  </div>
                  <div className="mt-[5px] h-1.5 overflow-hidden rounded-[3px] bg-track">
                    <div className="h-full rounded-[3px]" style={{ width: `${x.value}%`, background: WX_COLOR[x.element] }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-3.5 rounded-[10px] border bg-card px-4 pt-4 pb-3.5">
          <h2 className="text-sm font-semibold">相處提醒</h2>
          <div className="mt-3 text-[13px] leading-[1.6]">
            <span className="mb-[3px] block text-xs font-semibold">默契點</span>
            {r.tips.sync}
          </div>
          <div className="mt-3 border-t border-divider pt-3 text-[13px] leading-[1.6]">
            <span className="mb-[3px] block text-xs font-semibold">磨合點</span>
            {r.tips.friction}
          </div>
        </section>

        {open && (
          <section id="blind-details" className="mt-3.5 rounded-[10px] border bg-card px-4 py-3.5">
            <h2 className="text-sm font-semibold">詳細解析</h2>
            {r.details.length ? (
              <ul className="mt-2 divide-y divide-divider text-[13px] leading-[1.6]">
                {r.details.map((d) => <li key={d} className="py-1.5">{d}</li>)}
              </ul>
            ) : (
              <p className="mt-2 text-[13px] text-muted-foreground">你們的四柱之間沒有明顯的合、沖、刑、害。</p>
            )}
            <p className="mt-2 text-[11px] text-muted-foreground">只寫柱位和關係，不顯示任何一方的干支。</p>
          </section>
        )}
      </div>

      {save === 'ask' && (
        <div role="region" aria-label="要存下這張共鳴卡嗎" className="mt-3.5 rounded-[10px] border px-4 py-3 text-[13px]">
          <p className="font-medium">要存下這張共鳴卡嗎？</p>
          <p className="mt-0.5 text-xs text-muted-foreground">預設不存。存的話只會複製結果文字（標籤、分數、一句話），不含任何生日。</p>
          <div className="mt-2.5 flex gap-2">
            <Button size="sm" onClick={copy}>複製結果文字</Button>
            <Button size="sm" variant="ghost" onClick={() => setSave('idle')}>不用了</Button>
          </div>
        </div>
      )}

      <div className="mt-3.5 grid grid-cols-2 gap-2.5">
        <Button className="h-12 rounded-[10px] text-[15px] font-semibold shadow-none" onClick={() => setSave(save === 'ask' ? 'idle' : 'ask')} disabled={save === 'done'}>
          {save === 'done' ? '已複製' : '存下共鳴卡'}
        </Button>
        <Button
          variant="outline"
          data-testid="blind-details-toggle"
          aria-expanded={open}
          aria-controls="blind-details"
          className="h-12 gap-1 rounded-[10px] text-[15px] font-semibold shadow-none"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? '收起詳細解析' : '查看詳細解析'}
          <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </Button>
      </div>
      <div className="mt-3 flex justify-center gap-4 text-[13px] text-muted-foreground">
        <button type="button" className="underline-offset-2 hover:underline" onClick={onRestart}>再測一次</button>
        <span aria-hidden>・</span>
        <button type="button" className="underline-offset-2 hover:underline" onClick={onExit}>回 Dashboard</button>
      </div>
    </div>
  )
}
