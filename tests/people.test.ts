import { describe, expect, it } from 'vitest'
import { TAG_PRESETS, allTags, cleanTags, filterPeople, mergePeople, movePerson, normalizePerson, parseImport, SAMPLE_PEOPLE } from '../src/lib/people'

const mk = (name: string, tags: string[]) => normalizePerson({ id: name, name, date: '1990-01-01', time: '12:00', tags })

const people = [mk('小安', ['朋友']), mk('阿哲', ['同事', '伴侶']), mk('美玲', ['家人']), mk('Kevin', ['大學同學']), mk('無標籤', [])]

describe('標籤篩選', () => {
  it('沒有條件 → 全部', () => {
    expect(filterPeople(people, '', [])).toHaveLength(5)
    expect(filterPeople(people, '   ', [])).toHaveLength(5)
  })
  it('名字搜尋（不分大小寫）', () => {
    expect(filterPeople(people, '阿', []).map((p) => p.name)).toEqual(['阿哲'])
    expect(filterPeople(people, 'kev', []).map((p) => p.name)).toEqual(['Kevin'])
  })
  it('搜尋字串也會比對標籤', () => {
    expect(filterPeople(people, '同學', []).map((p) => p.name)).toEqual(['Kevin'])
  })
  it('標籤篩選為 OR：任一選中的標籤即符合', () => {
    expect(filterPeople(people, '', ['家人', '伴侶']).map((p) => p.name)).toEqual(['阿哲', '美玲'])
  })
  it('標籤與搜尋同時成立（AND）', () => {
    expect(filterPeople(people, '美', ['家人', '同事']).map((p) => p.name)).toEqual(['美玲'])
    expect(filterPeople(people, '小安', ['家人'])).toHaveLength(0)
  })
  it('allTags：預設四個在前，自訂標籤在後', () => {
    expect(allTags(people)).toEqual([...TAG_PRESETS, '大學同學'])
  })
})

describe('標籤清理與舊資料遷移', () => {
  it('cleanTags 去空白、去重、限制長度', () => {
    expect(cleanTags([' 朋友 ', '朋友', '', 3, null, '一二三四五六七八九十十一十二十三'])).toEqual(['朋友', '一二三四五六七八九十十一'])
    expect(cleanTags(undefined)).toEqual([])
    expect(cleanTags('朋友')).toEqual([])
  })
  it('舊資料缺 tags → []', () => {
    const p = normalizePerson({ id: 'x', name: '舊人物', date: '1990-01-01', time: '08:00' } as never)
    expect(p.tags).toEqual([])
  })
  it('匯入保留自訂標籤（舊版會丟掉不在白名單的標籤）', () => {
    const { people: list } = parseImport(JSON.stringify({ people: [{ name: 'A', date: '1990-01-01', time: '10:00', tags: ['伴侶', '球友'] }] }))
    expect(list[0].tags).toEqual(['伴侶', '球友'])
  })
})

describe('mergePeople（分享匯入去重：名字＋出生資料）', () => {
  it('已存在的不重複新增，新的給新 id', () => {
    const shared = [{ ...SAMPLE_PEOPLE[0], id: 'shared-0', tags: [] }, normalizePerson({ id: 'shared-1', name: '新朋友', date: '2001-02-03', time: '04:05' })]
    const r = mergePeople(SAMPLE_PEOPLE, shared)
    expect(r.existing.map((p) => p.id)).toEqual(['sample-1'])
    expect(r.added).toHaveLength(1)
    expect(r.added[0].id).not.toBe('shared-1')
    expect(r.people).toHaveLength(SAMPLE_PEOPLE.length + 1)
  })
  it('同一批裡重複的人只加一次', () => {
    const a = normalizePerson({ id: 's0', name: '同名', date: '2001-02-03', time: '04:05' })
    const r = mergePeople([], [a, { ...a, id: 's1' }])
    expect(r.added).toHaveLength(1)
    expect(r.existing).toHaveLength(1)
  })
})

describe('movePerson（拖曳排序，詳見 peopleOrder.test.ts）', () => {
  it('範例人物：把美玲拖到最上面', () => {
    expect(movePerson(SAMPLE_PEOPLE, 'sample-3', 'sample-1').map((p) => p.name)).toEqual(['範例・美玲', '範例・小安', '範例・阿哲'])
  })
  it('篩選後的清單也能用（只動 id 對到的人）', () => {
    expect(movePerson(people, '無標籤', '小安').map((p) => p.name)).toEqual(['無標籤', '小安', '阿哲', '美玲', 'Kevin'])
  })
})
