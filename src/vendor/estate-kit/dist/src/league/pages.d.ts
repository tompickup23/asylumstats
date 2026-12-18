/**
 * One league, its scopes declared once, and everything a site needs for each scope: the
 * page's address, title, description, the table HTML and its share images, named so a
 * new edition gets new image addresses (link previews cache by address). Pure and
 * deterministic: the same data and declarations give the same pages and the same SVG.
 */
import type { LeagueTableData } from "./types.js";
import { type Scope, type ScopeDecl } from "./scopes.js";
import { type LeagueHtmlOptions, type ScopeLink } from "./html.js";
import { type CardTheme, type LeagueCard, type LeagueFormat, type LeagueTemplate } from "./cards.js";
export interface LeagueImageRule {
    template: LeagueTemplate;
    formats: LeagueFormat[];
    themes: CardTheme[];
    /** Which scopes take it. Default every scope but near. */
    scopes?: Scope["kind"][];
    key?: string;
    n?: number;
}
/** What a scope page gets unless the site says otherwise: the first ten in every format and
 * theme on each league and group or peer scope, and each place's own window (square and
 * link preview, dark) on its near scope. The bottom template is off: on a measure where more is worse it reads as a
 * "worst 10", which is a site's decision. */
export declare const DEFAULT_IMAGES: LeagueImageRule[];
export interface LeagueImage {
    /** Address of the PNG, under the scope's page: /leagues/councils/north-west/top-og-dark-2026-06-30.png. */
    href: string;
    /** The same address ending .svg. */
    svgHref: string;
    card: LeagueCard;
}
/** An image a rule asked for that could not be drawn honestly, with the reason. */
export interface SkippedImage {
    template: LeagueTemplate;
    format: LeagueFormat;
    theme: CardTheme;
    reason: string;
}
export interface LeaguePage {
    scope: Scope;
    path: string;
    title: string;
    description: string;
    /** The link preview image: top (or place for a near scope) in og, dark. */
    og?: LeagueImage;
    images: LeagueImage[];
    /** Images a rule asked for that the data cannot fill: every row tied, nothing ranked. */
    skipped: SkippedImage[];
    links: ScopeLink[];
    /**
     * What the build should hear (0.9.2): text an image had to leave out of its description, and
     * measures whose bars from zero would all look alike. leaguePages also prints each once.
     */
    warnings: string[];
}
export interface LeaguePagesOptions {
    images?: LeagueImageRule[];
    /** Turn on images of business level rows (off by default; Tom's decision). */
    allowBusinesses?: boolean;
    /** Which scopes get tabs on every page: default the league and group scopes. */
    linkKinds?: Scope["kind"][];
    /** Build only scopes whose id is one of these or starts with one (the tabs still list every scope). */
    only?: string[];
    /** Keep the warnings on each page's `warnings` and print nothing. */
    quiet?: boolean;
}
/** Every page of a league: one per declared scope. */
export declare function leaguePages(data: LeagueTableData, decls: ScopeDecl[], o?: LeaguePagesOptions): LeaguePage[];
/** The table HTML for one page, with its scope tabs and image links filled in. */
export declare function leaguePageHtml(data: LeagueTableData, page: LeaguePage, o?: Omit<LeagueHtmlOptions, "scope" | "scopeLinks" | "images">): string;
/**
 * What an image shows, in words, from its template, the places it draws and the league's own
 * noun (0.9.2): "First 9 councils", "This council and those either side", "This council's figure".
 */
export declare function imageWords(data: Pick<LeagueTableData, "unit">, card: Pick<LeagueCard, "template" | "places">): string;
/**
 * The links to a page's images, each labelled by what it shows and its format, unique within the
 * list (0.9.2): two images of one template and format on different measures add the measure, and
 * any still alike are numbered.
 */
export declare function imageLinks(data: LeagueTableData, images: LeagueImage[]): {
    label: string;
    href: string;
}[];
