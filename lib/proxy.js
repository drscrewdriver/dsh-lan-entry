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
import { createServer, request as httpRequest } from 'node:http';
import { connect as netConnect } from 'node:net';
import { PROXY_APP_ID, PROXY_LISTEN_HOST } from './shared.js';
const HOP_BY_HOP = new Set([
    'connection',
    'keep-alive',
    'proxy-authenticate',
    'proxy-authorization',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
]);
/** Typed proxy failure surfaced through the JSON routes. */
export class ProxyError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.name = 'ProxyError';
        this.code = code;
    }
}
/** Validate a user supplied fixed port: integer 1..65535, never 0. */
export function validateFixedPort(value) {
    const port = typeof value === 'number'
        ? value
        : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        return { ok: false, code: 'INVALID_PORT', message: 'fixed port must be an integer between 1 and 65535' };
    }
    return { ok: true, port };
}
function headerTokens(value) {
    if (value === undefined)
        return [];
    const raw = Array.isArray(value) ? value.join(',') : value;
    return raw.split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);
}
function sameOrigin(origin, publicHost, listenPort) {
    let parsed;
    try {
        parsed = new URL(origin);
    }
    catch {
        return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
        return null;
    const target = publicHost !== undefined && publicHost !== '' ? publicHost.toLowerCase() : '';
    if (target !== '' && parsed.host.toLowerCase() === target)
        return parsed.href;
    const localNames = ['127.0.0.1', 'localhost', '[::1]', '::1'];
    if (listenPort !== null && localNames.includes(parsed.hostname.toLowerCase())) {
        const effective = parsed.port === '' ? (parsed.protocol === 'https:' ? '443' : '80') : parsed.port;
        if (effective === String(listenPort))
            return parsed.href;
    }
    return null;
}
/**
 * One fixed-port listener forwarding to a dynamically resolved loopback port.
 * start/stop are serialized through an internal queue so double clicks,
 * port switches and disposal never overlap.
 */
export class FixedPortProxy {
    getUpstreamPort;
    listenHost;
    identifyPath;
    server = null;
    boundPort = null;
    lastError = null;
    sockets = new Set();
    queue = Promise.resolve();
    constructor(options) {
        this.getUpstreamPort = options.getUpstreamPort;
        this.listenHost = options.listenHost ?? PROXY_LISTEN_HOST;
        this.identifyPath = options.identifyPath ?? null;
    }
    /** Current proxy state snapshot. */
    get state() {
        return {
            running: this.server !== null,
            port: this.server !== null ? this.boundPort : null,
            host: this.server !== null ? this.listenHost : null,
            error: this.lastError,
        };
    }
    enqueue(task) {
        const result = this.queue.then(task, task);
        this.queue = result.then(() => undefined, () => undefined);
        return result;
    }
    /** Start listening on the fixed port, or restart when another port is requested. */
    start(rawPort) {
        const checked = validateFixedPort(rawPort);
        if (!checked.ok)
            return Promise.reject(new ProxyError(checked.code, checked.message));
        return this.enqueue(async () => {
            if (this.server !== null) {
                if (this.boundPort === checked.port)
                    return this.state;
                await this.closeServer();
            }
            await this.listen(checked.port);
            return this.state;
        });
    }
    /** Stop listening and release the port. Idempotent. */
    stop() {
        return this.enqueue(async () => {
            await this.closeServer();
            return this.state;
        });
    }
    async listen(port) {
        const server = createServer((req, res) => this.handleRequest(req, res));
        server.on('upgrade', (req, socket, head) => {
            this.handleUpgrade(req, socket, head);
        });
        server.on('connection', (socket) => {
            this.sockets.add(socket);
            socket.once('close', () => this.sockets.delete(socket));
        });
        server.on('clientError', (_error, socket) => {
            const s = socket;
            if (s.writable)
                s.end('HTTP/1.1 400 Bad Request\r\n\r\n');
            s.destroy();
        });
        try {
            await new Promise((resolve, reject) => {
                const onError = (error) => {
                    server.removeListener('listening', onListening);
                    reject(error);
                };
                const onListening = () => {
                    server.removeListener('error', onError);
                    resolve();
                };
                server.once('error', onError);
                server.once('listening', onListening);
                server.listen(port, this.listenHost);
            });
        }
        catch (error) {
            const code = error.code;
            const mapped = code === 'EADDRINUSE' ? 'PORT_IN_USE' : code === 'EACCES' ? 'PORT_DENIED' : 'LISTEN_FAILED';
            const message = code === 'EADDRINUSE'
                ? `fixed port ${port} is already in use`
                : code === 'EACCES' ? `fixed port ${port} is not permitted` : (error instanceof Error ? error.message : String(error));
            this.lastError = message;
            for (const socket of this.sockets)
                socket.destroy();
            this.sockets.clear();
            try {
                server.close();
            }
            catch { /* not listening */ }
            throw new ProxyError(mapped, message);
        }
        server.on('error', (error) => {
            this.lastError = error instanceof Error ? error.message : String(error);
        });
        this.server = server;
        this.boundPort = port;
        this.lastError = null;
    }
    async closeServer() {
        const server = this.server;
        this.server = null;
        this.boundPort = null;
        if (server === null)
            return;
        for (const socket of this.sockets) {
            try {
                socket.destroy();
            }
            catch { /* already gone */ }
        }
        this.sockets.clear();
        await new Promise((resolve) => {
            let settled = false;
            const finish = () => {
                if (settled)
                    return;
                settled = true;
                resolve();
            };
            try {
                server.close(() => finish());
            }
            catch {
                finish();
            }
            const timer = setTimeout(finish, 1500);
            timer.unref?.();
        });
    }
    handleRequest(req, res) {
        if (this.identifyPath !== null && req.method === 'GET') {
            let pathname = '';
            try {
                pathname = new URL(req.url ?? '/', 'http://proxy.invalid').pathname;
            }
            catch {
                pathname = '';
            }
            if (pathname === this.identifyPath) {
                const body = JSON.stringify({ app: PROXY_APP_ID, port: this.boundPort });
                res.writeHead(200, {
                    'content-type': 'application/json; charset=utf-8',
                    'cache-control': 'no-store',
                    'x-content-type-options': 'nosniff',
                    'content-length': Buffer.byteLength(body),
                });
                res.end(body);
                return;
            }
        }
        const upstreamPort = this.getUpstreamPort();
        if (upstreamPort === null || !Number.isInteger(upstreamPort) || upstreamPort < 1) {
            res.writeHead(503, {
                'content-type': 'text/plain; charset=utf-8',
                'cache-control': 'no-store',
                'retry-after': '1',
            });
            res.end('dsh web entry is not available yet');
            return;
        }
        const headers = this.requestHeaders(req, upstreamPort);
        const proxyReq = httpRequest({
            host: '127.0.0.1',
            port: upstreamPort,
            method: req.method,
            path: req.url ?? '/',
            headers,
        });
        proxyReq.on('response', (proxyRes) => {
            const status = proxyRes.statusCode ?? 502;
            const responseHeaders = this.responseHeaders(proxyRes.headers, req.headers.host, upstreamPort);
            if (proxyRes.statusMessage !== undefined)
                res.writeHead(status, proxyRes.statusMessage, responseHeaders);
            else
                res.writeHead(status, responseHeaders);
            proxyRes.on('error', () => res.destroy());
            proxyRes.pipe(res);
        });
        proxyReq.on('error', () => {
            if (!res.headersSent) {
                res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
                res.end('dsh web upstream is unreachable');
            }
            else {
                res.destroy();
            }
        });
        req.on('aborted', () => proxyReq.destroy());
        res.on('close', () => {
            if (!res.writableEnded)
                proxyReq.destroy();
        });
        req.pipe(proxyReq);
    }
    rewriteOriginHeader(value, publicHost, upstreamAuthority) {
        if (value === undefined || value === '' || value === 'null')
            return value;
        if (value.includes(','))
            return value;
        const matched = sameOrigin(value, publicHost, this.boundPort);
        return matched === null ? value : `http://${upstreamAuthority}`;
    }
    rewriteRefererHeader(value, publicHost, upstreamAuthority) {
        if (value === undefined || value === '')
            return value;
        let parsed;
        try {
            parsed = new URL(value);
        }
        catch {
            return value;
        }
        const origin = parsed.origin;
        const matched = sameOrigin(origin, publicHost, this.boundPort);
        if (matched === null)
            return value;
        return `http://${upstreamAuthority}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    copyRequestHeaders(req, keepUpgrade) {
        const headers = {};
        const connection = headerTokens(req.headers.connection);
        for (const [name, value] of Object.entries(req.headers)) {
            if (value === undefined)
                continue;
            const lower = name.toLowerCase();
            if (keepUpgrade) {
                if (lower !== 'connection' && lower !== 'upgrade' && (HOP_BY_HOP.has(lower) || connection.includes(lower)))
                    continue;
            }
            else if (HOP_BY_HOP.has(lower) || connection.includes(lower)) {
                continue;
            }
            headers[lower] = value;
        }
        return headers;
    }
    requestHeaders(req, upstreamPort) {
        const headers = this.copyRequestHeaders(req, false);
        const upstreamAuthority = `127.0.0.1:${upstreamPort}`;
        const publicHost = typeof req.headers.host === 'string' && req.headers.host !== '' ? req.headers.host : undefined;
        headers.host = upstreamAuthority;
        const origin = this.rewriteOriginHeader(typeof req.headers.origin === 'string' ? req.headers.origin : undefined, publicHost, upstreamAuthority);
        if (origin !== undefined)
            headers.origin = origin;
        else
            delete headers.origin;
        const referer = this.rewriteRefererHeader(typeof req.headers.referer === 'string' ? req.headers.referer : undefined, publicHost, upstreamAuthority);
        if (referer !== undefined)
            headers.referer = referer;
        else
            delete headers.referer;
        return headers;
    }
    responseHeaders(upstreamHeaders, publicHost, upstreamPort) {
        const headers = {};
        const connection = headerTokens(upstreamHeaders.connection);
        for (const [name, value] of Object.entries(upstreamHeaders)) {
            if (value === undefined)
                continue;
            const lower = name.toLowerCase();
            if (HOP_BY_HOP.has(lower) || connection.includes(lower))
                continue;
            headers[lower] = value;
        }
        const location = upstreamHeaders.location;
        if (typeof location === 'string' && publicHost !== undefined && publicHost !== '') {
            const upstreamOrigin = `http://127.0.0.1:${upstreamPort}`;
            if (location === upstreamOrigin || location.startsWith(upstreamOrigin + '/')) {
                headers.location = `http://${publicHost}${location.slice(upstreamOrigin.length)}`;
            }
        }
        return headers;
    }
    handleUpgrade(req, client, head) {
        const upstreamPort = this.getUpstreamPort();
        if (upstreamPort === null || !Number.isInteger(upstreamPort) || upstreamPort < 1) {
            client.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
            client.destroy();
            return;
        }
        const upstream = netConnect({ host: '127.0.0.1', port: upstreamPort });
        let connected = false;
        upstream.on('connect', () => {
            connected = true;
            const upstreamAuthority = `127.0.0.1:${upstreamPort}`;
            const headers = this.requestHeaders(req, upstreamPort);
            headers.connection = 'Upgrade';
            headers.upgrade = typeof req.headers.upgrade === 'string' && req.headers.upgrade !== '' ? req.headers.upgrade : 'websocket';
            const lines = [`${req.method ?? 'GET'} ${req.url ?? '/'} HTTP/1.1`];
            for (const [name, value] of Object.entries(headers)) {
                if (value === undefined)
                    continue;
                if (Array.isArray(value)) {
                    for (const item of value)
                        lines.push(`${name}: ${String(item)}`);
                }
                else {
                    lines.push(`${name}: ${String(value)}`);
                }
            }
            upstream.write(lines.join('\r\n') + '\r\n\r\n');
            if (head.length > 0)
                upstream.write(head);
            upstream.pipe(client);
            client.pipe(upstream);
            void upstreamAuthority;
        });
        upstream.on('error', () => {
            if (!connected && client.writable) {
                client.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
            }
            client.destroy();
        });
        client.on('error', () => upstream.destroy());
        client.on('close', () => upstream.destroy());
        upstream.on('close', () => client.destroy());
    }
}
