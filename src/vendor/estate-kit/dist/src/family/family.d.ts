/**
 * The family block: the publisher's other sites at the foot of a page, and the smallest line that
 * names the publisher. Markup only, as a string, so an Astro site, a Python build and a hand written
 * page all take the same block. No inline style and no script, so a strict CSP needs nothing added.
 */
import { type FamilyHost, type FamilyKey, type FamilySite } from "./registry.js";
export interface FamilyOptions {
    /**
     * `related` (the default) puts the host's three related sites first and the rest in family order.
     * `family` keeps the family order, so a site sits in the same place on every page of the estate.
     */
    order?: "related" | "family";
    /** `full` shows each site's few words. `compact` shows marks and names only. */
    density?: "full" | "compact";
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
}
/** The sites a host lists, in the order it lists them. A host never lists itself. */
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
/** The block. A `nav` landmark named by its heading, one list, one link per site, then the publisher line. */
export declare function familyFooterHtml(host: FamilyHost, o?: FamilyOptions): string;
/**
 * The rules that differ by host: the ink of a site whose footer has its own colours. Where the live
 * footer has no muted ink the rule mixes one from the ink. Written into family.css below its marker;
 * tests/family.test.ts holds the file to this string.
 */
export declare function familyHostCss(): string;
