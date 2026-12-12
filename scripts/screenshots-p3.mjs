// 用法：node scripts/screenshots-p3.mjs [url] [輸出資料夾]
// Phase 3：淺色／深色主題、分享連結橫幅、已存報告抽屜、標籤篩選。
// 先 `npm run build && npx vite preview`（base 為 '/'），再執行本腳本。
// 收集 console error / pageerror / 失敗請求，有任何錯誤即以非 0 結束。
import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const url = process.argv[2] ?? 'http://localhost:4173/'
const out = process.argv[3] ?? '/workspace/bazi-synastry-shots-p3'
mkdirSync(out, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const DESKTOP = { width: 1280, height: 800, isMobile: false, deviceScaleFactor: 1 }
const MOBILE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})
const errors = []
const checks = []

async function open(name, { vp = DESKTOP, ids = ['sample-1'], theme = 'light', hash = '' } = {}) {
  const ctx = await browser.createBrowserContext()
  await ctx.overridePermissions(new URL(url).origin, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write'])
  const page = await ctx.newPage()
  const tag = `[${name}]`
  page.on('console', (m) => m.type() === 'error' && errors.push(`${tag} ${m.text()}`))
  page.on('pageerror', (e) => errors.push(`${tag} pageerror ${e.message}`))
  page.on('requestfailed', (r) => errors.push(`${tag} requestfailed ${r.url()}`))
  page.on('response', (r) => r.status() >= 400 && errors.push(`${tag} HTTP ${r.status()} ${r.url()}`))
  await page.setViewport(vp)
  await page.evaluateOnNewDocument(
    (ids, theme) => {
      if (!sessionStorage.getItem('seeded-test')) {
        localStorage.setItem('bazi-synastry:selected', JSON.stringify(ids))
        localStorage.setItem('bazi-theme', theme)
        sessionStorage.setItem('seeded-test', '1')
      }
    },
    ids,
    theme,
  )
  await page.goto(url + hash, { waitUntil: 'networkidle0' })
  await ready(page)
  return { page, ctx }
}

/** 用真實滑鼠點擊（Radix Tabs 以 mousedown 觸發，element.click() 不會切換） */
async function mouseClickText(page, sel, text) {
  const h = await page.evaluateHandle((sel, t) => [...document.querySelectorAll(sel)].find((e) => e.textContent?.trim().includes(t)) ?? null, sel, text)
  const el = h.asElement()
  if (!el) return errors.push(`找不到 ${sel} ${text}`)
  await el.click()
  // 截圖不需要鍵盤焦點框
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
}

async function ready(page) {
  await page.evaluate(() => document.fonts.ready)
  await sleep(450)
}

const clickText = (page, sel, text) =>
  page.evaluate(
    (sel, t) => {
      const el = [...document.querySelectorAll(sel)].find((e) => e.textContent?.trim().includes(t) && !e.closest('[aria-hidden="true"]'))
      el?.click()
      return !!el
    },
    sel,
    text,
  )

async function shot(page, file) {
  await ready(page)
  await page.screenshot({ path: `${out}/${file}` })
  console.log('✓', file)
}

/** 確認四柱字形實際用 Noto Serif TC 600 渲染 */
async function checkGlyphFont(page, tag) {
  const info = await page.evaluate(() => {
    const el = document.querySelector('.glyph')
    if (!el) return null
    const cs = getComputedStyle(el)
    return { family: cs.fontFamily, weight: cs.fontWeight, loaded: document.fonts.check(`600 20px "Noto Serif TC"`, el.textContent ?? '甲') }
  })
  if (!info) errors.push(`${tag} 找不到 .glyph 字形`)
  else if (!info.family.startsWith('"Noto Serif TC"') || info.weight !== '600' || !info.loaded) errors.push(`${tag} 字形字體不正確 ${JSON.stringify(info)}`)
  else checks.push(`${tag} glyph font OK (${info.weight} ${info.family.split(',')[0]})`)
}

async function checkTheme(page, tag, want) {
  const { dark, bg } = await page.evaluate(() => ({ dark: document.documentElement.classList.contains('dark'), bg: getComputedStyle(document.body).backgroundColor }))
  const expectBg = want === 'dark' ? 'rgb(17, 18, 20)' : 'rgb(255, 255, 255)'
  if (dark !== (want === 'dark') || bg !== expectBg) errors.push(`${tag} 主題不正確 dark=${dark} bg=${bg}`)
  else checks.push(`${tag} theme ${want} OK`)
}

/* ───────────── 淺色桌機 ───────────── */
{
  const { page, ctx } = await open('light-single')
  await checkTheme(page, '[light-single]', 'light')
  await checkGlyphFont(page, '[light-single]')
  await shot(page, 'p3-light-single.png')
  // 切換主題按鈕
  await page.click('button[aria-label="切換為深色"]')
  await sleep(200)
  await checkTheme(page, '[toggle]', 'dark')
  const stored = await page.evaluate(() => localStorage.getItem('bazi-theme'))
  if (stored !== 'dark') errors.push(`[toggle] localStorage 未保存主題：${stored}`)
  await page.reload({ waitUntil: 'networkidle0' })
  await checkTheme(page, '[toggle-reload]', 'dark')
  await ctx.close()
}

let shareUrl = ''
{
  const { page, ctx } = await open('light-2p', { ids: ['sample-1', 'sample-2'] })
  await checkGlyphFont(page, '[light-2p]')
  await shot(page, 'p3-light-2p.png')

  await mouseClickText(page, '[role="tab"]', '流年合盤')
  await sleep(300)
  await shot(page, 'p3-light-liunian.png')

  // 複製分享連結（流年分頁）→ 讀回剪貼簿
  await page.click('button[aria-label="複製分享連結"]')
  await sleep(400)
  shareUrl = await page.evaluate(() => navigator.clipboard.readText())
  if (!/#s=[A-Za-z0-9_-]+$/.test(shareUrl)) errors.push(`[share] 剪貼簿內容不是分享連結：${shareUrl}`)
  else checks.push(`[share] copied ${shareUrl.length} chars`)

  // 儲存報告 → 已存報告抽屜
  await clickText(page, 'button', '儲存報告')
  await page.waitForSelector('#rp-name')
  const defName = await page.$eval('#rp-name', (e) => e.value)
  if (!defName.includes('2026 流年合盤')) errors.push(`[report] 預設名稱不符：${defName}`)
  await page.type('#rp-note', '年底前再看一次')
  await clickText(page, '[role="dialog"] button[type="submit"]', '儲存')
  await sleep(600)
  await page.click('button[aria-label="已存報告"]')
  await page.waitForSelector('[data-slot="sheet-content"] li')
  await sleep(400)
  await shot(page, 'p3-saved-drawer.png')

  // 開啟報告 → 應回到流年分頁並顯示報告橫幅
  await clickText(page, '[data-slot="sheet-content"] button', '開啟')
  await sleep(500)
  const restored = await page.evaluate(() => ({
    banner: document.body.textContent?.includes('你正在查看已存報告'),
    tab: document.querySelector('[role="tab"][data-state="active"]')?.textContent,
  }))
  if (!restored.banner || restored.tab !== '流年合盤') errors.push(`[report] 開啟報告未還原畫面 ${JSON.stringify(restored)}`)
  else checks.push('[report] open restores liunian view')
  await ctx.close()
}

{
  const { page, ctx } = await open('light-group', { ids: ['sample-1', 'sample-2', 'sample-3'] })
  await shot(page, 'p3-light-group.png')
  await ctx.close()
}

{
  const { page, ctx } = await open('tags', { ids: ['sample-1', 'sample-2'] })
  await clickText(page, '[aria-label="依標籤篩選"] button', '朋友')
  await clickText(page, '[aria-label="依標籤篩選"] button', '同事')
  await sleep(200)
  const n = await page.$$eval('aside li', (l) => l.length)
  if (n !== 2) errors.push(`[tags] 篩選後應剩 2 人，實際 ${n}`)
  await page.type('aside input[aria-label="搜尋人物"]', '阿')
  await sleep(200)
  const n2 = await page.$$eval('aside li', (l) => l.length)
  if (n2 !== 1) errors.push(`[tags] 搜尋後應剩 1 人，實際 ${n2}`)
  await page.click('aside button[aria-label="清除搜尋"]')
  await shot(page, 'p3-tags-filter.png')
  await ctx.close()
}

/* ───────────── 深色桌機 ───────────── */
{
  const { page, ctx } = await open('dark-single', { theme: 'dark' })
  await checkTheme(page, '[dark-single]', 'dark')
  await checkGlyphFont(page, '[dark-single]')
  await shot(page, 'p3-dark-single.png')
  await ctx.close()
}
{
  const { page, ctx } = await open('dark-2p', { ids: ['sample-1', 'sample-2'], theme: 'dark' })
  await shot(page, 'p3-dark-2p.png')
  await mouseClickText(page, '[role="tab"]', '流年合盤')
  await sleep(300)
  await shot(page, 'p3-dark-liunian.png')
  await ctx.close()
}

{
  // 額外：深色群組矩陣（中性灰階格）＋深色人物對話框（標籤編輯）
  const { page, ctx } = await open('dark-group', { ids: ['sample-1', 'sample-2', 'sample-3'], theme: 'dark' })
  await shot(page, 'p3-dark-group.png')
  await page.click('aside button[aria-label="編輯 範例・阿哲"]')
  await page.waitForSelector('#pd-tag')
  await page.type('#pd-tag', '大學同學')
  await page.keyboard.press('Enter')
  await sleep(300)
  await shot(page, 'p3-dark-person-dialog.png')
  await ctx.close()
}

/* ───────────── 分享連結 ───────────── */
const shareHash = shareUrl ? new URL(shareUrl).hash : ''
{
  // 用空白清單的新瀏覽器開啟，確認分享人物只暫時顯示
  const { page, ctx } = await open('share', { ids: [], hash: shareHash })
  const st = await page.evaluate(() => ({
    banner: document.body.textContent?.includes('你正在查看分享的命盤'),
    tab: document.querySelector('[role="tab"][data-state="active"]')?.textContent,
  }))
  if (!st.banner || st.tab !== '流年合盤') errors.push(`[share] 分享畫面不正確 ${JSON.stringify(st)}`)
  else checks.push('[share] banner + liunian tab restored')
  await shot(page, 'p3-share-banner.png')

  // 壞掉的分享連結：toast 並忽略，不應丟出 pageerror
  await page.evaluate(() => (location.hash = '#s=%%%broken'))
  await sleep(500)
  const toastShown = await page.evaluate(() => document.body.textContent?.includes('無法開啟分享連結'))
  if (!toastShown) errors.push('[share] 壞連結沒有顯示錯誤提示')
  else checks.push('[share] malformed link → toast')
  await ctx.close()
}

/* ───────────── 手機 ───────────── */
{
  const { page, ctx } = await open('m-light-2p', { vp: MOBILE, ids: ['sample-1', 'sample-2'] })
  await shot(page, 'p3-m-light-2p.png')
  await ctx.close()
}
{
  const { page, ctx } = await open('m-dark-single', { vp: MOBILE, theme: 'dark' })
  await shot(page, 'p3-m-dark-single.png')
  await ctx.close()
}
{
  const { page, ctx } = await open('m-share', { vp: MOBILE, ids: [], hash: shareHash })
  await shot(page, 'p3-m-share.png')
  await ctx.close()
}

await browser.close()
for (const c of checks) console.log('  ok', c)
if (errors.length) {
  console.error(`\n✗ ${errors.length} 個錯誤：`)
  for (const e of errors) console.error('  ', e)
  process.exit(1)
}
console.log(`\n全部完成，輸出於 ${out}`)
