/**
 * dsh-lan-entry — host half.
 *
 * Captures the one-shot `webserver/entry-url` announcement that the web-app
 * runtime emits after startup. The token provider is the only listener that
 * appends the `dsh web` entry carrying the process launch token (`?token=`);
 * this plugin only listens and caches the parsed facts. It never changes the
 * listen address, never forwards ports and never writes the token to disk or
 * logs.
 *
 * A late (hot-installed / reloaded) plugin misses the one-shot event; it then
 * answers `available: false` and the client tells the user to restart DSH.
 */
import { INFO_PATH, type EntryInfo, type InfoResponse } from './shared.js'

export { INFO_PATH } from './shared.js'
export type { EntryInfo, InfoResponse } from './shared.js'

export const name = 'dsh-lan-entry'
export const inject = ['webServer'] as const

/** One entry contributed to the entry-url collection event. */
export interface EntryCandidate {
  label?: unknown
  url?: unknown
}

/** Minimal request shape the route handler reads. */
export interface RouteRequest {
  method?: string
}

/** Minimal response shape the route handler writes. */
export interface RouteResponse {
  writeHead(status: number, headers?: Record<string, string | number>): unknown
  end(chunk?: string): unknown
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
      handler: (req: RouteRequest, res: RouteResponse) => void | Promise<void>
    }): (() => void) | void
    getOrigin?(): string
  }
  effect(setup: () => (() => void) | void, label?: string): unknown
}

const EMPTY_INFO: EntryInfo = { port: null, token: null, url: null, origin: null }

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

function handleInfo(ctx: HostContext, req: RouteRequest, res: RouteResponse, info: EntryInfo): void {
  const method = typeof req?.method === 'string' ? req.method.toUpperCase() : 'GET'
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, {
      'content-type': 'text/plain; charset=utf-8',
      'allow': 'GET, HEAD',
      'cache-control': 'no-store',
    })
    res.end('method not allowed')
    return
  }
  const available = info.port !== null && info.token !== null && info.url !== null
  const origin = info.origin ?? fallbackOrigin(ctx)
  const payload: InfoResponse = available
    ? { available: true, port: info.port, token: info.token, url: info.url, origin }
    : { available: false, port: null, token: null, url: null, origin }
  const body = JSON.stringify(payload)
  res.writeHead(200, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(body),
  })
  if (method === 'HEAD') res.end()
  else res.end(body)
}

/**
 * Mount the entry listener and the authenticated info route.
 * @param ctx - Cordis host context with the webServer service.
 */
export function apply(ctx: HostContext): void {
  let info: EntryInfo = EMPTY_INFO
  ctx.effect(() => {
    const offEntry = ctx.on('webserver/entry-url', (_baseUrl, entries) => {
      const read = (): void => {
        const next = parseEntry(entries)
        if (next !== undefined) info = next
      }
      // The token provider registers its listener after async startup work,
      // so its contribution can land in the shared entries array after this
      // callback has run. The emit is synchronous: read now (in case earlier
      // listeners already filled the array) and once more after the current
      // task, when every listener of this emit has contributed.
      read()
      queueMicrotask(read)
    }, { global: true })

    const disposeRoute = ctx.webServer.register({
      kind: 'exact',
      path: INFO_PATH,
      auth: 'required',
      handler(req, res) {
        handleInfo(ctx, req, res, info)
      },
    })

    return () => {
      if (typeof offEntry === 'function') offEntry()
      if (typeof disposeRoute === 'function') disposeRoute()
    }
  }, 'dsh-lan-entry: entry listener and info route')
}
