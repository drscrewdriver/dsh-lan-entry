import { createServer as createHttpServer, request as httpRequest } from 'node:http'
import type { Server } from 'node:http'
import { createServer as createNetServer } from 'node:net'
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ProxyController, probeProxy } from '../src/proxy-control.ts'
import { ProxyError } from '../src/proxy.ts'

const cleanups: Array<() => Promise<unknown> | unknown> = []
const stateDirs: string[] = []
const DAEMON = join(process.cwd(), 'lib', 'lan-proxy.js')

afterEach(async () => {
  for (const dir of stateDirs.splice(0)) {
    try {
      const raw = JSON.parse(readFileSync(join(dir, 'proxy.json'), 'utf8')) as { pid?: unknown }
      if (typeof raw.pid === 'number') process.kill(raw.pid)
    } catch { /* no daemon */ }
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
  }
  for (const cleanup of cleanups.splice(0).reverse()) {
    try { await cleanup() } catch { /* best effort */ }
  }
})

function tempStateDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-lan-entry-daemon-'))
  stateDirs.push(dir)
  return dir
}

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

function getJson(port: number, path: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, method: 'GET', agent: false }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => { body += chunk })
      res.on('end', () => {
        try { resolve(JSON.parse(body)) } catch (error) { reject(error) }
      })
    })
    req.on('error', reject)
    req.end()
  })
}

async function startTagUpstream(tag: string): Promise<number> {
  const server = createHttpServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ tag }))
  })
  const port = await listen(server)
  cleanups.push(() => closeServer(server))
  return port
}

describe('ProxyController + detached daemon', () => {
  it('spawns a daemon that survives a new controller and follows upstream.json changes', async () => {
    const stateDir = tempStateDir()
    const fixedPort = await freePort()
    const firstPort = await startTagUpstream('first')
    const secondPort = await startTagUpstream('second')
    const options = { stateDir, daemonScript: DAEMON, execPath: process.execPath }
    const controller = new ProxyController(options)
    controller.setUpstreamPort(firstPort)
    expect(JSON.parse(readFileSync(join(stateDir, 'upstream.json'), 'utf8'))).toMatchObject({ port: firstPort })

    const started = await controller.start(fixedPort)
    expect(started).toMatchObject({ running: true, port: fixedPort, host: '0.0.0.0', error: null })
    expect(await probeProxy(fixedPort)).toBe(true)
    const record = JSON.parse(readFileSync(join(stateDir, 'proxy.json'), 'utf8')) as { pid: number; port: number; app: string }
    expect(record.port).toBe(fixedPort)
    expect(record.app).toBe('dsh-lan-entry-proxy')
    expect(existsSync(join(stateDir, 'proxy.json'))).toBe(true)

    expect(await getJson(fixedPort, '/hello?x=1')).toEqual({ tag: 'first' })

    // A brand-new controller (the next DSH desktop process) sees the same daemon.
    const next = new ProxyController(options)
    const seen = await next.status()
    expect(seen).toMatchObject({ running: true, port: fixedPort, host: '0.0.0.0' })
    // The new host process rewrites upstream.json with its new random port.
    next.setUpstreamPort(secondPort)
    expect(await getJson(fixedPort, '/hello?x=1')).toEqual({ tag: 'second' })
    const recordAfter = JSON.parse(readFileSync(join(stateDir, 'proxy.json'), 'utf8')) as { pid: number }
    expect(recordAfter.pid).toBe(record.pid)

    const stopped = await next.stop()
    expect(stopped).toMatchObject({ running: false, port: null, host: null, error: null })
    expect(await probeProxy(fixedPort)).toBe(false)
    expect(existsSync(join(stateDir, 'proxy.json'))).toBe(false)
    // Idempotent stop.
    expect(await next.stop()).toMatchObject({ running: false, port: null })
  }, 30000)

  it('reports PORT_IN_USE when the fixed port is occupied, without leaving a state file', async () => {
    const stateDir = tempStateDir()
    const blocker = createNetServer()
    const port = await listen(blocker as unknown as Server, '0.0.0.0')
    cleanups.push(() => closeServer(blocker as unknown as { close(cb?: () => void): unknown; closeAllConnections?: () => void }))
    const controller = new ProxyController({ stateDir, daemonScript: DAEMON, execPath: process.execPath })
    controller.setUpstreamPort(await startTagUpstream('x'))
    let caught: unknown
    try {
      await controller.start(port)
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ProxyError)
    expect((caught as ProxyError).code).toBe('PORT_IN_USE')
    const status = await controller.status()
    expect(status.running).toBe(false)
    expect(status.error).toContain('already in use')
    expect(existsSync(join(stateDir, 'proxy.json'))).toBe(false)
  }, 30000)

  it('ignores a stale proxy.json whose fixed port no longer answers as our daemon', async () => {
    const stateDir = tempStateDir()
    mkdirSync(stateDir, { recursive: true })
    const deadPort = await freePort()
    writeFileSync(join(stateDir, 'proxy.json'), JSON.stringify({ app: 'dsh-lan-entry-proxy', pid: 999999, port: deadPort, host: '0.0.0.0' }))
    const controller = new ProxyController({ stateDir, daemonScript: DAEMON, execPath: process.execPath })
    expect(await controller.status()).toMatchObject({ running: false, port: null })
    expect(await controller.stop()).toMatchObject({ running: false })
    expect(existsSync(join(stateDir, 'proxy.json'))).toBe(false)
  })
})
describe('ProxyController lock file', () => {
  it('defaults to unlocked on the default port and round-trips the lock without any token', () => {
    const stateDir = tempStateDir()
    const controller = new ProxyController({ stateDir, daemonScript: DAEMON, execPath: process.execPath })
    expect(controller.readLock()).toEqual({ locked: false, port: 34568 })
    expect(controller.setLock(true, 3650)).toEqual({ locked: true, port: 3650 })
    expect(JSON.parse(readFileSync(join(stateDir, 'lock.json'), 'utf8'))).toEqual({ locked: true, port: 3650 })
    expect(readFileSync(join(stateDir, 'lock.json'), 'utf8')).not.toMatch(/token/i)
    // A brand-new controller (next desktop process) sees the persisted lock.
    expect(new ProxyController({ stateDir, daemonScript: DAEMON, execPath: process.execPath }).readLock()).toEqual({ locked: true, port: 3650 })
    // Unlocking remembers the port for the form, but is not locked any more.
    expect(controller.setLock(false)).toEqual({ locked: false, port: 3650 })
    expect(controller.readLock()).toEqual({ locked: false, port: 3650 })
    expect(() => controller.setLock(true, 70000)).toThrowError(ProxyError)
    expect(controller.readLock()).toEqual({ locked: false, port: 3650 })
  })

  it('falls back to unlocked defaults when lock.json is corrupt or has a bad port', () => {
    const stateDir = tempStateDir()
    mkdirSync(stateDir, { recursive: true })
    writeFileSync(join(stateDir, 'lock.json'), '{oops')
    const controller = new ProxyController({ stateDir, daemonScript: DAEMON, execPath: process.execPath })
    expect(controller.readLock()).toEqual({ locked: false, port: 34568 })
    writeFileSync(join(stateDir, 'lock.json'), JSON.stringify({ locked: true, port: 0 }))
    expect(controller.readLock()).toEqual({ locked: false, port: 34568 })
  })
})
