// 用法：node scripts/screenshots.mjs <url> <輸出資料夾>
// 以 headless Chrome 檢查 1/2/3 人模式（桌機 1440x900、手機 390x844），收集 console error 並截圖。
import puppeteer from 'puppeteer-core'

const url = process.argv[2] ?? 'http://localhost:4173/'
const out = process.argv[3] ?? '/workspace/bazi-synastry-shots'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})
const errors = []
const viewports = [
  { name: 'desktop', width: 1440, height: 900, isMobile: false, deviceScaleFactor: 1 },
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
]
const modes = [
  { name: '1p', ids: ['sample-1'] },
  { name: '2p', ids: ['sample-1', 'sample-2'] },
  { name: '3p', ids: ['sample-1', 'sample-2', 'sample-3'] },
]

for (const vp of viewports) {
  for (const m of modes) {
    const ctx = await browser.createBrowserContext()
    const page = await ctx.newPage()
    const tag = `[${vp.name}/${m.name}]`
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`${tag} ${msg.text()}`)
    })
    page.on('pageerror', (e) => errors.push(`${tag} pageerror ${e.message}`))
    page.on('requestfailed', (r) => errors.push(`${tag} requestfailed ${r.url()}`))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(`${tag} HTTP ${r.status()} ${r.url()}`)
    })
    await page.setViewport(vp)
    await page.evaluateOnNewDocument((ids) => {
      localStorage.setItem('bazi-synastry:selected', JSON.stringify(ids))
    }, m.ids)
    await page.goto(url, { waitUntil: 'networkidle0' })
    await page.evaluate(() => document.fonts.ready)
    await sleep(500)
    await page.screenshot({ path: `${out}/${vp.name}-${m.name}.png`, fullPage: true })

    // 複製 Prompt 按鈕與 toast
    const clicked = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((e) => e.textContent?.includes('AI 解盤'))
      b?.click()
      return !!b
    })
    await sleep(600)
    const toastShown = await page.evaluate(() => document.body.innerText.includes('已複製！'))
    if (!clicked || !toastShown) errors.push(`${tag} 複製 Prompt 按鈕或「已複製！」toast 未出現`)
    await sleep(300)

    if (m.name === '3p') {
      const cell = await page.$('td button[aria-label*="參考契合度"]')
      if (cell) {
        await page.keyboard.press('Escape')
        await cell.click()
        await sleep(800)
        await page.screenshot({ path: `${out}/${vp.name}-3p-drawer.png` })
      } else errors.push(`${tag} 找不到矩陣格子`)
    }
    if (m.name === '1p' && vp.name === 'mobile') {
      await page.click('button[aria-label="人物清單"]')
      await sleep(700)
      await page.screenshot({ path: `${out}/${vp.name}-sheet.png` })
    }
    if (m.name === '1p' && vp.name === 'desktop') {
      await page.click('button[aria-label^="編輯"]')
      await sleep(600)
      await page.screenshot({ path: `${out}/${vp.name}-dialog.png` })
    }
    await ctx.close()
  }
}
await browser.close()
console.log(errors.length ? `錯誤 ${errors.length} 筆：\n${errors.join('\n')}` : '零 console error')
process.exit(errors.length ? 1 : 0)
