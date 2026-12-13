/**
 * 手機底部快速跳轉列（IA_SPEC §2.5）：只在單人頁、只在手機（md:hidden）。
 * 捲過第一屏才出現；scrollspy 標出目前所在區；鍵盤彈出或任何對話框開啟時隱藏。
 */
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

export const JUMP_TARGETS = [
  { id: 'natal', label: '本命', sub: '一生' },
  { id: 'dayun', label: '大運', sub: '十年' },
  { id: 'liunian', label: '流年', sub: '一年' },
] as const
type TierId = (typeof JUMP_TARGETS)[number]['id']

/** Tier1Identity 底部的哨兵 id */
export const TIER1_SENTINEL = 'tier1-sentinel'
const KEYBOARD_GAP = 150

export function JumpBar() {
  const [pastFirst, setPastFirst] = useState(false)
  const [active, setActive] = useState<TierId | null>(null)
  const [keyboard, setKeyboard] = useState(false)
  const [dialog, setDialog] = useState(false)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const sentinel = document.getElementById(TIER1_SENTINEL)
    const first = sentinel && new IntersectionObserver(([e]) => setPastFirst(!e.isIntersecting && e.boundingClientRect.top < 0))
    if (sentinel) first!.observe(sentinel)
    const spy = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (hit) setActive(hit.target.id.replace('tier-', '') as TierId)
      },
      { rootMargin: '-35% 0px -55% 0px' },
    )
    for (const t of JUMP_TARGETS) {
      const el = document.getElementById(`tier-${t.id}`)
      if (el) spy.observe(el)
    }
    return () => {
      first?.disconnect()
      spy.disconnect()
    }
  }, [])

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const onResize = () => setKeyboard(vv.height < window.innerHeight - KEYBOARD_GAP)
    vv.addEventListener('resize', onResize)
    return () => vv.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return
    const check = () => setDialog(!!document.querySelector('[role="dialog"][data-state="open"]'))
    const mo = new MutationObserver(check)
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state'] })
    check()
    return () => mo.disconnect()
  }, [])

  const visible = pastFirst && !keyboard && !dialog
  return (
    <>
      {visible && <div aria-hidden className="h-[calc(52px+env(safe-area-inset-bottom))] md:hidden" />}
      <nav
        data-testid="jump-bar"
        aria-label="快速跳轉"
        data-visible={visible}
        className={cn('fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden', !visible && 'hidden')}
      >
        <ul className="grid h-[52px] grid-cols-3">
          {JUMP_TARGETS.map((t) => (
            <li key={t.id} className="min-w-0">
              <a
                href={`#tier-${t.id}`}
                data-testid={`jump-${t.id}`}
                aria-current={active === t.id ? 'true' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  document.getElementById(`tier-${t.id}`)?.scrollIntoView({ block: 'start' })
                }}
                className={cn(
                  'flex h-full min-h-11 flex-col items-center justify-center border-t-2 leading-tight',
                  active === t.id ? 'border-primary font-semibold text-foreground' : 'border-transparent text-muted-foreground',
                )}
              >
                <span className="text-sm">{t.label}</span>
                <span className="text-xs text-muted-foreground">{t.sub}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
