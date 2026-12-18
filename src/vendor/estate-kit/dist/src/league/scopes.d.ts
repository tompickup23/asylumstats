/**
 * Scopes: one dataset, many leagues. A site declares its scopes once; each scope gets rows,
 * ranks among those rows, an address, a title, a description and its share images, all by
 * rule. Kinds:
 *
 * all: every row, the national league.
 * group: one league per value of a row group, ranked within it ("councils in the North
 *   West", "towns in Burnley"). The same kind serves a region, a nation, a county and a
 *   parent place: the site puts the value in each row's groups.
 * peers: named sets of rows, each with its own source, ranked within the set (a council
 *   and its statistical neighbours). The site supplies the sets; the kit never infers peers.
 * near: for each ranked row, the rows within `n` places either side in the parent league.
 *   Ranks stay the parent's: it is a window on the league, not a league of its own.
 *
 * Every scope carries the place codes of its rows, so the maps part can draw the same set.
 */
import type { LeagueRow, LeagueTableData } from "./types.js";
export type ScopeDecl = {
    kind: "all";
} | {
    kind: "group";
    key: string;
    /** The address segment, default the key: /leagues/councils/<segment>/<value>/. */
    segment?: string;
    /** Values with fewer rows than this get no scope page. Default 2. */
    min?: number;
    /** Only these values, when a site wants a few. */
    only?: string[];
    /**
     * When the value names a kind of row, not a place: the plural noun for each value, used
     * in place of the league's unit ("Shire district": "shire districts"), so titles read
     * "Shire districts by Band D council tax", not "Councils in Shire district".
     */
    units?: Record<string, string>;
} | {
    kind: "peers";
    segment?: string;
    sets: {
        id: string;
        name: string;
        ids: string[];
        source: string;
    }[];
} | {
    kind: "near";
    n: number;
    segment?: string;
};
export interface Scope {
    /** Unique within the league: "all", "region/north-west", "near/burnley". */
    id: string;
    kind: ScopeDecl["kind"];
    /** The address of the scope's page. */
    path: string;
    /** "North West"; the place for near; the set's name for peers; "" for all. */
    name: string;
    /** "in the North West", "in Lancashire", "Burnley and its statistical neighbours": fits after the unit noun. */
    phrase: string;
    rows: LeagueRow[];
    /** Whether ranks are among these rows (true) or the parent league's (near). */
    ranksWithin: boolean;
    /** The place a near scope is about. */
    focus?: string;
    /** The filter key a group scope came from. */
    key?: string;
    /** Peer sets name their source. */
    source?: string;
    /** The rows' own plural noun, when a group names a kind of row (see units). */
    unit?: string;
}
export declare const withArticle: (v: string) => string;
export declare function scopesFor(data: LeagueTableData, decls: ScopeDecl[], key?: string): Scope[];
/** The scope's rows ranked: within the scope, or among the parent league for a near window. */
export declare function scopePlacings(data: LeagueTableData, scope: Scope, key?: string): Map<string, import("./types.ts").Placing>;
