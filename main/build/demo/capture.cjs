const { app, BrowserWindow } = require('electron')
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const [url, outDir] = process.argv.slice(-2)
const profile = mkdtempSync(path.join(os.tmpdir(), 'poeden-screenshots-'))
app.setPath('userData', profile)
app.commandLine.appendSwitch('force-device-scale-factor', '1.5')
app.disableHardwareAcceleration()

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const send = (name, payload) => process.send({ name, payload })
const PANEL = '[aria-label="PoEden"]'

async function run() {
  const { UNIQUE_ITEM, RARE_ITEM } = await import('./data.mjs')
  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    frame: false,
    backgroundColor: '#0c0c0e',
    webPreferences: { webviewTag: true, backgroundThrottling: false }
  })
  const js = async (code) => await window.webContents.executeJavaScript(code)

  async function until(code, what, seconds = 10) {
    for (let i = 0; i < seconds * 5; i++) {
      if (await js(`Boolean(${code})`)) return
      await sleep(200)
    }
    const text = await js('document.body.innerText')
    throw new Error(`Timeout: ${what}. The page says: ${text.slice(0, 800)}`)
  }

  const byText = (text, selector = 'button') =>
    `[...document.querySelectorAll('${selector}')].find((el) => el.offsetParent && el.textContent.includes(${JSON.stringify(text)}))`

  async function click(text) {
    await until(byText(text), `button "${text}"`)
    await js(`${byText(text)}.click()`)
  }

  async function shoot(name, element) {
    await sleep(700)
    const rect = await js(`(() => {
      const { x, y, width, height } = ${element}.getBoundingClientRect()
      return { x: Math.floor(x), y: Math.floor(y), width: Math.ceil(width), height: Math.ceil(height) }
    })()`)
    const image = await window.webContents.capturePage(rect)
    if (image.isEmpty()) throw new Error(`${name} is empty`)
    writeFileSync(path.join(outDir, `${name}.png`), image.toPNG())
    console.log(`${name}.png`, image.getSize())
  }

  async function checkItem(clipboard, ready, name, element) {
    send('MAIN->CLIENT::item-text', {
      target: 'price-check',
      clipboard,
      position: { x: 400, y: 400 },
      focusOverlay: true
    })
    await until(ready, name)
    await shoot(name, element)
  }

  window.webContents.on('console-message', ({ level, message }) => {
    if (level === 'error') console.error('page:', message)
  })

  await window.loadURL(`${url}/index.html`)
  const panel = `document.querySelector('${PANEL}')`
  // Until its socket is open, the page does not receive the events.
  for (let i = 0; i < 50 && !(await js(`Boolean(${panel}?.offsetParent ?? ${panel}?.getClientRects().length)`)); i++) {
    send('MAIN->OVERLAY::focus-change', { game: false, overlay: true, usingHotkey: false, isHiddenInGame: false })
    await sleep(200)
  }

  // The tip about Fullscreen, which shows only the first time
  await click('Got it')
  await click('The Arbiter of Ash')
  await click('Contact')
  await until(byText('@DemoSeller', 'p'), 'message for the seller')
  await shoot('services', panel)

  await click('Temple')
  await until(`${byText('Read screen')} && !${byText('Read screen')}.disabled`, 'planner', 40)
  await click('Read screen')
  await until(byText('18', 'p'), 'reading of the temple')
  await until(`!${byText('Read screen')}.disabled`, 'planner with the temple')
  await sleep(4000)
  await shoot('temple', panel)

  await click('Settings')
  await click('Keys')
  await shoot('settings', panel)

  await checkItem(UNIQUE_ITEM, byText('The Eternal Spark', '*'), 'price-unique', `${byText('The Eternal Spark', 'header')}.parentElement`)
  const priceWindow = 'document.querySelector("#price-window")'
  const search = `[...(${priceWindow}?.querySelectorAll('section button.btn') ?? [])].find((el) => el.textContent.trim() === 'Search')`
  send('MAIN->CLIENT::item-text', { target: 'price-check', clipboard: RARE_ITEM, position: { x: 400, y: 400 }, focusOverlay: true })
  await until(search, 'button to search')
  await sleep(1000)
  // Checking an item does not search by itself.
  if (await js(`Boolean(${byText('DemoSeller#0001', 'span')})`)) throw new Error('It searched without asking')
  await js(`${search}.dispatchEvent(new MouseEvent('mouseenter'))`)
  await until(byText('DemoSeller#0001', 'span'), 'price-rare')
  await shoot('price-rare', priceWindow)
}

app.whenReady().then(run).then(
  () => app.exit(0),
  (e) => {
    console.error(e)
    app.exit(1)
  }
)
app.on('quit', () => rmSync(profile, { recursive: true, force: true }))
