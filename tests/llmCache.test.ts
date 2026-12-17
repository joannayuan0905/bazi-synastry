/**
 * LLM_SPEC §4.4、§6 H-1／R-1／D-3：IndexedDB 快取 key 穩定性、只寫完整結果、清除本盤快取；
 * 卡片狀態機：快取秒出、停止／錯誤不寫快取、連點只發 1 次、停止 400ms 冷卻、完成後可立即重新生成、切換對象不串字；
 * 背景 job：切走／卸載不中止、無人掛載仍寫快取、切回無縫接上、多 key 並行、清除 Key 全部中止。
 * localStorage 備援（bazi.ai.cache.v1）：IDB 失敗自動讀寫、LRU、配額淘汰、兩層皆失敗回報；換模型回退同 scope＋視角最新一筆。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeChart, type BirthInput } from '../src/lib/bazi'
import { STOP_COOLDOWN_MS, abortAllActiveJobs, createReadingController, resetActiveJobsForTests, type ReadingTarget } from '../src/lib/aiReading'
import { LlmError, streamChat, type StreamOptions, type StreamResult } from '../src/lib/llmClient'
import {
  AI_CACHE_KEY,
  LS_MAX_BYTES,
  LS_MAX_ENTRIES,
  chartFingerprint,
  createReadingCache,
  localBackend,
  memoryBackend,
  readingKey,
  readingScope,
  stableHash,
  type CacheBackend,
  type CachedReading,
} from '../src/lib/llmCache'
import { aiConfigStore, defaultConfig, type AiConfig } from '../src/lib/llmConfig'
import { PROMPT_VERSION, pairRequest, singleRequest } from '../src/lib/prompt'
import { analyzePair } from '../src/lib/synastry'
import { createFakeIndexedDB, createFakeLocalStorage } from './helpers/fakeStorage'

const now = new Date('2026-06-01')
const base: BirthInput = { date: '1992-05-12', time: '08:30', timeUnknown: false, gender: 'female', longitude: 121.56, tzOffset: 8, useTrueSolar: true, ziMode: 'late23' }
const ref = (id: string, over: Partial<BirthInput> = {}) => ({ id, name: id, chart: computeChart({ ...base, ...over }, now) })
const a = ref('小安')
const b = ref('阿哲', { date: '1990-11-03', gender: 'male' })
const cfg: AiConfig = { ...defaultConfig('openrouter'), apiKey: 'sk-test-secret-999' }

beforeEach(() => resetActiveJobsForTests())
afterEach(() => {
  resetActiveJobsForTests()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('快取 key', () => {
  const req = singleRequest(a)
  const scope = readingScope('single', [a.chart])
  const key = (over: Partial<Parameters<typeof readingKey>[0]> = {}) => readingKey({ scope, provider: 'openrouter', model: 'm1', request: req, ...over })

  it('同命盤同模型同版本：重新排盤後 key 完全相同', () => {
    const again = ref('小安')
    expect(readingScope('single', [again.chart])).toBe(scope)
    expect(readingKey({ scope: readingScope('single', [again.chart]), provider: 'openrouter', model: 'm1', request: singleRequest(again) })).toBe(key())
    expect(key().startsWith(`${PROMPT_VERSION}|single:`)).toBe(true)
  })
  it('生辰、視角、Provider、模型、Prompt 內容任一改變，key 就不同', () => {
    const keys = new Set([
      key(),
      key({ model: 'm2' }),
      key({ provider: 'gemini' }),
      key({ lens: 'partner' }),
      key({ request: singleRequest({ ...a, name: '改名' }) }),
      readingKey({ scope: readingScope('single', [ref('x', { time: '10:30' }).chart]), provider: 'openrouter', model: 'm1', request: req }),
    ])
    expect(keys.size).toBe(6)
  })
  it('雙人 4 視角各自一個 key，共用同一個 scope', () => {
    const r = analyzePair(a, b)
    const s = readingScope('pair', [a.chart, b.chart])
    const ks = (['partner', 'coworker', 'business', 'kin'] as const).map((lens) => readingKey({ scope: s, lens, provider: 'gemini', model: 'g', request: pairRequest(r, lens) }))
    expect(new Set(ks).size).toBe(4)
    for (const k of ks) expect(k).toContain(s)
  })
  it('key 不含 API Key；指紋與摘要確定', () => {
    expect(key()).not.toContain(cfg.apiKey)
    expect(stableHash('abc')).toBe(stableHash('abc'))
    expect(stableHash('abc')).not.toBe(stableHash('abd'))
    expect(stableHash('abc')).toMatch(/^[0-9a-f]{28}$/)
    expect(chartFingerprint([a.chart])).toBe(chartFingerprint([ref('y').chart]))
  })
})

const entry = (over: Partial<CachedReading> = {}): CachedReading => ({ key: 'k1', scope: 's1', text: '## 一\n內容', provider: 'gemini', model: 'g', createdAt: 1, ...over })

describe('ReadingCache', () => {
  it('只寫入非空內容；讀回同一份', async () => {
    const c = createReadingCache(memoryBackend())
    expect(await c.put(entry({ text: '   ' }))).toBe(false)
    expect(await c.get('k1')).toBeNull()
    expect(await c.put(entry())).toBe(true)
    expect(await c.get('k1')).toEqual(entry())
  })
  it('重新生成：同 key 覆蓋舊快取', async () => {
    const c = createReadingCache(memoryBackend())
    await c.put(entry({ text: '舊' }))
    await c.put(entry({ text: '新', createdAt: 2 }))
    expect((await c.get('k1'))?.text).toBe('新')
  })
  it('清除本盤快取：只刪同 scope 的所有視角與模型', async () => {
    const c = createReadingCache(memoryBackend())
    await c.put(entry({ key: 'a1', scope: 'A' }))
    await c.put(entry({ key: 'a2', scope: 'A' }))
    await c.put(entry({ key: 'b1', scope: 'B' }))
    expect(await c.clearScope('A')).toBe(2)
    expect(await c.get('a1')).toBeNull()
    expect(await c.get('b1')).not.toBeNull()
  })
  it('後端壞掉（無痕模式、配額）：當作沒有快取，不拋例外', async () => {
    const broken: CacheBackend = {
      get: () => Promise.reject(new Error('x')),
      put: () => Promise.reject(new Error('x')),
      delete: () => Promise.reject(new Error('x')),
      list: () => Promise.reject(new Error('x')),
    }
    const c = createReadingCache(broken)
    expect(await c.get('k')).toBeNull()
    expect(await c.put(entry())).toBe(false)
    expect(await c.clearScope('s')).toBe(0)
  })
  it('IndexedDB：寫入 ai store、重整頁面後讀回、清除本盤', async () => {
    const { indexedDB, dbs } = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', indexedDB)
    const m1 = await import('../src/lib/llmCache')
    await m1.readingCache.put(entry({ key: 'x', scope: 'S' }))
    await m1.readingCache.put(entry({ key: 'y', scope: 'T' }))
    expect(dbs.get('bazi-synastry')?.stores.get('ai')?.size).toBe(2)
    expect(dbs.get('bazi-synastry')?.version).toBe(3)
    vi.resetModules()
    const m2 = await import('../src/lib/llmCache')
    expect((await m2.readingCache.get('x'))?.scope).toBe('S')
    expect(await m2.readingCache.clearScope('S')).toBe(1)
    expect(await m2.readingCache.get('x')).toBeNull()
    expect(await m2.readingCache.get('y')).not.toBeNull()
  })
  it('沒有 IndexedDB 也沒有 localStorage：讀寫都安靜失敗', async () => {
    vi.stubGlobal('indexedDB', undefined)
    vi.stubGlobal('localStorage', undefined)
    const m = await import('../src/lib/llmCache')
    expect(await m.readingCache.put(entry())).toBe(false)
    expect(await m.readingCache.get('k1')).toBeNull()
  })
})

const broken: CacheBackend = {
  get: () => Promise.reject(new Error('idb')),
  put: () => Promise.reject(new Error('idb')),
  delete: () => Promise.reject(new Error('idb')),
  list: () => Promise.reject(new Error('idb')),
}

/** 有容量上限的 localStorage：超過就拋真實瀏覽器的 QuotaExceededError */
function quotaStorage(maxChars: number) {
  const ls = createFakeLocalStorage()
  const setItem = ls.setItem
  ls.setItem = (k: string, v: string) => {
    if (v.length > maxChars) throw new DOMException('full', 'QuotaExceededError')
    setItem(k, v)
  }
  return ls
}

const stored = (ls: ReturnType<typeof createFakeLocalStorage>) => JSON.parse(ls.getItem(AI_CACHE_KEY) ?? '[]') as CachedReading[]

describe('localStorage 備援（bazi.ai.cache.v1）', () => {
  it('IndexedDB 壞掉：寫入落到 localStorage 並回報成功，讀取與回退都讀得到', async () => {
    const ls = createFakeLocalStorage()
    const c = createReadingCache(broken, localBackend(() => ls))
    expect(await c.put(entry({ key: 'k1', scope: 'S', lens: 'partner' }))).toBe(true)
    expect(Object.keys(ls.dump())).toEqual([AI_CACHE_KEY])
    expect(await c.get('k1')).toMatchObject({ key: 'k1', text: '## 一\n內容' })
    expect(await c.getLatest('S', 'partner')).toMatchObject({ key: 'k1' })
    expect(await c.clearScope('S')).toBe(1)
    expect(ls.getItem(AI_CACHE_KEY)).toBeNull()
  })
  it('兩層都失敗：put 回傳 false', async () => {
    const ls = createFakeLocalStorage()
    ls.setItem = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    expect(await createReadingCache(broken, localBackend(() => ls)).put(entry())).toBe(false)
    expect(await createReadingCache(broken, localBackend(() => undefined as never)).put(entry())).toBe(false)
  })
  it('IndexedDB 正常：兩層同時寫入保持一致，讀取 IDB 優先、缺才讀 localStorage', async () => {
    const idb = memoryBackend()
    const ls = createFakeLocalStorage()
    const c = createReadingCache(idb, localBackend(() => ls))
    await c.put(entry({ key: 'k1', text: '同一份' }))
    expect((await idb.get('k1'))?.text).toBe('同一份')
    expect(stored(ls).map((e) => e.text)).toEqual(['同一份'])
    await idb.put(entry({ key: 'k1', text: 'IDB 版' }))
    expect((await c.get('k1'))?.text).toBe('IDB 版')
    await localBackend(() => ls).put(entry({ key: 'only-ls', text: '只在 LS' }))
    expect((await c.get('only-ls'))?.text).toBe('只在 LS')
  })
  it('LRU：最多保留最新 30 筆，同 key 重寫移到最前', async () => {
    const ls = createFakeLocalStorage()
    const b = localBackend(() => ls)
    for (let i = 0; i < LS_MAX_ENTRIES + 2; i++) await b.put(entry({ key: `k${i}`, createdAt: i }))
    await b.put(entry({ key: 'k5', text: '重寫' }))
    const keys = stored(ls).map((e) => e.key)
    expect(keys).toHaveLength(LS_MAX_ENTRIES)
    expect(keys[0]).toBe('k5')
    expect(keys).not.toContain('k0')
    expect(keys).not.toContain('k1')
    expect(keys).toContain('k2')
  })
  it('總大小約 1.5MB：超過就淘汰最舊的', async () => {
    const ls = createFakeLocalStorage()
    const b = localBackend(() => ls)
    const big = '解'.repeat(300_000)
    for (let i = 0; i < 4; i++) await b.put(entry({ key: `k${i}`, text: big }))
    expect(stored(ls).map((e) => e.key)).toEqual(['k3', 'k2'])
    expect(ls.getItem(AI_CACHE_KEY)!.length * 2).toBeLessThanOrEqual(LS_MAX_BYTES)
  })
  it('QuotaExceededError：淘汰最舊再重試，新的一筆一定留下；單筆就放不下才算失敗', async () => {
    const ls = quotaStorage(2500)
    const c = createReadingCache(broken, localBackend(() => ls))
    for (let i = 0; i < 5; i++) expect(await c.put(entry({ key: `k${i}`, text: '字'.repeat(900) }))).toBe(true)
    expect(stored(ls).map((e) => e.key)).toEqual(['k4', 'k3'])
    expect(await c.put(entry({ key: 'huge', text: '字'.repeat(3000) }))).toBe(false)
    expect(stored(ls).map((e) => e.key)).toEqual(['k4', 'k3'])
  })
  it('壞資料：讀取當作沒有快取，下次寫入直接覆蓋', async () => {
    const ls = createFakeLocalStorage()
    ls.setItem(AI_CACHE_KEY, '{oops')
    const c = createReadingCache(broken, localBackend(() => ls))
    expect(await c.get('k1')).toBeNull()
    expect(await c.put(entry())).toBe(true)
    expect(stored(ls).map((e) => e.key)).toEqual(['k1'])
  })
  it('預設 readingCache：IndexedDB 不可用時寫進 localStorage，重整後讀回', async () => {
    const ls = createFakeLocalStorage()
    vi.stubGlobal('indexedDB', undefined)
    vi.stubGlobal('localStorage', ls)
    const m1 = await import('../src/lib/llmCache')
    expect(await m1.readingCache.put(entry({ key: 'x', scope: 'S' }))).toBe(true)
    vi.resetModules()
    const m2 = await import('../src/lib/llmCache')
    expect((await m2.readingCache.get('x'))?.scope).toBe('S')
  })
  it('預設 readingCache：IndexedDB blocked 也退回 localStorage', async () => {
    const ls = createFakeLocalStorage()
    vi.stubGlobal('indexedDB', {
      open() {
        const req: { onblocked?: () => void } = {}
        setTimeout(() => req.onblocked?.(), 0)
        return req
      },
    })
    vi.stubGlobal('localStorage', ls)
    const m = await import('../src/lib/llmCache')
    expect(await m.readingCache.put(entry({ key: 'x' }))).toBe(true)
    expect((await m.readingCache.get('x'))?.key).toBe('x')
    expect(stored(ls)).toHaveLength(1)
  })
  it('快取內容不含 API Key', async () => {
    const ls = createFakeLocalStorage()
    const { ctrl, calls } = setupWith(createReadingCache(memoryBackend(), localBackend(() => ls)))
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    calls[0].resolve({ text: '完整' })
    await flush()
    expect(ls.getItem(AI_CACHE_KEY)).toContain('完整')
    expect(ls.getItem(AI_CACHE_KEY)).not.toContain(cfg.apiKey)
  })
})

describe('換模型回退：同 scope＋同視角最新一筆', () => {
  it('getLatest 不論 provider／模型，取最新；不同視角、不同 scope 不互相回退', async () => {
    const c = createReadingCache(memoryBackend())
    await c.put(entry({ key: 'p1', scope: 'P', lens: 'partner', provider: 'gemini', model: 'g', createdAt: 1 }))
    await c.put(entry({ key: 'p2', scope: 'P', lens: 'partner', provider: 'anthropic', model: 'claude', createdAt: 3 }))
    await c.put(entry({ key: 'w1', scope: 'P', lens: 'coworker', createdAt: 9 }))
    await c.put(entry({ key: 'q1', scope: 'Q', lens: 'partner', createdAt: 9 }))
    expect(await c.getLatest('P', 'partner')).toMatchObject({ key: 'p2', provider: 'anthropic' })
    expect(await c.getLatest('P', 'kin')).toBeNull()
    expect(await c.getLatest('P')).toBeNull()
  })
})

/* ───────────── 卡片狀態機 ───────────── */

interface Pending {
  opts: StreamOptions
  resolve: (r: StreamResult) => void
  reject: (e: unknown) => void
}

/** 可手動推進的假串流：記錄每次呼叫，abort 時照真實行為拋 aborted */
function fakeStream() {
  const calls: Pending[] = []
  const stream = vi.fn((_c: AiConfig, _r: unknown, opts: StreamOptions = {}) => {
    return new Promise<StreamResult>((resolve, reject) => {
      calls.push({ opts, resolve, reject })
      opts.signal?.addEventListener('abort', () => reject(new LlmError('aborted')))
    })
  })
  return { stream, calls }
}

const target = (key: string, scope = `S:${key}`): ReadingTarget => ({ key, scope, config: cfg, request: singleRequest(a) })
const flush = () => new Promise((r) => setTimeout(r, 0))

function setup() {
  const backend = memoryBackend()
  return { ...setupWith(createReadingCache(backend)), backend }
}

function setupWith(cache: ReturnType<typeof createReadingCache>) {
  const { stream, calls } = fakeStream()
  let t = 0
  const clock = { advance: (ms: number) => (t += ms) }
  const view = () => createReadingController({ cache, stream: stream as never, now: () => 5000 + t })
  return { ctrl: view(), view, cache, stream, calls, clock }
}

describe('卡片狀態機', () => {
  it('快取命中：直接顯示（標示快取），0 次 API 請求', async () => {
    const { ctrl, cache, stream } = setup()
    await cache.put(entry({ key: 'K', text: '快取內容', model: 'claude', provider: 'openrouter', createdAt: 42 }))
    ctrl.setTarget(target('K'))
    expect(ctrl.getState().phase).toBe('checking')
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'done', text: '快取內容', meta: { fromCache: true, model: 'claude', createdAt: 42 } })
    expect(stream).not.toHaveBeenCalled()
  })
  it('完整生成：逐段更新畫面，完成後寫入快取', async () => {
    const { ctrl, cache, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    expect(ctrl.generate()).toBe(true)
    expect(ctrl.getState().phase).toBe('streaming')
    calls[0].opts.onText?.('## 一', '## 一')
    expect(ctrl.getState().text).toBe('## 一')
    expect(await cache.get('K')).toBeNull()
    calls[0].resolve({ text: '## 一\n完整' })
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'done', text: '## 一\n完整', meta: { fromCache: false } })
    expect((await cache.get('K'))?.text).toBe('## 一\n完整')
  })
  it('連點 5 次只發 1 次請求（in-flight lock）', async () => {
    const { ctrl, stream } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    const sent = Array.from({ length: 5 }, () => ctrl.generate())
    expect(sent).toEqual([true, false, false, false, false])
    expect(stream).toHaveBeenCalledTimes(1)
  })
  it('雙擊／鍵盤重複觸發：生成後 400ms 內的停止一律忽略，請求照常完成', async () => {
    const { ctrl, cache, calls, clock, stream } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    expect(ctrl.generate()).toBe(true)
    ctrl.stop()
    ctrl.generate()
    ctrl.stop()
    clock.advance(STOP_COOLDOWN_MS - 1)
    ctrl.stop()
    expect(calls[0].opts.signal?.aborted).toBe(false)
    expect(ctrl.getState()).toMatchObject({ phase: 'streaming' })
    expect(ctrl.getState().stopReady).toBeFalsy()
    expect(stream).toHaveBeenCalledTimes(1)
    calls[0].resolve({ text: '完整' })
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'done', text: '完整' })
    expect((await cache.get('K'))?.text).toBe('完整')
  })
  it('400ms 後刻意停止：立即中止；冷卻結束時停止鈕轉為可按', async () => {
    vi.useFakeTimers()
    try {
      const { ctrl, calls, clock } = setup()
      ctrl.setTarget(target('K'))
      await vi.runAllTimersAsync()
      ctrl.generate()
      expect(ctrl.getState().stopReady).toBeFalsy()
      vi.advanceTimersByTime(STOP_COOLDOWN_MS)
      clock.advance(STOP_COOLDOWN_MS)
      expect(ctrl.getState()).toMatchObject({ phase: 'streaming', stopReady: true })
      ctrl.stop()
      expect(calls[0].opts.signal?.aborted).toBe(true)
      expect(ctrl.getState().phase).toBe('stopped')
    } finally {
      vi.useRealTimers()
    }
  })
  it('停止後 400ms 內同位置連點生成（主鈕、⋯ 選單、重試共用 generate）一律忽略；冷卻過後可重新生成', async () => {
    const { ctrl, clock, stream } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    clock.advance(STOP_COOLDOWN_MS)
    ctrl.stop()
    expect(ctrl.getState().phase).toBe('stopped')
    expect(ctrl.generate()).toBe(false)
    clock.advance(STOP_COOLDOWN_MS - 1)
    expect(ctrl.generate()).toBe(false)
    expect(ctrl.getState().phase).toBe('stopped')
    expect(stream).toHaveBeenCalledTimes(1)
    clock.advance(1)
    expect(ctrl.generate()).toBe(true)
    expect(stream).toHaveBeenCalledTimes(2)
  })
  it('QA 重現：每 40ms 連點 20 次，最多停止一次、只發 1 個請求', async () => {
    const { ctrl, clock, stream } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    for (let i = 0; i < 20; i++) {
      if (ctrl.getState().phase === 'streaming') ctrl.stop()
      else ctrl.generate()
      clock.advance(40)
    }
    expect(stream).toHaveBeenCalledTimes(1)
    expect(ctrl.getState().phase).toBe('stopped')
  })
  it('停止生成：半截文字留在畫面、標示中斷、絕不寫快取；重整後讀不到殘文', async () => {
    const { ctrl, cache, calls, backend, clock } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    calls[0].opts.onText?.('寫到 30%', '寫到 30%')
    clock.advance(STOP_COOLDOWN_MS)
    ctrl.stop()
    expect(calls[0].opts.signal?.aborted).toBe(true)
    expect(ctrl.getState()).toMatchObject({ phase: 'stopped', text: '寫到 30%' })
    await flush()
    expect(await cache.get('K')).toBeNull()
    expect(await backend.list()).toEqual([])
    const reload = createReadingController({ cache, stream: vi.fn() as never })
    reload.setTarget(target('K'))
    await flush()
    expect(reload.getState()).toMatchObject({ phase: 'idle', text: '' })
  })
  it('錯誤（401／429／斷線）：顯示對應訊息、可重試、不寫快取', async () => {
    const { ctrl, cache, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    calls[0].reject(new LlmError('rate', { status: 429 }))
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'error', error: { kind: 'rate', message: '已達 API 頻率或額度上限，請稍後再試或更換模型' } })
    expect(await cache.get('K')).toBeNull()
    expect(ctrl.busy).toBe(false)
    expect(ctrl.generate()).toBe(true)
  })
  it('完成後立即按重新生成：送出新請求，完成後覆蓋舊快取', async () => {
    const { ctrl, cache, calls, stream } = setup()
    await cache.put(entry({ key: 'K', text: '舊' }))
    ctrl.setTarget(target('K'))
    await flush()
    expect(ctrl.getState().text).toBe('舊')
    expect(ctrl.generate()).toBe(true)
    calls[0].resolve({ text: '新一版' })
    await flush()
    expect(ctrl.getState().phase).toBe('done')
    expect(ctrl.generate()).toBe(true)
    expect(ctrl.generate()).toBe(false)
    expect(stream).toHaveBeenCalledTimes(2)
    calls[1].resolve({ text: '再一版' })
    await flush()
    expect((await cache.get('K'))?.text).toBe('再一版')
  })
  it('串流中切換到另一人：舊請求不中止、新畫面乾淨，A 的 chunk 不進 B（0 串字），A 在背景完成後寫入自己的快取', async () => {
    const { ctrl, cache, calls } = setup()
    ctrl.setTarget(target('A', 'SA'))
    await flush()
    ctrl.generate()
    calls[0].opts.onText?.('A 的解讀', 'A 的解讀')
    ctrl.setTarget(target('B', 'SB'))
    expect(calls[0].opts.signal?.aborted).toBe(false)
    expect(ctrl.getState()).toMatchObject({ key: 'B', text: '' })
    await flush()
    const seen: string[] = []
    ctrl.subscribe(() => seen.push(ctrl.getState().text))
    calls[0].opts.onText?.('A 的解讀還在跑', '還在跑')
    calls[0].resolve({ text: 'A 的完整解讀' })
    await flush()
    expect(seen).toEqual([])
    expect(ctrl.getState()).toMatchObject({ key: 'B', phase: 'idle', text: '' })
    expect(await cache.get('B')).toBeNull()
    expect((await cache.get('A'))?.text).toBe('A 的完整解讀')
  })
  it('切換後立刻在新對象生成：A、B 兩 key 並行背景跑，各寫各的快取，畫面只顯示 B', async () => {
    const { ctrl, cache, calls, stream } = setup()
    ctrl.setTarget(target('A'))
    await flush()
    ctrl.generate()
    ctrl.setTarget(target('B'))
    await flush()
    expect(ctrl.generate()).toBe(true)
    expect(stream).toHaveBeenCalledTimes(2)
    const seen: string[] = []
    ctrl.subscribe(() => seen.push(ctrl.getState().text))
    calls[0].opts.onText?.('A 片段', 'A 片段')
    calls[1].opts.onText?.('B 片段', 'B 片段')
    calls[0].opts.onText?.('A 片段二', '二')
    expect(seen).toEqual(['B 片段'])
    calls[1].resolve({ text: 'B 的解讀' })
    calls[0].resolve({ text: 'A 的解讀' })
    await flush()
    expect(ctrl.getState()).toMatchObject({ key: 'B', text: 'B 的解讀' })
    expect(seen.every((t) => !t.includes('A'))).toBe(true)
    expect((await cache.get('B'))?.text).toBe('B 的解讀')
    expect((await cache.get('A'))?.text).toBe('A 的解讀')
  })
  it('同 key 只換 config（例如重新貼 Key）：不中止、不清畫面', async () => {
    const { ctrl, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    ctrl.setTarget({ ...target('K'), config: { ...cfg, apiKey: 'other' } })
    expect(calls[0].opts.signal?.aborted).toBe(false)
    expect(ctrl.getState().phase).toBe('streaming')
  })
  it('卸載（dispose）：不中止，job 在無卡片掛載時跑完並自動寫快取', async () => {
    const { ctrl, cache, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    ctrl.dispose()
    expect(calls[0].opts.signal?.aborted).toBe(false)
    calls[0].opts.onText?.('半', '半')
    calls[0].resolve({ text: '背景完成' })
    await flush()
    expect(ctrl.getState().text).toBe('')
    expect((await cache.get('K'))?.text).toBe('背景完成')
  })
  it('清除本盤快取：回到未生成狀態；生成中不可清', async () => {
    const { ctrl, cache, calls } = setup()
    await cache.put(entry({ key: 'K', scope: 'S' }))
    await cache.put(entry({ key: 'K2', scope: 'S' }))
    ctrl.setTarget(target('K', 'S'))
    await flush()
    expect(await ctrl.clearScope()).toBe(2)
    expect(ctrl.getState()).toMatchObject({ phase: 'idle', text: '' })
    ctrl.generate()
    expect(await ctrl.clearScope()).toBe(0)
    calls[0].resolve({ text: 'x' })
  })
  it('同 scope 其他視角仍在背景生成：不可清', async () => {
    const { ctrl, cache } = setup()
    await cache.put(entry({ key: 'K', scope: 'S' }))
    ctrl.setTarget(target('K2', 'S'))
    await flush()
    ctrl.generate()
    ctrl.setTarget(target('K', 'S'))
    await flush()
    expect(await ctrl.clearScope()).toBe(0)
    expect(await cache.get('K')).not.toBeNull()
  })
})

describe('存檔結果與換模型回退', () => {
  it('寫入成功：meta.saved 由 undefined 轉 true', async () => {
    const { ctrl, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    calls[0].resolve({ text: '完整' })
    await Promise.resolve()
    await Promise.resolve()
    expect(ctrl.getState()).toMatchObject({ phase: 'done', meta: { fromCache: false, saved: undefined } })
    await flush()
    expect(ctrl.getState().meta).toMatchObject({ fromCache: false, saved: true })
  })
  it('兩層都寫失敗：meta.saved=false；背景完成後切回仍看得到全文與未儲存旗標', async () => {
    const { ctrl, calls } = setupWith(createReadingCache(broken, localBackend(() => undefined as never)))
    ctrl.setTarget(target('A'))
    await flush()
    ctrl.generate()
    ctrl.setTarget(target('B'))
    calls[0].resolve({ text: 'A 完整' })
    await flush()
    ctrl.setTarget(target('A'))
    expect(ctrl.getState()).toMatchObject({ phase: 'done', key: 'A', text: 'A 完整', meta: { saved: false, fromCache: false } })
    expect(ctrl.generate()).toBe(true)
  })
  it('換模型：精確 key 沒有快取時顯示同 scope 舊解盤的原 provider／model／時間，0 次請求', async () => {
    const { ctrl, cache, stream } = setup()
    await cache.put(entry({ key: 'old', scope: 'S', text: '舊模型解盤', provider: 'gemini', model: 'gemini-2.5-pro', createdAt: 42 }))
    ctrl.setTarget(target('new', 'S'))
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'done', key: 'new', text: '舊模型解盤', meta: { fromCache: true, provider: 'gemini', model: 'gemini-2.5-pro', createdAt: 42 } })
    expect(stream).not.toHaveBeenCalled()
  })
  it('精確 key 優先於回退；雙人不同視角不互相回退', async () => {
    const { ctrl, cache } = setup()
    await cache.put(entry({ key: 'other', scope: 'P', lens: 'partner', text: '別的模型', createdAt: 99 }))
    await cache.put(entry({ key: 'exact', scope: 'P', lens: 'partner', text: '本模型', createdAt: 1 }))
    ctrl.setTarget({ ...target('exact', 'P'), lens: 'partner' })
    await flush()
    expect(ctrl.getState().text).toBe('本模型')
    ctrl.setTarget({ ...target('kin-key', 'P'), lens: 'kin' })
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'idle', text: '' })
  })
  it('重新生成：用目前設定送出、寫入新 key；之後精確命中新結果，舊結果保留', async () => {
    const { ctrl, view, cache, stream, calls } = setup()
    await cache.put(entry({ key: 'old', scope: 'S', text: '舊', provider: 'gemini', model: 'g', createdAt: 1 }))
    ctrl.setTarget(target('new', 'S'))
    await flush()
    expect(ctrl.generate()).toBe(true)
    expect(ctrl.generate()).toBe(false)
    expect(stream.mock.calls[0][0]).toMatchObject({ provider: cfg.provider, model: cfg.model, maxTokens: cfg.maxTokens })
    calls[0].resolve({ text: '新' })
    await flush()
    expect(await cache.get('new')).toMatchObject({ text: '新', provider: cfg.provider, model: cfg.model })
    expect((await cache.get('old'))?.text).toBe('舊')
    const fresh = view()
    fresh.setTarget(target('new', 'S'))
    await flush()
    expect(fresh.getState()).toMatchObject({ text: '新', meta: { provider: cfg.provider, model: cfg.model, fromCache: true } })
  })
  it('精確 key 有串流中的 job：以 job 為準，回退快取不覆蓋畫面、不解除 in-flight lock、不串字', async () => {
    const { ctrl, view, cache, calls } = setup()
    await cache.put(entry({ key: 'old', scope: 'S', text: '舊模型解盤' }))
    ctrl.setTarget(target('new', 'S'))
    await flush()
    ctrl.generate()
    calls[0].opts.onText?.('新的串流', '新的串流')
    const other = view()
    other.setTarget(target('new', 'S'))
    await flush()
    expect(other.getState()).toMatchObject({ phase: 'streaming', text: '新的串流' })
    expect(other.generate()).toBe(false)
    expect(ctrl.getState().text).toBe('新的串流')
    calls[0].resolve({ text: '新的完整' })
    await flush()
    expect(other.getState().text).toBe('新的完整')
  })
})

describe('背景解盤 job', () => {
  it('串流中切回：無縫接上累積文字、即時 chunk 與停止鈕；冷卻以 job 原始 startedAt 計', async () => {
    vi.useFakeTimers()
    try {
      const { ctrl, calls, clock } = setup()
      ctrl.setTarget(target('A'))
      await vi.runAllTimersAsync()
      ctrl.generate()
      calls[0].opts.onText?.('一', '一')
      ctrl.setTarget(target('B'))
      await vi.advanceTimersByTimeAsync(STOP_COOLDOWN_MS - 100)
      clock.advance(STOP_COOLDOWN_MS - 100)
      calls[0].opts.onText?.('一二', '二')
      ctrl.setTarget(target('A'))
      expect(ctrl.getState()).toMatchObject({ phase: 'streaming', key: 'A', text: '一二' })
      expect(ctrl.getState().stopReady).toBeFalsy()
      ctrl.stop()
      expect(calls[0].opts.signal?.aborted).toBe(false)
      calls[0].opts.onText?.('一二三', '三')
      expect(ctrl.getState().text).toBe('一二三')
      // 切回後只再等 100ms（不是重新等 400ms）冷卻就結束
      vi.advanceTimersByTime(99)
      expect(ctrl.getState().stopReady).toBeFalsy()
      vi.advanceTimersByTime(1)
      clock.advance(100)
      expect(ctrl.getState()).toMatchObject({ phase: 'streaming', stopReady: true })
      ctrl.stop()
      expect(calls[0].opts.signal?.aborted).toBe(true)
      expect(ctrl.getState()).toMatchObject({ phase: 'stopped', text: '一二三' })
    } finally {
      vi.useRealTimers()
    }
  })
  it('冷卻在背景結束後才切回：停止鈕直接可按', async () => {
    vi.useFakeTimers()
    try {
      const { ctrl, view, calls, clock } = setup()
      ctrl.setTarget(target('A'))
      await vi.runAllTimersAsync()
      ctrl.generate()
      ctrl.dispose()
      vi.advanceTimersByTime(STOP_COOLDOWN_MS)
      clock.advance(STOP_COOLDOWN_MS)
      const again = view()
      again.setTarget(target('A'))
      expect(again.getState()).toMatchObject({ phase: 'streaming', stopReady: true })
      expect(again.busy).toBe(true)
      again.stop()
      expect(calls[0].opts.signal?.aborted).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
  it('背景完成後切回：立即顯示完整結果（寫快取前讀 job、寫快取後讀快取）', async () => {
    const { ctrl, view, calls, stream } = setup()
    ctrl.setTarget(target('A'))
    await flush()
    ctrl.generate()
    ctrl.setTarget(target('B'))
    calls[0].resolve({ text: 'A 完整' })
    await Promise.resolve()
    ctrl.setTarget(target('A'))
    expect(ctrl.getState()).toMatchObject({ phase: 'done', key: 'A', text: 'A 完整', meta: { fromCache: false } })
    await flush()
    const fresh = view()
    fresh.setTarget(target('A'))
    await flush()
    expect(fresh.getState()).toMatchObject({ phase: 'done', key: 'A', text: 'A 完整', meta: { fromCache: true } })
    expect(stream).toHaveBeenCalledTimes(1)
  })
  it('卸載後仍寫入 IndexedDB：重整頁面讀得到', async () => {
    const { indexedDB, dbs } = createFakeIndexedDB()
    vi.stubGlobal('indexedDB', indexedDB)
    const m1 = await import('../src/lib/llmCache')
    const { stream, calls } = fakeStream()
    const ctrl = createReadingController({ cache: m1.readingCache, stream: stream as never })
    ctrl.setTarget(target('K'))
    await vi.waitFor(() => expect(ctrl.getState().phase).toBe('idle'))
    ctrl.generate()
    ctrl.dispose()
    calls[0].resolve({ text: '背景完成' })
    await vi.waitFor(() => expect(dbs.get('bazi-synastry')?.stores.get('ai')?.size).toBe(1))
    vi.resetModules()
    const m2 = await import('../src/lib/llmCache')
    expect((await m2.readingCache.get('K'))?.text).toBe('背景完成')
  })
  it('同 key 兩個 view（例如卸載後重新掛載）連點：共用 in-flight lock，只發 1 次', async () => {
    const { ctrl, view, stream } = setup()
    const other = view()
    ctrl.setTarget(target('K'))
    other.setTarget(target('K'))
    await flush()
    expect(ctrl.generate()).toBe(true)
    expect(other.generate()).toBe(false)
    other.setTarget(target('X'))
    other.setTarget(target('K'))
    expect(other.generate()).toBe(false)
    expect(other.getState().phase).toBe('streaming')
    expect(stream).toHaveBeenCalledTimes(1)
  })
  it('明確停止只中止目前 key，另一個 key 照常完成寫快取；停止的不寫快取', async () => {
    const { ctrl, cache, calls, clock } = setup()
    ctrl.setTarget(target('A'))
    await flush()
    ctrl.generate()
    ctrl.setTarget(target('B'))
    await flush()
    ctrl.generate()
    clock.advance(STOP_COOLDOWN_MS)
    ctrl.stop()
    expect(calls[1].opts.signal?.aborted).toBe(true)
    expect(calls[0].opts.signal?.aborted).toBe(false)
    calls[0].resolve({ text: 'A 完整' })
    await flush()
    expect((await cache.get('A'))?.text).toBe('A 完整')
    expect(await cache.get('B')).toBeNull()
    ctrl.setTarget(target('A'))
    ctrl.setTarget(target('B'))
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'idle', key: 'B', text: '' })
  })
  it('背景錯誤：不寫快取；切回讀到一次錯誤，之後被清掉、可重新生成', async () => {
    const { ctrl, cache, calls } = setup()
    ctrl.setTarget(target('A'))
    await flush()
    ctrl.generate()
    ctrl.setTarget(target('B'))
    calls[0].reject(new LlmError('auth', { status: 401 }))
    await flush()
    expect(await cache.get('A')).toBeNull()
    ctrl.setTarget(target('A'))
    expect(ctrl.getState()).toMatchObject({ phase: 'error', key: 'A', error: { kind: 'auth' } })
    ctrl.setTarget(target('B'))
    ctrl.setTarget(target('A'))
    await flush()
    expect(ctrl.getState()).toMatchObject({ phase: 'idle', key: 'A' })
    expect(ctrl.generate()).toBe(true)
  })
  it('清除 API Key：中止所有進行中的 job（含背景），一律不寫快取', async () => {
    vi.stubGlobal('localStorage', undefined)
    const { ctrl, cache, calls, backend } = setup()
    ctrl.setTarget(target('A'))
    await flush()
    ctrl.generate()
    ctrl.setTarget(target('B'))
    await flush()
    ctrl.generate()
    calls[1].opts.onText?.('B 半', 'B 半')
    aiConfigStore.clearKey()
    expect(calls.map((c) => c.opts.signal?.aborted)).toEqual([true, true])
    expect(ctrl.getState()).toMatchObject({ phase: 'stopped', key: 'B', text: 'B 半' })
    calls[0].resolve({ text: 'A 晚到' })
    await flush()
    expect(await backend.list()).toEqual([])
    expect(await cache.get('A')).toBeNull()
    abortAllActiveJobs()
    expect(ctrl.generate()).toBe(true)
  })
  it('resetActiveJobsForTests：中止殘留 job、清空 Map', async () => {
    const { ctrl, calls } = setup()
    ctrl.setTarget(target('K'))
    await flush()
    ctrl.generate()
    resetActiveJobsForTests()
    expect(calls[0].opts.signal?.aborted).toBe(true)
    expect(ctrl.busy).toBe(false)
  })
})

describe('解盤請求的輸出上限來自使用者設定', () => {
  it('controller 送出的 max_tokens 是 config.maxTokens，不是 prompt 的 1500', async () => {
    for (const maxTokens of [4096, 16384, 32768]) {
      const bodies: { max_tokens: number; system: string }[] = []
      const fetchImpl = vi.fn(async (_url: string, init: { body: string }) => {
        bodies.push(JSON.parse(init.body))
        const sse = ['{"type":"content_block_delta","delta":{"type":"text_delta","text":"正文"}}', '{"type":"message_stop"}'].map((d) => `data: ${d}\n\n`).join('')
        return new Response(sse)
      }) as unknown as typeof fetch
      const ctrl = createReadingController({ cache: createReadingCache(memoryBackend()), stream: (c, r, o) => streamChat(c, r, { ...o, fetchImpl }) })
      const request = singleRequest(a)
      ctrl.setTarget({ key: `K${maxTokens}`, scope: 'S', request, config: { ...defaultConfig('anthropic'), apiKey: 'k', maxTokens } })
      await flush()
      ctrl.generate()
      await vi.waitFor(() => expect(ctrl.getState().phase).toBe('done'))
      expect(request.maxTokens).toBe(1500)
      expect(bodies[0].max_tokens).toBe(maxTokens)
      expect(bodies[0].system).toBe(request.system)
    }
  })
})
