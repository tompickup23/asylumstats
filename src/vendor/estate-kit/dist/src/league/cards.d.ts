/**
 * League share images: the same league data and the same brand signature as the page, drawn
 * as SVG with real font metrics and rasterised by resvg, with no hand work. The signature
 * (docs/league-table/DESIGN.md section 5): the accent rule along the top, the head band on
 * the estate's social ground with the lockup and the title in the display serif, rank
 * numerals in the serif with the first three in the accent, one bar on the ranked measure,
 * and the footer rule with the mark, the domain in the accent on the left and the source on
 * the right, which is the estate post card grammar (clawd briefings/uk-network-brand/
 * BRAND-SYSTEM-2026-08-23.md section 5b). A light image is the page in light: the head band
 * stays on the ground and the rows sit on paper. A dark image keeps the band on the ground and
 * sets the rows on the dark scheme's raised surface, so the band is a shape in both.
 *
 * Templates: top (the first n), bottom (the first n the other way, places only by default),
 * place (a place with the rows either side), versus (two places), stat (one place's figure
 * and rank, with every ranked place as a tick). Formats: square 1080x1080, portrait
 * 1080x1350, story 1080x1920 (content kept inside the story safe area) and og 1200x630.
 *
 * Type floors, checked on every image: at 1080 wide no text under 30 px and no place name or
 * figure under 36 px; at 1200 wide (og, shown at about half size in a link preview) no text
 * under 22 px and no name or figure under 28 px.
 */
import { type SiteKey } from "../../generated/tokens.js";
import type { LeagueTableData } from "./types.js";
import type { Scope } from "./scopes.js";
export type LeagueFormat = "square" | "portrait" | "story" | "og";
export type LeagueTemplate = "top" | "bottom" | "place" | "versus" | "stat";
export type CardTheme = "dark" | "light";
export declare const LEAGUE_FORMATS: LeagueFormat[];
export declare const LEAGUE_TEMPLATES: LeagueTemplate[];
/**
 * `nameRow`, where set, is the size names and figures are drawn at, two steps only: a name that
 * would not fit on its one line at it drops to `minRow` (and past that ends with an ellipsis).
 * Tom's decision 14 (17 December 2026): 40 px on the square, 36 px only when a name would wrap.
 */
interface Fmt {
    W: number;
    H: number;
    pad: number;
    rule: number;
    min: number;
    minRow: number;
    nameRow?: number;
    title: number;
    safeTop: number;
    safeBottom: number;
    cols: number;
}
export declare const FORMATS: Record<LeagueFormat, Fmt>;
export interface CardRequest {
    template: LeagueTemplate;
    format: LeagueFormat;
    theme?: CardTheme;
    /** The measure. Default the league's rankBy. */
    key?: string;
    /** The league or one scope of it. */
    scope?: Scope;
    /** First n for top and bottom. Default 10 (og 10 in two columns). */
    n?: number;
    /** The place for place and stat. */
    place?: string;
    /** The two places for versus. */
    versus?: [string, string];
    /** Business or person level rows may only be drawn when this is set (Tom's decision; off by default). */
    allowBusinesses?: boolean;
}
export interface LeagueCard {
    template: LeagueTemplate;
    format: LeagueFormat;
    theme: CardTheme;
    svg: string;
    width: number;
    height: number;
    title: string;
    alt: string;
    /** The measure drawn (0.9.2). */
    key: string;
    /**
     * How many places the image draws (0.9.2): a first n can draw fewer than n when ties or a long
     * title leave no room, so a label names what is drawn, never what was asked for.
     */
    places: number;
    /** Text the head had no room for, cut at a sentence end (0.9.2). Empty when every line is whole. */
    dropped: string[];
}
/**
 * A source line in as few lines as fit, never breaking a date ("27 September 2026") or a table
 * number, and balanced so two lines are of a length rather than one long and one stub.
 */
export declare function wrapSource(s: string, maxW: number, size: number): string[];
/**
 * A head line fitted to two lines (0.9.2): a strong line shrinks to the floor first; past that the
 * line is cut after its last whole sentence that fits, never inside one, and what is left out is
 * returned so the build can say so. A first sentence too long for two lines may take a third.
 */
export declare function fitLine(s: string, w: number, size: number, floor: number, weight: number): {
    lines: string[];
    size: number;
    dropped: string;
};
export declare function leagueCard(data: LeagueTableData, rq: CardRequest): LeagueCard;
/** Every way an image breaks the grammar, the type floors or contrast, as sentences. Empty when sound. */
export declare function leagueCardErrors(card: LeagueCard, site: SiteKey): string[];
/** The file name of an image: "top-square-dark". */
export declare const cardName: (c: Pick<LeagueCard, "template" | "format" | "theme">) => string;
export {};
