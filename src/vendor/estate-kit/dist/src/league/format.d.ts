/**
 * Display strings, computed from a column's kind, unit and decimals (section 4.2). A cell
 * never carries its unit: the unit is in the heading. A column prints to one number of
 * places, so the figures line up on the point; that is formatting only, never a new value.
 */
import { type Cell, type LeagueColumn, type Placing } from "./types.js";
/**
 * The places a measure prints to for one set of shown rows (section 4.14): the fewest from
 * `minDecimals` to `decimals` at which no two different figures print alike. Equal figures
 * share a rank, so two different ranks never print the same value. `clash` counts the pairs
 * of neighbouring figures that still print alike at `decimals` (the source's own places):
 * the caller then says so in words. Every figure keeps its value; only the print changes.
 */
export declare function placesFor(col: LeagueColumn, cells: Cell[]): {
    places: number;
    clash: number;
};
/** The column with its places fixed for these rows, and the words owed when figures still print alike. */
export declare function fitPlaces<C extends LeagueColumn>(col: C, cells: Cell[]): C & {
    clashWords?: string;
};
/** U+2212, the true minus sign, used on screen and on images; speech gets "minus". */
export declare const MINUS = "\u2212";
/** A measure's value as printed, or null for a null cell (the caller prints the reason). */
export declare function show(col: LeagueColumn, cell: Cell | undefined): string | null;
/** The same value for speech: "minus 3" rather than a sign a screen reader may skip. */
export declare function spoken(col: LeagueColumn, cell: Cell | undefined): string | null;
/** The value with its unit, for a sentence or an image line: "£2,512", "12.4%", "17.2 per 10,000 business sites". */
export declare function withUnit(col: LeagueColumn, cell: Cell | undefined): string | null;
/** "=7" for a shared rank, "7" alone, "" when not ranked. */
export declare const rankText: (p: Placing | undefined) => string;
export declare function ordinal(n: number): string;
/** Small counts in words, larger ones as figures, as house style has it. */
export declare const countWord: (n: number) => string;
export declare const count: (n: number) => string;
/** "30 June 2026" from an ISO date; "June 2026" from a year and month. */
export declare function longDate(iso: string): string;
/** A slug for an address: lower case letters and digits joined by single hyphens. */
export declare const slug: (s: string) => string;
/** Search folding: accent, case and punctuation insensitive, "St." finds "St", "&" finds "and". */
export declare const fold: (s: string) => string;
/**
 * A round step for a scale's ends: the nearest of 1, 2, 2.5 and 5 times a power of ten to
 * `about`, and never finer than the places the measure prints to.
 */
export declare function roundStep(about: number, decimals?: number): number;
/**
 * The scale a measure's dots sit on, or undefined for a bar from zero (section 4.15). A declared
 * `{ from, to }` is used as given. `"league"` takes the lowest and highest figure in `rows`,
 * which every caller passes as the whole league, so each scope page of it shares the scale:
 * the ends are rounded outward to a round step of about a twentieth of the spread.
 */
export declare function rangeOf(col: LeagueColumn, rows: {
    cells: Record<string, Cell>;
}[]): {
    from: number;
    to: number;
} | undefined;
/** The league with every `range: "league"` worked out from its whole rows: the same scale on each scope page. */
export declare function withRanges<D extends {
    columns: LeagueColumn[];
    rows: {
        cells: Record<string, Cell>;
    }[];
}>(data: D): D;
/** A scale's end as labelled: the column's unit where it is a sign ("£2,250", "40%"), the places it needs. */
export declare function scaleEnd(col: LeagueColumn, v: number): string;
