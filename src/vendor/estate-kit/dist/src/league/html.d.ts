import type { LeagueTableData } from "./types.js";
import { column } from "./rank.js";
import type { Scope } from "./scopes.js";
export interface ScopeLink {
    label: string;
    path: string;
    current?: boolean;
}
export interface LeagueHtmlOptions {
    /** The scope this page shows. Default: every row. */
    scope?: Scope;
    /** Links to the other leagues from the same figures, drawn as a row of tabs under the title. */
    scopeLinks?: ScopeLink[];
    /**
     * The heading level of the title. Default 2. 1 (0.10.0) when the league is the page itself,
     * its title the page's one H1, as on UK Council Tax's ranked pages under the band.
     */
    level?: 1 | 2 | 3;
    /** The measure shown first. Default the league's rankBy. */
    measure?: string;
    /** Where the cut line falls, the "first n" share images' n. Default 10; 0 for none. */
    cut?: number;
    /** Share images of this view, already rendered: label and address. */
    images?: {
        label: string;
        href: string;
    }[];
    /** The image of a place's own view: a pattern with {slug}, from the near scope. */
    placeImage?: string;
    /** The near scope's address pattern with {slug}, for "open this place's view". */
    placePath?: string;
    /** Draw the site lockup in the head. Default true, or false when `underBand` is set. */
    brand?: boolean;
    /**
     * The table sits directly under the site header band (one band per screen, decided 17 December
     * 2026): the root carries data-ek-under-band and the head joins the header, with no rule, lockup
     * or radius of its own. A site may set the attribute itself instead. Share images keep the lockup.
     */
    underBand?: boolean;
    /** Prototype only: which design direction's markup. */
    look?: "record" | "standings" | "podium";
}
/** The league as HTML. Pure: the same data and options give the same string. */
export declare function leagueHtml(data: LeagueTableData, o?: LeagueHtmlOptions): string;
/** The plain words a row's standing reads as, for a place page beside the league: "12th of 361 councils, level with one other". */
export declare function standingFor(data: LeagueTableData, id: string, key?: string, scope?: Scope): string;
export { column };
