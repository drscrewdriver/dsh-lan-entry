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
import { type EntryInfo } from './shared.js';
export { INFO_PATH } from './shared.js';
export type { EntryInfo, InfoResponse } from './shared.js';
export declare const name = "dsh-lan-entry";
export declare const inject: readonly ['webServer'];
/** One entry contributed to the entry-url collection event. */
export interface EntryCandidate {
    label?: unknown;
    url?: unknown;
}
/** Minimal request shape the route handler reads. */
export interface RouteRequest {
    method?: string;
}
/** Minimal response shape the route handler writes. */
export interface RouteResponse {
    writeHead(status: number, headers?: Record<string, string | number>): unknown;
    end(chunk?: string): unknown;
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
            handler: (req: RouteRequest, res: RouteResponse) => void | Promise<void>;
        }): (() => void) | void;
        getOrigin?(): string;
    };
    effect(setup: () => (() => void) | void, label?: string): unknown;
}
/**
 * Pick the first entry URL that carries a non-empty token and an explicit
 * port, and split it into the cached facts. Entries without a token, with an
 * unparsable URL, or without a usable port are ignored.
 * @param entries - entries appended to the webserver/entry-url event.
 * @returns the parsed facts, or undefined when no entry qualifies.
 */
export declare function parseEntry(entries: readonly EntryCandidate[] | undefined): EntryInfo | undefined;
/**
 * Mount the entry listener and the authenticated info route.
 * @param ctx - Cordis host context with the webServer service.
 */
export declare function apply(ctx: HostContext): void;
