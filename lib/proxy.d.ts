import type { ProxyState } from './shared.js';
/** Typed proxy failure surfaced through the JSON routes. */
export declare class ProxyError extends Error {
    readonly code: string;
    constructor(code: string, message: string);
}
export type PortCheck = {
    ok: true;
    port: number;
} | {
    ok: false;
    code: string;
    message: string;
};
/** Validate a user supplied fixed port: integer 1..65535, never 0. */
export declare function validateFixedPort(value: unknown): PortCheck;
export interface FixedPortProxyOptions {
    /** Reads the CURRENT upstream port; null when the entry is not captured. */
    getUpstreamPort: () => number | null;
    /** Bind address while running; defaults to 0.0.0.0. */
    listenHost?: string;
    /** Local path answered without forwarding to identify this daemon. */
    identifyPath?: string;
}
/**
 * One fixed-port listener forwarding to a dynamically resolved loopback port.
 * start/stop are serialized through an internal queue so double clicks,
 * port switches and disposal never overlap.
 */
export declare class FixedPortProxy {
    private readonly getUpstreamPort;
    private readonly listenHost;
    private readonly identifyPath;
    private server;
    private boundPort;
    private lastError;
    private readonly sockets;
    private queue;
    constructor(options: FixedPortProxyOptions);
    /** Current proxy state snapshot. */
    get state(): ProxyState;
    private enqueue;
    /** Start listening on the fixed port, or restart when another port is requested. */
    start(rawPort: number): Promise<ProxyState>;
    /** Stop listening and release the port. Idempotent. */
    stop(): Promise<ProxyState>;
    private listen;
    private closeServer;
    private handleRequest;
    private rewriteOriginHeader;
    private rewriteRefererHeader;
    private copyRequestHeaders;
    private requestHeaders;
    private responseHeaders;
    private handleUpgrade;
}
