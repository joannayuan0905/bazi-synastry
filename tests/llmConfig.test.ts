/**
 * LLM_SPEC §2、§6 R-2：BYOK 5 種 Provider 設定、localStorage 獨立 namespace、一鍵清除 Key、
 * Key 不進分享連結／JSON 匯出／已存報告／Prompt。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computeChart } from '../src/lib/bazi'
import { buildHttpRequest } from '../src/lib/llmClient'
import { AI_CACHE_KEY, createReadingCache, localBackend } from '../src/lib/llmCache'
import {
  AI_CONFIG_KEY,
  MAX_TOKENS_MAX,
  MAX_TOKENS_PRESETS,
  PROVIDERS,
  PROVIDER_IDS,
  clearKey,
  configIssue,
  defaultConfig,
  isReady,
  loadConfig,
  maxTokensHint,
  modelShortName,
  normalizeBaseUrl,
  normalizeConfig,
  normalizeMaxTokens,
  normalizeThinkingEffort,
  saveConfig,
  type AiConfig,
} from '../src/lib/llmConfig'
import { SAMPLE_PEOPLE, exportJson, toBirthInput } from '../src/lib/people'
import { pairRequest, promptText, singleRequest } from '../src/lib/prompt'
import { createReport } from '../src/lib/reports'
import { base64UrlDecode, buildBlindUrl, buildShareUrl, encodeShare } from '../src/lib/share'
import { analyzePair } from '../src/lib/synastry'
import { createFakeLocalStorage } from './helpers/fakeStorage'

const SECRET = 'sk-test-secret-999'
const now = new Date('2026-06-01')
const refs = SAMPLE_PEOPLE.map((p) => ({ id: p.id, name: p.name, chart: computeChart(toBirthInput(p), now) }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('5 種 Provider', () => {
  it('Gemini／OpenRouter／OpenAI／Anthropic／自訂 OpenAI-compatible，各有預設模型與說明', () => {
    expect(PROVIDER_IDS).toEqual(['gemini', 'openrouter', 'openai', 'anthropic', 'custom'])
    expect(PROVIDERS.gemini.models).toEqual(['gemini-2.5-flash', 'gemini-2.5-pro'])
    expect(PROVIDERS.openrouter.baseUrl).toBe('https://openrouter.ai/api/v1')
    expect(PROVIDERS.openrouter.models).toContain('anthropic/claude-sonnet-4')
    expect(PROVIDERS.openai.models).toEqual(['gpt-4.1', 'gpt-4.1-mini'])
    expect(PROVIDERS.anthropic.models).toEqual(['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'])
    expect(defaultConfig('anthropic').model).toBe('claude-sonnet-5-5')
    expect(PROVIDERS.custom.models).toEqual([])
  })
  it('Anthropic 與自訂端點都有清楚的 CORS 提示', () => {
    expect(PROVIDERS.anthropic.note).toContain('CORS')
    expect(PROVIDERS.anthropic.note).toContain('OpenRouter')
    expect(PROVIDERS.anthropic.note).toContain('一鍵複製 Prompt')
    expect(PROVIDERS.anthropic.note).toContain('anthropic-dangerous-direct-browser-access')
    expect(PROVIDERS.custom.note).toContain('OLLAMA_ORIGINS=*')
  })
  it('只有自訂端點的 Key 是選填', () => {
    for (const id of PROVIDER_IDS) expect(PROVIDERS[id].keyRequired).toBe(id !== 'custom')
    expect(isReady({ ...defaultConfig('custom'), model: 'llama3.1' })).toBe(true)
    expect(isReady(defaultConfig('gemini'))).toBe(false)
    expect(isReady({ ...defaultConfig('gemini'), apiKey: SECRET })).toBe(true)
  })
  it('設定檢查：缺 Key、缺模型、Base URL 不合法', () => {
    expect(configIssue(defaultConfig('openai'))).toBe('請先貼上 API Key')
    expect(configIssue({ ...defaultConfig('openai'), apiKey: 'k', model: '' })).toBe('請選擇或輸入模型 ID')
    expect(configIssue({ ...defaultConfig('custom'), model: 'm', baseUrl: 'javascript:alert(1)' })).toMatch(/Base URL/)
    expect(configIssue({ ...defaultConfig('custom'), model: 'm', baseUrl: 'ftp://x' })).toMatch(/Base URL/)
  })
  it('Base URL 只接受 http(s)，去掉結尾斜線', () => {
    expect(normalizeBaseUrl('http://localhost:11434/v1/')).toBe('http://localhost:11434/v1')
    expect(normalizeBaseUrl(' https://proxy.example.com/api ')).toBe('https://proxy.example.com/api')
    expect(normalizeBaseUrl('not a url')).toBeNull()
  })
  it('模型短名：去 provider 前綴與日期尾碼', () => {
    expect(modelShortName('anthropic/claude-sonnet-4')).toBe('claude-sonnet-4')
    expect(modelShortName('claude-sonnet-4-20250514')).toBe('claude-sonnet-4')
    expect(modelShortName('gemini-2.5-flash')).toBe('gemini-2.5-flash')
  })
  it('已退役的 Anthropic 4.0 模型不在清單；存檔自動換成 claude-sonnet-5-5', () => {
    for (const old of ['claude-sonnet-4-20250514', 'claude-opus-4-20250514']) {
      expect(PROVIDERS.anthropic.models).not.toContain(old)
      expect(normalizeConfig({ provider: 'anthropic', model: old, apiKey: 'k' })).toMatchObject({ model: 'claude-sonnet-5-5', apiKey: 'k' })
      const storage = createFakeLocalStorage()
      storage.setItem(AI_CONFIG_KEY, JSON.stringify({ provider: 'anthropic', model: old, apiKey: 'k' }))
      expect(loadConfig(storage).model).toBe('claude-sonnet-5-5')
    }
    expect(normalizeConfig({ provider: 'anthropic', model: 'claude-sonnet-4-6', apiKey: 'k' }).model).toBe('claude-sonnet-4-6')
    expect(normalizeConfig({ provider: 'openrouter', model: 'anthropic/claude-sonnet-4', apiKey: 'k' }).model).toBe('anthropic/claude-sonnet-4')
  })
  it('IA_SPEC §4.2：claude-fable-5-2 在 Anthropic 清單末位，預設仍為 claude-sonnet-5-5', () => {
    expect(PROVIDERS.anthropic.models.at(-1)).toBe('claude-fable-5-2')
    expect(PROVIDERS.anthropic.models.indexOf('claude-fable-5-2')).toBe(PROVIDERS.anthropic.models.length - 1)
    expect(defaultConfig('anthropic').model).toBe('claude-sonnet-5-5')
    expect(normalizeConfig({ provider: 'anthropic', apiKey: 'k' }).model).toBe('claude-sonnet-5-5')
    // 既有使用者已存的模型原樣保留，不會被改成 Fable
    for (const m of ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']) expect(normalizeConfig({ provider: 'anthropic', model: m, apiKey: 'k' }).model).toBe(m)
    expect(modelShortName('claude-fable-5-2')).toBe('claude-fable-5-2')
  })
  it('IA_SPEC §4.2：Anthropic 每個模型都有顯示名稱、標籤與說明；說明不含價格數字或未查證比較', () => {
    const info = PROVIDERS.anthropic.modelInfo!
    expect(Object.keys(info)).toEqual(PROVIDERS.anthropic.models)
    expect(info['claude-fable-5-2']).toEqual({ label: 'Claude Fable 5.2', tag: '最高階', hint: '適合流年逐月深解與特殊格局覆核；費用與等待時間較高' })
    for (const m of PROVIDERS.anthropic.models) {
      const { label, tag, hint } = info[m]
      expect(label.length * tag.length * hint.length, m).toBeGreaterThan(0)
      const text = `${label}${tag}${hint}`.replace(/\d+\.\d+/, '') // 去掉版本號（5.5、5.2）
      expect(text, m).not.toMatch(/\d|\$|＄|美元|美金|元|USD|價格|單價|最貴|最便宜/)
    }
  })
  it('自訂模型 ID 原樣保留（新模型不用改程式）', () => {
    expect(normalizeConfig({ provider: 'openrouter', model: 'some/new-model-2027', apiKey: 'k' }).model).toBe('some/new-model-2027')
  })
})

describe('localStorage：獨立 key、驗證、一鍵清除', () => {
  it('只寫入 bazi.ai.config.v1 一個 key', () => {
    const ls = createFakeLocalStorage()
    saveConfig({ ...defaultConfig('openrouter'), apiKey: SECRET }, ls)
    expect(Object.keys(ls.dump())).toEqual([AI_CONFIG_KEY])
    expect(AI_CONFIG_KEY).toBe('bazi.ai.config.v1')
    expect(loadConfig(ls)).toEqual({ provider: 'openrouter', model: 'anthropic/claude-sonnet-4', baseUrl: '', apiKey: SECRET, maxTokens: 16384, thinkingEffort: 'medium' })
  })
  it('壞資料、未知 provider、型別錯誤一律回預設，不拋例外', () => {
    const ls = createFakeLocalStorage()
    ls.setItem(AI_CONFIG_KEY, '{not json')
    expect(loadConfig(ls)).toEqual(defaultConfig())
    ls.setItem(AI_CONFIG_KEY, JSON.stringify({ provider: 'evil', apiKey: 123, model: ['x'] }))
    expect(loadConfig(ls)).toEqual(defaultConfig())
    expect(loadConfig(null)).toEqual(defaultConfig())
  })
  it('非自訂 provider 不保留 Base URL（避免把 Key 送到別處）', () => {
    expect(normalizeConfig({ provider: 'openai', baseUrl: 'https://attacker.example', apiKey: 'k' }).baseUrl).toBe('')
  })
  it('一鍵清除 Key：localStorage 裡不再有 Key，Provider 與模型保留', () => {
    const ls = createFakeLocalStorage()
    const c = saveConfig({ ...defaultConfig('anthropic'), apiKey: SECRET }, ls)
    const after = clearKey(c, ls)
    expect(after.apiKey).toBe('')
    expect(after.provider).toBe('anthropic')
    expect(JSON.stringify(ls.dump())).not.toContain(SECRET)
    expect(loadConfig(ls).apiKey).toBe('')
  })
  it('全站設定狀態：clearKey 同步清 localStorage 與記憶體，並通知訂閱者', async () => {
    const ls = createFakeLocalStorage()
    vi.stubGlobal('localStorage', ls)
    const { aiConfigStore } = await import('../src/lib/llmConfig')
    const seen: AiConfig[] = []
    const off = aiConfigStore.subscribe(() => seen.push(aiConfigStore.get()))
    aiConfigStore.set({ ...defaultConfig('gemini'), apiKey: SECRET })
    expect(aiConfigStore.get().apiKey).toBe(SECRET)
    aiConfigStore.clearKey()
    expect(aiConfigStore.get().apiKey).toBe('')
    expect(JSON.stringify(ls.dump())).not.toContain(SECRET)
    expect(seen.map((c) => c.apiKey)).toEqual([SECRET, ''])
    off()
  })
  it('重整頁面（重新載入模組）後讀回同一份設定；清除後重整欄位全空', async () => {
    const ls = createFakeLocalStorage()
    vi.stubGlobal('localStorage', ls)
    const m1 = await import('../src/lib/llmConfig')
    m1.aiConfigStore.set({ ...defaultConfig('openai'), apiKey: SECRET })
    vi.resetModules()
    const m2 = await import('../src/lib/llmConfig')
    expect(m2.aiConfigStore.get().apiKey).toBe(SECRET)
    m2.aiConfigStore.clearKey()
    vi.resetModules()
    const m3 = await import('../src/lib/llmConfig')
    expect(m3.aiConfigStore.get().apiKey).toBe('')
  })
})

describe('輸出上限 maxTokens', () => {
  it('預設 16384，快速預設 2048／4096／8192／16384／32768／65536，上限 128000', () => {
    for (const id of PROVIDER_IDS) expect(defaultConfig(id).maxTokens).toBe(16384)
    expect(normalizeConfig({ provider: 'anthropic' }).maxTokens).toBe(16384)
    expect(MAX_TOKENS_PRESETS).toEqual([2048, 4096, 8192, 16384, 32768, 65536])
    expect(MAX_TOKENS_MAX).toBe(128000)
  })
  it('6 個快速預設都在範圍內，儲存與讀回原值', () => {
    const ls = createFakeLocalStorage()
    for (const n of MAX_TOKENS_PRESETS) {
      expect(normalizeMaxTokens(n)).toBe(n)
      expect(saveConfig({ ...defaultConfig('anthropic'), maxTokens: n }, ls).maxTokens).toBe(n)
      expect(JSON.parse(ls.getItem(AI_CONFIG_KEY)!).maxTokens).toBe(n)
      expect(loadConfig(ls).maxTokens).toBe(n)
    }
  })
  it('舊存檔沒有 maxTokens 欄位：讀回 16384，其他欄位不變', () => {
    const ls = createFakeLocalStorage()
    ls.setItem(AI_CONFIG_KEY, JSON.stringify({ provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: '', apiKey: SECRET }))
    expect(loadConfig(ls)).toEqual({ provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: '', apiKey: SECRET, maxTokens: 16384, thinkingEffort: 'medium' })
  })
  it('clamp 到 512–128000、非整數取整、非數字回 16384，不拋例外', () => {
    const cases: [unknown, number][] = [
      [100, 512],
      [0, 512],
      [-5, 512],
      [511, 512],
      [512, 512],
      [65536, 65536],
      [100000, 100000],
      [128000, 128000],
      [128001, 128000],
      [999999, 128000],
      [4096.4, 4096],
      [8191.6, 8192],
      ['32768', 32768],
      [' 2000 ', 2000],
      ['abc', 16384],
      ['', 16384],
      [NaN, 16384],
      [Infinity, 16384],
      [null, 16384],
      [undefined, 16384],
      [{}, 16384],
      [[4096], 16384],
    ]
    for (const [v, want] of cases) {
      expect(normalizeMaxTokens(v), String(v)).toBe(want)
      expect(normalizeConfig({ provider: 'gemini', maxTokens: v }).maxTokens, String(v)).toBe(want)
    }
  })
  it('localStorage 儲存與讀回；儲存時夾值', () => {
    const ls = createFakeLocalStorage()
    for (const [v, want] of [[4096, 4096], [32768, 32768], [65536, 65536], [100000, 100000], [200000, 128000], [300, 512], [1234.7, 1235]] as const) {
      expect(saveConfig({ ...defaultConfig('anthropic'), maxTokens: v }, ls).maxTokens).toBe(want)
      expect(JSON.parse(ls.getItem(AI_CONFIG_KEY)!).maxTokens).toBe(want)
      expect(loadConfig(ls).maxTokens).toBe(want)
    }
    ls.setItem(AI_CONFIG_KEY, JSON.stringify({ provider: 'gemini', maxTokens: 'oops' }))
    expect(loadConfig(ls).maxTokens).toBe(16384)
  })
  it('自訂輸入提示：範圍外、非整數、非數字有繁中提示；合法與空白不提示', () => {
    expect(maxTokensHint('')).toBeNull()
    expect(maxTokensHint('4096')).toBeNull()
    expect(maxTokensHint('100000')).toBeNull()
    expect(maxTokensHint('128000')).toBeNull()
    expect(maxTokensHint('100')).toBe('範圍為 512–128000，儲存時會調整為 512')
    expect(maxTokensHint('200000')).toBe('範圍為 512–128000，儲存時會調整為 128000')
    expect(maxTokensHint('5000.5')).toBe('需為整數，儲存時會取整為 5001')
    expect(maxTokensHint('abc')).toBe('請輸入數字；空白會使用預設 16384')
  })
})

describe('思考強度 thinkingEffort', () => {
  it('預設 medium（所有 provider、缺欄位的舊存檔）', () => {
    for (const id of PROVIDER_IDS) expect(defaultConfig(id).thinkingEffort).toBe('medium')
    const ls = createFakeLocalStorage()
    ls.setItem(AI_CONFIG_KEY, JSON.stringify({ provider: 'anthropic', model: 'claude-opus-5-5', apiKey: SECRET, maxTokens: 8192 }))
    expect(loadConfig(ls)).toEqual({ provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: '', apiKey: SECRET, maxTokens: 8192, thinkingEffort: 'medium' })
  })
  it('只接受 low／medium／high，其他值 fallback medium', () => {
    for (const v of ['low', 'medium', 'high'] as const) expect(normalizeThinkingEffort(v)).toBe(v)
    for (const v of [undefined, null, '', 'LOW', 'max', 'xhigh', ' high', 1, {}, ['low']]) {
      expect(normalizeThinkingEffort(v), String(v)).toBe('medium')
      expect(normalizeConfig({ provider: 'anthropic', thinkingEffort: v }).thinkingEffort, String(v)).toBe('medium')
    }
  })
  it('localStorage 儲存與讀回（同一個 bazi.ai.config.v1）；非 Anthropic 也保留欄位', () => {
    const ls = createFakeLocalStorage()
    for (const e of ['low', 'high', 'medium'] as const) {
      saveConfig({ ...defaultConfig('anthropic'), thinkingEffort: e }, ls)
      expect(Object.keys(ls.dump())).toEqual([AI_CONFIG_KEY])
      expect(JSON.parse(ls.getItem(AI_CONFIG_KEY)!).thinkingEffort).toBe(e)
      expect(loadConfig(ls).thinkingEffort).toBe(e)
    }
    saveConfig({ ...defaultConfig('gemini'), thinkingEffort: 'high' }, ls)
    expect(loadConfig(ls).thinkingEffort).toBe('high')
    ls.setItem(AI_CONFIG_KEY, JSON.stringify({ provider: 'anthropic', thinkingEffort: 'turbo' }))
    expect(loadConfig(ls).thinkingEffort).toBe('medium')
  })
})

describe('Key 不外洩（R-2 Eva 測項：全文搜尋 0 筆）', () => {
  // 本機已存一組 Key：匯出、分享、報告都不能讀到它
  saveConfig({ ...defaultConfig('openrouter'), apiKey: SECRET, maxTokens: 32768, thinkingEffort: 'high' }, createFakeLocalStorage())
  const people = SAMPLE_PEOPLE
  const pair = analyzePair(refs[0], refs[1])

  it('JSON 匯出／備份只含人物', () => {
    const json = exportJson(people)
    expect(json).not.toContain(SECRET)
    expect(json).not.toContain(AI_CONFIG_KEY)
    expect(json).not.toMatch(/maxTokens|32768|thinkingEffort|apiKey|provider/)
    expect(Object.keys(JSON.parse(json))).toEqual(['app', 'version', 'exportedAt', 'people'])
  })
  it('分享連結、盲測連結、已存報告都不含 Key', () => {
    const share = buildShareUrl({ mode: 'pair', year: 2026, people: people.slice(0, 2) }, 'https://x.test/#old')
    const group = encodeShare({ mode: 'group', year: 2026, people })
    const blind = buildBlindUrl(people[0], 'https://x.test/')
    const outputs = [
      share,
      base64UrlDecode(share.split('#s=')[1]),
      base64UrlDecode(group),
      base64UrlDecode(blind.split('#blind=')[1]),
      JSON.stringify(createReport({ name: 'r', note: '', mode: 'pair', year: 2026, people: people.slice(0, 2), score: 60, summary: [] })),
    ]
    for (const o of outputs) {
      expect(o).not.toContain(SECRET)
      expect(o).not.toMatch(/maxTokens|32768|thinkingEffort|apiKey|provider|bazi\.ai/)
    }
  })
  it('AI 解盤快取 bazi.ai.cache.v1 不進分享連結、盲測連結、JSON 備份、已存報告', async () => {
    const ls = createFakeLocalStorage()
    saveConfig({ ...defaultConfig('openrouter'), apiKey: SECRET }, ls)
    await createReadingCache(localBackend(() => ls)).put({ key: 'k', scope: 's', text: '機密解盤全文', provider: 'openrouter', model: 'm', createdAt: 1 })
    expect(Object.keys(ls.dump()).sort()).toEqual([AI_CACHE_KEY, AI_CONFIG_KEY].sort())
    expect(ls.getItem(AI_CACHE_KEY)).not.toContain(SECRET)
    vi.stubGlobal('localStorage', ls)
    const share = buildShareUrl({ mode: 'pair', year: 2026, people: people.slice(0, 2) }, 'https://x.test/#old')
    const outputs = [
      exportJson(people),
      share,
      base64UrlDecode(share.split('#s=')[1]),
      base64UrlDecode(encodeShare({ mode: 'group', year: 2026, people })),
      base64UrlDecode(buildBlindUrl(people[0], 'https://x.test/').split('#blind=')[1]),
      JSON.stringify(createReport({ name: 'r', note: '', mode: 'pair', year: 2026, people: people.slice(0, 2), score: 60, summary: [] })),
    ]
    for (const o of outputs) {
      expect(o).not.toContain(AI_CACHE_KEY)
      expect(o).not.toContain('機密解盤全文')
    }
  })
  it('Prompt（站內呼叫與一鍵複製）永遠不含 Key', () => {
    for (const t of [promptText(singleRequest(refs[0])), promptText(pairRequest(pair, 'business'))]) expect(t).not.toContain(SECRET)
  })
  it('Key 只放 HTTP Header，不進 URL 與 body', () => {
    for (const provider of PROVIDER_IDS) {
      const cfg: AiConfig = { ...defaultConfig(provider), model: 'm', apiKey: SECRET }
      const { url, init } = buildHttpRequest(cfg, singleRequest(refs[0]))
      expect(url).not.toContain(SECRET)
      expect(init.body).not.toContain(SECRET)
      expect(Object.values(init.headers).join('|')).toContain(SECRET)
    }
  })
})

