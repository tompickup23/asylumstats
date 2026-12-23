/**
 * The family block: the publisher's other sites at the foot of a page, and the smallest line that
 * names the publisher. Markup only, as a string, so an Astro site, a Python build and a hand written
 * page all take the same block. No inline style and no script, so a strict CSP needs nothing added.
 */
import { type FamilyHost, type FamilyKey, type FamilySite } from "./registry.js";
export { FAMILY, FAMILY_GROUPS, FAMILY_KEYS, FAMILY_LINES, PUBLISHER, TITLES, type FamilyKey, type FamilyHost, type FamilySite } from "./registry.js";
export type FamilyVariant = "full" | "compact" | "line";
export interface FamilyOptions {
    /**
     * `full` (default): two groups, each site with its mark, its name and its one line, the
     * reader's own site in its place and said in words. `compact`: the same groups and names, no
     * marks and no lines, for a footer that is already full. `line`: one sentence of names, no
     * groups, the reader's own site left out, for a footer of two or three links.
     * docs/family-footer/STANDARD.md section 5.
     */
    variant?: FamilyVariant;
    /** @deprecated since the page frame: use `variant`. `full` and `compact` map to the variants of the same name. */
    density?: "full" | "compact";
    /** @deprecated since the page frame: the block keeps one order on every site, the groups'. Ignored. */
    order?: "related" | "family";
    /** `name` is "Published by Tom Pickup". `position` adds what the publisher is. `none` leaves the line out. */
    sign?: "name" | "position" | "none";
    /** A page of record on another site for the thing this page is about, by site: the link goes there instead of to the home page. */
    to?: Partial<Record<FamilyKey, string>>;
    /** The heading over the block, when the default does not suit the host. */
    title?: string;
    /** Heading level, 2 to 4. A footer inside a page with its own h2 sections usually wants 2. */
    level?: 2 | 3 | 4;
    /** A suffix for the heading id, when a page carries the block twice. */
    id?: string;
    /**
     * Sites the host leaves out, by key (0.9.1): Asylum Stats names no AI DOGE. Never the host
     * itself, which stays marked in its place. A group whose every site is left out loses its
     * heading and its list.
     */
    exclude?: readonly FamilyKey[];
}
/**
 * The groups a host shows, in order, each site flagged where it is the host. The same on every
 * site, less any site the host excludes; a group left with no site is dropped (0.9.1).
 */
export declare function familyGroups(host: FamilyHost, exclude?: readonly FamilyKey[]): {
    id: string;
    name: string;
    sites: (FamilySite & {
        here: boolean;
    })[];
}[];
/**
 * The sites other than the host, in the related or the family order. The block no longer reads
 * this (it lists the groups, familyGroups); kept for a caller that wants the others.
 */
export declare function familySites(host: FamilyHost, order?: "related" | "family"): FamilySite[];
/** The mark as a standalone SVG: the tile and its glyph on the 64 unit grid. Decorative, so hidden from assistive technology. */
export declare function familyMark(key: FamilyKey): string;
/**
 * The line that names the publisher. On the publisher's own site there is nothing to say.
 * The link carries rel="author", as the UK Demographics footer does (R684).
 */
export declare function publisherLine(host: FamilyHost, sign?: "name" | "position" | "none"): string;
/** WebSite structured data naming the publisher, for a site that has none. One script element's worth of JSON, no more than the footer says. */
export declare function publisherJsonLd(host: FamilyKey): string;
/**
 * The block: one `nav` named by its visible heading; in full and compact a list per group, each
 * named by its group name, with the reader's own site in its place, not a link, marked
 * `aria-current="true"` and "(this site)"; in line one sentence of the others. Then the publisher
 * line. No script, no inline style, no new window, no arrow.
 */
export declare function familyFooterHtml(host: FamilyHost, o?: FamilyOptions): string;
/**
 * The rules that differ by host: the ink of a site whose footer has its own colours. Where the live
 * footer has no muted ink the rule mixes one from the ink. Written into family.css below its marker;
 * tests/family.test.ts holds the file to this string.
 */
export declare function familyHostCss(): string;
