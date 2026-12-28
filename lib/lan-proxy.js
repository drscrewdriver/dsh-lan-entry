/**
 * dsh-lan-entry — standalone fixed-port proxy daemon.
 *
 * Spawned detached by the host plugin's start button so the fixed-port
 * listener survives a desktop restart. The daemon reads upstream.json on
 * every request, so a new DSH process with a new random port is followed
 * automatically without restarting the proxy.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FixedPortProxy, ProxyError } from './proxy.js';
import { PROXY_APP_ID, PROXY_ERROR_FILE, PROXY_LISTEN_HOST, PROXY_STATE_FILE, PROXY_STATUS_PATH, UPSTREAM_STATE_FILE, } from './shared.js';
function arg(name, fallback) {
    const index = process.argv.indexOf(name);
    if (index >= 0 && index + 1 < process.argv.length)
        return process.argv[index + 1];
    return fallback;
}
/**
 * Detach from the process tree: spawn a grandchild without the launcher and
 * exit immediately. The launcher (a direct child of the DSH host) is gone by
 * the time a `taskkill /T` tree-kill runs, so the grandchild daemon survives a
 * desktop restart instead of being reaped with the host's process tree.
 */
function daemonize() {
    const args = process.argv.slice(2).filter((value) => value !== '--daemonize');
    const script = process.argv[1];
    if (typeof script !== 'string' || script === '')
        process.exit(2);
    const child = spawn(process.execPath, [script, ...args], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    });
    child.unref();
    process.exit(0);
}
async function main() {
    const rawPort = arg('--port');
    const stateDir = arg('--state-dir');
    const listenHost = arg('--listen-host', PROXY_LISTEN_HOST) ?? PROXY_LISTEN_HOST;
    const port = Number(rawPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535 || typeof stateDir !== 'string' || stateDir === '') {
        process.stderr.write('usage: lan-proxy --port <1..65535> --state-dir <dir> [--listen-host <host>]\n');
        process.exit(2);
    }
    mkdirSync(stateDir, { recursive: true });
    const getUpstreamPort = () => {
        try {
            const raw = JSON.parse(readFileSync(join(stateDir, UPSTREAM_STATE_FILE), 'utf8'));
            return typeof raw.port === 'number' && Number.isInteger(raw.port) && raw.port > 0 && raw.port <= 65535
                ? raw.port
                : null;
        }
        catch {
            return null;
        }
    };
    const proxy = new FixedPortProxy({ getUpstreamPort, listenHost, identifyPath: PROXY_STATUS_PATH });
    try {
        await proxy.start(port);
    }
    catch (error) {
        const code = error instanceof ProxyError ? error.code : 'LISTEN_FAILED';
        const message = error instanceof Error ? error.message : String(error);
        try {
            const temp = join(stateDir, PROXY_ERROR_FILE + '.' + String(process.pid) + '.tmp');
            writeFileSync(temp, JSON.stringify({ port, code, message, at: Date.now() }) + '\n', 'utf8');
            renameSync(temp, join(stateDir, PROXY_ERROR_FILE));
        }
        catch {
            /* best effort */
        }
        process.stderr.write(message + '\n');
        process.exit(1);
    }
    const statePath = join(stateDir, PROXY_STATE_FILE);
    const record = { app: PROXY_APP_ID, pid: process.pid, port, host: listenHost, startedAt: Date.now() };
    const temp = statePath + '.' + String(process.pid) + '.tmp';
    writeFileSync(temp, JSON.stringify(record) + '\n', 'utf8');
    renameSync(temp, statePath);
    const cleanup = () => {
        try {
            const current = JSON.parse(readFileSync(statePath, 'utf8'));
            if (current.pid === process.pid)
                rmSync(statePath, { force: true });
        }
        catch {
            /* already removed */
        }
        void proxy.stop().finally(() => process.exit(0));
    };
    process.on('SIGTERM', cleanup);
    process.on('SIGINT', cleanup);
    process.on('SIGHUP', cleanup);
}
if (process.argv.includes('--daemonize'))
    daemonize();
else
    void main();
