/**
 * The attribution tier rule for links, in one place. Every part of the link generator (the
 * snapshot, the build and the rendered check) asks this module, and this module reads only the
 * register's data (`tier`, `LINK_RULES`), so a ruling is a data change.
 */
import { type FamilyKey } from "../family/registry.js";
export declare const isFamilyKey: (key: string) => key is FamilyKey;
/** The family site or the linked nowhere site a host belongs to, `www.` ignored. */
export declare function siteForHost(host: string): {
    key: FamilyKey;
} | {
    nowhere: string;
} | null;
/** Where on a page a link sits: in the page's own content, or inside the family block (the footer every host carries). */
export type LinkPlace = "page" | "family-block";
/**
 * Why a page on `from` may not link to a page on `to` (a family key or a domain), or null when it may.
 * A site linking to itself is not a sister link and is never refused here. Inside the family block the
 * isolated tiers do not apply (`LINK_RULES.familyBlockOverridesTiers`); a linked nowhere site is refused everywhere.
 */
export declare function linkRefusal(from: string, to: string, place?: LinkPlace): string | null;
export declare const mayLink: (from: string, to: string) => boolean;
/** The sites a snapshot may read: every family site some other site may link to. */
export declare const linkableSites: () => FamilyKey[];
