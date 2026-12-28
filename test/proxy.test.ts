import { createServer as createHttpServer } from 'node:http'
import type { IncomingHttpHeaders, IncomingMessage, Server } from 'node:http'
import { createServer as createNetServer } from 'node:net'
import { connect as netConnect } from 'node:net'
import { request as httpRequest } from 'node:http'
import { once } from 'node:events'
import { afterEach, describe, expect, it } from 'vitest'
import { FixedPortProxy, ProxyError, validateFixedPort } from '../src/proxy.ts'
import { probeProxy } from '../src/proxy-control.ts'
import { PROXY_STATUS_PATH } from '../src/shared.ts'

const cleanups: Array<() => Promise<unknown> | unknown> = []

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) {
    try { await cleanup() } catch { /* best effort */ }
  }
})

function listen(server: Server, host = '127.0.0.1', port = 0): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      const address = server.address()
      resolve(typeof address === 'object' && address !== null ? address.port : 0)
    })
  })
}

function closeServer(server: { close(cb?: () => void): unknown; closeAllConnections?: () => void }): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (): void => { if (!settled) { settled = true; resolve() } }
    try { server.close(finish) } catch { finish() }
    server.closeAllConnections?.()
    setTimeout(finish, 600).unref?.()
  })
}

async function freePort(): Promise<number> {
  const server = createNetServer()
  const port = await listen(server as unknown as Server)
  await new Promise<void>((resolve) => server.close(() => resolve()))
  return port
}

interface Received {
  method?: string
  url?: string
  headers: IncomingHttpHeaders
  body: string
}

async function startEchoUpstream(tag: string): Promise<{ port: number; server: Server; received: Record<string, Received> }> {
  const received: Record<string, Received> = {}
  let port = 0
  const server = createHttpServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    const body = Buffer.concat(chunks).toString('utf8')
    received[req.url ?? '/'] = { method: req.method, url: req.url, headers: req.headers, body }
    if ((req.url ?? '').startsWith('/absolute-redirect')) {
      res.writeHead(302, { location: `http://127.0.0.1:${port}/dest?x=1` })
      res.end()
      return
    }
    res.writeHead(200, { 'content-type': 'application/json', 'x-upstream': tag })
    res.end(JSON.stringify({ tag, method: req.method, url: req.url, host: req.headers.host, nested: { ok: true } }))
  })
  port = await listen(server)
  cleanups.push(() => closeServer(server))
  return { port, server, received }
}

function send(port: number, options: { method?: string; path?: string; headers?: Record<string, string>; body?: string } = {}): Promise<{ status: number; headers: IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      host: '127.0.0.1',
      port,
      method: options.method ?? 'GET',
      path: options.path ?? '/',
      headers: options.headers ?? {},
      agent: false,
    }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => chunks.push(chunk))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', reject)
    if (options.body !== undefined) req.write(options.body)
    req.end()
  })
}

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('timed out waiting for condition')
}

describe('validateFixedPort', () => {
  it('accepts integers 1..65535 and rejects everything else', () => {
    expect(validateFixedPort(34568)).toEqual({ ok: true, port: 34568 })
    expect(validateFixedPort('8080')).toEqual({ ok: true, port: 8080 })
    for (const bad of [0, -1, 65536, 1.5, NaN, 'abc', '', null, undefined, {}]) {
      const result = validateFixedPort(bad)
      expect(result.ok).toBe(false)
    }
  })
})

describe('FixedPortProxy', () => {
  it('forwards path, query, method, body and cookies; rewrites host/origin/referer to upstream', async () => {
    const upstream = await startEchoUpstream('one')
    const fixedPort = await freePort()
    let current: number | null = upstream.port
    const proxy = new FixedPortProxy({ getUpstreamPort: () => current, identifyPath: PROXY_STATUS_PATH })
    cleanups.push(() => proxy.stop())
    await proxy.start(fixedPort)

    const publicHost = `192.168.1.50:${fixedPort}`
    const res = await send(fixedPort, {
      method: 'POST',
      path: '/api/echo?x=1&y=two',
      headers: {
        host: publicHost,
        origin: `http://${publicHost}`,
        referer: `http://${publicHost}/settings?tab=lan`,
        cookie: 'dsh-auth-xyz=secretvalue',
        'content-type': 'text/plain',
      },
      body: 'hello body',
    })
    expect(res.status).toBe(200)
    expect(res.headers['x-upstream']).toBe('one')
    expect(JSON.parse(res.body)).toMatchObject({ tag: 'one', method: 'POST', url: '/api/echo?x=1&y=two' })
    const seen = upstream.received['/api/echo?x=1&y=two']
    expect(seen).toBeDefined()
    expect(seen.method).toBe('POST')
    expect(seen.body).toBe('hello body')
    expect(seen.headers.host).toBe(`127.0.0.1:${upstream.port}`)
    expect(seen.headers.origin).toBe(`http://127.0.0.1:${upstream.port}`)
    expect(seen.headers.referer).toBe(`http://127.0.0.1:${upstream.port}/settings?tab=lan`)
    expect(seen.headers.cookie).toBe('dsh-auth-xyz=secretvalue')
  })

  it('leaves a foreign Origin untouched so the host can reject it', async () => {
    const upstream = await startEchoUpstream('one')
    const fixedPort = await freePort()
    const proxy = new FixedPortProxy({ getUpstreamPort: () => upstream.port })
    cleanups.push(() => proxy.stop())
    await proxy.start(fixedPort)
    await send(fixedPort, { path: '/foreign', headers: { host: `127.0.0.1:${fixedPort}`, origin: 'http://evil.example' } })
    expect(upstream.received['/foreign'].headers.origin).toBe('http://evil.example')
  })

  it('rewrites an absolute upstream redirect Location back to the public fixed host', async () => {
    const upstream = await startEchoUpstream('one')
    const fixedPort = await freePort()
    const proxy = new FixedPortProxy({ getUpstreamPort: () => upstream.port })
    cleanups.push(() => proxy.stop())
    await proxy.start(fixedPort)
    const res = await send(fixedPort, { path: '/absolute-redirect', headers: { host: `192.168.1.50:${fixedPort}` } })
    expect(res.status).toBe(302)
    expect(res.headers.location).toBe(`http://192.168.1.50:${fixedPort}/dest?x=1`)
  })

  it('follows the CURRENT dynamic upstream port without restarting', async () => {
    const first = await startEchoUpstream('first')
    const second = await startEchoUpstream('second')
    const fixedPort = await freePort()
    let current: number | null = first.port
    const proxy = new FixedPortProxy({ getUpstreamPort: () => current })
    cleanups.push(() => proxy.stop())
    await proxy.start(fixedPort)

    const one = await send(fixedPort, { path: '/same' })
    expect(JSON.parse(one.body).tag).toBe('first')
    expect(proxy.state.port).toBe(fixedPort)
    // Simulates a desktop restart: the upstream port changes, the fixed port stays.
    current = second.port
    expect(proxy.state.running).toBe(true)
    const two = await send(fixedPort, { path: '/same' })
    expect(JSON.parse(two.body).tag).toBe('second')
    expect(proxy.state.port).toBe(fixedPort)
  })

  it('answers 503 when no upstream port is known and 502 when it is unreachable', async () => {
    const fixedPort = await freePort()
    let current: number | null = null
    const proxy = new FixedPortProxy({ getUpstreamPort: () => current })
    cleanups.push(() => proxy.stop())
    await proxy.start(fixedPort)
    const unavailable = await send(fixedPort, { path: '/' })
    expect(unavailable.status).toBe(503)
    const deadPort = await freePort()
    current = deadPort
    const unreachable = await send(fixedPort, { path: '/' })
    expect(unreachable.status).toBe(502)
  })

  it('answers the daemon identity path locally without forwarding', async () => {
    const upstream = await startEchoUpstream('one')
    const fixedPort = await freePort()
    const proxy = new FixedPortProxy({ getUpstreamPort: () => upstream.port, identifyPath: PROXY_STATUS_PATH })
    cleanups.push(() => proxy.stop())
    await proxy.start(fixedPort)
    expect(await probeProxy(fixedPort)).toBe(true)
    expect(upstream.received[PROXY_STATUS_PATH]).toBeUndefined()
  })

  it('forwards websocket-style upgrades, rewriting host/origin and preserving cookies', async () => {
    let upgradeHeaders: IncomingHttpHeaders | undefined
    const upstream = createHttpServer((_req, res) => { res.writeHead(404); res.end() })
    upstream.on('upgrade', (req: IncomingMessage, socket) => {
      upgradeHeaders = req.headers
      socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nX-Echo: yes\r\n\r\n')
      socket.on('data', (chunk) => socket.write(chunk))
    })
    const upstreamPort = await listen(upstream)
    cleanups.push(() => closeServer(upstream))
    const fixedPort = await freePort()
    const proxy = new FixedPortProxy({ getUpstreamPort: () => upstreamPort })
    cleanups.push(() => proxy.stop())
    await proxy.start(fixedPort)

    const socket = netConnect({ host: '127.0.0.1', port: fixedPort })
    cleanups.push(() => { socket.destroy() })
    await once(socket, 'connect')
    let buffer = ''
    socket.on('data', (chunk) => { buffer += String(chunk) })
    socket.write(
      'GET /ws?x=1 HTTP/1.1\r\n'
      + `Host: 127.0.0.1:${fixedPort}\r\n`
      + 'Upgrade: websocket\r\n'
      + 'Connection: Upgrade\r\n'
      + 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n'
      + 'Sec-WebSocket-Version: 13\r\n'
      + `Origin: http://127.0.0.1:${fixedPort}\r\n`
      + 'Cookie: sid=abc\r\n\r\n',
    )
    await waitFor(() => buffer.includes('\r\n\r\n'))
    expect(buffer.startsWith('HTTP/1.1 101')).toBe(true)
    expect(buffer.toLowerCase()).toContain('x-echo: yes')
    socket.write('ping-frame')
    await waitFor(() => buffer.includes('ping-frame'))
    expect(upgradeHeaders?.host).toBe(`127.0.0.1:${upstreamPort}`)
    expect(upgradeHeaders?.origin).toBe(`http://127.0.0.1:${upstreamPort}`)
    expect(upgradeHeaders?.cookie).toBe('sid=abc')
    expect(upgradeHeaders?.upgrade).toBe('websocket')
  })

  it('stop releases the fixed port and start can bind it again', async () => {
    const upstream = await startEchoUpstream('one')
    const fixedPort = await freePort()
    const proxy = new FixedPortProxy({ getUpstreamPort: () => upstream.port, identifyPath: PROXY_STATUS_PATH })
    cleanups.push(() => proxy.stop())
    await proxy.start(fixedPort)
    expect(await probeProxy(fixedPort)).toBe(true)
    const stopped = await proxy.stop()
    expect(stopped).toMatchObject({ running: false, port: null, host: null })
    expect(await probeProxy(fixedPort)).toBe(false)
    await proxy.start(fixedPort)
    expect(await probeProxy(fixedPort)).toBe(true)
    expect((await send(fixedPort, { path: '/again' })).status).toBe(200)
  })

  it('reports a busy port as ProxyError PORT_IN_USE and stays stopped', async () => {
    const blocker = createNetServer()
    const port = await listen(blocker as unknown as Server, '0.0.0.0')
    cleanups.push(() => closeServer(blocker as unknown as { close(cb?: () => void): unknown; closeAllConnections?: () => void }))
    const proxy = new FixedPortProxy({ getUpstreamPort: () => 1 })
    let caught: unknown
    try {
      await proxy.start(port)
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ProxyError)
    expect((caught as ProxyError).code).toBe('PORT_IN_USE')
    expect(proxy.state.running).toBe(false)
  })

  it('restarts on a different port when asked while running', async () => {
    const upstream = await startEchoUpstream('one')
    const firstPort = await freePort()
    const secondPort = await freePort()
    const proxy = new FixedPortProxy({ getUpstreamPort: () => upstream.port, identifyPath: PROXY_STATUS_PATH })
    cleanups.push(() => proxy.stop())
    await proxy.start(firstPort)
    const state = await proxy.start(secondPort)
    expect(state.port).toBe(secondPort)
    expect(await probeProxy(firstPort)).toBe(false)
    expect(await probeProxy(secondPort)).toBe(true)
  })
})
