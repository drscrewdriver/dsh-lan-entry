/**
 * dsh-lan-entry — optional fixed-port reverse proxy.
 *
 * The desktop host listens on a random loopback port. When the user presses
 * the start button, this proxy listens on a fixed port (0.0.0.0 by default)
 * and forwards every request to the CURRENT dynamic port, read through
 * getUpstreamPort() on each request. When the desktop restarts with a new
 * port, the next proxied request follows it without restarting the proxy.
 *
 * HTTP requests and WebSocket-style upgrades are forwarded. Only the Host /
 * same-origin Origin / Referer authority is rewritten to the loopback
 * upstream; cookies and the launch token pass through untouched, so the
 * host's own authentication remains the gate.
 */
import { createServer, request as httpRequest } from 'node:http'
import type { IncomingHttpHeaders, IncomingMessage, OutgoingHttpHeaders, Server, ServerResponse } from 'node:http'
import { connect as netConnect } from 'node:net'
import type { Socket } from 'node:net'
import { PROXY_APP_ID, PROXY_LISTEN_HOST } from './shared.js'
import type { ProxyState } from './shared.js'

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
])

/** Typed proxy failure surfaced through the JSON routes. */
export class ProxyError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'ProxyError'
    this.code = code
  }
}

export type PortCheck =
  | { ok: true; port: number }
  | { ok: false; code: string; message: string }

/** Validate a user supplied fixed port: integer 1..65535, never 0. */
export function validateFixedPort(value: unknown): PortCheck {
  const port = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, code: 'INVALID_PORT', message: 'fixed port must be an integer between 1 and 65535' }
  }
  return { ok: true, port }
}

function headerTokens(value: string | string[] | undefined): string[] {
  if (value === undefined) return []
  const raw = Array.isArray(value) ? value.join(',') : value
  return raw.split(',').map((part) => part.trim().toLowerCase()).filter(Boolean)
}

function sameOrigin(origin: string, publicHost: string | undefined, listenPort: number | null): string | null {
  let parsed: URL
  try {
    parsed = new URL(origin)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
  const target = publicHost !== undefined && publicHost !== '' ? publicHost.toLowerCase() : ''
  if (target !== '' && parsed.host.toLowerCase() === target) return parsed.href
  const localNames = ['127.0.0.1', 'localhost', '[::1]', '::1']
  if (listenPort !== null && localNames.includes(parsed.hostname.toLowerCase())) {
    const effective = parsed.port === '' ? (parsed.protocol === 'https:' ? '443' : '80') : parsed.port
    if (effective === String(listenPort)) return parsed.href
  }
  return null
}

export interface FixedPortProxyOptions {
  /** Reads the CURRENT upstream port; null when the entry is not captured. */
  getUpstreamPort: () => number | null
  /** Bind address while running; defaults to 0.0.0.0. */
  listenHost?: string
  /** Local path answered without forwarding to identify this daemon. */
  identifyPath?: string
}

/**
 * One fixed-port listener forwarding to a dynamically resolved loopback port.
 * start/stop are serialized through an internal queue so double clicks,
 * port switches and disposal never overlap.
 */
export class FixedPortProxy {
  private readonly getUpstreamPort: () => number | null
  private readonly listenHost: string
  private readonly identifyPath: string | null
  private server: Server | null = null
  private boundPort: number | null = null
  private lastError: string | null = null
  private readonly sockets = new Set<Socket>()
  private queue: Promise<void> = Promise.resolve()

  constructor(options: FixedPortProxyOptions) {
    this.getUpstreamPort = options.getUpstreamPort
    this.listenHost = options.listenHost ?? PROXY_LISTEN_HOST
    this.identifyPath = options.identifyPath ?? null
  }

  /** Current proxy state snapshot. */
  get state(): ProxyState {
    return {
      running: this.server !== null,
      port: this.server !== null ? this.boundPort : null,
      host: this.server !== null ? this.listenHost : null,
      error: this.lastError,
    }
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task, task)
    this.queue = result.then(() => undefined, () => undefined)
    return result
  }

  /** Start listening on the fixed port, or restart when another port is requested. */
  start(rawPort: number): Promise<ProxyState> {
    const checked = validateFixedPort(rawPort)
    if (!checked.ok) return Promise.reject(new ProxyError(checked.code, checked.message))
    return this.enqueue(async () => {
      if (this.server !== null) {
        if (this.boundPort === checked.port) return this.state
        await this.closeServer()
      }
      await this.listen(checked.port)
      return this.state
    })
  }

  /** Stop listening and release the port. Idempotent. */
  stop(): Promise<ProxyState> {
    return this.enqueue(async () => {
      await this.closeServer()
      return this.state
    })
  }

  private async listen(port: number): Promise<void> {
    const server = createServer((req, res) => this.handleRequest(req, res))
    server.on('upgrade', (req, socket, head) => {
      this.handleUpgrade(req, socket as Socket, head)
    })
    server.on('connection', (socket) => {
      this.sockets.add(socket as Socket)
      socket.once('close', () => this.sockets.delete(socket as Socket))
    })
    server.on('clientError', (_error, socket) => {
      const s = socket as Socket
      if (s.writable) s.end('HTTP/1.1 400 Bad Request\r\n\r\n')
      s.destroy()
    })
    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error): void => {
          server.removeListener('listening', onListening)
          reject(error)
        }
        const onListening = (): void => {
          server.removeListener('error', onError)
          resolve()
        }
        server.once('error', onError)
        server.once('listening', onListening)
        server.listen(port, this.listenHost)
      })
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      const mapped = code === 'EADDRINUSE' ? 'PORT_IN_USE' : code === 'EACCES' ? 'PORT_DENIED' : 'LISTEN_FAILED'
      const message = code === 'EADDRINUSE'
        ? `fixed port ${port} is already in use`
        : code === 'EACCES' ? `fixed port ${port} is not permitted` : (error instanceof Error ? error.message : String(error))
      this.lastError = message
      for (const socket of this.sockets) socket.destroy()
      this.sockets.clear()
      try { server.close() } catch { /* not listening */ }
      throw new ProxyError(mapped, message)
    }
    server.on('error', (error) => {
      this.lastError = error instanceof Error ? error.message : String(error)
    })
    this.server = server
    this.boundPort = port
    this.lastError = null
  }

  private async closeServer(): Promise<void> {
    const server = this.server
    this.server = null
    this.boundPort = null
    if (server === null) return
    for (const socket of this.sockets) {
      try { socket.destroy() } catch { /* already gone */ }
    }
    this.sockets.clear()
    await new Promise<void>((resolve) => {
      let settled = false
      const finish = (): void => {
        if (settled) return
        settled = true
        resolve()
      }
      try {
        server.close(() => finish())
      } catch {
        finish()
      }
      const timer = setTimeout(finish, 1500)
      timer.unref?.()
    })
  }

  private handleRequest(req: IncomingMessage, res: ServerResponse): void {
    if (this.identifyPath !== null && req.method === 'GET') {
      let pathname = ''
      try {
        pathname = new URL(req.url ?? '/', 'http://proxy.invalid').pathname
      } catch {
        pathname = ''
      }
      if (pathname === this.identifyPath) {
        const body = JSON.stringify({ app: PROXY_APP_ID, port: this.boundPort })
        res.writeHead(200, {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          'content-length': Buffer.byteLength(body),
        })
        res.end(body)
        return
      }
    }
    const upstreamPort = this.getUpstreamPort()
    if (upstreamPort === null || !Number.isInteger(upstreamPort) || upstreamPort < 1) {
      res.writeHead(503, {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        'retry-after': '1',
      })
      res.end('dsh web entry is not available yet')
      return
    }
    const headers = this.requestHeaders(req, upstreamPort)
    const proxyReq = httpRequest({
      host: '127.0.0.1',
      port: upstreamPort,
      method: req.method,
      path: req.url ?? '/',
      headers,
    })
    proxyReq.on('response', (proxyRes) => {
      const status = proxyRes.statusCode ?? 502
      const responseHeaders = this.responseHeaders(proxyRes.headers, req.headers.host, upstreamPort)
      if (proxyRes.statusMessage !== undefined) res.writeHead(status, proxyRes.statusMessage, responseHeaders)
      else res.writeHead(status, responseHeaders)
      proxyRes.on('error', () => res.destroy())
      proxyRes.pipe(res)
    })
    proxyReq.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        res.end('dsh web upstream is unreachable')
      } else {
        res.destroy()
      }
    })
    req.on('aborted', () => proxyReq.destroy())
    res.on('close', () => {
      if (!res.writableEnded) proxyReq.destroy()
    })
    req.pipe(proxyReq)
  }

  private rewriteOriginHeader(
    value: string | undefined,
    publicHost: string | undefined,
    upstreamAuthority: string,
  ): string | undefined {
    if (value === undefined || value === '' || value === 'null') return value
    if (value.includes(',')) return value
    const matched = sameOrigin(value, publicHost, this.boundPort)
    return matched === null ? value : `http://${upstreamAuthority}`
  }

  private rewriteRefererHeader(
    value: string | undefined,
    publicHost: string | undefined,
    upstreamAuthority: string,
  ): string | undefined {
    if (value === undefined || value === '') return value
    let parsed: URL
    try {
      parsed = new URL(value)
    } catch {
      return value
    }
    const origin = parsed.origin
    const matched = sameOrigin(origin, publicHost, this.boundPort)
    if (matched === null) return value
    return `http://${upstreamAuthority}${parsed.pathname}${parsed.search}${parsed.hash}`
  }

  private copyRequestHeaders(req: IncomingMessage, keepUpgrade: boolean): OutgoingHttpHeaders {
    const headers: OutgoingHttpHeaders = {}
    const connection = headerTokens(req.headers.connection)
    for (const [name, value] of Object.entries(req.headers)) {
      if (value === undefined) continue
      const lower = name.toLowerCase()
      if (keepUpgrade) {
        if (lower !== 'connection' && lower !== 'upgrade' && (HOP_BY_HOP.has(lower) || connection.includes(lower))) continue
      } else if (HOP_BY_HOP.has(lower) || connection.includes(lower)) {
        continue
      }
      headers[lower] = value
    }
    return headers
  }

  private requestHeaders(req: IncomingMessage, upstreamPort: number): OutgoingHttpHeaders {
    const headers = this.copyRequestHeaders(req, false)
    const upstreamAuthority = `127.0.0.1:${upstreamPort}`
    const publicHost = typeof req.headers.host === 'string' && req.headers.host !== '' ? req.headers.host : undefined
    headers.host = upstreamAuthority
    const origin = this.rewriteOriginHeader(
      typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      publicHost,
      upstreamAuthority,
    )
    if (origin !== undefined) headers.origin = origin
    else delete headers.origin
    const referer = this.rewriteRefererHeader(
      typeof req.headers.referer === 'string' ? req.headers.referer : undefined,
      publicHost,
      upstreamAuthority,
    )
    if (referer !== undefined) headers.referer = referer
    else delete headers.referer
    return headers
  }

  private responseHeaders(
    upstreamHeaders: IncomingHttpHeaders,
    publicHost: string | undefined,
    upstreamPort: number,
  ): OutgoingHttpHeaders {
    const headers: OutgoingHttpHeaders = {}
    const connection = headerTokens(upstreamHeaders.connection)
    for (const [name, value] of Object.entries(upstreamHeaders)) {
      if (value === undefined) continue
      const lower = name.toLowerCase()
      if (HOP_BY_HOP.has(lower) || connection.includes(lower)) continue
      headers[lower] = value
    }
    const location = upstreamHeaders.location
    if (typeof location === 'string' && publicHost !== undefined && publicHost !== '') {
      const upstreamOrigin = `http://127.0.0.1:${upstreamPort}`
      if (location === upstreamOrigin || location.startsWith(upstreamOrigin + '/')) {
        headers.location = `http://${publicHost}${location.slice(upstreamOrigin.length)}`
      }
    }
    return headers
  }

  private handleUpgrade(req: IncomingMessage, client: Socket, head: Buffer): void {
    const upstreamPort = this.getUpstreamPort()
    if (upstreamPort === null || !Number.isInteger(upstreamPort) || upstreamPort < 1) {
      client.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n')
      client.destroy()
      return
    }
    const upstream = netConnect({ host: '127.0.0.1', port: upstreamPort })
    let connected = false
    upstream.on('connect', () => {
      connected = true
      const upstreamAuthority = `127.0.0.1:${upstreamPort}`
      const headers = this.requestHeaders(req, upstreamPort)
      headers.connection = 'Upgrade'
      headers.upgrade = typeof req.headers.upgrade === 'string' && req.headers.upgrade !== '' ? req.headers.upgrade : 'websocket'
      const lines = [`${req.method ?? 'GET'} ${req.url ?? '/'} HTTP/1.1`]
      for (const [name, value] of Object.entries(headers)) {
        if (value === undefined) continue
        if (Array.isArray(value)) {
          for (const item of value) lines.push(`${name}: ${String(item)}`)
        } else {
          lines.push(`${name}: ${String(value)}`)
        }
      }
      upstream.write(lines.join('\r\n') + '\r\n\r\n')
      if (head.length > 0) upstream.write(head)
      upstream.pipe(client)
      client.pipe(upstream)
      void upstreamAuthority
    })
    upstream.on('error', () => {
      if (!connected && client.writable) {
        client.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n')
      }
      client.destroy()
    })
    client.on('error', () => upstream.destroy())
    client.on('close', () => upstream.destroy())
    upstream.on('close', () => client.destroy())
  }
}
