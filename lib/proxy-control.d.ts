import { type LockState, type ProxyState } from './shared.js';
/** Default state directory: <DSH_HOME or ~/.dsh>/lan-entry. */
export declare function defaultStateDir(): string;
export interface ProxyControllerOptions {
    /** Directory holding upstream.json / proxy.json; defaults to defaultStateDir(). */
    stateDir?: string;
    listenHost?: string;
    /** Path of the built daemon script; defaults to lan-proxy.js next to this module. */
    daemonScript?: string;
    /** Node/Electron executable used to spawn the daemon; defaults to process.execPath. */
    execPath?: string;
}
/** Probe 127.0.0.1:<port> for the daemon's own status answer. */
export declare function probeProxy(port: number, timeoutMs?: number): Promise<boolean>;
export declare class ProxyController {
    readonly stateDir: string;
    private readonly listenHost;
    private readonly daemonScript;
    private readonly execPath;
    private lastError;
    private queue;
    constructor(options?: ProxyControllerOptions);
    private scriptPath;
    private enqueue;
    private readProxyFile;
    /** Remember the CURRENT upstream port for the daemon (best effort, port only). */
    setUpstreamPort(port: number | null): void;
    /** Persisted lock state; defaults to unlocked on the default fixed port. */
    readLock(): LockState;
    /**
     * Persist the auto-start lock. When locked, the fixed port is remembered and
     * validated; when unlocked, the remembered port is kept so the form can
     * prefill it. The file holds only the boolean and port, never the token.
     */
    setLock(locked: boolean, rawPort?: unknown): LockState;
    /** Live daemon state: running only when proxy.json points at a responding daemon. */
    status(): Promise<ProxyState>;
    /** Start (or restart on another port) the detached daemon. */
    start(rawPort: number): Promise<ProxyState>;
    /** Stop the daemon (if alive) and release its fixed port. Idempotent. */
    stop(): Promise<ProxyState>;
    private spawnDaemon;
    private stopNow;
}
