/**
 * Honest ranks (principle 3): standard competition ranking (1, 2, =3, =3, 5), equal values
 * share a rank, a missing value is never ranked and never zero, a value under a stated floor
 * is not ranked, and a rank always belongs to one measure among the rows it was ranked in.
 * Everything here is pure, so the same function ranks the page, the CSV, every scope page and
 * every share image.
 */
import type { Cell, LeagueColumn, LeagueRow, LeagueTableData, Placing } from "./types.js";
export declare const num: (c: Cell | undefined) => number | null;
export declare function column(data: Pick<LeagueTableData, "columns">, key: string): LeagueColumn;
export declare const measures: (data: Pick<LeagueTableData, "columns">) => LeagueColumn[];
/** The words for a null cell: the row's reason code through the column's reasons, else "Not published". */
export declare function nullText(col: LeagueColumn, row: LeagueRow): string;
export declare const byName: (a: LeagueRow, b: LeagueRow) => number;
/**
 * Competition ranks of `rows` on one measure. `rows` is the league or one scope of it: a
 * rank is always among the rows given, which is what makes a scope its own league.
 */
export declare function placings(data: Pick<LeagueTableData, "columns">, rows: LeagueRow[], key: string, edition?: "now" | "prev"): Map<string, Placing>;
/** How many rows are ranked on a measure. */
export declare const rankedCount: (p: Map<string, Placing>) => number;
/**
 * Rows in league order on a measure: ranked rows by rank then name, then unranked rows by
 * name. `dir` "worst" reverses the ranked part only, so unranked rows stay last both ways.
 */
export declare function inOrder(data: Pick<LeagueTableData, "columns">, rows: LeagueRow[], key: string, dir?: "best" | "worst", p?: Map<string, Placing>): LeagueRow[];
/**
 * Places moved since the previous edition, on one measure, among the same rows: positive is
 * up the league. Null when the league has no previous edition, the row was not in it, or it
 * is not ranked in either. Never implied: a league without `previous` gets no movement.
 */
export declare function movement(data: Pick<LeagueTableData, "columns" | "previous">, rows: LeagueRow[], key: string, now?: Map<string, Placing>): Map<string, number | null>;
/**
 * The rows of the first `n` places, ties included: when two rows share tenth place both are
 * in the top ten, so a "top 10" may hold eleven rows and says so. From the other end with
 * "worst", where a block of tied rows also counts whole.
 */
export declare function firstPlaces(data: Pick<LeagueTableData, "columns">, rows: LeagueRow[], key: string, n: number, dir?: "best" | "worst"): LeagueRow[];
/** The checks a build runs. Throws with every problem. */
export declare function assertLeague(data: LeagueTableData): void;
/**
 * What a build should hear about but need not stop for (0.9.2): a measure drawn as bars from
 * zero whose figures sit so close together, far from zero, that every bar is about the same
 * length. Such a measure wants `range: "league"` (docs/LEAGUE-TABLE.md section 4.15).
 */
export declare function leagueWarnings(data: LeagueTableData): string[];
