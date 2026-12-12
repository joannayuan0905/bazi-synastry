import { useEffect, useMemo } from 'react'
import { Copy, UserRound, X } from 'lucide-react'
import QRCode from 'qrcode'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import type { BlindQrTarget, Person } from '@/lib/people'
import { copyText } from './shared'

/** QR 以 SVG path 繪製；固定白底黑點，深色主題下也好掃 */
function QrSvg({ text }: { text: string }) {
  const { size, d } = useMemo(() => {
    const m = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules
    let path = ''
    for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c)) path += `M${c} ${r}h1v1h-1z`
    return { size: m.size, d: path }
  }, [text])
  return (
    <svg viewBox={`-4 -4 ${size + 8} ${size + 8}`} className="aspect-square w-[min(78vw,62vh,420px)] rounded-[10px] border bg-white" role="img" aria-label="盲測 QR Code" shapeRendering="crispEdges">
      <path d={d} fill="#111827" />
    </svg>
  )
}

export function BlindQrFullscreen({
  target,
  buildUrl,
  onSetSelf,
  onClose,
}: {
  target: BlindQrTarget
  buildUrl: (p: Person) => string
  onSetSelf: (p: Person) => void
  onClose: () => void
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const self = target.kind === 'self' ? target.person : null
  const url = self ? buildUrl(self) : ''

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="blind-qr-title"
      data-testid="blind-qr-fullscreen"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 overflow-y-auto bg-background px-6 py-10 text-center"
    >
      <Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label="關閉" onClick={onClose} autoFocus>
        <X className="size-5" />
      </Button>
      {self ? (
        <>
          <div>
            <h2 id="blind-qr-title" className="text-lg font-semibold">我的盲測 QR</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              以本人「<span data-testid="blind-qr-owner" className="font-medium break-all text-foreground" title={self.name}>{self.name}</span>」的命盤產生，朋友掃了直接進盲測頁
            </p>
          </div>
          <QrSvg text={url} />
          <p className="max-w-sm rounded-[10px] border bg-card px-4 py-2.5 text-sm">遮罩模式：QR 內含你的資料，先給信任的朋友玩</p>
          <Button
            variant="outline"
            className="gap-1.5 shadow-none"
            onClick={async () => {
              await copyText(url)
              toast.success('已複製盲測連結')
            }}
          >
            <Copy className="size-4" />
            複製連結
          </Button>
          <p className="text-xs text-muted-foreground">不是你？在人物清單點其他人的「設為本人」即可更換。</p>
        </>
      ) : (
        <div data-testid="blind-qr-need-self" className="w-full max-w-sm rounded-[10px] border bg-card px-5 py-6">
          <h2 id="blind-qr-title" className="text-lg font-semibold">請先指定你自己的命盤</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            盲測 QR 會帶著「本人」的出生資料。為了避免拿別人的命盤去測，請先把你自己標記為本人。
          </p>
          {target.kind === 'need-self' && target.candidates.length > 0 ? (
            <div className="mt-5 flex flex-col gap-2">
              {target.candidates.map((p, i) => (
                <Button
                  key={p.id}
                  size="lg"
                  variant={i === 0 && target.candidates.length === 1 ? 'default' : 'outline'}
                  className="w-full gap-1.5 shadow-none"
                  data-testid="blind-qr-set-self"
                  data-person-id={p.id}
                  onClick={() => onSetSelf(p)}
                >
                  <UserRound className="size-4" />
                  「{p.name}」就是我，設為本人
                </Button>
              ))}
            </div>
          ) : (
            <p className="mt-5 text-sm">在人物清單中，點你自己那一列的「設為本人」圖示。</p>
          )}
        </div>
      )}
    </div>
  )
}
