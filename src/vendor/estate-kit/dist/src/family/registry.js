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
import { SITE_MARKS } from "../marks/marks.js";
/** The family order. It does not rank the sites: it runs from places, to the people in them, to who governs and what it costs, to everyday records. */
export const FAMILY = [
    {
        key: "ukplaces", name: "UK Places", domain: "ukplaces.co.uk", tier: "signed", about: "Local data, place by place",
        ...SITE_MARKS.ukplaces,
        related: ["ukdemographics", "ukelections", "ukcouncils"]
    },
    {
        key: "ukdemographics", name: "UK Demographics", domain: "ukdemographics.co.uk", tier: "network", about: "Population and projections",
        ...SITE_MARKS.ukdemographics,
        related: ["ukelections", "ukplaces", "asylumstats"]
    },
    {
        key: "ukelections", name: "UK Elections", domain: "ukelections.co.uk", tier: "network", about: "Election forecasts and results",
        ...SITE_MARKS.ukelections,
        related: ["ukdemographics", "ukcouncils", "ukplaces"]
    },
    {
        key: "ukcouncils", name: "UK Councils", domain: "ukcouncils.co.uk", tier: "signed", about: "Council finances and services",
        ...SITE_MARKS.ukcouncils,
        related: ["ukcounciltax", "aidoge", "ukelections"]
    },
    {
        key: "ukcounciltax", name: "UK Council Tax", domain: "ukcounciltax.co.uk", tier: "signed", about: "Council tax bands and bills",
        ...SITE_MARKS.ukcounciltax,
        related: ["ukcouncils", "aidoge", "ukplaces"]
    },
    {
        key: "aidoge", name: "AI DOGE", domain: "aidoge.co.uk", tier: "standalone", about: "Public body spending records",
        ...SITE_MARKS.aidoge,
        related: ["ukcouncils", "ukcounciltax", "ukelections"]
    },
    {
        key: "asylumstats", name: "Asylum Stats", domain: "asylumstats.co.uk", tier: "standalone", about: "Asylum spending, dispersal and routes",
        ...SITE_MARKS.asylumstats,
        related: ["ukdemographics", "ukplaces", "ukcouncils"]
    },
    {
        key: "ukfoodhygiene", name: "UK Food Hygiene Ratings", domain: "ukfoodhygiene.co.uk", tier: "network", about: "Food hygiene ratings",
        ...SITE_MARKS.ukfoodhygiene,
        related: ["ukplaces", "ukcouncils", "ukschoolholidaydates"]
    },
    {
        key: "ukschoolholidaydates", name: "UK School Holiday Dates", domain: "ukschoolholidaydates.co.uk", tier: "network", about: "School term dates",
        ...SITE_MARKS.ukschoolholidaydates,
        related: ["ukplaces", "ukcouncils", "ukfoodhygiene"]
    }
];
export const FAMILY_KEYS = FAMILY.map(s => s.key);
/** The publisher, as the smallest line that is still true. `position` is added only where a site asks for it. */
export const PUBLISHER = {
    name: "Tom Pickup",
    url: "https://tompickup.co.uk/",
    /** From the ukelections footer (commit 4fe8b42, 10 September 2026): a site that claims independence says what its publisher is. */
    position: "a Lancashire county councillor and Reform UK member"
};
/**
 * The footer each site puts the block on: the computed colours of the footer element on the live
 * home page, light and dark, read on 2 December 2026. tests/family.test.ts holds the block's ink
 * and muted ink to WCAG AA on every one of these grounds.
 */
export const FOOTERS = {
    ukdemographics: { ground: "page", light: "#ffffff", dark: "#0f1317" },
    ukelections: { ground: "page", light: "#ffffff", dark: "#161b21" },
    asylumstats: { ground: "page", light: "#ffffff", dark: "#0f1317" },
    ukschoolholidaydates: { ground: "page", light: "#f5f6f7", dark: "#171c21" },
    ukcouncils: { ground: "ground", light: "#0f1317", dark: "#05080a" },
    ukplaces: { ground: "ground", light: "#0f1317", dark: "#05080a" },
    ukfoodhygiene: { ground: "ground", light: "#0f1317", dark: "#05080a" },
    ukcounciltax: { ground: "ground", light: "#0e4a36", dark: "#0e4a36", ink: "#f7f2e3", muted: "#bdc8b8" },
    aidoge: { ground: "ground", light: "#0e1a20", dark: "#070d11", ink: "#eef4f6" },
    tompickup: { ground: "ground", light: "#1b3035", dark: "#1b3035", ink: "#f7f4eb", muted: "#c5d1d0" }
};
/**
 * The heading over the block: "Sister sites", the word six of the sites already use, and on the
 * publisher's own site "Public data sites" (Tom's decision 1 of 17 December 2026, pull request 45).
 */
export const TITLES = {
    family: "Sister sites",
    publisher: "Public data sites"
};
/**
 * The two groups of the family footer, in order, with their sites in order: the names and the
 * order tompickup.co.uk publishes on its projects page (PROJECT_GROUPS, src/data/projects.ts,
 * origin/main 25d79231), with "and" for "&". UK Council Tax, not on that page, sits beside UK
 * Councils. Public money and democracy first (Tom's decision 3 of 17 December 2026, pull
 * request 45). Every family site is in exactly one group; tests/family.test.ts holds it.
 */
export const FAMILY_GROUPS = [
    { id: "money", name: "Public money and democracy", sites: ["ukelections", "ukcouncils", "ukcounciltax", "aidoge", "asylumstats"] },
    { id: "places", name: "Places and everyday life", sites: ["ukplaces", "ukdemographics", "ukfoodhygiene", "ukschoolholidaydates"] }
];
/**
 * The one line each site is described by in the full footer: a run of words from the site's own
 * published title, meta description or footer, in sentence case, at most six words, no figure,
 * no coverage word, nothing ranked or loaded, no dash, no full stop (docs/family-footer/STANDARD.md
 * section 6). `source` says where the words were read. If a site changes its words, the line
 * follows at the next kit release.
 */
export const FAMILY_LINES = {
    ukelections: { line: "Forecasts, results and backtests", source: "ukelections src/pages/index.astro line 67, meta description (62c9b99)" },
    ukcouncils: { line: "Find and compare councils", source: "ukcouncils src/pages/index.astro line 29, title (7fbe621)" },
    ukcounciltax: { line: "Bands, bills and local precepts", source: "ukcounciltax src/pages/index.astro line 29, title (d8c5d87)" },
    aidoge: { line: "Public body spending in England", source: "aidoge-site src/pages/index.astro line 55, title (0139f76)" },
    asylumstats: { line: "Asylum spending, dispersal and route data", source: "asylumstats src/layouts/BaseLayout.astro line 206, footer (24c015a)" },
    ukplaces: { line: "Local data, clearly sourced", source: "ukplaces src/components/SiteFooter.astro line 13, footer tagline (90e75b9)" },
    ukdemographics: { line: "Population and projections", source: "ukdemographics src/pages/index.astro, title (dccfc50)" },
    ukfoodhygiene: { line: "Food hygiene rating checker", source: "ukfoodhygiene site/src/pages/index.astro line 37, title (a4070f1)" },
    ukschoolholidaydates: { line: "School term dates and half terms", source: "schoolholidaysdates-site site/src/lib/copy.js line 19 (900d71e)" }
};
export const JOIN_KEY = { council: "gss", constituency: "pcon24" };
/** The site whose published registry the hub joins go through, and the two files they read. */
export const LINK_HUB = { site: "ukplaces", council: "/data/registry/places.json", constituency: "/data/registry/constituencies.json" };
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
export const LINK_RULES = {
    maxAgeDays: 60,
    isolatedTiers: ["standalone"],
    familyBlockOverridesTiers: true,
    nowhere: [{ name: "UK Public Contracts", domain: "ukpubliccontracts.co.uk", why: "anonymous until Tom decides otherwise; linked from nowhere (wave 2 preamble, 2 December 2026)" }],
    codeSuccession: { E08000038: ["E08000016"], E08000039: ["E08000019"] },
    minUrls: 100
};
const place = (label) => ({ kind: "council", path: "/places/{slug}/", join: { via: "hub", shared: true }, label });
/**
 * Page types, joins and wording. The wording of a link to a page type is the same on every site that
 * links to it. Where wave 1 sites worded the same link differently, UK Elections' words are kept
 * (its pull request 239, src/lib/sisterLinks.ts), then UK Councils' (pull request 79) for the
 * UK Demographics pages under a place, then UK Council Tax's (pull request 119) for UK Elections pages.
 * The UK Food Hygiene words are new: no wave 1 site renders that link.
 */
export const SITE_LINKS = {
    ukplaces: {
        sitemaps: ["/sitemap.xml"],
        indexes: [{ path: LINK_HUB.council, shape: "ukplaces-places" }, { path: LINK_HUB.constituency, shape: "ukplaces-constituencies" }],
        pages: {
            place: place("The local-authority record for {name}, with codes and sources"),
            constituency: { kind: "constituency", path: "/constituencies/{slug}/", join: { via: "hub", shared: true }, label: "Official codes, local authorities and source records for {name}" }
        },
        links: {
            council: ["ukelections/council", "ukdemographics/place", "ukcouncils/council", "ukcounciltax/council", "ukfoodhygiene/council"],
            constituency: ["ukelections/constituency", "ukdemographics/constituency"]
        },
        onStale: "fail"
    },
    ukdemographics: {
        sitemaps: ["/sitemap.xml"],
        indexes: [],
        pages: {
            place: { kind: "council", path: "/places/{slug}/", join: { via: "hub", coverage: "ukdemographics", shared: true }, label: "Population, age and demographic profile of {name}" },
            pyramid: { kind: "council", path: "/places/{slug}/population-pyramid/", join: { via: "parent", parent: "place" }, label: "{name} population by age and sex, on UK Demographics" },
            change: { kind: "council", path: "/places/{slug}/population-change/", join: { via: "parent", parent: "place" }, label: "{name} population change from births, deaths and migration, on UK Demographics" },
            constituency: { kind: "constituency", path: "/constituencies/{slug}/", join: { via: "hub", coverage: "ukdemographics", shared: true }, label: "Population and demographic profile of {name}, with its local authorities" }
        }
    },
    ukelections: {
        sitemaps: ["/sitemap.xml"],
        indexes: [],
        pages: {
            council: { kind: "council", path: "/seats/{slug}/", join: { via: "hub", coverage: "ukelections" }, label: "{name}'s seats and results on UK Elections" },
            constituency: { kind: "constituency", path: "/seats/parliament/{slug}/", join: { via: "hub", shared: true }, label: "{name}: the seat and its results on UK Elections" }
        },
        links: {
            council: ["ukdemographics/place", "ukcouncils/council", "ukcounciltax/council", "ukplaces/place"],
            constituency: ["ukdemographics/constituency", "ukplaces/constituency"]
        },
        onStale: "drop"
    },
    ukcouncils: {
        sitemaps: ["/sitemap.xml"],
        indexes: [{ path: "/council-index.json", shape: "council-index" }],
        pages: {
            council: { kind: "council", path: "/councils/{slug}/", join: { via: "index", index: "/council-index.json", by: "ukplaces-slug" }, label: "Council tax bands in {name}, how Band D has changed and who sets each share" }
        },
        links: {
            council: ["ukelections/council", "ukdemographics/place", "ukdemographics/pyramid", "ukdemographics/change"]
        },
        onStale: "fail"
    },
    ukcounciltax: {
        sitemaps: ["/sitemap.xml"],
        indexes: [{ path: "/council-index.json", shape: "council-index" }],
        pages: {
            council: { kind: "council", path: "/councils/{slug}/ in England, /<nation>/{slug}/ elsewhere, as the index gives", join: { via: "index", index: "/council-index.json", by: "gss" }, label: "Council tax in {name}: bands, what makes up the bill and next steps" }
        },
        links: {
            council: ["ukcouncils/council", "ukplaces/place", "ukelections/council", "ukdemographics/place", "ukdemographics/pyramid", "ukdemographics/change"],
            constituency: ["ukelections/constituency", "ukdemographics/constituency"]
        },
        onStale: "fail"
    },
    ukfoodhygiene: {
        sitemaps: ["/sitemap-index.xml"],
        indexes: [],
        pages: {
            council: { kind: "council", path: "/councils/{slug}/", join: { via: "hub", coverage: "ukfoodhygiene" }, label: "Food hygiene ratings of food businesses in {name}" }
        }
    },
    ukschoolholidaydates: { sitemaps: ["/sitemap-index.xml"], indexes: [], pages: {} },
    aidoge: { sitemaps: [], indexes: [], pages: {} },
    asylumstats: { sitemaps: [], indexes: [], pages: {} }
};
