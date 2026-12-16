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
const W = `fill="#ffffff"`;
const W2 = `fill="#ffffff" fill-opacity="0.62"`;
const house = `<path d="M14 50V28L32 16l18 12v22H38V36H26v14z" ${W}/>`;
/** The family order. It does not rank the sites: it runs from places, to the people in them, to who governs and what it costs, to everyday records. */
export const FAMILY = [
    {
        key: "ukplaces", name: "UK Places", domain: "ukplaces.co.uk", tier: "signed", about: "Local data, place by place",
        deep: "#17201d",
        glyph: `<rect x="13" y="13" width="16" height="16" rx="3" fill="#f8ece1"/><rect x="35" y="13" width="16" height="16" rx="3" fill="#9b4f25"/><rect x="13" y="35" width="16" height="16" rx="3" fill="#9b4f25"/><rect x="35" y="35" width="16" height="16" rx="3" fill="#f8ece1"/><circle cx="32" cy="32" r="5.5" fill="#e8af7e"/>`,
        related: ["ukdemographics", "ukelections", "ukcouncils"]
    },
    {
        key: "ukdemographics", name: "UK Demographics", domain: "ukdemographics.co.uk", tier: "network", about: "Population and projections",
        deep: "#4338ca",
        glyph: [[24.5, 11, 6, W], [33.5, 11, 5, W2], [20.5, 20, 10, W], [33.5, 20, 9, W2], [16.5, 29, 14, W], [33.5, 29, 13, W2], [12.5, 38, 18, W], [33.5, 38, 17, W2], [9.5, 47, 21, W], [33.5, 47, 20, W2]]
            .map(([x, y, w, f]) => `<rect x="${x}" y="${y}" width="${w}" height="6.5" rx="1.2" ${f}/>`).join(""),
        related: ["ukelections", "ukplaces", "asylumstats"]
    },
    {
        key: "ukelections", name: "UK Elections", domain: "ukelections.co.uk", tier: "network", about: "Election forecasts and results",
        deep: "#6b5334",
        glyph: `<rect x="14" y="10" width="36" height="44" rx="5" ${W}/><path d="M24 25l16 16M40 25L24 41" stroke="#6b5334" stroke-width="6.5" stroke-linecap="round" fill="none"/>`,
        related: ["ukdemographics", "ukcouncils", "ukplaces"]
    },
    {
        key: "ukcouncils", name: "UK Councils", domain: "ukcouncils.co.uk", tier: "signed", about: "Council finances and services",
        deep: "#245b87", glyph: house,
        related: ["ukcounciltax", "aidoge", "ukelections"]
    },
    {
        key: "ukcounciltax", name: "UK Council Tax", domain: "ukcounciltax.co.uk", tier: "signed", about: "Council tax bands and bills",
        deep: "#0d6648",
        glyph: house,
        related: ["ukcouncils", "aidoge", "ukplaces"]
    },
    {
        key: "aidoge", name: "AI DOGE", domain: "aidoge.co.uk", tier: "standalone", about: "Public body spending records",
        deep: "#1c6e8a",
        glyph: `<rect x="12" y="34" width="8" height="18" rx="2" ${W}/><rect x="26" y="24" width="8" height="28" rx="2" ${W}/><rect x="40" y="14" width="8" height="38" rx="2" ${W}/>`,
        related: ["ukcouncils", "ukcounciltax", "ukelections"]
    },
    {
        key: "asylumstats", name: "Asylum Stats", domain: "asylumstats.co.uk", tier: "standalone", about: "Asylum spending, dispersal and routes",
        deep: "#2f5773",
        glyph: `<rect x="17" y="14" width="13" height="36" rx="2" ${W}/><rect x="34" y="27" width="13" height="23" rx="2" ${W2}/>`,
        related: ["ukdemographics", "ukplaces", "ukcouncils"]
    },
    {
        key: "ukfoodhygiene", name: "UK Food Hygiene Ratings", domain: "ukfoodhygiene.co.uk", tier: "network", about: "Food hygiene ratings",
        deep: "#1f5c4a",
        glyph: `<path d="M12 48V40h8v-6h8v-6h8v-6h8v-6h8v32z" ${W}/>`,
        related: ["ukplaces", "ukcouncils", "ukschoolholidaydates"]
    },
    {
        key: "ukschoolholidaydates", name: "UK School Holiday Dates", domain: "ukschoolholidaydates.co.uk", tier: "network", about: "School term dates",
        deep: "#8a5a10",
        glyph: `<rect x="10" y="12" width="44" height="42" rx="6" ${W}/><path d="M10 18a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v6H10z" ${W2}/>` +
            [[16, 30], [27.5, 30], [39, 30], [16, 41], [39, 41]].map(([x, y]) => `<rect x="${x}" y="${y}" width="9" height="8" rx="1.5" fill="#8a5a10"/>`).join("") +
            `<rect x="27.5" y="41" width="9" height="8" rx="1.5" fill="#8a5a10" fill-opacity="0.45"/>`,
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
/** The heading over the block. The publisher's own site lists its sites as what they are. */
export const TITLES = {
    family: "From the same publisher",
    publisher: "Public data sites"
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
