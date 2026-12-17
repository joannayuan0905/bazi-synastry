/**
 * IA_SPEC §3.6、§6：單人三區（本命／大運／流年）共用背景 job 與快取。
 * H-1 三區並行各寫一筆；R-1 切大運再切回接上同一個 job、不串字；R-2 切走仍完成並寫快取；
 * R-5 清除這篇只清當篇；D-9 跨年本命 scope 不變；R-4 換模型以 slot 回退舊篇；
 * v1.1 選項 b：本命篇只跟命盤綁定，換大運步 key 不變、精確命中快取、0 次 fetch。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeChart, type BirthInput } from '../src/lib/bazi'
import { STOP_COOLDOWN_MS, abortAllActiveJobs, createReadingController, resetActiveJobsForTests, type ReadingTarget } from '../src/lib/aiReading'
import { LlmError, type StreamOptions, type StreamResult } from '../src/lib/llmClient'
import { chartFingerprint, createReadingCache, memoryBackend, natalFingerprint, readingKey, readingScope, singleScope } from '../src/lib/llmCache'
import { aiConfigStore, defaultConfig, type AiConfig } from '../src/lib/llmConfig'
import { analyzeSingleYear } from '../src/lib/liunian'
import { defaultSelection, reduceYun } from '../src/lib/yunSelection'
import { dayunRequest, liunianRequest, natalRequest, type PromptRequest } from '../src/lib/prompt'
import type { PersonRef } from '../src/lib/synastry'

const base: BirthInput = { date: '1992-05-12', time: '08:30', timeUnknown: false, gender: 'female', longitude: 121.56, tzOffset: 8, useTrueSolar: true, ziMode: 'late23' }
const at = (iso: string, over: Partial<BirthInput> = {}): PersonRef => ({ id: 'a', name: '小安', chart: computeChart({ ...base, ...over }, new Date(iso)) })
const p = at('2026-06-01')
const NOW = Date.UTC(2026, 5, 1)
const cfg: AiConfig = { ...defaultConfig('anthropic'), apiKey: 'sk-test-only' }
const scope = singleScope(p.chart)

const toTarget = (request: PromptRequest, config: AiConfig = cfg): ReadingTarget => ({
  key: readingKey({ scope, slot: request.slot, provider: config.provider, model: config.model, request }),
  scope,
  slot: request.slot,
  config,
  request,
})

const dy = p.chart.yun.current!
const otherDy = p.chart.yun.daYun.find((d) => d.index !== dy.index)!
const reqs = {
  natal: natalRequest(p),
  dayun: dayunRequest(p, [], dy),
  dayun2: dayunRequest(p, [], otherDy),
  liunian: liunianRequest(p, [], dy, analyzeSingleYear(p, 2026), NOW)!,
}

interface Pending {
  opts: StreamOptions
  resolve: (r: StreamResult) => void
}
function fakeStream() {
  const calls: Pending[] = []
  const stream = vi.fn(
    (_c: AiConfig, _r: unknown, opts: StreamOptions = {}) =>
      new Promise<StreamResult>((resolve, reject) => {
        calls.push({ opts, resolve })
        opts.signal?.addEventListener('abort', () => reject(new LlmError('aborted')))
      }),
  )
  return { stream, calls }
}
const flush = () => new Promise((r) => setTimeout(r, 0))

function setup() {
  const backend = memoryBackend()
  const cache = createReadingCache(backend)
  const { stream, calls } = fakeStream()
  const view = () => createReadingController({ cache, stream: stream as never })
  return { cache, backend, stream, calls, view }
}

beforeEach(() => resetActiveJobsForTests())
afterEach(() => resetActiveJobsForTests())

describe('slot 與 key', () => {
  it('三區 slot 各異 → 三個不同 key；同 scope', () => {
    const keys = [reqs.natal, reqs.dayun, reqs.liunian].map((r) => toTarget(r).key)
    expect(new Set(keys).size).toBe(3)
    expect(keys.every((k) => k.includes(`|${scope}|`))).toBe(true)
    expect(keys[0]).toContain('|natal|')
    expect(keys[1]).toContain(`|dayun:${dy.ganZhi}@${dy.startYear}|`)
  })
  it('雙人 key 的 slot 欄位為「-」，scope 仍用 chartFingerprint', () => {
    expect(readingScope('pair', [p.chart])).toBe(`pair:${chartFingerprint([p.chart])}`)
  })
})

describe('H-1：三區依序按主鈕 → 三個 job 並行、各寫一筆', () => {
  it('三個 controller 同時串流，完成後快取 3 筆、各帶自己的 slot', async () => {
    const { cache, backend, stream, calls, view } = setup()
    const [a, b, c] = [view(), view(), view()]
    a.setTarget(toTarget(reqs.natal))
    b.setTarget(toTarget(reqs.dayun))
    c.setTarget(toTarget(reqs.liunian))
    await flush()
    expect([a.generate(), b.generate(), c.generate()]).toEqual([true, true, true])
    expect(stream).toHaveBeenCalledTimes(3)
    expect([a, b, c].map((x) => x.getState().phase)).toEqual(['streaming', 'streaming', 'streaming'])
    calls[1].opts.onText?.('大運', '大運')
    expect(a.getState().text).toBe('')
    expect(b.getState().text).toBe('大運')
    calls.forEach((x, i) => x.resolve({ text: `第 ${i} 篇` }))
    await flush()
    await flush()
    const all = await backend.list()
    expect(all).toHaveLength(3)
    expect(all.map((e) => e.slot).sort()).toEqual([reqs.dayun.slot, reqs.liunian.slot, 'natal'].sort())
    expect((await cache.get(toTarget(reqs.liunian).key))?.text).toBe('第 2 篇')
  })
})

describe('R-1：大運生成中切到另一步再切回', () => {
  it('切走只 detach、不串字；切回 attach 同一個 job；另一步不顯示這步的內容', async () => {
    const { calls, view, stream } = setup()
    const v = view()
    v.setTarget(toTarget(reqs.dayun))
    await flush()
    v.generate()
    calls[0].opts.onText?.('乙酉十年', '乙酉十年')
    v.setTarget(toTarget(reqs.dayun2))
    expect(v.getState().text).toBe('')
    await flush()
    expect(v.getState().phase).toBe('idle')
    calls[0].opts.onText?.('乙酉十年…第二段', '…第二段')
    expect(v.getState().text).toBe('')
    v.setTarget(toTarget(reqs.dayun))
    expect(v.getState()).toMatchObject({ phase: 'streaming', text: '乙酉十年…第二段' })
    expect(calls[0].opts.signal?.aborted).toBe(false)
    expect(stream).toHaveBeenCalledTimes(1)
  })
  it('退回查詢以 slot 篩選：另一步大運有舊快取，也不會顯示在這一步', async () => {
    const { cache, view } = setup()
    await cache.put({ key: 'old-dayun2', scope, slot: reqs.dayun2.slot, text: '別步大運', provider: 'anthropic', model: 'x', createdAt: 1 })
    const v = view()
    v.setTarget(toTarget(reqs.dayun))
    await flush()
    await flush()
    expect(v.getState()).toMatchObject({ phase: 'idle', text: '' })
  })
})

describe('R-2：流年生成中切到別的人物／卸載，再回來', () => {
  it('卸載不中止；無人掛載時完成也寫快取；新的 view 讀到完整結果', async () => {
    const { cache, calls, view } = setup()
    const v = view()
    const t = toTarget(reqs.liunian)
    v.setTarget(t)
    await flush()
    v.generate()
    v.dispose()
    expect(calls[0].opts.signal?.aborted).toBe(false)
    calls[0].resolve({ text: '流年全文' })
    await flush()
    await flush()
    expect((await cache.get(t.key))?.text).toBe('流年全文')
    const back = view()
    back.setTarget(t)
    await flush()
    expect(back.getState()).toMatchObject({ phase: 'done', text: '流年全文', meta: { fromCache: true } })
  })
  it('回來時還在生成：直接接上進度', async () => {
    const { calls, view } = setup()
    const v = view()
    const t = toTarget(reqs.liunian)
    v.setTarget(t)
    await flush()
    v.generate()
    v.dispose()
    calls[0].opts.onText?.('寫到一半', '寫到一半')
    const back = view()
    back.setTarget(t)
    expect(back.getState()).toMatchObject({ phase: 'streaming', text: '寫到一半' })
  })
})

describe('R-3：清除 API Key 中止三區全部 job', () => {
  it('abortAllActiveJobs 後三區都是 stopped', async () => {
    const { view } = setup()
    const vs = [reqs.natal, reqs.dayun, reqs.liunian].map((r) => {
      const v = view()
      v.setTarget(toTarget(r))
      return v
    })
    await flush()
    vs.forEach((v) => v.generate())
    abortAllActiveJobs()
    expect(vs.map((v) => v.getState().phase)).toEqual(['stopped', 'stopped', 'stopped'])
  })

  it('清除 Key 後 target 變 null：生成中的三區停在 stopped；換對象或重設 Key 後不再顯示', async () => {
    const { view } = setup()
    const ts = [reqs.natal, reqs.dayun, reqs.liunian].map((r) => toTarget(r))
    const vs = ts.map((t) => {
      const v = view()
      v.setTarget(t)
      return v
    })
    await flush()
    vs.forEach((v) => v.generate())
    aiConfigStore.clearKey()
    vs.forEach((v) => v.setTarget(null))
    expect(vs.map((v) => v.getState().phase)).toEqual(['stopped', 'stopped', 'stopped'])
    vs[0].setTarget(null)
    expect(vs[0].getState().phase).toBe('idle')
    vs[1].setTarget(ts[1])
    expect(vs[1].getState().phase).toBe('checking')
    await flush()
    expect(vs[1].getState().phase).toBe('idle')
  })

  it('未在生成中（已完成、已手動停止）清除 Key → 回到 idle，不顯示中斷提示', async () => {
    const { view, calls } = setup()
    const finished = view()
    finished.setTarget(toTarget(reqs.natal))
    await flush()
    finished.generate()
    calls[0].resolve({ text: '本命', truncated: false })
    await flush()
    const stopped = view()
    stopped.setTarget(toTarget(reqs.dayun))
    await flush()
    vi.useFakeTimers()
    stopped.generate()
    vi.advanceTimersByTime(STOP_COOLDOWN_MS)
    stopped.stop()
    vi.useRealTimers()
    expect(stopped.getState().phase).toBe('stopped')
    aiConfigStore.clearKey()
    finished.setTarget(null)
    stopped.setTarget(null)
    expect([finished.getState().phase, stopped.getState().phase]).toEqual(['idle', 'idle'])
  })
})

describe('R-4：換模型回退同篇舊結果', () => {
  it('精確 key 未命中 → 同 scope＋同 slot 最新一筆，標記 fallback', async () => {
    const { cache, view } = setup()
    const old = toTarget(reqs.natal, { ...cfg, model: 'claude-sonnet-5-5' })
    await cache.put({ key: old.key, scope, slot: 'natal', text: '舊本命', provider: 'anthropic', model: 'claude-sonnet-5-5', createdAt: 1 })
    const v = view()
    v.setTarget(toTarget(reqs.natal, { ...cfg, model: 'claude-fable-5-2' }))
    await flush()
    await flush()
    expect(v.getState()).toMatchObject({ phase: 'done', text: '舊本命', meta: { fromCache: true, fallback: true, model: 'claude-sonnet-5-5' } })
  })
})

describe('R-5：在大運按「清除這篇解盤」', () => {
  it('只清當篇；本命、流年、其他大運筆數不變', async () => {
    const { cache, backend, view } = setup()
    const put = (key: string, slot: string) => cache.put({ key, scope, slot, text: key, provider: 'anthropic', model: 'm', createdAt: 1 })
    const dt = toTarget(reqs.dayun)
    await put('natal-1', 'natal')
    await put(dt.key, reqs.dayun.slot!)
    await put('dayun-older', reqs.dayun.slot!)
    await put('dayun2', reqs.dayun2.slot!)
    await put('ln', reqs.liunian.slot!)
    await cache.put({ key: 'other-scope', scope: 'single:other', slot: reqs.dayun.slot, text: 'x', provider: 'anthropic', model: 'm', createdAt: 1 })
    const v = view()
    v.setTarget(dt)
    await flush()
    expect(await v.clearSlot()).toBe(2)
    expect(v.getState().phase).toBe('idle')
    const left = (await backend.list()).map((e) => e.key).sort()
    expect(left).toEqual(['dayun2', 'ln', 'natal-1', 'other-scope'])
  })
  it('同一篇生成中拒絕清除；別篇生成中不影響', async () => {
    const { cache, view } = setup()
    await cache.put({ key: 'n', scope, slot: 'natal', text: 'n', provider: 'anthropic', model: 'm', createdAt: 1 })
    const running = view()
    running.setTarget(toTarget(reqs.liunian))
    const natal = view()
    natal.setTarget(toTarget(reqs.natal))
    await flush()
    running.generate()
    expect(await running.clearSlot()).toBe(0)
    expect(await natal.clearSlot()).toBe(1)
  })
})

describe('D-9：跨年／立春前後本命快取不失效', () => {
  it('同一張盤、不同 currentYear（含換大運）→ natalFingerprint 相同；本命 Prompt 也相同', () => {
    const y2025 = at('2025-12-31T15:00:00Z')
    const y2026 = at('2026-02-05T00:00:00Z')
    const y2036 = at('2036-06-01')
    expect(y2025.chart.yun.currentYear).not.toBe(y2026.chart.yun.currentYear)
    expect(natalFingerprint(y2025.chart)).toBe(natalFingerprint(y2026.chart))
    expect(natalFingerprint(y2025.chart)).toBe(natalFingerprint(y2036.chart))
    expect(singleScope(y2025.chart)).toBe(singleScope(y2026.chart))
    expect(natalRequest(y2025).user).toBe(natalRequest(y2026).user)
    expect(y2036.chart.yun.current?.index).not.toBe(y2025.chart.yun.current?.index)
    expect(natalRequest(y2036)).toEqual(natalRequest(y2025))
    // 雙人指紋照舊含當年流年
    expect(chartFingerprint([y2025.chart])).not.toBe(chartFingerprint([y2026.chart]))
  })
  it('生辰改了才換指紋', () => {
    expect(natalFingerprint(at('2026-06-01', { time: '10:30' }).chart)).not.toBe(natalFingerprint(p.chart))
  })
})

describe('IA_SPEC 附錄 v1.1 選項 b：本命篇與目前／選中的大運步脫鉤', () => {
  const steps = p.chart.yun.daYun.slice(0, 9)
  /** 模擬 YunPanel：從預設選取逐步切到每一步大運 */
  const selections = () => {
    let sel = defaultSelection(p.chart.yun)
    return steps.map((d) => (sel = reduceYun(p.chart.yun, sel, { type: 'selectDaYun', index: d.index })))
  }
  /** 目前大運落在不同步的同一張盤（排盤當下時間不同） */
  const otherNows = [at('2003-06-01'), at('2016-06-01'), at('2036-06-01'), at('2046-06-01')]

  it('同一命盤切換不同大運步：本命 readingKey 不變；目前大運不同的同盤也相同', () => {
    const key = toTarget(natalRequest(p)).key
    const sels = selections()
    expect(new Set(sels.map((s) => s.daYunIndex)).size).toBe(steps.length)
    for (const _ of sels) expect(toTarget(natalRequest(p)).key).toBe(key)
    expect(new Set(otherNows.map((x) => x.chart.yun.current?.index)).size).toBe(otherNows.length)
    for (const x of otherNows) {
      expect(singleScope(x.chart)).toBe(scope)
      expect(toTarget(natalRequest(x)).key).toBe(key)
    }
  })

  it('本命 Prompt 不含目前大運步的資料', () => {
    const r = natalRequest(p)
    const text = `${r.system}\n${r.user}`
    expect(text).not.toMatch(/currentStep|currentDaYun|currentYear|目前大運/)
    expect(r.system).toContain('不要指出「目前」走到哪一步')
    for (const x of otherNows) expect(natalRequest(x)).toEqual(r)
    // 對照：大運篇確實依選中步變動，屬 B 的主場
    expect(new Set(steps.map((d) => dayunRequest(p, [], d).user)).size).toBe(steps.length)
  })

  it('已有本命快取：切換大運步後本命精確命中、0 次 fetch、不走退回路徑', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    try {
      const cache = createReadingCache(memoryBackend())
      const natal = toTarget(natalRequest(p))
      await cache.put({ key: natal.key, scope, slot: 'natal', text: '本命全文', provider: cfg.provider, model: cfg.model, createdAt: 1 })
      // 同篇另有較新的舊模型結果：精確命中時不得改顯示它
      await cache.put({ key: 'natal-old-model', scope, slot: 'natal', text: '舊模型本命', provider: 'anthropic', model: 'claude-sonnet-5-5', createdAt: 2 })
      const persons = [p, ...otherNows]
      for (const [i, d] of steps.entries()) {
        const dayun = createReadingController({ cache })
        dayun.setTarget(toTarget(dayunRequest(p, [], d)))
        // 換步後重新掛載本命區（最嚴格情境）：用當下的人物重建本命 target
        const v = createReadingController({ cache })
        const t = toTarget(natalRequest(persons[i % persons.length]))
        expect(t.key).toBe(natal.key)
        v.setTarget(t)
        await flush()
        await flush()
        const st = v.getState()
        expect(st).toMatchObject({ phase: 'done', text: '本命全文', meta: { fromCache: true, model: cfg.model } })
        expect(st.meta?.fallback).toBeUndefined()
        expect(dayun.getState().phase).toBe('idle')
        v.dispose()
        dayun.dispose()
      }
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
