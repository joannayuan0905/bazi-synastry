/**
 * DS-2：儲存的人物資料被改壞時，重整後不可被 [] 或範例覆寫；壞資料要原封保留並另存備份。
 * 缺 id 補 id、重複 id 只留第一筆，修好的清單可以正常拖曳排序。
 * vi.resetModules() 後重新 import 等於重整頁面。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Person } from '../src/lib/people'
import { createFakeIndexedDB, createFakeLocalStorage } from './helpers/fakeStorage'

const LS_KEY = 'bazi-synastry:people'
const ids = (l: { id: string }[]) => l.map((p) => p.id)
const fresh = async () => {
  vi.resetModules()
  return (await import('../src/lib/people')) as typeof import('../src/lib/people')
}

let ls: ReturnType<typeof createFakeLocalStorage>
beforeEach(() => {
  ls = createFakeLocalStorage()
  vi.stubGlobal('localStorage', ls)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('IndexedDB 路徑', () => {
  let kv: () => Map<unknown, unknown>
  beforeEach(() => {
    const { indexedDB, dbs } = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', indexedDB)
    kv = () => dbs.get('bazi-synastry')!.stores.get('kv')!
  })
  /** 先開一次（建立 DB），再直接改寫儲存內容，模擬手動改壞 */
  const plant = async (value: unknown) => {
    const m = await fresh()
    await m.loadPeople()
    kv().set('people', value)
  }

  for (const [label, bad] of [
    ['損毀的 JSON 字串', '[{'],
    ['物件而不是陣列', {}],
    ['數字', 42],
  ] as const) {
    it(`${label}：當作沒有人物、標記 corrupt，原值不被覆寫，另存備份；重整多次也一樣`, async () => {
      await plant(bad)
      for (let i = 0; i < 3; i++) {
        const m = await fresh()
        const r = await m.loadPeople()
        expect(r.people).toEqual([])
        expect(r.issue).toBe('corrupt')
        expect(kv().get('people')).toEqual(bad)
      }
      const m = await fresh()
      const backups = await m.loadBackups()
      // 同一份壞資料只備份一次
      expect(backups).toHaveLength(1)
      expect(backups[0].raw).toEqual(bad)
    })
  }

  it('損毀時不會用範例人物蓋掉（即使從沒開過）', async () => {
    await plant('[{')
    ls.removeItem('bazi-synastry:seeded')
    const r = await (await fresh()).loadPeople()
    expect(r.people.some((p) => p.sample)).toBe(false)
    expect(kv().get('people')).toBe('[{')
  })

  it('缺 id：補上新 id 而不是丟掉；修好的清單寫回，重整後 id 不變；原始資料另存備份', async () => {
    const raw = [{ name: '小明', date: '1990-01-01', time: '08:00' }, { id: 'b', name: '小華', date: '1991-02-02', time: '' }, { id: '', name: '空 id', date: '1992-03-03' }]
    await plant(raw)
    const m = await fresh()
    const first = await m.loadPeople()
    expect(first.issue).toBe('repaired')
    expect(first.people.map((p) => p.name)).toEqual(['小明', '小華', '空 id'])
    expect(first.people[1].id).toBe('b')
    for (const p of first.people) expect(p.id).toMatch(/\S/)
    expect(new Set(ids(first.people)).size).toBe(3)

    const again = await (await fresh()).loadPeople()
    expect(again.issue).toBeUndefined()
    expect(ids(again.people)).toEqual(ids(first.people))
    expect((await (await fresh()).loadBackups())[0].raw).toEqual(raw)
  })

  it('重複 id：只保留第一筆；清單 id 唯一，可以正常拖曳排序並保存', async () => {
    await plant([
      { id: 'a', name: '第一筆', date: '1990-01-01', time: '08:00' },
      { id: 'a', name: '重複', date: '1990-01-01', time: '08:00' },
      { id: 'b', name: '乙', date: '1991-01-01', time: '08:00' },
    ])
    let m = await fresh()
    const r = await m.loadPeople()
    expect(r.issue).toBe('repaired')
    expect(ids(r.people)).toEqual(['a', 'b'])
    expect(r.people[0].name).toBe('第一筆')

    const moved = m.movePerson(r.people, 'a', 'b')
    expect(ids(moved)).toEqual(['b', 'a'])
    await m.savePeople(moved, r.storage)
    m = await fresh()
    expect(ids((await m.loadPeople()).people)).toEqual(['b', 'a'])
  })

  it('只含 id 的殘缺資料（[{"id":"a"},{"id":"a"}]）：不白屏、留一筆，排盤失敗只顯示資料錯誤', async () => {
    await plant([{ id: 'a' }, { id: 'a' }])
    const r = await (await fresh()).loadPeople()
    expect(ids(r.people)).toEqual(['a'])
    expect(r.people[0].name).toBe('')
  })

  it('陣列中夾雜 null、字串等非物件：略過這些項目、保留其他人，並備份原始資料', async () => {
    const raw = [null, 'x', { id: 'ok', name: '正常', date: '1990-01-01', time: '' }]
    await plant(raw)
    const m = await fresh()
    const r = await m.loadPeople()
    expect(ids(r.people)).toEqual(['ok'])
    expect(r.issue).toBe('repaired')
    expect((await m.loadBackups())[0].raw).toEqual(raw)
  })

  it('首次開啟：範例人物會存下來，什麼都沒改直接重整也還在', async () => {
    const first = await (await fresh()).loadPeople()
    expect(first.people.every((p) => p.sample)).toBe(true)
    const again = await (await fresh()).loadPeople()
    expect(ids(again.people)).toEqual(ids(first.people))
  })

  it('正常資料：不標記問題、不產生備份', async () => {
    const m = await fresh()
    const first = await m.loadPeople()
    await m.savePeople(first.people, first.storage)
    const r = await (await fresh()).loadPeople()
    expect(r.issue).toBeUndefined()
    expect(await (await fresh()).loadBackups()).toEqual([])
  })
})

describe('localStorage 路徑（沒有 IndexedDB）', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', undefined)
  })

  it('損毀的 JSON 字串：當作沒有人物，原字串不被覆寫，備份一份原字串', async () => {
    ls.setItem(LS_KEY, '[{"id":"a","name":"小')
    ls.setItem('bazi-synastry:seeded', '1')
    for (let i = 0; i < 2; i++) {
      const r = await (await fresh()).loadPeople()
      expect(r.storage).toBe('localstorage')
      expect(r.people).toEqual([])
      expect(r.issue).toBe('corrupt')
      expect(ls.getItem(LS_KEY)).toBe('[{"id":"a","name":"小')
    }
    const backups = await (await fresh()).loadBackups()
    expect(backups.map((b) => b.raw)).toEqual(['[{"id":"a","name":"小'])
  })

  it('非陣列 JSON（{}）：同樣保留原字串', async () => {
    ls.setItem(LS_KEY, '{}')
    const r = await (await fresh()).loadPeople()
    expect(r.issue).toBe('corrupt')
    expect(ls.getItem(LS_KEY)).toBe('{}')
  })

  it('重複 id 與缺 id：去重、補 id，寫回後重整結果穩定', async () => {
    ls.setItem(LS_KEY, JSON.stringify([{ id: 'a', name: 'A', date: '1990-01-01' }, { id: 'a', name: 'A2', date: '1990-01-01' }, { name: 'C', date: '1990-01-01' }]))
    const first = await (await fresh()).loadPeople()
    expect(first.people.map((p) => p.name)).toEqual(['A', 'C'])
    const again = await (await fresh()).loadPeople()
    expect(ids(again.people)).toEqual(ids(first.people))
    expect((JSON.parse(ls.getItem(LS_KEY)!) as Person[]).length).toBe(2)
  })
})

describe('sanitizeStored（純函式）', () => {
  it('非陣列回傳 null；陣列則補 id、去重複', async () => {
    const m = await fresh()
    expect(m.sanitizeStored('[{')).toBeNull()
    expect(m.sanitizeStored({ people: [] })).toBeNull()
    const r = m.sanitizeStored([{ id: 'x', name: '1', date: '1990-01-01' }, { id: 'x' }, { name: '2', date: '1990-01-01' }, { id: 7 }])!
    expect(r.repaired).toBe(true)
    expect(r.people).toHaveLength(3)
    expect(new Set(ids(r.people)).size).toBe(3)
    expect(r.people.every((p) => typeof p.id === 'string' && p.id.length > 0)).toBe(true)
  })
})
