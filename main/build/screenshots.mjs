/**
 * Makes the pictures of docs/images with invented services and prices:
 * `npm run screenshots`. It needs the renderer built.
 * The temple planner comes from poeden.com, so it needs internet.
 */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import electron from 'electron'
import { startDemo } from './demo/server.mjs'
import { readTempleConsole } from '../src/temple/recognize.ts'

const main = path.resolve(import.meta.dirname, '..')

function readTemple() {
  const file = path.join(main, 'specs/data/temple-console.rgb.gz')
  return readTempleConsole({ data: gunzipSync(readFileSync(file)), width: 2576, height: 1449, channels: 3, isBgr: false })
}

const demo = await startDemo({
  pagesDir: path.resolve(main, '../renderer/dist'),
  onEvent: ({ name }, send) => {
    if (name === 'OVERLAY->MAIN::read-temple') {
      send('MAIN->OVERLAY::temple-reading', { status: 'ok', ...readTemple() })
    }
  }
})

const browser = spawn(
  String(electron),
  // On Linux it draws without a display.
  [...(process.platform === 'linux' ? ['--ozone-platform=headless'] : []), path.join(main, 'build/demo/capture.cjs'), demo.url, path.resolve(main, '../docs/images')],
  { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }
)
// The capture asks for the events that the main process would send.
browser.on('message', ({ name, payload }) => demo.send(name, payload))
browser.on('exit', (code) => {
  demo.close()
  process.exitCode = code ?? 1
})
