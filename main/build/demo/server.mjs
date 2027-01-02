import { createServer } from 'node:http'
import { createReadStream, readFileSync } from 'node:fs'
import path from 'node:path'
import { WebSocketServer } from 'ws'
import * as demo from './data.mjs'
import { addReading } from '../../src/stash-history.ts'

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url)))

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' }

/** Requests that the buyer made: the seller gets the second update and accepts in the next. */
const sent = new Map()
const answers = new Map()
const contacts = structuredClone(demo.contacts)
function requestsNow() {
  const states = ['sent', 'delivered', 'accepted']
  for (const request of sent.values()) request.state = states[Math.min(states.indexOf(request.state) + 1, 2)]
  return {
    received: demo.received.filter(({ id }) => answers.get(id) !== 'mute').map((r) => ({ ...r, answer: answers.get(r.id) ?? null })),
    sent: [...sent.values()],
    services: demo.ownServices,
    muted: [...answers.values()].filter((answer) => answer === 'mute').length,
    region: 'NA',
    pollSeconds: 3
  }
}

/** The routes of PoEden's API that the overlay uses */
function poedenRoute(method, route, query, body) {
  if (route === 'requests/sync') return requestsNow()
  if (route === 'requests') return contacts
  const closed = /^requests\/(.+)\/(confirm|decline|dismiss|report)$/.exec(route)
  if (closed) {
    const [, id, how] = closed
    if (how === 'confirm') contacts.received.find((r) => r.id === id).confirmed = true
    else if (how === 'decline') contacts.received = contacts.received.filter((r) => r.id !== id)
    else if (how === 'dismiss') {
      for (const list of ['sent', 'received']) contacts[list] = contacts[list].filter((r) => r.id !== id)
    }
    return {}
  }
  if (route === 'requests/mutes') return answers.clear() ?? {}
  const answered = /^requests\/(.+)\/answer$/.exec(route)?.[1]
  if (answered) {
    answers.set(answered, JSON.parse(body).answer)
    return {}
  }
  if (route === 'me') return {}
  if (route === 'leagues') return { leagues: demo.leagues }
  if (route === 'prices') return { prices: demo.pricesOf(query.get('realm'), query.get('category')) }
  if (route === 'services') {
    const services = demo.servicesOf(query.get('realm'))
    return { services, total: services.length, totalPages: 1 }
  }
  const service = [...demo.servicesOf('poe2'), ...demo.servicesOf('poe1')].find(({ id }) => route === `services/${id}/contact`)
  if (service && method === 'POST') {
    const { id, title, price, seller } = service
    const message = `@DemoSeller Service: ${title} - ${price.amount} ${price.currency} (PoEden)`
    sent.set(id, { id, serviceId: id, service: title, message, state: 'sent', ageSeconds: 2 })
    return { message, characterKnown: true, whisperId: id, sellerPresence: seller.presence, yourCharacter: 'DemoBuyer' }
  }
}

function tradeRoute(route) {
  if (route.startsWith('search/')) {
    return { id: 'demo', total: demo.listings.length, result: demo.listings.map(({ id }) => id) }
  }
  if (route.startsWith('fetch/')) return { result: demo.listings }
}

/**
 * A PoEden with invented data, for the real app (`POEDEN_URL`). With `pagesDir`
 * it also takes the place of the main process, for the page of the overlay in
 * any browser; `onEvent` receives what the page sends.
 */
export async function startDemo({ pagesDir, onEvent } = {}) {
  let history = demo.stashReadings
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const { pathname } = url
    const json = (body, status = 200) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const api = /^\/(?:api\/v1|poeden\/api)\/(.+)$/.exec(pathname)?.[1]
    if (api) {
      let body = ''
      for await (const chunk of req) body += chunk
      const data = poedenRoute(req.method, api, url.searchParams, body)
      json(data ? { data } : { message: 'Not found' }, data ? 200 : 404)
    } else if (!pagesDir) {
      json({ message: 'Not found' }, 404)
    } else if (pathname === '/config') {
      json({ version, updater: { state: 'initial' }, contents: null })
    } else if (pathname === '/poeden/key') {
      json({ data: { connected: true } })
    } else if (pathname === '/stash-history') {
      if (req.method === 'POST') history = addReading(history, JSON.parse(await new Response(req).text()))
      json(history)
    } else if (pathname.startsWith('/pob/')) {
      json({ status: 'ok', data: demo.pobAnswers[path.basename(pathname)] })
    } else if (pathname.startsWith('/pob-app')) {
      json({ step: 'idle', canInstall: true, isInstalled: true, percent: 0, found: null })
    } else if (pathname === '/poeden/item-details') {
      json({ data: { 'The Eternal Spark': ['Random drop from any enemy'] } })
    } else if (pathname.startsWith('/trade-site/')) {
      json(tradeRoute(pathname.split('/').slice(3).join('/')))
    } else {
      const file = path.join(pagesDir, path.normalize(decodeURIComponent(pathname)))
      const type = TYPES[path.extname(file)]
      if (type) res.setHeader('content-type', type)
      createReadStream(file).on('error', () => res.writeHead(404).end()).pipe(res)
    }
  })

  const sockets = new WebSocketServer({ server, path: '/events' })
  const send = (name, payload) => {
    for (const client of sockets.clients) client.send(JSON.stringify({ name, payload }))
  }
  sockets.on('connection', (socket) => {
    socket.on('message', (bytes) => onEvent?.(JSON.parse(String(bytes)), send))
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    send,
    close: () => {
      server.closeAllConnections()
      server.close()
    }
  }
}
