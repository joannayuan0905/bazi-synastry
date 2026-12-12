import { describe, expect, it } from 'vitest'
import { SAMPLE_PEOPLE, normalizePerson, type Person } from '../src/lib/people'
import { base64UrlDecode, base64UrlEncode, buildBlindUrl, buildShareUrl, decodeShare, encodeShare, modeFor, parseBlindHash, parseShareHash } from '../src/lib/share'

const birthFields = (p: Person) => ({
  name: p.name, gender: p.gender, date: p.date, time: p.timeUnknown ? '' : p.time, timeUnknown: p.timeUnknown,
  cityId: p.cityId, longitude: p.longitude, tzOffset: p.tzOffset, useTrueSolar: p.useTrueSolar, ziMode: p.ziMode,
})

describe('base64url（UTF-8 安全）', () => {
  it('中文、emoji、符號來回不失真，且只含 URL 安全字元', () => {
    for (const s of ['範例・小安', '😀 阿哲 & 美玲 / ?#=+', '', 'ascii only', '𠮷野家']) {
      const enc = base64UrlEncode(s)
      expect(enc).toMatch(/^[A-Za-z0-9_-]*$/)
      expect(base64UrlDecode(enc)).toBe(s)
    }
  })
  it('非法字元或非 UTF-8 位元組會拋錯', () => {
    expect(() => base64UrlDecode('abc$')).toThrow()
    expect(() => base64UrlDecode(btoa(String.fromCharCode(0xff, 0xfe, 0xfd)).replace(/=+$/, ''))).toThrow()
  })
})

describe('分享連結 encode / decode', () => {
  it('雙人流年：中文名字、時辰、真太陽時、子時派別、城市與年份完整還原', () => {
    const people = [SAMPLE_PEOPLE[0], { ...SAMPLE_PEOPLE[1], ziMode: 'midnight00' as const }]
    const res = decodeShare(encodeShare({ mode: 'liunian', year: 2027, people }))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.state.mode).toBe('liunian')
    expect(res.state.year).toBe(2027)
    expect(res.state.people.map(birthFields)).toEqual(people.map(birthFields))
    // 分享不帶標籤、備註與範例旗標
    expect(res.state.people.every((p) => p.tags.length === 0 && p.note === '' && !p.sample)).toBe(true)
  })

  it('時辰不明與群組模式', () => {
    const res = decodeShare(encodeShare({ mode: 'group', year: 2026, people: SAMPLE_PEOPLE }))
    expect(res.ok && res.state.people[2].timeUnknown).toBe(true)
    expect(res.ok && res.state.people.length).toBe(3)
  })

  it('buildShareUrl 只替換 hash，parseShareHash 能讀回', () => {
    const url = buildShareUrl({ mode: 'single', year: 2026, people: [SAMPLE_PEOPLE[0]] }, 'https://x.test/app/?q=1#old')
    expect(url.startsWith('https://x.test/app/?q=1#s=')).toBe(true)
    const res = parseShareHash(new URL(url).hash)
    expect(res?.ok && res.state.people[0].name).toBe('範例・小安')
  })

  it('沒有分享參數 → null', () => {
    expect(parseShareHash('')).toBeNull()
    expect(parseShareHash('#foo=bar')).toBeNull()
  })

  it('modeFor 依人數與分頁決定模式', () => {
    expect(modeFor(1, true)).toBe('single')
    expect(modeFor(2, false)).toBe('pair')
    expect(modeFor(2, true)).toBe('liunian')
    expect(modeFor(4, true)).toBe('group')
  })
})

describe('分享連結：不合法輸入一律優雅失敗', () => {
  const wire = (o: object) => base64UrlEncode(JSON.stringify(o))
  const okPerson = { n: '小安', g: 'f', d: '1992-05-12', t: '08:30', lo: 121.56, tz: 8 }
  const cases: [string, string][] = [
    ['亂碼', '!!!not-base64!!!'],
    ['非 JSON', base64UrlEncode('hello')],
    ['JSON 陣列', wire([1, 2])],
    ['版本錯誤', wire({ v: 99, m: 's', y: 2026, p: [okPerson] })],
    ['模式錯誤', wire({ v: 1, m: 'x', y: 2026, p: [okPerson] })],
    ['年份錯誤', wire({ v: 1, m: 's', y: 'abc', p: [okPerson] })],
    ['沒有人物', wire({ v: 1, m: 's', y: 2026, p: [] })],
    ['人數與模式不符', wire({ v: 1, m: 'p', y: 2026, p: [okPerson] })],
    ['缺名字', wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, n: '  ' }] })],
    ['日期不存在', wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, d: '1992-02-30' }] })],
    ['年份超出範圍', wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, d: '1800-01-01' }] })],
    ['時間錯誤', wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, t: '25:00' }] })],
    ['經度錯誤', wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, lo: 'east' }] })],
    ['性別錯誤', wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, g: 'x' }] })],
    ['城市代碼注入', wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, c: '<script>' }] })],
  ]
  for (const [name, payload] of cases)
    it(name, () => {
      const res = decodeShare(payload)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.error.length).toBeGreaterThan(0)
    })

  it('parseShareHash 對壞資料回傳錯誤而非拋例外', () => {
    expect(parseShareHash('#s=%%%')?.ok).toBe(false)
    expect(parseShareHash('#s=')?.ok).toBe(false)
  })

  it('過長的名字會被截斷到 20 字（與新增、匯入一致）', () => {
    const res = decodeShare(wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, n: '長'.repeat(100) }] }))
    expect(res.ok && res.state.people[0].name).toBe('長'.repeat(20))
  })

  it('出生年 1900、2100 可以分享開啟；1899、2101 回報錯誤', () => {
    for (const d of ['1900-01-01', '2100-12-31']) expect(decodeShare(wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, d }] })).ok, d).toBe(true)
    for (const d of ['1899-12-31', '2101-01-01']) expect(decodeShare(wire({ v: 1, m: 's', y: 2026, p: [{ ...okPerson, d }] })).ok, d).toBe(false)
  })

  it('normalizePerson 產生的人物可以正常再分享', () => {
    const p = normalizePerson({ name: '測試', date: '2000-01-01', time: '12:00' })
    const res = decodeShare(encodeShare({ mode: 'single', year: 2026, people: [p] }))
    expect(res.ok).toBe(true)
  })
})

describe('盲測 QR 連結', () => {
  it('#blind= 帶單人資料，來回一致；不影響一般分享連結解析', () => {
    const url = buildBlindUrl(SAMPLE_PEOPLE[0], 'https://x.test/app/?a=1#s=old')
    expect(url.startsWith('https://x.test/app/?a=1#blind=')).toBe(true)
    const hash = url.slice(url.indexOf('#'))
    const res = parseBlindHash(hash)
    expect(res?.ok && birthFields(res.owner)).toEqual(birthFields(SAMPLE_PEOPLE[0]))
    expect(parseShareHash(hash)).toBeNull()
    expect(parseBlindHash('#s=abc')).toBeNull()
  })
  it('壞掉或多人的盲測連結回傳錯誤', () => {
    expect(parseBlindHash('#blind=@@@')).toMatchObject({ ok: false })
    const pair = encodeShare({ mode: 'pair', year: 2026, people: SAMPLE_PEOPLE.slice(0, 2) })
    expect(parseBlindHash(`#blind=${pair}`)).toMatchObject({ ok: false })
  })
})
