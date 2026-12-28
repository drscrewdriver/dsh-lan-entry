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
import type { IncomingMessage, ServerResponse } from 'node:http';
import { type EntryInfo } from './shared.js';
export { INFO_PATH, PROXY_LOCK_PATH, PROXY_START_PATH, PROXY_STOP_PATH, DEFAULT_FIXED_PORT } from './shared.js';
export type { EntryInfo, InfoResponse, LockState, ProxyActionResponse, ProxyState } from './shared.js';
export { FixedPortProxy, ProxyError, validateFixedPort } from './proxy.js';
export { ProxyController, defaultStateDir, probeProxy } from './proxy-control.js';
export declare const name = "dsh-lan-entry";
export declare const inject: readonly ['webServer'];
/** One entry contributed to the entry-url collection event. */
export interface EntryCandidate {
    label?: unknown;
    url?: unknown;
}
/** The slice of the Cordis host context this plugin needs. */
export interface HostContext {
    on(event: 'webserver/entry-url', listener: (baseUrl: string, entries: EntryCandidate[]) => void, options?: {
        global?: boolean;
    }): (() => void) | void;
    webServer: {
        register(route: {
            kind: 'exact';
            path: string;
            auth: 'required';
            handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
        }): (() => void) | void;
        getOrigin?(): string;
    };
    effect(setup: () => (() => void) | void, label?: string): unknown;
}
/** Optional second argument; only test seams are declared. */
export interface ApplyOptions {
    /** Override the LAN IPv4 address list reported to the client. */
    lanAddresses?: () => string[];
    /** Override the state directory holding upstream.json / proxy.json. */
    stateDir?: string;
    /** Override the built daemon entry script path. */
    daemonScript?: string;
    /** Override the executable used to spawn the daemon. */
    execPath?: string;
}
/**
 * Pick the first entry URL that carries a non-empty token and an explicit
 * port, and split it into the cached facts. Entries without a token, with an
 * unparsable URL, or without a usable port are ignored.
 * @param entries - entries appended to the webserver/entry-url event.
 * @returns the parsed facts, or undefined when no entry qualifies.
 */
export declare function parseEntry(entries: readonly EntryCandidate[] | undefined): EntryInfo | undefined;
/** Non-internal IPv4 addresses of this machine (link-local excluded). */
export declare function listLanAddresses(): string[];
/**
 * Mount the entry listener, the authenticated info route and the optional
 * detached reverse-proxy control routes. The daemon is intentionally left
 * running when this plugin effect is disposed, so it survives a host restart.
 * @param ctx - Cordis host context with the webServer service.
 * @param options - test seams only.
 */
export declare function apply(ctx: HostContext, options?: ApplyOptions): void;
