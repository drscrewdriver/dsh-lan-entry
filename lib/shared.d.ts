/** Token-free shared constants and wire types for the host and client halves. */
export declare const PLUGIN_ID = "dsh-lan-entry";
export declare const INFO_PATH = "/api/dsh-lan-entry/info";
export declare const NAMESPACE = "dsh-lan-entry";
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
/** JSON payload returned by GET /api/dsh-lan-entry/info. */
export interface InfoResponse extends EntryInfo {
    /** True only after a dsh web entry with both a token and a port was captured. */
    available: boolean;
}
