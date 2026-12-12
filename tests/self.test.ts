import { describe, expect, it } from 'vitest'
import { SAMPLE_PEOPLE, blindQrTarget, findSelf, mergeImport, mergePeople, normalizePerson, setSelf, singleSelf, type Person } from '../src/lib/people'
import { decodeShare, encodeShare } from '../src/lib/share'

const mk = (id: string, extra: Partial<Person> = {}): Person =>
  normalizePerson({ id, name: id, date: '1990-01-01', time: '12:00', ...extra })

const selfIds = (l: Person[]) => l.filter((p) => p.isSelf).map((p) => p.id)

describe('本人標記 isSelf 互斥', () => {
  it('設新的本人會清掉舊的，且不改其他欄位', () => {
    const a = setSelf([mk('a'), mk('b'), mk('c')], 'a')
    expect(selfIds(a)).toEqual(['a'])
    const b = setSelf(a, 'b')
    expect(selfIds(b)).toEqual(['b'])
    expect(b.map((p) => p.name)).toEqual(['a', 'b', 'c'])
    expect('isSelf' in b[0]).toBe(false)
  })

  it('null 或不存在的 id → 沒有本人', () => {
    const l = setSelf([mk('a'), mk('b')], 'a')
    expect(selfIds(setSelf(l, null))).toEqual([])
    expect(selfIds(setSelf(l, 'zzz'))).toEqual([])
  })

  it('singleSelf 修復多個本人的舊資料：保留第一位', () => {
    const l = singleSelf([mk('a'), mk('b', { isSelf: true }), mk('c', { isSelf: true })])
    expect(selfIds(l)).toEqual(['b'])
  })

  it('normalizePerson 只接受 isSelf === true', () => {
    expect(normalizePerson({ name: 'x', date: '1990-01-01', isSelf: true }).isSelf).toBe(true)
    expect('isSelf' in normalizePerson({ name: 'x', date: '1990-01-01', isSelf: 'yes' as unknown as boolean })).toBe(false)
  })

  it('範例人物不預設為本人', () => {
    expect(findSelf(SAMPLE_PEOPLE)).toBeNull()
  })

  it('分享連結匯入（mergePeople）不會自動變本人', () => {
    const cur = [mk('me', { isSelf: true })]
    const incoming = [mk('friend', { name: '朋友', isSelf: true })]
    const r = mergePeople(cur, incoming)
    expect(selfIds(r.people)).toEqual(['me'])
    expect(r.added[0].isSelf).toBeUndefined()
    expect(selfIds(mergePeople([mk('x')], incoming).people)).toEqual([])
  })

  it('分享連結本身不帶本人標記', () => {
    const res = decodeShare(encodeShare({ mode: 'single', year: 2026, people: [mk('me', { isSelf: true })] }))
    expect(res.ok && res.state.people[0].isSelf).toBeFalsy()
  })

  it('JSON 匯入：已有本人時保留原本人，忽略匯入檔的標記', () => {
    const cur = [mk('me', { isSelf: true }), mk('b')]
    expect(selfIds(mergeImport(cur, [mk('c', { isSelf: true })]))).toEqual(['me'])
    expect(selfIds(mergeImport([mk('b')], [mk('c', { isSelf: true }), mk('d', { isSelf: true })]))).toEqual(['c'])
  })
})

describe('盲測 QR 預設目標', () => {
  it('有本人：用本人，不管目前看誰', () => {
    const l = setSelf([mk('a'), mk('me')], 'me')
    const t = blindQrTarget(l, ['a'])
    expect(t.kind).toBe('self')
    expect(t.kind === 'self' && t.person.id).toBe('me')
  })

  it('無本人：不產 QR，候選為目前檢視中且在清單內的人', () => {
    const l = [mk('a'), mk('b'), mk('c')]
    expect(blindQrTarget(l, ['b'])).toEqual({ kind: 'need-self', candidates: [l[1]] })
    expect(blindQrTarget(l, ['shared-temp'])).toEqual({ kind: 'need-self', candidates: [] })
    expect(blindQrTarget(l, [])).toEqual({ kind: 'need-self', candidates: [] })
  })

  it('本人被刪除：回到需要指定本人', () => {
    const l = setSelf([mk('a'), mk('me')], 'me')
    const after = l.filter((p) => p.id !== 'me')
    const t = blindQrTarget(after, ['a'])
    expect(t.kind).toBe('need-self')
    expect(t.kind === 'need-self' && t.candidates.map((p) => p.id)).toEqual(['a'])
  })

  it('設為本人後立即可產 QR', () => {
    const l = [mk('a'), mk('b')]
    const t = blindQrTarget(l, ['a'])
    const pick = t.kind === 'need-self' ? t.candidates[0] : null
    const t2 = blindQrTarget(setSelf(l, pick!.id), ['a'])
    expect(t2.kind === 'self' && t2.person.id).toBe('a')
  })
})
