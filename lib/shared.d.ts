/** Token-free shared constants and wire types for the host and client halves. */
export declare const PLUGIN_ID = "dsh-lan-entry";
export declare const INFO_PATH = "/api/dsh-lan-entry/info";
export declare const PROXY_START_PATH = "/api/dsh-lan-entry/proxy/start";
export declare const PROXY_STOP_PATH = "/api/dsh-lan-entry/proxy/stop";
export declare const PROXY_LOCK_PATH = "/api/dsh-lan-entry/proxy/lock";
export declare const NAMESPACE = "dsh-lan-entry";
/** Default fixed port for the optional reverse proxy (the classic dsh web port). */
export declare const DEFAULT_FIXED_PORT = 34568;
/** Listen address used while the optional reverse proxy is running. */
export declare const PROXY_LISTEN_HOST = "0.0.0.0";
/** Internal path answered by the proxy daemon for liveness detection. */
export declare const PROXY_STATUS_PATH = "/__dsh_lan_entry_proxy/status";
/** Identity string returned by the daemon's status path. */
export declare const PROXY_APP_ID = "dsh-lan-entry-proxy";
/** File names under the plugin state directory (never contain the token). */
export declare const UPSTREAM_STATE_FILE = "upstream.json";
export declare const PROXY_STATE_FILE = "proxy.json";
export declare const PROXY_ERROR_FILE = "proxy-error.json";
/** Persisted lock: when locked, host startup auto-starts the proxy on `port`. */
export declare const LOCK_STATE_FILE = "lock.json";
/** Entry information derived from the single dsh web entry URL. */
export interface EntryInfo {
    /** Listening port parsed from the entry URL, or null when unknown. */
    port: number | null;
    /** Process launch token from the entry URL's token query parameter. */
    token: string | null;
    /** Complete entry URL including the token. */
    url: string | null;
    /** Scheme + host + port of the entry URL. */
    origin: string | null;
}
/** Runtime state of the optional fixed-port reverse proxy. */
export interface ProxyState {
    /** True only while the proxy is listening. */
    running: boolean;
    /** Fixed port the proxy is listening on, or null when stopped. */
    port: number | null;
    /** Bind address while running (currently 0.0.0.0), else null. */
    host: string | null;
    /** Last listen failure message, cleared on a successful start. */
    error: string | null;
}
/** Persisted lock state: the fixed port and whether startup should auto-start the proxy. */
export interface LockState {
    /** True when desktop startup should bring the proxy up without a manual click. */
    locked: boolean;
    /** Remembered / locked fixed port (validated 1..65535). */
    port: number;
}
/** JSON payload returned by GET /api/dsh-lan-entry/info. */
export interface InfoResponse extends EntryInfo {
    /** True only after a dsh web entry with both a token and a port was captured. */
    available: boolean;
    /** Current reverse-proxy status (stopped until the user starts it). */
    proxy: ProxyState;
    /** Non-internal IPv4 addresses of this machine, for stable LAN entry URLs. */
    lanAddresses: string[];
    /** Default fixed port offered by the settings form. */
    defaultFixedPort: number;
    /** Persisted auto-start lock state. */
    lock: LockState;
}
/** JSON payload returned by the proxy start/stop routes. */
export interface ProxyActionResponse {
    ok: boolean;
    proxy?: ProxyState;
    lanAddresses?: string[];
    defaultFixedPort?: number;
    /** Present after lock changes or when a locked start/stop is refused. */
    lock?: LockState;
    error?: {
        code: string;
        message: string;
    };
}
