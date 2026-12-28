/**
 * dsh-lan-entry — detached proxy daemon controller (host side).
 *
 * The fixed-port proxy runs as its own detached Node process so it survives
 * a desktop restart: the next DSH process rewrites upstream.json with its new
 * random port, and the daemon reads that file on every request. Nothing here
 * ever writes the launch token; only the loopback port number is persisted.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_FIXED_PORT,
  PROXY_APP_ID,
  PROXY_ERROR_FILE,
  PROXY_LISTEN_HOST,
  LOCK_STATE_FILE,
  PROXY_STATE_FILE,
  PROXY_STATUS_PATH,
  UPSTREAM_STATE_FILE,
  type LockState,
  type ProxyState,
} from './shared.js'
import { ProxyError, validateFixedPort } from './proxy.js'

/** Default state directory: <DSH_HOME or ~/.dsh>/lan-entry. */
export function defaultStateDir(): string {
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME
    : join(homedir(), '.dsh')
  return join(home, 'lan-entry')
}

export interface ProxyControllerOptions {
  /** Directory holding upstream.json / proxy.json; defaults to defaultStateDir(). */
  stateDir?: string
  listenHost?: string
  /** Path of the built daemon script; defaults to lan-proxy.js next to this module. */
  daemonScript?: string
  /** Node/Electron executable used to spawn the daemon; defaults to process.execPath. */
  execPath?: string
}

interface ProxyFile {
  pid: number
  port: number
  host: string
}

function readJsonFile(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Probe 127.0.0.1:<port> for the daemon's own status answer. */
export function probeProxy(port: number, timeoutMs = 600): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (value: boolean): void => {
      if (settled) return
      settled = true
      resolve(value)
    }
    const req = httpRequest({
      host: '127.0.0.1',
      port,
      path: PROXY_STATUS_PATH,
      method: 'GET',
      agent: false,
      timeout: timeoutMs,
    }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => {
        if (body.length < 4096) body += chunk
      })
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body) as { app?: unknown; port?: unknown }
          finish(parsed.app === PROXY_APP_ID && parsed.port === port)
        } catch {
          finish(false)
        }
      })
      res.on('error', () => finish(false))
    })
    req.on('timeout', () => {
      req.destroy()
      finish(false)
    })
    req.on('error', () => finish(false))
    req.end()
  })
}

export class ProxyController {
  readonly stateDir: string
  private readonly listenHost: string
  private readonly daemonScript: string | undefined
  private readonly execPath: string
  private lastError: string | null = null
  private queue: Promise<void> = Promise.resolve()

  constructor(options: ProxyControllerOptions = {}) {
    this.stateDir = options.stateDir ?? defaultStateDir()
    this.listenHost = options.listenHost ?? PROXY_LISTEN_HOST
    this.daemonScript = options.daemonScript
    this.execPath = options.execPath ?? process.execPath
  }

  private scriptPath(): string {
    return this.daemonScript ?? join(dirname(fileURLToPath(import.meta.url)), 'lan-proxy.js')
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task, task)
    this.queue = result.then(() => undefined, () => undefined)
    return result
  }

  private readProxyFile(): ProxyFile | null {
    const raw = readJsonFile(join(this.stateDir, PROXY_STATE_FILE))
    if (raw === null || typeof raw !== 'object') return null
    const value = raw as Record<string, unknown>
    if (typeof value.pid !== 'number' || !Number.isInteger(value.pid) || value.pid <= 0) return null
    if (typeof value.port !== 'number' || !Number.isInteger(value.port) || value.port <= 0 || value.port > 65535) return null
    return {
      pid: value.pid,
      port: value.port,
      host: typeof value.host === 'string' && value.host !== '' ? value.host : this.listenHost,
    }
  }

  /** Remember the CURRENT upstream port for the daemon (best effort, port only). */
  setUpstreamPort(port: number | null): void {
    if (port === null || !Number.isInteger(port) || port < 1 || port > 65535) return
    try {
      mkdirSync(this.stateDir, { recursive: true })
      const target = join(this.stateDir, UPSTREAM_STATE_FILE)
      const temp = target + '.' + String(process.pid) + '.tmp'
      writeFileSync(temp, JSON.stringify({ port, updatedAt: Date.now() }) + '\n', 'utf8')
      renameSync(temp, target)
    } catch {
      /* best effort */
    }
  }

  /** Persisted lock state; defaults to unlocked on the default fixed port. */
  readLock(): LockState {
    const fallback: LockState = { locked: false, port: DEFAULT_FIXED_PORT }
    const raw = readJsonFile(join(this.stateDir, LOCK_STATE_FILE))
    if (raw === null || typeof raw !== 'object') return fallback
    const value = raw as { locked?: unknown; port?: unknown }
    const checked = validateFixedPort(value.port ?? DEFAULT_FIXED_PORT)
    // A lock without a usable port must never auto-start some guessed port.
    if (value.locked === true) return checked.ok ? { locked: true, port: checked.port } : fallback
    return { locked: false, port: checked.ok ? checked.port : DEFAULT_FIXED_PORT }
  }

  /**
   * Persist the auto-start lock. When locked, the fixed port is remembered and
   * validated; when unlocked, the remembered port is kept so the form can
   * prefill it. The file holds only the boolean and port, never the token.
   */
  setLock(locked: boolean, rawPort?: unknown): LockState {
    const current = this.readLock()
    const checked = validateFixedPort(rawPort === undefined || rawPort === null ? current.port : rawPort)
    if (!checked.ok) throw new ProxyError(checked.code, checked.message)
    const next: LockState = { locked: locked === true, port: checked.port }
    mkdirSync(this.stateDir, { recursive: true })
    const target = join(this.stateDir, LOCK_STATE_FILE)
    const temp = target + '.' + String(process.pid) + '.tmp'
    writeFileSync(temp, JSON.stringify(next) + '\n', 'utf8')
    renameSync(temp, target)
    return next
  }

  /** Live daemon state: running only when proxy.json points at a responding daemon. */
  async status(): Promise<ProxyState> {
    const file = this.readProxyFile()
    if (file === null) {
      return { running: false, port: null, host: null, error: this.lastError }
    }
    const alive = await probeProxy(file.port)
    if (!alive) {
      return { running: false, port: null, host: null, error: this.lastError }
    }
    return { running: true, port: file.port, host: file.host, error: this.lastError }
  }

  /** Start (or restart on another port) the detached daemon. */
  start(rawPort: number): Promise<ProxyState> {
    const checked = validateFixedPort(rawPort)
    if (!checked.ok) return Promise.reject(new ProxyError(checked.code, checked.message))
    return this.enqueue(async () => {
      const existing = await this.status()
      if (existing.running) {
        if (existing.port === checked.port) {
          this.lastError = null
          return { ...existing, error: null }
        }
        await this.stopNow()
      }
      this.lastError = null
      await this.spawnDaemon(checked.port)
      const state = await this.status()
      if (!state.running) throw new ProxyError('LISTEN_FAILED', this.lastError ?? 'proxy did not start')
      return { ...state, error: null }
    })
  }

  /** Stop the daemon (if alive) and release its fixed port. Idempotent. */
  stop(): Promise<ProxyState> {
    return this.enqueue(async () => {
      await this.stopNow()
      this.lastError = null
      return { running: false, port: null, host: null, error: null }
    })
  }

  private async spawnDaemon(port: number): Promise<void> {
    mkdirSync(this.stateDir, { recursive: true })
    rmSync(join(this.stateDir, PROXY_ERROR_FILE), { force: true })
    const script = this.scriptPath()
    const child = spawn(this.execPath, [
      script,
      '--daemonize',
      '--port', String(port),
      '--state-dir', this.stateDir,
      '--listen-host', this.listenHost,
    ], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    })
    let exited = false
    let exitCode: number | null = null
    child.on('exit', (code) => {
      exited = true
      exitCode = code
    })
    child.on('error', () => {
      exited = true
    })
    child.unref()

    const deadline = Date.now() + 8000
    while (Date.now() < deadline) {
      await delay(120)
      const file = this.readProxyFile()
      if (file !== null && file.port === port && await probeProxy(port, 300)) return
      const failure = readJsonFile(join(this.stateDir, PROXY_ERROR_FILE)) as { port?: unknown; code?: unknown; message?: unknown } | null
      if (failure !== null && failure.port === port) {
        const code = typeof failure.code === 'string' ? failure.code : 'LISTEN_FAILED'
        this.lastError = typeof failure.message === 'string' ? failure.message : 'proxy failed to start'
        throw new ProxyError(code, this.lastError)
      }
      // The direct child is only the launcher: it exits 0 right after spawning
      // the detached grandchild. A non-zero exit or spawn error is a failure;
      // success is judged by proxy.json + the identity probe above.
      if (exited && exitCode !== 0) {
        this.lastError = 'proxy launcher failed with code ' + String(exitCode)
        throw new ProxyError('LISTEN_FAILED', this.lastError)
      }
    }
    this.lastError = 'proxy did not start in time'
    throw new ProxyError('LISTEN_FAILED', this.lastError)
  }

  private async stopNow(): Promise<void> {
    const file = this.readProxyFile()
    if (file === null) {
      rmSync(join(this.stateDir, PROXY_STATE_FILE), { force: true })
      return
    }
    // Only signal the recorded pid when the fixed port really answers as our
    // daemon, so a stale proxy.json can never kill an unrelated reused pid.
    const alive = await probeProxy(file.port, 400)
    if (alive) {
      try {
        process.kill(file.pid)
      } catch {
        /* already gone */
      }
      const deadline = Date.now() + 3000
      while (Date.now() < deadline) {
        if (!(await probeProxy(file.port, 200))) break
        await delay(100)
      }
    }
    rmSync(join(this.stateDir, PROXY_STATE_FILE), { force: true })
  }
}