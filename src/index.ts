/**
 * dsh-lan-entry — host half.
 *
 * Captures the one-shot `webserver/entry-url` announcement that the web-app
 * runtime emits after startup, serves the captured facts to the settings
 * section, and lets the user start / stop an OPTIONAL fixed-port reverse
 * proxy. The proxy itself runs as a detached daemon (src/lan-proxy.ts) that
 * follows the CURRENT dynamic upstream port, so a fixed LAN entry survives a
 * desktop restart. Nothing here writes the token to disk or logs.
 *
 * A late (hot-installed / reloaded) plugin misses the one-shot event; it then
 * answers `available: false` and the client tells the user to restart DSH.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import {
  DEFAULT_FIXED_PORT,
  INFO_PATH,
  PROXY_LOCK_PATH,
  PROXY_START_PATH,
  PROXY_STOP_PATH,
  type EntryInfo,
  type LockState,
  type InfoResponse,
  type ProxyActionResponse,
  type ProxyState,
} from './shared.js'
import { ProxyError, validateFixedPort } from './proxy.js'
import { ProxyController } from './proxy-control.js'

export { INFO_PATH, PROXY_LOCK_PATH, PROXY_START_PATH, PROXY_STOP_PATH, DEFAULT_FIXED_PORT } from './shared.js'
export type { EntryInfo, InfoResponse, LockState, ProxyActionResponse, ProxyState } from './shared.js'
export { FixedPortProxy, ProxyError, validateFixedPort } from './proxy.js'
export { ProxyController, defaultStateDir, probeProxy } from './proxy-control.js'

export const name = 'dsh-lan-entry'
export const inject = ['webServer'] as const

/** One entry contributed to the entry-url collection event. */
export interface EntryCandidate {
  label?: unknown
  url?: unknown
}

/** The slice of the Cordis host context this plugin needs. */
export interface HostContext {
  on(
    event: 'webserver/entry-url',
    listener: (baseUrl: string, entries: EntryCandidate[]) => void,
    options?: { global?: boolean },
  ): (() => void) | void
  webServer: {
    register(route: {
      kind: 'exact'
      path: string
      auth: 'required'
      handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
    }): (() => void) | void
    getOrigin?(): string
  }
  effect(setup: () => (() => void) | void, label?: string): unknown
}

/** Optional second argument; only test seams are declared. */
export interface ApplyOptions {
  /** Override the LAN IPv4 address list reported to the client. */
  lanAddresses?: () => string[]
  /** Override the state directory holding upstream.json / proxy.json. */
  stateDir?: string
  /** Override the built daemon entry script path. */
  daemonScript?: string
  /** Override the executable used to spawn the daemon. */
  execPath?: string
}

const EMPTY_INFO: EntryInfo = { port: null, token: null, url: null, origin: null }
const MAX_BODY_BYTES = 16 * 1024

/**
 * Pick the first entry URL that carries a non-empty token and an explicit
 * port, and split it into the cached facts. Entries without a token, with an
 * unparsable URL, or without a usable port are ignored.
 * @param entries - entries appended to the webserver/entry-url event.
 * @returns the parsed facts, or undefined when no entry qualifies.
 */
export function parseEntry(entries: readonly EntryCandidate[] | undefined): EntryInfo | undefined {
  if (!Array.isArray(entries)) return undefined
  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object') continue
    const raw = entry.url
    if (typeof raw !== 'string' || !raw.includes('token=')) continue
    let url: URL
    try {
      url = new URL(raw)
    } catch {
      continue
    }
    const token = url.searchParams.get('token')
    const port = Number(url.port) || null
    if (token === null || token === '' || port === null) continue
    return { port, token, url: raw, origin: url.origin }
  }
  return undefined
}

/** Best-effort fallback origin when no entry has been captured yet. */
function fallbackOrigin(ctx: HostContext): string | null {
  try {
    return typeof ctx.webServer.getOrigin === 'function' ? ctx.webServer.getOrigin() : null
  } catch {
    return null
  }
}

/** Non-internal IPv4 addresses of this machine (link-local excluded). */
export function listLanAddresses(): string[] {
  const out: string[] = []
  try {
    const interfaces = networkInterfaces()
    for (const entries of Object.values(interfaces)) {
      if (entries === undefined) continue
      for (const item of entries) {
        const record = item as unknown as { family?: unknown; internal?: boolean; address?: string }
        const family = typeof record.family === 'string' ? record.family : String(record.family)
        if (family !== 'IPv4' && family !== '4') continue
        if (record.internal === true) continue
        const address = record.address
        if (typeof address !== 'string' || address === '') continue
        if (address.startsWith('169.254.')) continue
        if (!out.includes(address)) out.push(address)
      }
    }
  } catch {
    /* no addresses */
  }
  return out
}

function methodNotAllowed(res: ServerResponse, allow: string): void {
  res.writeHead(405, {
    'content-type': 'text/plain; charset=utf-8',
    'allow': allow,
    'cache-control': 'no-store',
  })
  res.end('method not allowed')
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let settled = false
    const fail = (code: string, message: string): void => {
      if (settled) return
      settled = true
      reject(new ProxyError(code, message))
    }
    req.on('data', (chunk: Buffer | string) => {
      if (settled) return
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
      size += buf.length
      if (size > MAX_BODY_BYTES) {
        fail('BODY_TOO_LARGE', 'request body is too large')
        return
      }
      chunks.push(buf)
    })
    req.on('error', () => fail('BAD_REQUEST', 'could not read the request body'))
    req.on('end', () => {
      if (settled) return
      settled = true
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (raw === '') {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(new ProxyError('BAD_JSON', 'request body must be valid JSON'))
      }
    })
  })
}

function currentInfo(ctx: HostContext, info: EntryInfo, proxy: ProxyState, readLan: () => string[], lock: LockState): InfoResponse {
  const available = info.port !== null && info.token !== null && info.url !== null
  const origin = info.origin ?? fallbackOrigin(ctx)
  const base = {
    proxy,
    lanAddresses: readLan(),
    defaultFixedPort: DEFAULT_FIXED_PORT,
    lock,
  }
  return available
    ? { available: true, port: info.port, token: info.token, url: info.url, origin, ...base }
    : { available: false, port: null, token: null, url: null, origin, ...base }
}

async function handleInfo(
  ctx: HostContext,
  req: IncomingMessage,
  res: ServerResponse,
  info: EntryInfo,
  controller: ProxyController,
  readLan: () => string[],
): Promise<void> {
  const method = typeof req?.method === 'string' ? req.method.toUpperCase() : 'GET'
  if (method !== 'GET' && method !== 'HEAD') {
    methodNotAllowed(res, 'GET, HEAD')
    return
  }
  let proxy: ProxyState
  try {
    proxy = await controller.status()
  } catch {
    proxy = { running: false, port: null, host: null, error: null }
  }
  const body = JSON.stringify(currentInfo(ctx, info, proxy, readLan, controller.readLock()))
  res.writeHead(200, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(body),
  })
  if (method === 'HEAD') res.end()
  else res.end(body)
}

async function handleProxyStart(
  req: IncomingMessage,
  res: ServerResponse,
  getInfo: () => EntryInfo,
  controller: ProxyController,
  readLan: () => string[],
): Promise<void> {
  const method = typeof req?.method === 'string' ? req.method.toUpperCase() : 'GET'
  if (method !== 'POST') {
    methodNotAllowed(res, 'POST')
    return
  }
  let body: unknown
  try {
    body = await readJsonBody(req)
  } catch (error) {
    const code = error instanceof ProxyError ? error.code : 'BAD_REQUEST'
    const message = error instanceof Error ? error.message : String(error)
    sendJson(res, code === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, error: { code, message } })
    return
  }
  // A locked proxy always listens on the locked port; the editable input is ignored.
  const lock = controller.readLock()
  const rawPort = lock.locked
    ? lock.port
    : (body !== null && typeof body === 'object' && 'port' in body
      ? (body as { port?: unknown }).port
      : undefined)
  const checked = validateFixedPort(rawPort === undefined ? DEFAULT_FIXED_PORT : rawPort)
  if (!checked.ok) {
    sendJson(res, 400, { ok: false, error: { code: checked.code, message: checked.message } })
    return
  }
  const info = getInfo()
  if (info.port === null || info.token === null) {
    sendJson(res, 409, {
      ok: false,
      error: { code: 'ENTRY_UNAVAILABLE', message: 'entry info is not available; restart DSH first' },
      proxy: await controller.status(),
    })
    return
  }
  try {
    controller.setUpstreamPort(info.port)
    const state = await controller.start(checked.port)
    const payload: ProxyActionResponse = {
      ok: true,
      proxy: state,
      lanAddresses: readLan(),
      defaultFixedPort: DEFAULT_FIXED_PORT,
    }
    sendJson(res, 200, payload)
  } catch (error) {
    const code = error instanceof ProxyError ? error.code : 'LISTEN_FAILED'
    const message = error instanceof Error ? error.message : String(error)
    const status = code === 'INVALID_PORT' ? 400 : code === 'PORT_IN_USE' || code === 'PORT_DENIED' ? 409 : 500
    sendJson(res, status, { ok: false, error: { code, message }, proxy: await controller.status() })
  }
}

async function handleProxyStop(
  req: IncomingMessage,
  res: ServerResponse,
  controller: ProxyController,
  readLan: () => string[],
): Promise<void> {
  const method = typeof req?.method === 'string' ? req.method.toUpperCase() : 'GET'
  if (method !== 'POST') {
    methodNotAllowed(res, 'POST')
    return
  }
  const lock = controller.readLock()
  if (lock.locked) {
    sendJson(res, 409, {
      ok: false,
      error: { code: 'LOCKED', message: 'proxy is locked; unlock it before stopping the proxy' },
      proxy: await controller.status(),
      lock,
    })
    return
  }
  try {
    const state = await controller.stop()
    const payload: ProxyActionResponse = {
      ok: true,
      proxy: state,
      lanAddresses: readLan(),
      defaultFixedPort: DEFAULT_FIXED_PORT,
    }
    sendJson(res, 200, payload)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    sendJson(res, 500, { ok: false, error: { code: 'STOP_FAILED', message }, proxy: await controller.status() })
  }
}

async function handleProxyLock(
  req: IncomingMessage,
  res: ServerResponse,
  getInfo: () => EntryInfo,
  controller: ProxyController,
  readLan: () => string[],
): Promise<void> {
  const method = typeof req?.method === 'string' ? req.method.toUpperCase() : 'GET'
  if (method !== 'POST') {
    methodNotAllowed(res, 'POST')
    return
  }
  let body: unknown
  try {
    body = await readJsonBody(req)
  } catch (error) {
    const code = error instanceof ProxyError ? error.code : 'BAD_REQUEST'
    const message = error instanceof Error ? error.message : String(error)
    sendJson(res, code === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, error: { code, message }, lock: controller.readLock() })
    return
  }
  const record = body !== null && typeof body === 'object' ? body as { locked?: unknown; port?: unknown } : {}
  if (typeof record.locked !== 'boolean') {
    sendJson(res, 400, {
      ok: false,
      error: { code: 'INVALID_LOCK', message: 'body.locked must be a boolean' },
      lock: controller.readLock(),
    })
    return
  }
  let lock: LockState
  try {
    lock = controller.setLock(record.locked, record.port)
  } catch (error) {
    const code = error instanceof ProxyError ? error.code : 'INVALID_PORT'
    const message = error instanceof Error ? error.message : String(error)
    sendJson(res, 400, { ok: false, error: { code, message }, lock: controller.readLock() })
    return
  }
  const base = { ok: true, lock, lanAddresses: readLan(), defaultFixedPort: DEFAULT_FIXED_PORT }
  if (!lock.locked) {
    sendJson(res, 200, { ...base, proxy: await controller.status() })
    return
  }
  // Locked: bring the proxy up now if the entry is known. The fixed port is
  // persisted first, so a failed start still leaves the lock armed for the
  // next desktop startup (and the error is reported through proxy.status).
  const info = getInfo()
  if (info.port === null || info.token === null) {
    sendJson(res, 200, { ...base, proxy: await controller.status() })
    return
  }
  try {
    controller.setUpstreamPort(info.port)
    const state = await controller.start(lock.port)
    sendJson(res, 200, { ...base, proxy: state })
  } catch (error) {
    const code = error instanceof ProxyError ? error.code : 'LISTEN_FAILED'
    const message = error instanceof Error ? error.message : String(error)
    const status = code === 'INVALID_PORT' ? 400 : code === 'PORT_IN_USE' || code === 'PORT_DENIED' ? 409 : 500
    sendJson(res, status, { ok: false, error: { code, message }, proxy: await controller.status(), lock })
  }
}

/**
 * Mount the entry listener, the authenticated info route and the optional
 * detached reverse-proxy control routes. The daemon is intentionally left
 * running when this plugin effect is disposed, so it survives a host restart.
 * @param ctx - Cordis host context with the webServer service.
 * @param options - test seams only.
 */
export function apply(ctx: HostContext, options: ApplyOptions = {}): void {
  let info: EntryInfo = EMPTY_INFO
  const readLan = typeof options?.lanAddresses === 'function' ? options.lanAddresses : listLanAddresses
  const controller = new ProxyController({
    stateDir: options?.stateDir,
    daemonScript: options?.daemonScript,
    execPath: options?.execPath,
  })
  let autoStartPort: number | null = null

  ctx.effect(() => {
    const offEntry = ctx.on('webserver/entry-url', (_baseUrl, entries) => {
      const read = (): void => {
        const next = parseEntry(entries)
        if (next !== undefined) {
          info = next
          controller.setUpstreamPort(next.port)
          // Locked: bring the fixed-port proxy up at desktop startup with no
          // manual click. Idempotent when the detached daemon survived the
          // restart; a failed start is reported through proxy.status().error.
          const lock = controller.readLock()
          if (lock.locked && autoStartPort !== next.port) {
            autoStartPort = next.port
            void controller.start(lock.port).catch(() => { /* surfaced by status() */ })
          }
        }
      }
      // The token provider registers its listener after async startup work,
      // so its contribution can land in the shared entries array after this
      // callback has run. The emit is synchronous: read now (in case earlier
      // listeners already filled the array) and once more after the current
      // task, when every listener of this emit has contributed.
      read()
      queueMicrotask(read)
    }, { global: true })

    const disposeInfo = ctx.webServer.register({
      kind: 'exact',
      path: INFO_PATH,
      auth: 'required',
      handler(req, res) {
        return handleInfo(ctx, req, res, info, controller, readLan)
      },
    })

    const disposeStart = ctx.webServer.register({
      kind: 'exact',
      path: PROXY_START_PATH,
      auth: 'required',
      handler(req, res) {
        return handleProxyStart(req, res, () => info, controller, readLan)
      },
    })

    const disposeStop = ctx.webServer.register({
      kind: 'exact',
      path: PROXY_STOP_PATH,
      auth: 'required',
      handler(req, res) {
        return handleProxyStop(req, res, controller, readLan)
      },
    })

    const disposeLock = ctx.webServer.register({
      kind: 'exact',
      path: PROXY_LOCK_PATH,
      auth: 'required',
      handler(req, res) {
        return handleProxyLock(req, res, () => info, controller, readLan)
      },
    })

    return () => {
      if (typeof offEntry === 'function') offEntry()
      if (typeof disposeInfo === 'function') disposeInfo()
      if (typeof disposeStart === 'function') disposeStart()
      if (typeof disposeStop === 'function') disposeStop()
      if (typeof disposeLock === 'function') disposeLock()
      // Do not stop the detached proxy daemon here: it must survive restarts.
    }
  }, 'dsh-lan-entry: entry listener and routes')
}