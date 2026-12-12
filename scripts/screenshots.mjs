// 用法：node scripts/screenshots.mjs <url> <輸出資料夾>
// 以 headless Chrome 檢查 1/2/3 人模式（桌機 1280x800、手機 390x844），收集 console error 並截圖。
// Phase 2：喜用神卡片、白話解讀展開、流年合盤（含切換年份與自訂年份）。
import puppeteer from 'puppeteer-core'

const url = process.argv[2] ?? 'http://localhost:4173/'
const out = process.argv[3] ?? '/workspace/bazi-synastry-shots'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 找出標題文字以 title 開頭的 Panel（section） */
async function panelByTitle(page, title) {
  const handle = await page.evaluateHandle((t) => {
    const h = [...document.querySelectorAll('section h3')].find((e) => e.textContent?.trim().startsWith(t))
    return h?.closest('section') ?? null
  }, title)
  return handle.asElement()
}

async function clickByText(page, selector, text) {
  return page.evaluate(
    (sel, t) => {
      const el = [...document.querySelectorAll(sel)].find((e) => e.textContent?.includes(t))
      el?.click()
      return !!el
    },
    selector,
    text,
  )
}

async function shotElement(el, path, errors, tag) {
  if (!el) return errors.push(`${tag} 找不到要截圖的區塊：${path}`)
  await el.scrollIntoView()
  await sleep(300)
  await el.screenshot({ path })
}

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})
const errors = []
const viewports = [
  { name: 'desktop', width: 1280, height: 800, isMobile: false, deviceScaleFactor: 1 },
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

    // 清掉「已複製！」toast，並讓 sticky header 改為一般流動，避免長截圖中間出現重複的標頭
    await page.evaluate(() => document.querySelectorAll('[data-sonner-toast]').forEach((t) => t.remove()))
    await page.addStyleTag({ content: 'header.sticky{position:static!important}' })

    if (m.name === '1p') {
      const card = await panelByTitle(page, '喜用神')
      await shotElement(card, `${out}/${vp.name}-1p-strength.png`, errors, tag)
      const txt = await page.evaluate(() => document.body.innerText)
      if (!/用神/.test(txt) || !/判斷依據/.test(txt)) errors.push(`${tag} 喜用神卡片內容不完整`)
    }

    if (m.name === '2p') {
      await page.keyboard.press('Escape')
      // 白話解讀：展開干支互動的第一條與最後一條
      const panel = await panelByTitle(page, '干支互動')
      if (panel) {
        const triggers = await panel.$$('[data-slot="accordion-trigger"]')
        if (!triggers.length) errors.push(`${tag} 干支互動沒有可展開的項目`)
        await triggers[0]?.click()
        await triggers[triggers.length - 1]?.click()
        await sleep(500)
        const opened = await panel.evaluate((e) => e.querySelectorAll('[data-slot="accordion-content"][data-state="open"] dd').length)
        if (opened < 8) errors.push(`${tag} 展開後的白話文案不足（${opened} 段）`)
      }
      await shotElement(panel, `${out}/${vp.name}-2p-explain-open.png`, errors, tag)
      const favor = await panelByTitle(page, '喜用神對照')
      await shotElement(favor, `${out}/${vp.name}-2p-favor.png`, errors, tag)
      await page.screenshot({ path: `${out}/${vp.name}-2p-natal.png`, fullPage: true })

      // 流年合盤分頁（Radix Tabs 以 mousedown 切換，這裡直接用 puppeteer 點擊）
      const tab = await page.evaluateHandle(() => [...document.querySelectorAll('[role="tab"]')].find((e) => e.textContent?.includes('流年合盤')))
      if (tab.asElement()) {
        await tab.asElement().click()
        await sleep(600)
      } else errors.push(`${tag} 找不到流年合盤分頁`)
      let txt = await page.evaluate(() => document.body.innerText)
      if (!txt.includes('丙午') || !txt.includes('庚寅')) errors.push(`${tag} 預設 2026 丙午／寅月 庚寅 未顯示`)
      await page.screenshot({ path: `${out}/${vp.name}-2p-liunian.png`, fullPage: true })
      const top = await page.evaluateHandle(() => document.querySelector('[role="tabpanel"][data-state="active"] section'))
      await shotElement(top.asElement(), `${out}/${vp.name}-2p-liunian-top.png`, errors, tag)
      const months = await panelByTitle(page, '流月')
      await shotElement(months, `${out}/${vp.name}-2p-liuyue.png`, errors, tag)

      await clickByText(page, 'button', '2027 丁未')
      await sleep(400)
      txt = await page.evaluate(() => document.body.innerText)
      if (!txt.includes('丁未') || !txt.includes('壬寅')) errors.push(`${tag} 切換 2027 失敗`)

      const input = await page.$('#liunian-year')
      const clear = async () => {
        await input.click()
        await page.keyboard.down('Control')
        await page.keyboard.press('a')
        await page.keyboard.up('Control')
        await page.keyboard.press('Backspace')
      }
      await clear()
      await input.type('1984')
      await page.keyboard.press('Enter')
      await sleep(400)
      txt = await page.evaluate(() => document.body.innerText)
      if (!txt.includes('1984') || !txt.includes('甲子') || !txt.includes('丙寅')) errors.push(`${tag} 輸入 1984 失敗`)
      await clear()
      await input.type('2200')
      await page.keyboard.press('Enter')
      await sleep(300)
      txt = await page.evaluate(() => document.body.innerText)
      if (!txt.includes('請輸入 1901–2099')) errors.push(`${tag} 超出範圍未提示`)
    }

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
