import { createServer } from 'node:net'
import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { afterEach, describe, expect, it } from 'vitest'

function closeServer(server: { close(cb?: () => void): unknown; closeAllConnections?: () => void }): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (): void => { if (!settled) { settled = true; resolve() } }
    try { server.close(finish) } catch { finish() }
    server.closeAllConnections?.()
    setTimeout(finish, 600).unref?.()
  })
}
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  apply, INFO_PATH, PROXY_START_PATH, PROXY_STOP_PATH, PROXY_LOCK_PATH, DEFAULT_FIXED_PORT,
  parseEntry, probeProxy,
} from '../src/index.ts'
import type { InfoResponse, ProxyActionResponse } from '../src/shared.ts'

interface FakeResponse {
  status: number | undefined
  headers: Record<string, string | number>
  body: string
  ended: boolean
  writeHead(status: number, headers?: Record<string, string | number>): void
  end(chunk?: string): void
}

interface RegisteredRoute {
  kind: string
  path: string
  auth?: string
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
}

function createResponse(): FakeResponse {
  const res: FakeResponse = {
    status: undefined,
    headers: {},
    body: '',
    ended: false,
    writeHead(status, headers) {
      res.status = status
      res.headers = headers ?? {}
    },
    end(chunk) {
      res.ended = true
      if (chunk !== undefined) res.body += chunk
    },
  }
  return res
}

function makeRequest(method: string, body?: string): IncomingMessage {
  const stream = new Readable({ read() { /* driven by push */ } })
  if (body !== undefined && body !== '') stream.push(body)
  stream.push(null)
  return Object.assign(stream, { method, url: INFO_PATH, headers: {} }) as unknown as IncomingMessage
}

const harnesses: Array<{ dispose(): void; stateDir: string }> = []

function cleanupStateDir(stateDir: string): void {
  try {
    const raw = JSON.parse(readFileSync(join(stateDir, 'proxy.json'), 'utf8')) as { pid?: unknown }
    if (typeof raw.pid === 'number') process.kill(raw.pid)
  } catch { /* no daemon */ }
  try { rmSync(stateDir, { recursive: true, force: true }) } catch { /* ignore */ }
}

afterEach(() => {
  for (const h of harnesses.splice(0)) {
    h.dispose()
    cleanupStateDir(h.stateDir)
  }
})

function createHarness(options: { getOrigin?: () => string; lanAddresses?: string[]; daemonScript?: string } = {}) {
  const getOrigin = options.getOrigin ?? (() => 'http://127.0.0.1:3650')
  const lanAddresses = options.lanAddresses ?? ['192.168.1.50']
  const stateDir = mkdtempSync(join(tmpdir(), 'dsh-lan-entry-host-'))
  let listener: ((baseUrl: string, entries: unknown[]) => void) | undefined
  let listenerOptions: { global?: boolean } | undefined
  const routes = new Map<string, RegisteredRoute>()
  const disposedPaths = new Set<string>()
  const cleanups: Array<() => void> = []

  const ctx = {
    on(event: string, fn: (baseUrl: string, entries: unknown[]) => void, opts?: { global?: boolean }) {
      if (event !== 'webserver/entry-url') throw new Error('unexpected event: ' + event)
      listener = fn
      listenerOptions = opts
      return () => {
        listener = undefined
      }
    },
    webServer: {
      register(candidate: RegisteredRoute) {
        routes.set(candidate.path, candidate)
        return () => {
          disposedPaths.add(candidate.path)
        }
      },
      getOrigin,
    },
    effect(setup: () => (() => void) | void) {
      const cleanup = setup()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    },
  }

  apply(ctx as unknown as Parameters<typeof apply>[0], {
    lanAddresses: () => lanAddresses,
    stateDir,
    execPath: process.execPath,
    daemonScript: options.daemonScript ?? join(process.cwd(), 'lib', 'lan-proxy.js'),
  })

  const h = {
    stateDir,
    route(path: string = INFO_PATH): RegisteredRoute {
      const route = routes.get(path)
      if (route === undefined) throw new Error('route was not registered: ' + path)
      return route
    },
    routes,
    listenerOptions: () => listenerOptions,
    emit(entries: unknown[]) {
      listener?.('http://127.0.0.1:3650/', entries)
    },
    async request(method = 'GET', path: string = INFO_PATH, body?: string): Promise<FakeResponse> {
      const res = createResponse()
      await h.route(path).handler(makeRequest(method, body), res as unknown as ServerResponse)
      return res
    },
    async info(): Promise<InfoResponse> {
      const res = await h.request('GET')
      expect(res.status).toBe(200)
      return JSON.parse(res.body) as InfoResponse
    },
    dispose() {
      for (const cleanup of cleanups) cleanup()
    },
    disposedPaths: () => disposedPaths,
  }
  harnesses.push(h)
  return h
}

async function waitFor(cond: () => boolean | Promise<boolean>, ms = 12000): Promise<void> {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    if (await cond()) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('condition was not met within ' + String(ms) + 'ms')
}

async function freePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address !== null ? address.port : 0
      server.close(() => resolve(port))
    })
  })
}

const GOOD_URL = 'http://127.0.0.1:4567/?token=abc'

describe('dsh-lan-entry host', () => {
  it('registers three authenticated exact routes and a global entry-url listener inside one effect', () => {
    const h = createHarness()
    expect([...h.routes.keys()].sort()).toEqual([INFO_PATH, PROXY_START_PATH, PROXY_STOP_PATH, PROXY_LOCK_PATH].sort())
    for (const route of h.routes.values()) {
      expect(route.kind).toBe('exact')
      expect(route.auth).toBe('required')
    }
    expect(h.route().path).toBe('/api/dsh-lan-entry/info')
    expect(h.route(PROXY_START_PATH).path).toBe('/api/dsh-lan-entry/proxy/start')
    expect(h.route(PROXY_STOP_PATH).path).toBe('/api/dsh-lan-entry/proxy/stop')
    expect(h.route(PROXY_LOCK_PATH).path).toBe('/api/dsh-lan-entry/proxy/lock')
    expect(h.listenerOptions()).toEqual({ global: true })
  })

  it('answers available:false with null facts and a stopped proxy before any entry event', async () => {
    const h = createHarness()
    const res = await h.request()
    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(String(res.headers['content-type'])).toContain('application/json')
    expect(JSON.parse(res.body)).toEqual({
      available: false,
      port: null,
      token: null,
      url: null,
      origin: 'http://127.0.0.1:3650',
      proxy: { running: false, port: null, host: null, error: null },
      lanAddresses: ['192.168.1.50'],
      defaultFixedPort: DEFAULT_FIXED_PORT,
      lock: { locked: false, port: DEFAULT_FIXED_PORT },
    })
  })

  it('parses the dsh web entry into port, token, url and origin', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    const res = await h.request()
    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(JSON.parse(res.body)).toEqual({
      available: true,
      port: 4567,
      token: 'abc',
      url: GOOD_URL,
      origin: 'http://127.0.0.1:4567',
      proxy: { running: false, port: null, host: null, error: null },
      lanAddresses: ['192.168.1.50'],
      defaultFixedPort: DEFAULT_FIXED_PORT,
      lock: { locked: false, port: DEFAULT_FIXED_PORT },
    } satisfies InfoResponse)
  })

  it('writes only the upstream port to upstream.json and never the token', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    const raw = readFileSync(join(h.stateDir, 'upstream.json'), 'utf8')
    expect(JSON.parse(raw)).toMatchObject({ port: 4567 })
    expect(raw).not.toContain('abc')
    expect(raw).not.toContain('token')
  })

  it('ignores entries without a token and keeps the previously captured entry', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    h.emit([{ label: 'dsh web', url: 'http://127.0.0.1:9999/' }])
    const payload = await h.info()
    expect(payload.available).toBe(true)
    expect(payload.port).toBe(4567)
    expect(payload.token).toBe('abc')
  })

  it('stays unavailable when all entries lack a token', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: 'http://127.0.0.1:4567/' }, { label: 'other' }])
    expect((await h.info()).available).toBe(false)
    expect(existsSync(join(h.stateDir, 'upstream.json'))).toBe(false)
  })

  it('reads entries appended by later listeners after the synchronous emit', async () => {
    const h = createHarness()
    const entries: unknown[] = []
    // Our listener runs first: the shared array is still empty here. The
    // queued microtask re-reads it after the synchronous emit, so an entry a
    // later listener appends before the task ends is still picked up.
    h.emit(entries)
    entries.push({ label: 'dsh web', url: GOOD_URL })
    await Promise.resolve()
    const payload = await h.info()
    expect(payload.available).toBe(true)
    expect(payload.port).toBe(4567)
    expect(payload.token).toBe('abc')
    expect(payload.origin).toBe('http://127.0.0.1:4567')
  })

  it('ignores empty tokens, malformed URLs and non-object entries', async () => {
    const h = createHarness()
    h.emit([
      null,
      { label: 'dsh web', url: 'http://127.0.0.1:4567/?token=' },
      { label: 'dsh web', url: 'not a url token=x' },
      { label: 'dsh web', url: 'http://127.0.0.1:4567/?token=abc' },
      { label: 'dsh web' },
    ])
    expect((await h.info()).token).toBe('abc')
  })

  it('replaces the cached facts and the upstream port when a newer valid entry arrives', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    h.emit([{ label: 'dsh web', url: 'http://127.0.0.1:5678/?token=xyz' }])
    const payload = await h.info()
    expect(payload.port).toBe(5678)
    expect(payload.token).toBe('xyz')
    expect(payload.origin).toBe('http://127.0.0.1:5678')
    expect(JSON.parse(readFileSync(join(h.stateDir, 'upstream.json'), 'utf8'))).toMatchObject({ port: 5678 })
  })

  it('rejects non-GET methods and answers HEAD without a body', async () => {
    const h = createHarness()
    const post = await h.request('POST')
    expect(post.status).toBe(405)
    expect(post.headers.allow).toBe('GET, HEAD')
    const head = await h.request('HEAD')
    expect(head.status).toBe(200)
    expect(head.body).toBe('')
  })

  it('disposes the listener and all routes through the effect cleanup', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    expect((await h.info()).available).toBe(true)
    h.dispose()
    expect(h.disposedPaths().has(INFO_PATH)).toBe(true)
    expect(h.disposedPaths().has(PROXY_START_PATH)).toBe(true)
    expect(h.disposedPaths().has(PROXY_STOP_PATH)).toBe(true)
    // The effect cleanup also removed the entry-url listener: a later emit
    // can no longer change the cached facts.
    h.emit([{ label: 'dsh web', url: 'http://127.0.0.1:9999/?token=later' }])
    expect((await h.info()).port).toBe(4567)
  })

  it('falls back to origin null when getOrigin throws', async () => {
    const h = createHarness({ getOrigin: () => { throw new Error('not bound') } })
    const payload = await h.info()
    expect(payload.origin).toBeNull()
    expect(payload.available).toBe(false)
  })

  it('parseEntry picks the first token-bearing entry and ignores the rest', () => {
    const parsed = parseEntry([
      { label: 'no token', url: 'http://127.0.0.1:4000/' },
      { label: 'dsh web', url: 'https://localhost:8443/path/?token=t0k&x=1' },
      { label: 'later', url: 'http://127.0.0.1:9000/?token=later' },
    ])
    expect(parsed).toEqual({
      port: 8443,
      token: 't0k',
      url: 'https://localhost:8443/path/?token=t0k&x=1',
      origin: 'https://localhost:8443',
    })
    expect(parseEntry(undefined)).toBeUndefined()
  })
})

describe('dsh-lan-entry proxy routes', () => {
  it('reject non-POST methods on the control routes', async () => {
    const h = createHarness()
    for (const path of [PROXY_START_PATH, PROXY_STOP_PATH, PROXY_LOCK_PATH]) {
      const res = await h.request('GET', path)
      expect(res.status).toBe(405)
      expect(res.headers.allow).toBe('POST')
    }
  })

  it('refuses to start before an entry was captured', async () => {
    const h = createHarness()
    const res = await h.request('POST', PROXY_START_PATH, JSON.stringify({ port: 34568 }))
    expect(res.status).toBe(409)
    const payload = JSON.parse(res.body) as ProxyActionResponse
    expect(payload.ok).toBe(false)
    expect(payload.error?.code).toBe('ENTRY_UNAVAILABLE')
  })

  it('rejects invalid fixed ports and invalid JSON', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    for (const port of [0, 70000, 1.5, 'abc', -1]) {
      const res = await h.request('POST', PROXY_START_PATH, JSON.stringify({ port }))
      expect(res.status).toBe(400)
      const payload = JSON.parse(res.body) as ProxyActionResponse
      expect(payload.error?.code).toBe('INVALID_PORT')
    }
    const bad = await h.request('POST', PROXY_START_PATH, '{not json')
    expect(bad.status).toBe(400)
    expect((JSON.parse(bad.body) as ProxyActionResponse).error?.code).toBe('BAD_JSON')
  })

  it('starts a detached daemon, reports it in info, and stops it again', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    const port = await freePort()
    const started = await h.request('POST', PROXY_START_PATH, JSON.stringify({ port }))
    expect(started.status).toBe(200)
    const startPayload = JSON.parse(started.body) as ProxyActionResponse
    expect(startPayload.ok).toBe(true)
    expect(startPayload.proxy).toMatchObject({ running: true, port, host: '0.0.0.0', error: null })
    expect(startPayload.lanAddresses).toEqual(['192.168.1.50'])
    expect(await probeProxy(port)).toBe(true)
    expect(existsSync(join(h.stateDir, 'proxy.json'))).toBe(true)

    const info = await h.info()
    expect(info.proxy).toMatchObject({ running: true, port, host: '0.0.0.0' })

    const stopped = await h.request('POST', PROXY_STOP_PATH, '{}')
    expect(stopped.status).toBe(200)
    const stopPayload = JSON.parse(stopped.body) as ProxyActionResponse
    expect(stopPayload.ok).toBe(true)
    expect(stopPayload.proxy).toMatchObject({ running: false, port: null, host: null })
    expect(await probeProxy(port)).toBe(false)
    expect((await h.info()).proxy.running).toBe(false)
  }, 15000)

  it('reports a port conflict as PORT_IN_USE without marking the proxy running', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    const blocker = createServer()
    const port = await new Promise<number>((resolve, reject) => {
      blocker.once('error', reject)
      blocker.listen(0, '0.0.0.0', () => {
        const address = blocker.address()
        resolve(typeof address === 'object' && address !== null ? address.port : 0)
      })
    })
    try {
      const res = await h.request('POST', PROXY_START_PATH, JSON.stringify({ port }))
      expect(res.status).toBe(409)
      const payload = JSON.parse(res.body) as ProxyActionResponse
      expect(payload.ok).toBe(false)
      expect(payload.error?.code).toBe('PORT_IN_USE')
      expect((await h.info()).proxy.running).toBe(false)
    } finally {
      await closeServer(blocker)
    }
  }, 15000)
})
describe('dsh-lan-entry proxy lock (auto-start with the desktop app)', () => {
  it('auto-starts a persisted lock when the entry event arrives, with no manual start', async () => {
    const h = createHarness()
    const port = await freePort()
    // What survives from the previous run: only the lock file (the daemon may
    // be gone after a reboot). The plugin must bring the proxy up by itself.
    writeFileSync(join(h.stateDir, 'lock.json'), JSON.stringify({ locked: true, port }))
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    await waitFor(() => probeProxy(port))
    const info = await h.info()
    expect(info.lock).toEqual({ locked: true, port })
    expect(info.proxy).toMatchObject({ running: true, port, host: '0.0.0.0' })
    expect(JSON.parse(readFileSync(join(h.stateDir, 'upstream.json'), 'utf8'))).toMatchObject({ port: 4567 })
    expect(readFileSync(join(h.stateDir, 'upstream.json'), 'utf8')).not.toContain('abc')
  }, 20000)

  it('locks on demand, refuses stop and port changes while locked, and unlocks back to manual control', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    const port = await freePort()
    const locked = await h.request('POST', PROXY_LOCK_PATH, JSON.stringify({ locked: true, port }))
    expect(locked.status).toBe(200)
    const lockPayload = JSON.parse(locked.body) as ProxyActionResponse
    expect(lockPayload.ok).toBe(true)
    expect(lockPayload.lock).toEqual({ locked: true, port })
    expect(lockPayload.proxy).toMatchObject({ running: true, port })
    expect(JSON.parse(readFileSync(join(h.stateDir, 'lock.json'), 'utf8'))).toEqual({ locked: true, port })
    expect(JSON.parse(readFileSync(join(h.stateDir, 'lock.json'), 'utf8'))).not.toHaveProperty('token')

    const info = await h.info()
    expect(info.lock).toEqual({ locked: true, port })
    expect(info.proxy).toMatchObject({ running: true, port })

    // Stop is refused while locked and the daemon keeps running.
    const refused = await h.request('POST', PROXY_STOP_PATH, '{}')
    expect(refused.status).toBe(409)
    expect((JSON.parse(refused.body) as ProxyActionResponse).error?.code).toBe('LOCKED')
    expect(await probeProxy(port)).toBe(true)

    // A start request cannot move the locked port.
    const other = await freePort()
    const retarget = await h.request('POST', PROXY_START_PATH, JSON.stringify({ port: other }))
    expect(retarget.status).toBe(200)
    const retargetPayload = JSON.parse(retarget.body) as ProxyActionResponse
    expect(retargetPayload.proxy).toMatchObject({ running: true, port, host: '0.0.0.0' })
    expect(await probeProxy(port)).toBe(true)
    expect(await probeProxy(other)).toBe(false)

    // Unlocking keeps the daemon alive but re-enables the manual stop.
    const unlocked = await h.request('POST', PROXY_LOCK_PATH, JSON.stringify({ locked: false }))
    expect(unlocked.status).toBe(200)
    const unlockedPayload = JSON.parse(unlocked.body) as ProxyActionResponse
    expect(unlockedPayload.ok).toBe(true)
    expect(unlockedPayload.lock).toEqual({ locked: false, port })
    expect(unlockedPayload.proxy).toMatchObject({ running: true, port })
    const stopped = await h.request('POST', PROXY_STOP_PATH, '{}')
    expect(stopped.status).toBe(200)
    expect(await probeProxy(port)).toBe(false)
    const after = await h.info()
    expect(after.proxy.running).toBe(false)
    expect(after.lock).toEqual({ locked: false, port })
  }, 30000)

  it('rejects malformed lock requests without touching the persisted lock', async () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    const notBoolean = await h.request('POST', PROXY_LOCK_PATH, JSON.stringify({ locked: 'yes' }))
    expect(notBoolean.status).toBe(400)
    expect((JSON.parse(notBoolean.body) as ProxyActionResponse).error?.code).toBe('INVALID_LOCK')
    const badPort = await h.request('POST', PROXY_LOCK_PATH, JSON.stringify({ locked: true, port: 0 }))
    expect(badPort.status).toBe(400)
    expect((JSON.parse(badPort.body) as ProxyActionResponse).error?.code).toBe('INVALID_PORT')
    const badJson = await h.request('POST', PROXY_LOCK_PATH, '{not json')
    expect(badJson.status).toBe(400)
    expect((await h.info()).lock).toEqual({ locked: false, port: DEFAULT_FIXED_PORT })
    expect(existsSync(join(h.stateDir, 'lock.json'))).toBe(false)
  })

  it('arms a lock without an entry and auto-starts once the entry is captured', async () => {
    const h = createHarness()
    const port = await freePort()
    const early = await h.request('POST', PROXY_LOCK_PATH, JSON.stringify({ locked: true, port }))
    expect(early.status).toBe(200)
    expect((JSON.parse(early.body) as ProxyActionResponse).lock).toEqual({ locked: true, port })
    expect((await h.info()).proxy.running).toBe(false)
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    await waitFor(() => probeProxy(port))
    expect((await h.info()).proxy).toMatchObject({ running: true, port })
  }, 20000)
})
