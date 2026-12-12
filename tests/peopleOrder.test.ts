/**
 * AC-05：人物清單拖曳排序。陣列順序就是排序；IndexedDB 與 localStorage 兩條儲存路徑都要在「重整」後維持順序。
 * 重整頁面＝vi.resetModules() 後重新 import people.ts（idb.ts 的連線快取也會一起清掉）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SAMPLE_PEOPLE, mergeImport, mergePeople, movePerson, normalizePerson, upsertPerson, type Person } from '../src/lib/people'
import { createFakeIndexedDB, createFakeLocalStorage } from './helpers/fakeStorage'

const ids = (l: { id: string }[]) => l.map((p) => p.id)
const mk = (id: string) => normalizePerson({ id, name: id, date: '1990-01-01', time: '12:00' })

describe('movePerson', () => {
  const list = ['a', 'b', 'c', 'd'].map(mk)
  it('往下拖：放到目標的位置（目標往上挪）', () => {
    expect(ids(movePerson(list, 'a', 'c'))).toEqual(['b', 'c', 'a', 'd'])
  })
  it('往上拖：放到目標的位置（目標往下挪）', () => {
    expect(ids(movePerson(list, 'd', 'b'))).toEqual(['a', 'd', 'b', 'c'])
  })
  it('拖到第一個與最後一個', () => {
    expect(ids(movePerson(list, 'c', 'a'))).toEqual(['c', 'a', 'b', 'd'])
    expect(ids(movePerson(list, 'a', 'd'))).toEqual(['b', 'c', 'd', 'a'])
  })
  it('任一 id 不存在或同一人：原樣回傳（同一個陣列）', () => {
    expect(movePerson(list, 'x', 'a')).toBe(list)
    expect(movePerson(list, 'a', 'x')).toBe(list)
    expect(movePerson(list, 'b', 'b')).toBe(list)
  })
  it('不改動原陣列、不改人物內容（本人徽章跟著人走）', () => {
    const withSelf = [mk('a'), { ...mk('b'), isSelf: true }, mk('c')]
    const out = movePerson(withSelf, 'b', 'a')
    expect(ids(withSelf)).toEqual(['a', 'b', 'c'])
    expect(out[0]).toBe(withSelf[1])
    expect(out[0].isSelf).toBe(true)
  })
})

describe('順序規則', () => {
  const list = ['a', 'b', 'c'].map(mk)
  it('新增人物放最後；更新人物原位不動', () => {
    expect(ids(upsertPerson(list, mk('n')))).toEqual(['a', 'b', 'c', 'n'])
    const edited = { ...list[1], name: '改名' }
    const out = upsertPerson(list, edited)
    expect(ids(out)).toEqual(['a', 'b', 'c'])
    expect(out[1].name).toBe('改名')
  })
  it('刪除不影響其他人的相對順序', () => {
    const moved = movePerson(list, 'c', 'a')
    expect(ids(moved.filter((p) => p.id !== 'a'))).toEqual(['c', 'b'])
  })
  it('分享存入：新的人依序放最後、已存在的不動', () => {
    const cur = movePerson(SAMPLE_PEOPLE, 'sample-3', 'sample-1')
    const incoming = [{ ...SAMPLE_PEOPLE[1], id: 'x' }, normalizePerson({ id: 'n1', name: '新一', date: '2000-01-01', time: '' }), normalizePerson({ id: 'n2', name: '新二', date: '2001-01-01', time: '' })]
    const r = mergePeople(cur, incoming)
    expect(ids(r.people).slice(0, 3)).toEqual(['sample-3', 'sample-1', 'sample-2'])
    expect(r.people.slice(3).map((p) => p.name)).toEqual(['新一', '新二'])
  })
  it('匯入 JSON：依檔案順序還原、同 id 內容覆蓋；檔案沒有的現有人物接在後面維持原相對順序', () => {
    const cur = ['a', 'b', 'c'].map(mk)
    const out = mergeImport(cur, [mk('z'), { ...mk('b'), name: '新B' }])
    expect(ids(out)).toEqual(['z', 'b', 'a', 'c'])
    expect(out[1].name).toBe('新B')
  })
  it('匯入 JSON：範例人物 id 已存在時也依檔案順序', () => {
    const fileOrder = ['sample-3', 'mine', 'sample-1', 'sample-2']
    const byId = new Map(SAMPLE_PEOPLE.map((p) => [p.id, p]))
    const incoming = fileOrder.map((id) => byId.get(id) ?? mk(id))
    const out = mergeImport(SAMPLE_PEOPLE, incoming)
    expect(ids(out)).toEqual(fileOrder)
  })
  it('匯入 JSON：檔案順序與目前清單完全相反時照檔案還原', () => {
    const cur = ['a', 'b', 'c'].map(mk)
    expect(ids(mergeImport(cur, ['c', 'b', 'a'].map(mk)))).toEqual(['c', 'b', 'a'])
  })
  it('匯入 JSON：檔案中重複 id 只取第一筆（位置與內容）', () => {
    const out = mergeImport([mk('a')], [{ ...mk('b'), name: 'B1' }, mk('a'), { ...mk('b'), name: 'B2' }])
    expect(ids(out)).toEqual(['b', 'a'])
    expect(out[0].name).toBe('B1')
  })
})

describe('重整後順序不變：兩種儲存路徑', () => {
  let ls: ReturnType<typeof createFakeLocalStorage>
  beforeEach(() => {
    vi.resetModules()
    ls = createFakeLocalStorage()
    vi.stubGlobal('localStorage', ls)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })
  const fresh = async () => (await import('../src/lib/people')) as typeof import('../src/lib/people')

  it('IndexedDB：拖曳 → 存檔 → 重整，順序維持；新增的人在最下面', async () => {
    const { indexedDB, dbs } = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', indexedDB)
    let m = await fresh()
    const first = await m.loadPeople()
    expect(first.storage).toBe('indexeddb')
    expect(ids(first.people)).toEqual(['sample-1', 'sample-2', 'sample-3'])

    const moved: Person[] = m.movePerson(first.people, 'sample-3', 'sample-1')
    await m.savePeople(moved, first.storage)
    expect(ls.getItem('bazi-synastry:people')).toBeNull()
    expect(ids(dbs.get('bazi-synastry')!.stores.get('kv')!.get('people') as Person[])).toEqual(['sample-3', 'sample-1', 'sample-2'])

    vi.resetModules()
    m = await fresh()
    const again = await m.loadPeople()
    expect(again.storage).toBe('indexeddb')
    expect(ids(again.people)).toEqual(['sample-3', 'sample-1', 'sample-2'])

    await m.savePeople(m.upsertPerson(again.people, mk('new')), 'indexeddb')
    vi.resetModules()
    m = await fresh()
    expect(ids((await m.loadPeople()).people)).toEqual(['sample-3', 'sample-1', 'sample-2', 'new'])
  })

  it('localStorage（沒有 IndexedDB）：拖曳 → 存檔 → 重整，順序維持', async () => {
    vi.stubGlobal('indexedDB', undefined)
    let m = await fresh()
    const first = await m.loadPeople()
    expect(first.storage).toBe('localstorage')
    const moved = m.movePerson(m.movePerson(first.people, 'sample-1', 'sample-3'), 'sample-2', 'sample-3')
    expect(ids(moved)).toEqual(['sample-3', 'sample-2', 'sample-1'])
    await m.savePeople(moved, first.storage)
    expect(ids(JSON.parse(ls.getItem('bazi-synastry:people')!))).toEqual(['sample-3', 'sample-2', 'sample-1'])

    vi.resetModules()
    m = await fresh()
    const again = await m.loadPeople()
    expect(again.storage).toBe('localstorage')
    expect(ids(again.people)).toEqual(['sample-3', 'sample-2', 'sample-1'])

    // 刪除一人：其他人相對順序不變
    await m.savePeople(again.people.filter((p) => p.id !== 'sample-2'), 'localstorage')
    vi.resetModules()
    m = await fresh()
    expect(ids((await m.loadPeople()).people)).toEqual(['sample-3', 'sample-1'])
  })

  it('IndexedDB 寫入失敗時退回 localStorage，順序一樣保留', async () => {
    const { indexedDB } = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', indexedDB)
    const m = await fresh()
    const { people } = await m.loadPeople()
    const moved = m.movePerson(people, 'sample-2', 'sample-1')
    vi.stubGlobal('indexedDB', {
      open() {
        throw new Error('broken')
      },
    })
    vi.resetModules()
    const m2 = await fresh()
    await m2.savePeople(moved, 'indexeddb')
    expect(ids(JSON.parse(ls.getItem('bazi-synastry:people')!))).toEqual(['sample-2', 'sample-1', 'sample-3'])
  })
})
