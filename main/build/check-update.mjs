/**
 * Checks on Windows that an installed older version updates itself to the
 * installer of this build: `node build/check-update.mjs <dist> <folder for the
 * pictures>`. The older one is this same code with another number, and looks
 * for updates in a local server. It installs an app, so it is for the CI.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { connect, takePicture, until } from './check-tools.mjs'

if (process.platform !== 'win32' || !process.env.CI) {
  throw new Error('This check is only for the CI on Windows.')
}

const PORT = 9334
const OLD_VERSION = '0.0.1'
const root = path.resolve(import.meta.dirname, '..')
const [dist, picturesDir] = process.argv.slice(2).map((arg) => path.resolve(arg))
const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const dir = mkdtempSync(path.join(os.tmpdir(), 'poeden-update-'))
mkdirSync(picturesDir, { recursive: true })

const passed = (what) => console.log(`ok - ${what}`)
const photograph = (name) => takePicture(path.join(picturesDir, `update-${name}.png`))
const powershell = (command) => execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim()

const requests = []
const server = http.createServer((req, res) => {
  const name = path.basename(new URL(req.url, 'http://localhost').pathname)
  requests.push(name)
  const file = path.join(dist, name)
  if (!existsSync(file)) return res.writeHead(404).end()
  // Without ranges: the app then downloads the whole file.
  res.writeHead(200, { 'content-length': statSync(file).size })
  createReadStream(file).pipe(res)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

function buildOld() {
  const config = readFileSync(path.join(root, 'electron-builder.yml'), 'utf8').replaceAll('\r\n', '\n')
  const local = config.replace(/^publish:\n(?: .*\n)+/m, `publish:\n  provider: generic\n  url: http://127.0.0.1:${server.address().port}\n`)
  assert.notEqual(local, config, 'electron-builder.yml has no "publish"')
  const file = path.join(dir, 'electron-builder.yml')
  writeFileSync(file, local)
  const output = path.join(dir, 'old')
  execFileSync(process.execPath, [
    path.join(root, 'node_modules/electron-builder/cli.js'),
    'build', '--win', 'nsis', '--publish', 'never', '--config', file,
    `-c.extraMetadata.version=${OLD_VERSION}`, `-c.directories.output=${output}`
  ], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] })
  return path.join(output, 'PoEden-Overlay-windows-setup.exe')
}

const target = path.join(dir, 'app')
const exe = path.join(target, 'PoEden Overlay.exe')
const isRunning = () => powershell("@(Get-Process 'PoEden Overlay' -ErrorAction SilentlyContinue).Count") !== '0'

/** The version that the running app says, whoever started it */
async function runningVersion() {
  const ports = powershell("$ids = (Get-Process 'PoEden Overlay').Id; Get-NetTCPConnection -State Listen | Where-Object { $ids -contains $_.OwningProcess } | ForEach-Object { $_.LocalPort }").split(/\s+/)
  for (const port of ports.filter((port) => port && Number(port) !== PORT)) {
    const res = await fetch(`http://127.0.0.1:${port}/config`, { signal: AbortSignal.timeout(2000) })
    return (await res.json()).version
  }
}

async function check() {
  // `/D` has to be the last one, without quotes.
  execFileSync(buildOld(), ['/S', `/D=${target}`], { windowsVerbatimArguments: true })
  passed(`installs ${OLD_VERSION}`)

  const app = spawn(exe, [`--remote-debugging-port=${PORT}`], { stdio: 'inherit' })
  const isClosed = new Promise((resolve) => app.once('exit', resolve))
  const page = await connect(PORT)
  const button = "[...document.querySelectorAll('[role=status] button')].find((el) => el.textContent.includes('Update now'))"
  await until('notice', async () => await page(`Boolean(${button})`))
  assert.equal(await runningVersion(), OLD_VERSION)
  assert.deepEqual(requests, ['latest.yml'])
  photograph('available')
  passed('says that there is a new version, and does not download it')

  await page(`${button}.click()`)
  await until('download', () => requests.includes('PoEden-Overlay-windows-setup.exe'))
  await isClosed
  passed('downloads it and closes')

  await until(`${version} open`, async () => (await runningVersion()) === version, 90)
  photograph('updated')
  passed(`installs ${version} and opens it`)
}

try {
  await check()
} catch (e) {
  console.error(e)
  console.error('requests:', requests)
  photograph('failure')
  process.exitCode = 1
} finally {
  if (isRunning()) execFileSync('taskkill', ['/IM', 'PoEden Overlay.exe', '/T', '/F'], { stdio: 'ignore' })
  const uninstaller = existsSync(target) && readdirSync(target).find((name) => name.startsWith('Uninstall'))
  if (uninstaller) execFileSync(path.join(target, uninstaller), ['/S'])
  server.close()
}
process.exit()
