/**
 * The league data contract (docs/LEAGUE-TABLE.md section 4.10, as built). One plain object,
 * no functions, so the same object can be tested, diffed, exported to JSON and handed to the
 * string export by a site with no build step. Everything a reader sees is computed from it:
 * ranks and ties, bars, display strings, null text, scopes, titles, the caption, the CSV and
 * every share image.
 */
import type { SiteKey } from "../../generated/tokens.js";
/** A measure: a column a league can be ranked on. */
export type MeasureKind = "count" | "rate" | "share" | "money" | "score" | "change";
/** A column that is shown but never ranked. */
export type TextKind = "category" | "note";
export type ColumnKind = MeasureKind | TextKind;
export declare const MEASURE_KINDS: MeasureKind[];
export declare const isMeasure: (k: ColumnKind) => k is MeasureKind;
export interface LeagueSource {
    id: string;
    /** "Home Office" */
    publisher: string;
    /** "Illegal working civil penalties for UK employers" */
    title: string;
    /** "named lists", "Table 16" */
    table: string;
    /** The ISO date the figures describe: "2026-06-30". */
    edition: string;
    /** ISO date of publication, when known. */
    published?: string;
    url?: string;
    licence?: string;
    /** The whole sentence, when the fields above do not say it. Drawn in place of them. */
    line?: string;
    /** One short line for a share image, with the edition date in it: "Home Office, named illegal working penalty lists to 30 June 2026". */
    short?: string;
}
export interface LeagueColumn {
    key: string;
    /** Full heading: the CSV header and the accessible name. */
    label: string;
    /** The heading drawn, when the label is long. */
    short?: string;
    /** The unit or period line under the heading. */
    sub?: string;
    kind: ColumnKind;
    /** "£", "%", "per 10,000 business sites": printed in the heading, never in a cell. */
    unit?: string;
    /**
     * The most places a figure prints to: never more than the source publishes. With
     * `minDecimals` the part prints the fewest places, from `minDecimals` up to this, that keep
     * every two different ranks apart in the rows shown (docs/LEAGUE-TABLE.md section 4.14).
     * Without it every figure prints to exactly this many. Display only: no value changes.
     */
    decimals?: number;
    /** The fewest places a figure may print to. Default: `decimals`, so the places are fixed. */
    minDecimals?: number;
    /** Which way ranks run. Default higher (the most is first). */
    better?: "higher" | "lower";
    /** 1 is never hidden while ranked; 3 goes first as the width shrinks. */
    priority: 1 | 2 | 3;
    /** What the column counts, one sentence. Shown in the notes and on every image. */
    counts: string;
    /**
     * The measure as a noun phrase, for titles written by rule: "named illegal working
     * penalties", "average food hygiene rating". Required on a measure.
     */
    noun?: string;
    /** The period the measure covers, in words: "July 2025 to June 2026". */
    period?: string;
    basis: {
        basis: "published";
    } | {
        basis: "derived";
        from: string;
    };
    /** A LeagueSource id, when not the table's first source. */
    source?: string;
    /**
     * A narrow scale for a measure whose figures sit close together far from zero, such as an
     * average rating of 3.9 to 5 on a 0 to 5 scheme: each figure is drawn as a dot on the range
     * from `from` to `to`, both ends labelled, instead of a bar from zero, and the notes say the
     * scale does not start at zero. Every figure must lie inside it. Display only. Without it a
     * measure is drawn as a bar from zero, the default.
     *
     * `"league"` (0.9.2): the kit works the scale out: the lowest and highest figure in the whole
     * league, rounded outward to a round step (about a twentieth of the spread, never finer than
     * the printed places), so every scope page of the league shares one scale and a place's dot
     * sits in the same spot on each. docs/LEAGUE-TABLE.md section 4.15 says when to use it.
     */
    range?: {
        from: number;
        to: number;
    } | "league";
    /**
     * The sentence share images draw in place of `counts`, when `counts` is longer than an image
     * holds (0.9.2). Without it an image draws `counts`, cut at a sentence end if it must be, and
     * the build warns.
     */
    cardCounts?: string;
    /** Not ranked when column `of` is under `min`. `reason` is what the reader is told. */
    rankFloor?: {
        min: number;
        of: string;
        reason: string;
    };
    /** Reason code to words: { nr: "Not published", sup: "Suppressed" }. */
    nullReasons?: Record<string, string>;
}
export type Cell = number | string | null;
export interface LeagueRow {
    /** Stable: a GSS code, a slug. The map contract's place code (section 4.12). */
    id: string;
    name: string;
    href?: string;
    /** Filter and scope values by filter key: { region: "North West", nation: "England" }. */
    groups?: Record<string, string>;
    /** Other names search should find. */
    alias?: string[];
    cells: Record<string, Cell>;
    /** Column key to null reason code, for null cells. */
    why?: Record<string, string>;
    /**
     * The previous edition's value of each measure, for rank movement. Only where the
     * previous edition was published; a row absent from it has no movement.
     */
    prev?: Record<string, Cell>;
}
export interface LeagueFilter {
    /** The key in each row's groups. */
    key: string;
    label: string;
    /** The "every value" option: "All regions and nations". */
    all: string;
}
export interface LeagueTableData {
    /** A slug, unique on its page: the address prefix and the CSV name. */
    id: string;
    /** The site the league belongs to: its brand, its skin and its address on every image. */
    site: SiteKey;
    /** What one row is, in words. */
    unit: {
        one: string;
        many: string;
    };
    /** What is counted, one or two sentences. Drawn with the table and on every image. */
    counts: string;
    /** The measure the league is ranked on by default. */
    rankBy: string;
    /** Whether the rows are places (the default) or businesses and people. See LEVELS. */
    level?: "place" | "business";
    filters?: LeagueFilter[];
    columns: LeagueColumn[];
    /** In any order: the part sorts them. */
    rows: LeagueRow[];
    /** The first is the table's own. */
    sources: LeagueSource[];
    /** The previous edition, when rows carry prev. Without it no movement is drawn. */
    previous?: {
        edition: string;
        label: string;
    };
    notes?: {
        term: string;
        text: string;
    }[];
    /** The site's full CSV: works without script. */
    csvUrl?: string;
    /** "What this table is not", drawn above the table. */
    limits?: string[];
    /** The page address of the league, absolute path: "/tables/illegal-working/". */
    path: string;
}
/** A row's place on one measure. */
export interface Placing {
    /** Competition rank (1, 2, 2, 4), or null when the row is not ranked on the measure. */
    rank: number | null;
    /** How many other rows share the rank. */
    level: number;
    /** Why the row is not ranked, when it is not. */
    why?: string;
}
