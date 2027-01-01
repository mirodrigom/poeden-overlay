/**
 * Runs the packaged app on macOS over a fake game, with a fake PoEden:
 * `node build/check-mac.mjs <App.app> <fake-game> <mouse> <folder for the pictures>`.
 * It presses real keys and changes the permissions of the system, so it is for
 * the CI. Each check is reported on its own, and the others go on.
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { uIOhook, UiohookKey } from 'uiohook-napi'
import { DEMO_KEY, UNIQUE_ITEM } from './demo/data.mjs'
import { startDemo } from './demo/server.mjs'
import { connect, until } from './check-tools.mjs'

if (process.platform !== 'darwin' || !process.env.CI) {
  throw new Error('This check is only for the CI on macOS.')
}

const PORT = 9333
const [app, gameFile, mouse, picturesDir] = process.argv.slice(2).map((arg) => path.resolve(arg))
const dir = mkdtempSync(path.join(os.tmpdir(), 'poeden-check-'))
mkdirSync(picturesDir, { recursive: true })
const itemFile = path.join(dir, 'item.txt')
writeFileSync(itemFile, UNIQUE_ITEM)

let failures = 0
let pictures = 0
const photograph = (name) => {
  try {
    execFileSync('screencapture', ['-x', path.join(picturesDir, `${String(++pictures).padStart(2, '0')}-${name}.png`)], { timeout: 15_000 })
  } catch (e) {
    console.log(`# no picture: ${e.message}`)
  }
}
async function check(what, run) {
  try {
    const note = await run()
    console.log(`ok - ${what}${typeof note === 'string' ? ` (${note})` : ''}`)
    return true
  } catch (e) {
    ++failures
    console.log(`NOT OK - ${what}: ${e.message}`)
    photograph(`failed-${what.replace(/\W+/g, '-').slice(0, 40)}`)
    return false
  }
}
const script = (text) => execFileSync('osascript', ['-e', text], { encoding: 'utf8', timeout: 20_000 }).trim()
const shown = (text, selector) =>
  `[...document.querySelectorAll('${selector}')].find((el) => el.checkVisibility() && el.textContent.includes(${JSON.stringify(text)}))`
const PRICE = shown('The Eternal Spark', 'header')
const PANEL = 'document.querySelector(\'[aria-label="PoEden"]\')'

const down = (key) => uIOhook.keyToggle(UiohookKey[key], 'down')
const up = (key) => uIOhook.keyToggle(UiohookKey[key], 'up')
async function press(modifier, key) {
  down(modifier)
  await sleep(80)
  uIOhook.keyTap(UiohookKey[key])
  await sleep(300)
  up(modifier)
}
const moveMouse = (x, y) => execFileSync(mouse, [String(Math.round(x)), String(Math.round(y))])

let log = ''
let game = null
const gameLog = () => (existsSync(log) ? readFileSync(log, 'utf8') : '')
async function startGame(...args) {
  log = path.join(dir, `game-${Date.now()}.log`)
  game = spawn(gameFile, [itemFile, log, ...args], { stdio: 'inherit' })
  await until('fake game', () => gameLog().startsWith('ready'), 30)
  const [, width, height] = /ready (\d+)x(\d+)/.exec(gameLog())
  return { width: Number(width), height: Number(height) }
}
const gameToFront = () => script(`tell application "System Events" to set frontmost of (first process whose unix id is ${game.pid}) to true`)

const demo = await startDemo()
const openApp = () =>
  execFileSync('open', ['-n', '--env', `POEDEN_URL=${demo.url}`, app, '--args', `--remote-debugging-port=${PORT}`, '--host-resolver-rules=MAP *.pathofexile.com 127.0.0.1:9'])

const TCC = '/Library/Application Support/com.apple.TCC/TCC.db'
function givePermission() {
  const sql = `INSERT OR REPLACE INTO access (service, client, client_type, auth_value, auth_reason, auth_version, indirect_object_identifier, flags) VALUES ('kTCCServiceAccessibility', 'com.poeden.overlay', 0, 2, 4, 1, 'UNUSED', 0);`
  execFileSync('sudo', ['sqlite3', TCC, sql])
  // It keeps the answers that it already gave.
  execFileSync('sudo', ['killall', 'tccd'])
  // System Settings tells the apps that wait for it.
  execFileSync('osascript', ['-l', 'JavaScript', '-e', 'ObjC.import("Foundation"); $.NSDistributedNotificationCenter.defaultCenter.postNotificationNameObject("com.apple.accessibility.api", $())'])
}
const isOpen = async () => (await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).catch(() => [])).some((t) => t.url.endsWith('/index.html'))

let page
async function checkPrice(name) {
  await until('price of the item', async () => {
    await press('Ctrl', 'D')
    await sleep(2500)
    return await page(`Boolean(${PRICE})`)
  }, 25)
  photograph(name)
  if (!gameLog().includes('copy')) throw new Error('the game did not copy')
}
async function closePrice() {
  if (!(await page(`Boolean(${PRICE})`))) return
  // While a price is on the screen, the key of the overlay is for that window.
  if (!(await page('document.hasFocus()'))) await press('Shift', 'Space')
  await until('price with the focus', async () => await page('document.hasFocus()'), 8)
  await page(`${PRICE}.querySelector('button').click()`)
  await until('price closed', async () => !(await page(`Boolean(${PRICE})`)), 8)
}

try {
  const size = await startGame()
  console.log(`# game ${size.width}x${size.height}`)
  openApp()
  await sleep(6000)
  photograph('permission')
  if (await isOpen()) {
    console.log('# the system had already given the permission')
  } else {
    await check('asks for the Accessibility permission', () => {
      const windows = script('tell application "System Events" to tell (first process whose bundle identifier is "com.poeden.overlay") to get name of every button of window 1')
      if (!windows.includes('Continue')) throw new Error(`buttons: ${windows}`)
      return windows
    })
    await check('starts by itself when the permission is given', async () => {
      script('tell application "System Events" to tell (first process whose bundle identifier is "com.poeden.overlay") to click button "Continue" of window 1')
      await sleep(3000)
      photograph('system-notice')
      givePermission()
      await until('the overlay', isOpen, 30)
    })
    if (!(await isOpen())) {
      givePermission()
      try { execFileSync('pkill', ['-f', 'PoEden Overlay']) } catch {}
      await sleep(3000)
      openApp()
    }
  }
  page = await connect(PORT)
  await check('draws its page', async () => await until('page', async () => await page('Boolean(document.querySelector("#overlay-window"))')))
  await check('saves the API key', async () => {
    const { data } = await page(`fetch('/poeden/key', { method: 'PUT', body: '${DEMO_KEY}' }).then((r) => r.json())`)
    if (!data?.connected) throw new Error(JSON.stringify(data))
  })
  await page('location.reload()')
  await sleep(3000)
  gameToFront()

  const covers = ({ width, height }) => async () => {
    await until('overlay on the game', async () => await page(`document.visibilityState === "visible" && Math.abs(innerWidth - ${width}) < 3 && Math.abs(innerHeight - ${height}) < 45`), 20)
      .catch(async (e) => { throw new Error(`${e.message}; overlay ${await page('[document.visibilityState, innerWidth, innerHeight, screenX, screenY].join(" ")')}`) })
  }
  await check('finds the game in a window and covers it', covers(size))
  await sleep(2000)
  await check('Ctrl + D copies the item and shows its price', () => checkPrice('price'))
  await check('the price closes', closePrice)

  await check('the price stays while the mouse goes to it with Ctrl held', async () => {
    gameToFront()
    await sleep(1000)
    const [x0, y0, w, h] = await page('[screenX, screenY, innerWidth, innerHeight]')
    moveMouse(x0 + w / 2, y0 + h / 2)
    await sleep(300)
    down('Ctrl')
    try {
      await sleep(80)
      uIOhook.keyTap(UiohookKey.D)
      await until('price', async () => await page(`Boolean(${PRICE})`), 10)
      const [x, y] = await page(`(() => { const b = ${PRICE}.getBoundingClientRect(); return [screenX + b.x + b.width / 2, screenY + b.y + b.height / 2] })()`)
      const [fromX, fromY] = [x0 + w / 2, y0 + h / 2]
      for (let i = 1; i <= 20; ++i) {
        moveMouse(fromX + ((x - fromX) * i) / 20, fromY + ((y - fromY) * i) / 20)
        await sleep(40)
      }
      await sleep(600)
      photograph('mouse-on-price')
      if (!(await page(`Boolean(${PRICE})`))) throw new Error('it closed on the way')
    } finally {
      up('Ctrl')
    }
    await sleep(600)
    if (!(await page(`Boolean(${PRICE})`))) throw new Error('it closed when Ctrl was released over it')
  })
  await closePrice().catch(() => {})

  const isPanelOpen = async () => await page(`Boolean(document.hasFocus() && ${PANEL}?.checkVisibility())`)
  await check('Shift + Space opens the panel', async () => {
    gameToFront()
    await sleep(1500)
    await press('Shift', 'Space')
    await until('panel', isPanelOpen, 10)
    await until('services', async () => await page(`Boolean(${shown('The Arbiter of Ash', 'button')})`), 15)
    photograph('panel')
  })
  await check('writes the message in the chat and does not send it', async () => {
    await page(`${shown('The Arbiter of Ash', 'button')}.click()`)
    await until('contact button', async () => await page(`Boolean(${shown('Contact', 'button')})`), 10)
    await page(`${shown('Contact', 'button')}.click()`)
    await until('message in the chat', () => gameLog().includes('paste @DemoSeller'), 10)
    await sleep(1000)
    const keys = gameLog().trim().split('\n').map((line) => line.split(' ')[0]).filter((key) => key !== 'ready' && key !== 'copy')
    if (keys.join() !== 'enter,paste') throw new Error(`the game got ${keys}`)
  })
  await check('draws again after leaving the game and coming back', async () => {
    script('tell application "Finder" to activate')
    await sleep(2500)
    gameToFront()
    await sleep(2000)
    await press('Shift', 'Space')
    await until('panel', isPanelOpen, 10)
    const frames = await page('new Promise((resolve) => { let n = 0; const next = () => { ++n; requestAnimationFrame(next) }; requestAnimationFrame(next); setTimeout(() => resolve(n), 1000) })')
    photograph('panel-after-coming-back')
    if (frames < 5) throw new Error(`${frames} frames in a second`)
    return `${frames} frames in a second`
  })
  await check('the game gets the keys after closing the panel', async () => {
    await press('Shift', 'Space')
    await sleep(1500)
    const before = gameLog().split('copy').length
    await press('Ctrl', 'C')
    await sleep(700)
    if (gameLog().split('copy').length === before) throw new Error(`in front: ${script('tell application "System Events" to get name of first process whose frontmost is true')}`)
  })

  game.kill()
  await sleep(3000)
  let full
  await check('the game starts in fullscreen', async () => {
    full = await startGame('fullscreen')
    await sleep(3000)
    photograph('fullscreen')
    return `${full.width}x${full.height}`
  })
  if (full) {
    await check('covers the game in fullscreen', covers(full))
    console.log(`# overlay ${await page('[document.visibilityState, innerWidth, innerHeight, screenX, screenY].join(" ")')}`)
    await check('Ctrl + D works in fullscreen', () => checkPrice('fullscreen-price'))
    await closePrice().catch(() => {})
    await check('Shift + Space works in fullscreen', async () => {
      await press('Shift', 'Space')
      await until('panel', isPanelOpen, 10)
      await sleep(700)
      photograph('fullscreen-panel')
      return await page('[innerWidth, innerHeight, screenX, screenY].join(" ")')
    })
  }
  await check('closes', async () => {
    await page(`new Promise((resolve) => { const s = new WebSocket('ws://' + location.host + '/events'); s.onopen = () => { s.send(JSON.stringify({ name: 'CLIENT->MAIN::user-action', payload: { action: 'quit' } })); setTimeout(resolve, 200) } })`).catch(() => {})
    await until('closed', async () => !(await isOpen()), 15)
  })
} catch (e) {
  ++failures
  console.error(e)
  photograph('failure')
} finally {
  console.log('# game log:', JSON.stringify(gameLog().slice(0, 600)))
  demo.close()
  game?.kill()
}
console.log(`# ${failures} failed`)
process.exit(failures ? 1 : 0)
