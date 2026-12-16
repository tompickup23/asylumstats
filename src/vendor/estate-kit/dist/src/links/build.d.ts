/**
 * The build step: no network. Joins a consuming site's pages to its sister sites' pages through the
 * snapshot, and returns one links file for that site.
 *
 * A council is joined on its GSS code, a constituency on its PCON24 code; a slug is used only as
 *   the hub or an index records it for that code. Reissued codes (`LINK_RULES.codeSuccession`) are
 *   tried too, and only one may match.
 * A link is written only when its address is in the target's sitemap in the snapshot.
 * Two different addresses passing for one page and one target is an error, and so is one code
 *   matching two hub records. Every such conflict is collected and the build throws once.
 * Every page and target with no link is listed with the reason.
 */
import { JOIN_KEY, type FamilyKey, type PageKind, type PageType } from "../family/registry.js";
import type { Snapshot } from "./snapshot.js";
export declare const LINKS_SCHEMA = "estate-kit-links/links/1";
/** A consuming site's pages, by kind: the page's own id (its slug on that site), its code, and the name a label uses. */
export type PagesInput = Partial<Record<PageKind, {
    id: string;
    code: string | null;
    name?: string;
}[]>>;
export interface Link {
    site: FamilyKey;
    type: string;
    url: string;
    label?: string;
}
export interface Unmatched {
    kind: PageKind;
    id: string;
    site: FamilyKey;
    type: string;
    reason: string;
}
export interface LinksFile {
    schema: typeof LINKS_SCHEMA;
    site: FamilyKey;
    snapshot: {
        taken: string;
        sha256: string | null;
    };
    counts: Partial<Record<PageKind, {
        pages: number;
    } & Record<string, number>>>;
    pages: Partial<Record<PageKind, Record<string, {
        code: string | null;
        links: Link[];
    }>>>;
    unmatched: Unmatched[];
}
export declare const REASONS: {
    readonly noCode: "the page has no code";
    readonly notInHub: "code not in the UK Places registry";
    readonly noSlug: "no slug recorded for this site";
    readonly notInSitemap: "address not in sitemap";
    readonly notInIndex: "no row for this page in the site's index";
    readonly parentMissing: "the page it sits under is not linked";
};
/** The codes tried for one code: itself, then any it replaced or that replaced it. */
export declare function codesFor(code: string): string[];
export interface BuildOptions {
    site: FamilyKey;
    snapshot: Snapshot;
    pages: PagesInput;
    /** sha256 of the snapshot file as written, recorded in the links file. */
    snapshotSha256?: string;
}
/** The targets a site links to, checked against the register and the tier rule. Throws on any target it may not have. */
export declare function targetsFor(site: FamilyKey): Record<PageKind, {
    site: FamilyKey;
    type: string;
    page: PageType;
}[]>;
export declare function buildLinks(o: BuildOptions): LinksFile;
/** The links for one page, in the order the register gives, or none. */
export declare function linksFor(file: LinksFile, kind: PageKind, id: string): Link[];
/** The name the register gives a site, for showing beside a link. */
export declare const siteName: (key: FamilyKey) => string;
export { JOIN_KEY };
