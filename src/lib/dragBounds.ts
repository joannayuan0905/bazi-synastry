/**
 * 拖曳排序的落點判定：
 * `closestCenter` 不管指標在哪都會回傳「最近的一列」，拖到清單外放開也會被當成有落點而重排。
 * 這裡先確認指標還在清單範圍內（所有列的外框，再與清單捲動容器的可見範圍取交集），
 * 超出範圍就回傳「沒有落點」，放開時等同取消。
 * 鍵盤拖曳沒有指標座標，直接交給 closestCenter。
 */
import { closestCenter, type ClientRect, type CollisionDetection } from '@dnd-kit/core'
import { movePerson } from './people'

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** 清單外框容許的誤差（px），避免剛好壓在邊線上就取消 */
export const DRAG_BOUNDS_MARGIN = 8

export const pointInBox = (p: { x: number; y: number }, b: Box) => p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom

/** 多個矩形的外框（含 margin）；沒有矩形時回傳 null */
export function unionBox(rects: Iterable<Pick<ClientRect, 'left' | 'top' | 'right' | 'bottom'>>, margin = DRAG_BOUNDS_MARGIN): Box | null {
  let box: Box | null = null
  for (const r of rects) {
    box = box
      ? { left: Math.min(box.left, r.left), top: Math.min(box.top, r.top), right: Math.max(box.right, r.right), bottom: Math.max(box.bottom, r.bottom) }
      : { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
  }
  return box && { left: box.left - margin, top: box.top - margin, right: box.right + margin, bottom: box.bottom + margin }
}

const intersect = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) })

/** 被拖那一列所在的捲動容器（標了 data-dnd-bounds 的元素）可見範圍 */
function containerBox(args: Parameters<CollisionDetection>[0]): Box | null {
  const node = args.droppableContainers.find((c) => c.id === args.active.id)?.node.current
  const el = node?.closest?.('[data-dnd-bounds]')
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { left: r.left - DRAG_BOUNDS_MARGIN, top: r.top - DRAG_BOUNDS_MARGIN, right: r.right + DRAG_BOUNDS_MARGIN, bottom: r.bottom + DRAG_BOUNDS_MARGIN }
}

export function withinListBounds(inner: CollisionDetection = closestCenter): CollisionDetection {
  return (args) => {
    const p = args.pointerCoordinates
    if (!p) return inner(args)
    const rows = unionBox(args.droppableRects.values())
    if (!rows) return []
    const c = containerBox(args)
    const bounds = c ? intersect(rows, c) : rows
    return pointInBox(p, bounds) ? inner(args) : []
  }
}

/** 拖曳結束：沒有落點（取消、拖到清單外）或落回原位時回傳同一個陣列，呼叫端據此不寫入儲存 */
export function reorderOnDrop<T extends { id: string }>(list: T[], activeId: string, overId: string | null): T[] {
  if (overId === null || overId === activeId) return list
  return movePerson(list, activeId, overId)
}
