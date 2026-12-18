/**
 * Every title, description and sentence a league prints, written by rule from the data, never
 * by hand. The rules (docs/league-table/DESIGN.md section 7):
 *
 * 1. Say the order, not a verdict: "most", "fewest", "highest", "lowest", never "best",
 *    "worst" or "top" (UK Food Hygiene, Tom's decision of 7 October 2026; present-check: no
 *    positive words in a headline, no moral words on a sister site).
 * 2. Say "of how many": a rank is printed with the number ranked.
 * 3. Ties are said: "level with one other", and a first ten that holds eleven rows says why.
 * 4. A title is at most 14 words and a sentence at most 25 (present-check card and sister
 *    site profiles); the build throws past that, so a long noun is caught, not wrapped.
 * 5. The measure's period goes in its own line, never squeezed into the title.
 */
import type { LeagueColumn, LeagueRow, LeagueTableData, Placing } from "./types.js";
import type { Scope } from "./scopes.js";
/** Which end of the measure comes first: "most" or "fewest", "highest" or "lowest". */
export declare function extreme(col: LeagueColumn, dir?: "best" | "worst"): string;
/** "most first", "lowest first". */
export declare const orderWords: (col: LeagueColumn, dir?: "best" | "worst") => string;
/** The unit noun with a scope: "councils", "councils in the North West". */
export declare function unitIn(data: Pick<LeagueTableData, "unit">, scope?: Scope): string;
/** The page title of a league or scope: "Councils in the North West by named illegal working penalties, most first". */
export declare function leagueTitle(data: LeagueTableData, scope?: Scope, key?: string, dir?: "best" | "worst"): string;
/** The short headline of a first n image: "Councils with the most named illegal working penalties". */
export declare function firstTitle(data: LeagueTableData, scope: Scope | undefined, key: string, dir: "best" | "worst"): string;
/**
 * The "of how many" line for a first n: "First 10 of 361 councils ranked". When ties take the
 * set past n it says so: "11 councils in the first 10 places: two share 10th".
 */
export declare function firstLine(data: LeagueTableData, rows: LeagueRow[], p: Map<string, Placing>, n: number, dir: "best" | "worst"): string;
/** "12th of 361 councils, level with one other", or why it is not ranked. */
export declare function standing(data: Pick<LeagueTableData, "unit">, pl: Placing | undefined, total: number): string;
/** The sentence for "your place": "Burnley is 12th of 361 councils for named illegal working penalties, level with one other." */
export declare function standingSentence(data: LeagueTableData, row: LeagueRow, pl: Placing | undefined, total: number, key?: string, scope?: Scope): string;
/** The movement words: "Up 3 places since 2025 to 2026", "No change", or "" when there is none to say. */
export declare function movementWords(m: number | null | undefined, previous?: {
    label: string;
}): string;
/** The longest a description may be: search results cut a meta description near 160 characters. */
export declare const DESCRIPTION_MAX = 160;
/**
 * The meta description of a league or scope page, by rule, at most 160 characters (0.9.2). An
 * either side page says where its place stands in the whole league rather than "ranked" twice.
 * Each candidate is a whole set of sentences, richest first; the first that fits is used, so
 * nothing is cut mid sentence.
 */
export declare function leagueDescription(data: LeagueTableData, scope: Scope | undefined, p: Map<string, Placing>, key?: string): string;
/** One line naming the source for an image or a caption: "Source: Home Office, Illegal working civil penalties, named lists, to 30 June 2026". */
export declare function sourceLine(data: LeagueTableData, key?: string, short?: boolean): string;
/** The value and unit for a sentence, or the null reason. */
export declare function valueWords(col: LeagueColumn, row: LeagueRow, nullWords: string): string;
