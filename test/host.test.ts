import { describe, expect, it } from 'vitest'
import { apply, INFO_PATH, parseEntry } from '../src/index.ts'
import type { InfoResponse } from '../src/shared.ts'

interface FakeRequest {
  method?: string
}

interface FakeResponse {
  status: number | undefined
  headers: Record<string, string | number>
  body: string
  writeHead(status: number, headers?: Record<string, string | number>): void
  end(chunk?: string): void
}

interface RegisteredRoute {
  kind: string
  path: string
  auth?: string
  handler: (req: FakeRequest, res: FakeResponse) => void
}

function createResponse(): FakeResponse {
  const res: FakeResponse = {
    status: undefined,
    headers: {},
    body: '',
    writeHead(status, headers) {
      res.status = status
      res.headers = headers ?? {}
    },
    end(chunk) {
      if (chunk !== undefined) res.body += chunk
    },
  }
  return res
}

function request(route: RegisteredRoute, method = 'GET'): FakeResponse {
  const res = createResponse()
  route.handler({ method }, res)
  return res
}

function createHarness(getOrigin: () => string = () => 'http://127.0.0.1:3650') {
  let listener: ((baseUrl: string, entries: unknown[]) => void) | undefined
  let options: { global?: boolean } | undefined
  let route: RegisteredRoute | undefined
  let disposedRoute = false
  const cleanups: Array<() => void> = []

  const ctx = {
    on(event: string, fn: (baseUrl: string, entries: unknown[]) => void, opts?: { global?: boolean }) {
      if (event !== 'webserver/entry-url') throw new Error('unexpected event: ' + event)
      listener = fn
      options = opts
      return () => {
        listener = undefined
      }
    },
    webServer: {
      register(candidate: RegisteredRoute) {
        route = candidate
        return () => {
          disposedRoute = true
        }
      },
      getOrigin,
    },
    effect(setup: () => (() => void) | void) {
      const cleanup = setup()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    },
  }

  apply(ctx as unknown as Parameters<typeof apply>[0])
  if (route === undefined) throw new Error('route was not registered')

  return {
    get route(): RegisteredRoute {
      return route as RegisteredRoute
    },
    listenerOptions: () => options,
    emit(entries: unknown[]) {
      listener?.('http://127.0.0.1:3650/', entries)
    },
    request(method = 'GET'): FakeResponse {
      return request(route as RegisteredRoute, method)
    },
    dispose() {
      for (const cleanup of cleanups) cleanup()
    },
    routeDisposed: () => disposedRoute,
  }
}

const GOOD_URL = 'http://127.0.0.1:4567/?token=abc'

describe('dsh-lan-entry host', () => {
  it('registers an authenticated exact route and a global entry-url listener inside one effect', () => {
    const h = createHarness()
    expect(h.route.kind).toBe('exact')
    expect(h.route.path).toBe(INFO_PATH)
    expect(h.route.path).toBe('/api/dsh-lan-entry/info')
    expect(h.route.auth).toBe('required')
    expect(h.listenerOptions()).toEqual({ global: true })
  })

  it('answers available:false with null facts before any entry event', () => {
    const h = createHarness()
    const res = h.request()
    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(String(res.headers['content-type'])).toContain('application/json')
    expect(JSON.parse(res.body)).toEqual({
      available: false,
      port: null,
      token: null,
      url: null,
      origin: 'http://127.0.0.1:3650',
    })
  })

  it('parses the dsh web entry into port, token, url and origin', () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    const res = h.request()
    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(JSON.parse(res.body)).toEqual({
      available: true,
      port: 4567,
      token: 'abc',
      url: GOOD_URL,
      origin: 'http://127.0.0.1:4567',
    } satisfies InfoResponse)
  })

  it('ignores entries without a token and keeps the previously captured entry', () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    h.emit([{ label: 'dsh web', url: 'http://127.0.0.1:9999/' }])
    const payload = JSON.parse(h.request().body) as InfoResponse
    expect(payload.available).toBe(true)
    expect(payload.port).toBe(4567)
    expect(payload.token).toBe('abc')
  })

  it('stays unavailable when all entries lack a token', () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: 'http://127.0.0.1:4567/' }, { label: 'other' }])
    expect((JSON.parse(h.request().body) as InfoResponse).available).toBe(false)
  })

  it('reads entries appended by later listeners after the synchronous emit', async () => {
    const h = createHarness()
    const entries: unknown[] = []
    // Our listener runs first: the shared array is still empty here.
    h.emit(entries)
    expect((JSON.parse(h.request().body) as InfoResponse).available).toBe(false)
    // A later listener (the token provider) appends during the same emit.
    entries.push({ label: 'dsh web', url: GOOD_URL })
    await Promise.resolve()
    const payload = JSON.parse(h.request().body) as InfoResponse
    expect(payload.available).toBe(true)
    expect(payload.port).toBe(4567)
    expect(payload.token).toBe('abc')
    expect(payload.origin).toBe('http://127.0.0.1:4567')
  })

  it('ignores empty tokens, malformed URLs and non-object entries', () => {
    const h = createHarness()
    h.emit([
      null,
      { label: 'dsh web', url: 'http://127.0.0.1:4567/?token=' },
      { label: 'dsh web', url: 'not a url token=x' },
      { label: 'dsh web', url: 'http://127.0.0.1:4567/?token=abc' },
      { label: 'dsh web' },
    ])
    expect((JSON.parse(h.request().body) as InfoResponse).token).toBe('abc')
  })

  it('replaces the cached facts when a newer valid entry arrives', () => {
    const h = createHarness()
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    h.emit([{ label: 'dsh web', url: 'http://127.0.0.1:5678/?token=xyz' }])
    const payload = JSON.parse(h.request().body) as InfoResponse
    expect(payload.port).toBe(5678)
    expect(payload.token).toBe('xyz')
    expect(payload.origin).toBe('http://127.0.0.1:5678')
  })

  it('rejects non-GET methods and answers HEAD without a body', () => {
    const h = createHarness()
    const post = h.request('POST')
    expect(post.status).toBe(405)
    expect(post.headers.allow).toBe('GET, HEAD')
    const head = h.request('HEAD')
    expect(head.status).toBe(200)
    expect(head.body).toBe('')
  })

  it('disposes both the listener and the route through the effect cleanup', () => {
    const h = createHarness()
    h.dispose()
    expect(h.routeDisposed()).toBe(true)
    h.emit([{ label: 'dsh web', url: GOOD_URL }])
    expect((JSON.parse(h.request().body) as InfoResponse).available).toBe(false)
  })

  it('falls back to origin null when getOrigin throws', () => {
    const h = createHarness(() => {
      throw new Error('not bound')
    })
    const payload = JSON.parse(h.request().body) as InfoResponse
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
