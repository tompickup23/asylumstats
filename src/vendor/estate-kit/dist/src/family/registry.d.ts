/**
 * The family register: the public data sites that share one publisher, in one fixed order, with the
 * words and the mark each is shown by wherever another site lists it. One source, so a site is
 * described the same way on every site that links to it.
 *
 * Names and domains: tokens.json `sites` where the site has a row there (tests/family.test.ts holds
 * the two together). UK Places has no token row yet, so its name and domain are its own
 * (ukplaces astro.config site, origin/main 912fe27).
 *
 * Marks: each site's own favicon drawing on the 64 unit grid, read 2 December 2026, redrawn on one
 * rule so nine marks read as a set: the tile is the site's deep accent and the glyph is white, with
 * a second tone at 62% white where the mark has two. UK Food Hygiene Ratings, UK Councils, UK Council
 * Tax and AI DOGE already draw their favicon this way. Sources:
 *   ukelections public/favicon.svg (bce932c), ukdemographics public/favicon.svg (71d5266),
 *   asylumstats public/favicon.svg (953599f), ukfoodhygiene site/public/favicon.svg (e129538),
 *   ukschoolholidaydates.co.uk/favicon.svg (read live), ukcouncils public/favicon.svg (33ebc70),
 *   ukcounciltax public/favicon.svg (cadba0e), aidoge-site public/favicon.svg (bf94ade),
 *   ukplaces public/uk-places-mark.svg (912fe27), which keeps its own four colours.
 *
 * `about` is a plain noun phrase of what the site holds, taken from the site's own footer or
 * description. It makes no coverage claim ("every", "all") and ranks nothing.
 */
export type FamilyKey = "ukplaces" | "ukdemographics" | "ukelections" | "ukcouncils" | "ukcounciltax" | "aidoge" | "asylumstats" | "ukfoodhygiene" | "ukschoolholidaydates";
/** A site that shows the block. The publisher's own site lists the family and is not in it. */
export type FamilyHost = FamilyKey | "tompickup";
/**
 * The attribution tier of a brand, from Reports `Website_Audits/brand_index.csv` (origin/main, read
 * 3 December 2026), column `attribution`. `signed` names Tom as publisher, `network` carries a quiet
 * network signature, `standalone` has no signature and no cross links. The tiers were recommended in
 * `UK_Brand_Identity_Review_2026-10-05.md` section 1 and are applied to links as `LINK_RULES` says.
 */
export type Tier = "signed" | "network" | "standalone";
export interface FamilySite {
    key: FamilyKey;
    name: string;
    domain: string;
    /** The attribution tier (brand_index.csv). The link rule reads it in one place, src/links/rules.ts. */
    tier: Tier;
    about: string;
    /** The tile: the site's deep accent. */
    deep: string;
    /** The glyph, on the 64 unit grid, drawn over the tile. */
    glyph: string;
    /** The three sites a reader of this one most plausibly wants next, in order. */
    related: [FamilyKey, FamilyKey, FamilyKey];
}
/** The family order. It does not rank the sites: it runs from places, to the people in them, to who governs and what it costs, to everyday records. */
export declare const FAMILY: readonly FamilySite[];
export declare const FAMILY_KEYS: FamilyKey[];
/** The publisher, as the smallest line that is still true. `position` is added only where a site asks for it. */
export declare const PUBLISHER: {
    readonly name: "Tom Pickup";
    readonly url: "https://tompickup.co.uk/";
    /** From the ukelections footer (commit 4fe8b42, 10 September 2026): a site that claims independence says what its publisher is. */
    readonly position: "a Lancashire county councillor and Reform UK member";
};
export interface FamilyFooter {
    /** `page`: the footer follows the page theme and the block reads the kit's text tokens. `ground`: the footer stays dark in both themes and the block reads the kit's ground tokens. */
    ground: "page" | "ground";
    /** The footer's background in the light and the dark theme. */
    light: string;
    dark: string;
    /** The footer's own ink, where it is not the kit's. */
    ink?: string;
    /** Its own muted ink, where the live footer has one. Without one the styles mix it from the ink. */
    muted?: string;
}
/**
 * The footer each site puts the block on: the computed colours of the footer element on the live
 * home page, light and dark, read on 2 December 2026. tests/family.test.ts holds the block's ink
 * and muted ink to WCAG AA on every one of these grounds.
 */
export declare const FOOTERS: Record<FamilyHost, FamilyFooter>;
/**
 * The heading over the block: "Sister sites", the word six of the sites already use, and on the
 * publisher's own site "Public data sites" (Tom's decision 1 of 17 December 2026, pull request 45).
 */
export declare const TITLES: Record<"family" | "publisher", string>;
/**
 * The two groups of the family footer, in order, with their sites in order: the names and the
 * order tompickup.co.uk publishes on its projects page (PROJECT_GROUPS, src/data/projects.ts,
 * origin/main 25d79231), with "and" for "&". UK Council Tax, not on that page, sits beside UK
 * Councils. Public money and democracy first (Tom's decision 3 of 17 December 2026, pull
 * request 45). Every family site is in exactly one group; tests/family.test.ts holds it.
 */
export declare const FAMILY_GROUPS: readonly {
    id: "money" | "places";
    name: string;
    sites: readonly FamilyKey[];
}[];
/**
 * The one line each site is described by in the full footer: a run of words from the site's own
 * published title, meta description or footer, in sentence case, at most six words, no figure,
 * no coverage word, nothing ranked or loaded, no dash, no full stop (docs/family-footer/STANDARD.md
 * section 6). `source` says where the words were read. If a site changes its words, the line
 * follows at the next kit release.
 */
export declare const FAMILY_LINES: Record<FamilyKey, {
    line: string;
    source: string;
}>;
/** What a page is about, and the code it is joined on: a council by its GSS code, a 2024 Westminster constituency by its PCON24 code. */
export type PageKind = "council" | "constituency";
export declare const JOIN_KEY: Record<PageKind, "gss" | "pcon24">;
/**
 * How a page of a target site is found for a code.
 * `hub`: through the UK Places registry (`LINK_HUB`). The slug is the one the registry records for
 *   that site (`coverage`), the registry's own slug (`shared`), or both; where both give an address in
 *   the target's sitemap they must be the same address.
 * `index`: through the target's own published index, by GSS code or by UK Places slug.
 * `parent`: a page under another page type of the same site, with the same slug. Linked only when
 *   the parent page is linked and the deeper address is in the sitemap.
 */
export type PageJoin = {
    via: "hub";
    coverage?: FamilyKey;
    shared?: boolean;
} | {
    via: "index";
    index: string;
    by: "gss" | "ukplaces-slug";
} | {
    via: "parent";
    parent: string;
};
export interface PageType {
    kind: PageKind;
    /** The address pattern on the site; `{slug}` is the slug the join gives. For an index join the index gives the address and this is documentation. */
    path: string;
    join: PageJoin;
    /** The words of a link to this page; `{name}` is the name of the place or seat. Plain, no ranking, no dash. */
    label: string;
}
export type IndexShape = "ukplaces-places" | "ukplaces-constituencies" | "council-index";
export interface SiteLinking {
    /** The files the snapshot step reads: one GET each, a sitemap index followed to its children on the same origin. */
    sitemaps: string[];
    indexes: {
        path: string;
        shape: IndexShape;
    }[];
    /** The page types other sites may link to, by name. */
    pages: Record<string, PageType>;
    /** When this site consumes links: the targets each kind of its pages links to, in the order shown, as `site/page type`. */
    links?: Partial<Record<PageKind, `${FamilyKey}/${string}`[]>>;
    /**
     * What this site's build does with a snapshot past `LINK_RULES.maxAgeDays`. `fail` stops the build;
     * `drop` renders the pages with no sister links and warns once. The site's tests fail past the limit
     * either way. UK Elections drops, so a stale snapshot never strands its nightly polling publish.
     */
    onStale?: "fail" | "drop";
}
/** The site whose published registry the hub joins go through, and the two files they read. */
export declare const LINK_HUB: {
    readonly site: "ukplaces";
    readonly council: "/data/registry/places.json";
    readonly constituency: "/data/registry/constituencies.json";
};
/**
 * The rules every generated or rendered link obeys.
 *
 * `maxAgeDays` is the one age limit (60 days, set on 3 December 2026 and confirmed by Tom on 13 December 2026;
 * wave 1 used 45 at UK Places, 60 at UK Elections, 90 at UK Council Tax and none at UK Councils).
 *
 * `isolatedTiers`: a site in one of these tiers is neither linked to nor linked from. As written on
 * 4 November 2026 (R242, R259) and restated in the wave 2 preamble, 2 December 2026: Asylum Stats
 * and AI DOGE (standalone). This holds for every link a page's own content carries.
 *
 * `familyBlockOverridesTiers`: Tom's ruling of 13 December 2026 on plan decision 1. The family block
 * (the footer of `familyFooterHtml`) lists every family site on every host, Asylum Stats and AI DOGE
 * included, so a link inside that block is not held to the isolated tiers. Nothing else changes: a
 * link anywhere else on the page still is, and no block may link to a `nowhere` site.
 *
 * `nowhere`: sites outside the family that no page links to at all.
 *
 * `codeSuccession`: GSS codes reissued for the same council, new code to old. Both are tried, and only
 * one may match. The Barnsley and Sheffield (Boundary Changes) Order 2024 (SI 1328/2024) reissued both
 * codes from 1 April 2025 (Office for National Statistics, Code History Database, June 2026, Changes
 * table, as recorded in ukplaces src/data/registry/gss-predecessors.json at 912fe27).
 *
 * `minUrls`: a sitemap that lists fewer page addresses than this is treated as a failed read
 * (UK Elections and UK Councils, wave 1).
 */
export declare const LINK_RULES: {
    readonly maxAgeDays: 60;
    readonly isolatedTiers: readonly Tier[];
    readonly familyBlockOverridesTiers: true;
    readonly nowhere: readonly [{
        readonly name: "UK Public Contracts";
        readonly domain: "ukpubliccontracts.co.uk";
        readonly why: "anonymous until Tom decides otherwise; linked from nowhere (wave 2 preamble, 2 December 2026)";
    }];
    readonly codeSuccession: Readonly<Record<string, readonly string[]>>;
    readonly minUrls: 100;
};
/**
 * Page types, joins and wording. The wording of a link to a page type is the same on every site that
 * links to it. Where wave 1 sites worded the same link differently, UK Elections' words are kept
 * (its pull request 239, src/lib/sisterLinks.ts), then UK Councils' (pull request 79) for the
 * UK Demographics pages under a place, then UK Council Tax's (pull request 119) for UK Elections pages.
 * The UK Food Hygiene words are new: no wave 1 site renders that link.
 */
export declare const SITE_LINKS: Record<FamilyKey, SiteLinking>;
