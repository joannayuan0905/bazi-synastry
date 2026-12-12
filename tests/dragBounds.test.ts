/**
 * RV-1：拖曳到清單外放開必須取消重排、不寫入儲存。
 * closestCenter 不管指標在哪都會回傳最近的一列，這裡驗證包上範圍判定後的落點行為。
 */
import type { ClientRect, CollisionDetection } from '@dnd-kit/core'
import { describe, expect, it } from 'vitest'
import { reorderOnDrop, withinListBounds } from '../src/lib/dragBounds'
import { normalizePerson } from '../src/lib/people'

type Args = Parameters<CollisionDetection>[0]

/** 側欄三列：x 0–280、每列高 40、從 y=100 開始 */
const rect = (top: number): ClientRect => ({ left: 0, right: 280, top, bottom: top + 40, width: 280, height: 40 })
const ROWS = { a: rect(100), b: rect(144), c: rect(188) }

function args(activeId: keyof typeof ROWS, pointer: { x: number; y: number } | null, container?: { left: number; top: number; right: number; bottom: number }): Args {
  const draggedTo = pointer ?? { x: 140, y: 120 }
  const collisionRect = { ...rect(draggedTo.y - 20), left: draggedTo.x - 140, right: draggedTo.x + 140 }
  const node = container
    ? { closest: () => ({ getBoundingClientRect: () => ({ ...container, width: container.right - container.left, height: container.bottom - container.top }) }) }
    : null
  return {
    active: { id: activeId } as Args['active'],
    collisionRect,
    droppableRects: new Map(Object.entries(ROWS)),
    droppableContainers: Object.keys(ROWS).map((id) => ({ id, node: { current: id === activeId ? node : null } })) as unknown as Args['droppableContainers'],
    pointerCoordinates: pointer,
  }
}

const detect = withinListBounds()
const overId = (a: Args) => (detect(a)[0]?.id ?? null) as string | null

describe('拖曳落點：清單範圍判定', () => {
  it('指標在清單內：回傳最近的一列', () => {
    expect(overId(args('a', { x: 140, y: 205 }))).toBe('c')
    expect(overId(args('c', { x: 140, y: 115 }))).toBe('a')
  })

  it('拖到清單外（右側主畫面、清單下方、清單上方）放開：沒有落點', () => {
    expect(overId(args('a', { x: 1000, y: 450 }))).toBeNull()
    expect(overId(args('a', { x: 140, y: 600 }))).toBeNull()
    expect(overId(args('a', { x: 140, y: 20 }))).toBeNull()
  })

  it('壓在清單邊線附近幾 px 仍算清單內，不會誤取消', () => {
    expect(overId(args('a', { x: 284, y: 200 }))).toBe('c')
  })

  it('清單捲動容器比列表小時，指標在容器可見範圍外也算清單外', () => {
    expect(overId(args('a', { x: 140, y: 205 }, { left: 0, top: 90, right: 280, bottom: 170 }))).toBeNull()
    expect(overId(args('a', { x: 140, y: 150 }, { left: 0, top: 90, right: 280, bottom: 170 }))).toBe('b')
  })

  it('鍵盤拖曳沒有指標座標：照常依位置找最近的一列', () => {
    expect(overId(args('a', null))).toBe('a')
  })
})

describe('拖曳結束：取消或拖到清單外不重排', () => {
  const list = ['a', 'b', 'c'].map((id) => normalizePerson({ id, name: id, date: '1990-01-01', time: '12:00' }))

  it('沒有落點（拖到清單外、Esc 取消）：回傳同一個陣列，App 不會寫入儲存', () => {
    expect(reorderOnDrop(list, 'a', null)).toBe(list)
  })
  it('落回原位：同一個陣列', () => {
    expect(reorderOnDrop(list, 'b', 'b')).toBe(list)
  })
  it('落點 id 不存在（例如剛被刪掉）：同一個陣列', () => {
    expect(reorderOnDrop(list, 'a', 'zzz')).toBe(list)
  })
  it('清單內正常放下：照新位置重排', () => {
    expect(reorderOnDrop(list, 'a', 'c').map((p) => p.id)).toEqual(['b', 'c', 'a'])
  })
  it('從清單外放開的完整流程：範圍判定沒有落點 → 順序不變', () => {
    const over = overId(args('a', { x: 1000, y: 450 }))
    expect(reorderOnDrop(list, 'a', over)).toBe(list)
  })
})
