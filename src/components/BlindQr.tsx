import { useEffect, useMemo } from 'react'
import { Copy, X } from 'lucide-react'
import QRCode from 'qrcode'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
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

export function BlindQrFullscreen({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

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
      <div>
        <h2 id="blind-qr-title" className="text-lg font-semibold">我的盲測 QR</h2>
        <p className="mt-1 text-sm text-muted-foreground">以「{name}」的命盤產生，朋友掃了直接進盲測頁</p>
      </div>
      <QrSvg text={url} />
      <p className="max-w-sm rounded-[10px] border px-4 py-2.5 text-sm">遮罩模式：QR 內含你的資料，先給信任的朋友玩</p>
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
    </div>
  )
}
