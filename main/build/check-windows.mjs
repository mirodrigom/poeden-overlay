/**
 * Runs the packaged app on Windows over a fake game, with a fake PoEden, and
 * checks what depends on the system: `node build/check-windows.mjs <file.exe>
 * <folder for the pictures>`. With the installer, it also installs and removes
 * it. It presses real keys and changes the resolution, so it is for the CI.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import { uIOhook, UiohookKey } from 'uiohook-napi'
import { DEMO_KEY, UNIQUE_ITEM } from './demo/data.mjs'
import { startDemo } from './demo/server.mjs'

if (process.platform !== 'win32' || !process.env.CI) {
  throw new Error('This check is only for the CI on Windows.')
}

const PORT = 9333
const root = path.resolve(import.meta.dirname, '..')
const [file, picturesDir] = process.argv.slice(2).map((arg) => path.resolve(arg))
const isInstaller = file.endsWith('-setup.exe')
const dir = mkdtempSync(path.join(os.tmpdir(), 'poeden-check-'))
const log = path.join(dir, 'game.log')
mkdirSync(picturesDir, { recursive: true })

async function until(what, check, seconds = 30) {
  let last
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200)) {
    try {
      const value = await check()
      if (value) return value
    } catch (e) {
      last = e
    }
  }
  throw new Error(`Timeout: ${what}`, { cause: last })
}

const passed = (what) => console.log(`ok - ${what}`)
const gameLog = () => (existsSync(log) ? readFileSync(log, 'utf8').replace(/^\uFEFF/, '') : '')

let pictures = 0
function photograph(name) {
  const out = path.join(picturesDir, `${isInstaller ? 'setup' : 'portable'}-${++pictures}-${name}.png`)
  execFileSync('powershell', ['-NoProfile', '-Command', `
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    [System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $i.Size)
    $i.Save('${out}')`], { windowsHide: true })
}

function install() {
  const target = path.join(dir, 'app')
  // `/D` has to be the last one, without quotes.
  execFileSync(file, ['/S', `/D=${target}`], { windowsVerbatimArguments: true })
  const exe = path.join(target, 'PoEden Overlay.exe')
  assert.ok(existsSync(exe), 'the installer did not leave the app')
  passed('installs')
  return { exe, target }
}

function writeTemple() {
  const [width, height] = [2576, 1449]
  const rgb = gunzipSync(readFileSync(path.join(root, 'specs/data/temple-console.rgb.gz')))
  const header = Buffer.alloc(54)
  header.write('BM')
  header.writeUInt32LE(54 + width * height * 4, 2)
  header.writeUInt32LE(54, 10)
  header.writeUInt32LE(40, 14)
  header.writeInt32LE(width, 18)
  header.writeInt32LE(-height, 22)
  header.writeUInt16LE(1, 26)
  header.writeUInt16LE(32, 28)
  const bgra = Buffer.alloc(width * height * 4, 255)
  for (let i = 0; i < width * height; i++) {
    for (let c = 0; c < 3; c++) bgra[i * 4 + 2 - c] = rgb[i * 3 + c]
  }
  const out = path.join(dir, 'temple.bmp')
  writeFileSync(out, Buffer.concat([header, bgra]))
  return out
}

/** The page of the overlay, through the debugging port of Chromium */
async function connect() {
  const target = await until('page of the overlay', async () => {
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()
    return targets.find((t) => t.type === 'page' && t.url.endsWith('/index.html'))
  }, 90)
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = reject
  })
  let lastId = 0
  const pending = new Map()
  socket.onmessage = ({ data }) => {
    const { id, result } = JSON.parse(data)
    pending.get(id)?.(result)
  }
  return async (expression) => {
    const id = ++lastId
    const answer = new Promise((resolve) => pending.set(id, resolve))
    socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    const { result, exceptionDetails } = await Promise.race([
      answer,
      sleep(30_000, null, { ref: false }).then(() => { throw new Error(`No answer to: ${expression}`) })
    ])
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
}

/** Sends an event to the main process, and waits for another one if asked */
const event = (name, payload, answer) => `new Promise((resolve, reject) => {
  const socket = new WebSocket('ws://' + location.host + '/events')
  socket.onerror = reject
  socket.onopen = () => {
    socket.send(JSON.stringify(${JSON.stringify({ name, payload })}))
    if (!${Boolean(answer)}) setTimeout(resolve, 200)
  }
  socket.onmessage = ({ data }) => {
    const e = JSON.parse(data)
    if (e.name === ${JSON.stringify(answer ?? '')}) { socket.close(); resolve(e.payload) }
  }
})`

const shown = (text, selector) =>
  `[...document.querySelectorAll('${selector}')].find((el) => el.checkVisibility() && el.textContent.includes(${JSON.stringify(text)}))`

const running = []
const demo = await startDemo()

async function check() {
  const installed = isInstaller ? install() : null
  const itemFile = path.join(dir, 'item.txt')
  writeFileSync(itemFile, UNIQUE_ITEM)

  const game = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'build/demo/fake-game.ps1'), '-Picture', writeTemple(), '-Item', itemFile, '-Log', log], { stdio: 'inherit' })
  running.push(game)
  await until('fake game', () => gameLog().startsWith('ready'), 60)
  console.log(`# game ${gameLog().trim()}`)

  const app = spawn(installed?.exe ?? file, [
    `--remote-debugging-port=${PORT}`,
    // The check never reaches the trade site.
    '--host-resolver-rules=MAP *.pathofexile.com 127.0.0.1:9'
  ], { stdio: 'inherit', env: { ...process.env, POEDEN_URL: demo.url } })
  running.push(app)
  const page = await connect()
  await until('page drawn', async () => await page('Boolean(document.querySelector("#overlay-window"))'))
  passed('starts')

  await until('overlay on the game', async () => await page('document.visibilityState === "visible" && innerWidth === screen.width && innerHeight === screen.height'))
  passed('finds the game and covers it')

  // The portable one runs after the installed one, and both use the same settings.
  if (isInstaller) {
    const { data } = await page(`fetch('/poeden/key', { method: 'PUT', body: '${DEMO_KEY}' }).then((r) => r.json())`)
    assert.deepEqual(data, { connected: true, saved: true })
    passed('saves the API key encrypted')
    await page('location.reload()')
    await sleep(3000)
  } else {
    const { data } = await page("fetch('/poeden/key').then((r) => r.json())")
    assert.deepEqual(data, { connected: true })
    passed('reads the API key that the installed one saved')
  }

  // As a person does: the modifier stays down for a moment after the key.
  async function press(modifier, key) {
    uIOhook.keyToggle(UiohookKey[modifier], 'down')
    await sleep(50)
    uIOhook.keyTap(UiohookKey[key])
    await sleep(300)
    uIOhook.keyToggle(UiohookKey[modifier], 'up')
  }

  // Attempts: the first keys can arrive before the page asks for its hotkeys.
  await until('price of the item', async () => {
    await press('Ctrl', 'D')
    await sleep(2500)
    return await page(`Boolean(${shown('The Eternal Spark', 'header')})`)
  })
  photograph('price')
  passed('Ctrl + D copies the item and shows its price')

  // While a price is on the screen, the key of the overlay is for that window.
  await press('Shift', 'Space')
  await until('price with the focus', async () => await page('document.hasFocus()'))
  await page(`${shown('The Eternal Spark', 'header')}.querySelector('button').click()`)
  await until('price closed', async () => !(await page(`Boolean(${shown('The Eternal Spark', 'header')})`)))

  const panel = '[aria-label="PoEden"]'
  const isPanelOpen = async () => await page(`Boolean(document.hasFocus() && document.querySelector('${panel}')?.checkVisibility())`)
  await press('Shift', 'Space')
  await until('panel', isPanelOpen)
  await until('services', async () => await page(`Boolean(${shown('The Arbiter of Ash', 'button')})`))
  photograph('panel')
  passed('Shift + Space opens the panel')

  const reading = await page(event('OVERLAY->MAIN::read-temple', undefined, 'MAIN->OVERLAY::temple-reading'))
  assert.equal(reading.status, 'ok')
  assert.equal(Object.keys(reading.temple.tiles).length, 18)
  assert.equal(reading.temple.hand.length, 6)
  await until('panel after the reading', isPanelOpen)
  await sleep(500)
  assert.ok(await page('screenX === 0 && screenY === 0 && innerWidth === screen.width'), 'the overlay did not come back')
  photograph('after-reading')
  passed('reads the Temple Console and comes back')

  await page(`${shown('The Arbiter of Ash', 'button')}.click()`)
  await until('contact button', async () => await page(`Boolean(${shown('Contact', 'button')})`))
  await page(`${shown('Contact', 'button')}.click()`)
  await until('message in the chat', () => gameLog().includes('paste @DemoSeller'))
  await sleep(1000)
  const keys = gameLog().trim().split(/\r?\n/).map((line) => line.split(' ')[0])
  assert.deepEqual(keys.filter((key) => key !== 'ready' && key !== 'copy'), ['enter', 'paste'])
  passed('writes the message in the chat and does not send it')

  const isClosed = new Promise((resolve) => app.once('exit', resolve))
  await page(event('CLIENT->MAIN::user-action', { action: 'quit' })).catch(() => {})
  await Promise.race([isClosed, sleep(15_000).then(() => { throw new Error('It did not close') })])
  passed('closes')

  if (installed) {
    const uninstaller = readdirSync(installed.target).find((name) => name.startsWith('Uninstall'))
    execFileSync(path.join(installed.target, uninstaller), ['/S'])
    await until('uninstalled', () => !existsSync(installed.exe))
    passed('uninstalls')
  }
}

try {
  await check()
} catch (e) {
  console.error(e)
  photograph('failure')
  console.error('game log:', gameLog())
  process.exitCode = 1
} finally {
  demo.close()
  for (const { pid, exitCode } of running) {
    if (exitCode === null) {
      try {
        execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
      } catch {}
    }
  }
}
process.exit()
