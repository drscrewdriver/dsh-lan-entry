/** Token-free shared constants and wire types for the host and client halves. */
export const PLUGIN_ID = 'dsh-lan-entry';
export const INFO_PATH = '/api/dsh-lan-entry/info';
export const PROXY_START_PATH = '/api/dsh-lan-entry/proxy/start';
export const PROXY_STOP_PATH = '/api/dsh-lan-entry/proxy/stop';
export const PROXY_LOCK_PATH = '/api/dsh-lan-entry/proxy/lock';
export const NAMESPACE = 'dsh-lan-entry';
/** Default fixed port for the optional reverse proxy (the classic dsh web port). */
export const DEFAULT_FIXED_PORT = 34568;
/** Listen address used while the optional reverse proxy is running. */
export const PROXY_LISTEN_HOST = '0.0.0.0';
/** Internal path answered by the proxy daemon for liveness detection. */
export const PROXY_STATUS_PATH = '/__dsh_lan_entry_proxy/status';
/** Identity string returned by the daemon's status path. */
export const PROXY_APP_ID = 'dsh-lan-entry-proxy';
/** File names under the plugin state directory (never contain the token). */
export const UPSTREAM_STATE_FILE = 'upstream.json';
export const PROXY_STATE_FILE = 'proxy.json';
export const PROXY_ERROR_FILE = 'proxy-error.json';
/** Persisted lock: when locked, host startup auto-starts the proxy on `port`. */
export const LOCK_STATE_FILE = 'lock.json';
