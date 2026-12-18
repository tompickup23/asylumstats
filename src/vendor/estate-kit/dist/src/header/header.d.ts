import type { Crumb, DoorPostcode, HeaderConfig, MenuSection } from "./types.js";
/** The door's postcode mode when a site sets none: the site's own list only, nothing sent. */
export declare const LOCAL: DoorPostcode;
export type { Crumb, DoorPostcode, HeaderConfig, HeaderDoor, MenuLink, MenuSection } from "./types.js";
/** The page path a link points at, for marking the current page: no hash, no query, one trailing slash. */
export declare function bare(href: string): string;
/** Thrown with every fault in the data at once, each on its own line. */
export declare class HeaderConfigError extends Error {
    problems: string[];
    constructor(problems: string[]);
}
/**
 * Every fault in the data, each naming where it is. Empty means the header can be drawn.
 * The rules: every link a path on the site with a label and a one line description; no
 * description carries a figure (it sits on every page with no source beside it); no dash used
 * as a dash; ids unique; the door says where a postcode goes; a `band` site is in the register
 * and a `plain` site is not, and draws nothing of the family.
 */
export declare function headerProblems(c: HeaderConfig): string[];
/** Throws a HeaderConfigError naming every fault, or returns the data. */
export declare function validateHeader<T extends HeaderConfig>(c: T): T;
/** The site's mark at header size: the register tile for a band site, its own SVG for a plain one, else nothing. */
export declare function headerMark(c: HeaderConfig, cls?: string): string;
export interface HeaderOptions {
    /** The page's path, which marks the current page and its section. */
    current: string;
    /** The id of the page's main element, the skip link's target. Default `main`. */
    main?: string;
}
/** The section that holds the current page, if any. */
export declare function currentSection(c: HeaderConfig, current: string): MenuSection | undefined;
/** The skip link and the header. Throws a HeaderConfigError on faulty data. */
export declare function headerHtml(c: HeaderConfig, o: HeaderOptions): string;
/**
 * What the door says under a postcode, before the reader does anything, for the site's mode:
 * `note` follows a full postcode as [words, link text, link address, words]; `part` follows an
 * outward code alone, which `lookup` never sends.
 */
export declare function postcodeNote(p?: DoorPostcode): {
    note: [string, string?, string?, string?];
    part?: string;
};
/** The door dialog, placed once per page after main. Data attributes carry what the script needs; no inline script. */
export declare function doorDialogHtml(c: HeaderConfig): string;
/**
 * The breadcrumb's steps, from the same data, so the crumb and the bar cannot disagree: Home,
 * then the current section (linked where it has a page), then the page's title. A page in no
 * section has Home and its title. The home page has none.
 */
export declare function headerCrumbs(c: HeaderConfig, current: string, title: string): Crumb[];
/** The breadcrumb as a named nav, for the top of main. */
export declare function crumbsHtml(crumbs: Crumb[]): string;
