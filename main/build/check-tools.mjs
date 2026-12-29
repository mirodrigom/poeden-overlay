/** What the checks of the packaged app on Windows share. */
import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

export async function until(what, check, seconds = 30) {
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

/** The whole screen, as a PNG */
export function takePicture(out) {
  execFileSync('powershell', ['-NoProfile', '-Command', `
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    [System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $i.Size)
    $i.Save('${out}')`], { windowsHide: true })
}

/** The page of the overlay, through the debugging port of Chromium */
export async function connect(port) {
  const target = await until('page of the overlay', async () => {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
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
