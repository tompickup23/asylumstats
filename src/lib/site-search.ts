import { getPlaceDirectory } from "./place-directory";
import { getPublicPlaceAreas } from "./site";
import { census2021Shares, getEthnicProjection } from "./ethnic-projections";
import { formatRatePer10k } from "./rate-format";
import { tableNationalities } from "./convictions-figures";
import { nationalityHref } from "./convictions-section";
import { HUB_HEADING, NATIONALITIES_PATH, nationalityProfiles } from "./nationality-pages";

export interface SiteSearchEntry {
  href: string;
  title: string;
  kind: "page" | "region" | "place";
  kicker: string;
  description: string;
  priority: number;
  // Area-specific fields for preview cards
  areaCode?: string;
  areaName?: string;
  regionName?: string;
  supportedAsylum?: number;
  supportedAsylumRate?: number | null;
  wbiNow?: number | null;
  wbi2051?: number | null;
  searchText: string;
}

const STATIC_PAGE_ENTRIES: SiteSearchEntry[] = [
  { href: "/illegal-working/", title: "Illegal working penalties", kind: "page", kicker: "Named penalties, by council",
    description: "What the Home Office publishes on illegal working penalties, issued and collected, and what it does not, with the council map.",
    priority: 100, searchText: "illegal working penalties fines employers civil penalty named penalties named lists right to work council map issued collected arrests" },
  // The convictions by nationality section (scope label justice_context). The words are the pages'
  // own titles and descriptions; tests/convictions-wiring.test.ts holds them to the section's copy rules.
  { href: "/convictions-by-nationality/", title: "Convictions by nationality", kind: "page", kicker: "Ministry of Justice release, 18 December 2026",
    description: "Conviction occasions on the Police National Computer by recorded nationality, 2020 to 2025: shares with ranges, an age and sex benchmark, per head trends and the faults in the release.",
    priority: 100, searchText: "convictions by nationality conviction occasions recorded nationality police national computer pnc ministry of justice moj foreign recorded share age and sex benchmark per head" },
  { href: "/tables/convictions-by-nationality/", title: "Convictions by recorded nationality and offence, 2020 to 2025", kind: "page", kicker: "Convictions by nationality",
    description: "Conviction occasions 2020 to 2025 by recorded nationality and offence, the number expected from age and sex, and the ratio between them on usable population measures.",
    priority: 95, searchText: "convictions by nationality full table conviction occasions recorded nationality offence ratio age and sex benchmark country of birth passport" },
  { href: "/asylum-seeker-crime/", title: "Asylum seeker crime", kind: "page", kicker: "Court cases this site has found",
    description: "UK court cases where a source says the offender had claimed asylum or was a refugee, by type of crime and by nationality. Not a crime rate.",
    priority: 100, searchText: "asylum seeker crime uk refugee crime court cases convicted convictions by type of crime by nationality sexual offences violence fraud drugs statistics" },
  { href: "/foreign-prisoners-by-nationality/", title: "Foreign prisoners by nationality", kind: "page", kicker: "Ministry of Justice, prison population",
    description: "People held in custody in England and Wales on one day, by recorded nationality and custody type.",
    priority: 95, searchText: "foreign prisoners by nationality prison population foreign nationals custody remand sentenced england and wales ministry of justice" },
  { href: "/cost/", title: "Asylum costs by town", kind: "page", kicker: "Cost and burden share",
    description: "Priced subtotals, missing costs and relative burden across every local authority.",
    priority: 118, searchText: "asylum costs town burden share taxpayers priced subtotal hotel rates csv" },
  {
    href: "/",
    title: "Home",
    kind: "page",
    kicker: "Overview",
    description: "Place-led homepage with the regional map, featured local authorities, and system reading rules.",
    priority: 120,
    searchText: "home overview places regions local authorities map system methodology sources"
  },
  {
    href: "/places/",
    title: "Places",
    kind: "page",
    kicker: "Region and place directory",
    description: "Browse regions, open place pages, and carry hotel visibility inside the local reading.",
    priority: 119,
    searchText: "places regions map local authorities supported asylum contingency hotel visibility place directory"
  },
  {
    href: "/national/",
    title: "National",
    kind: "page",
    kicker: "UK-wide totals",
    description: "UK-level totals across supported asylum, contingency accommodation, routes, demographics, and the public money surface.",
    priority: 118,
    searchText: "national uk-wide totals supported asylum contingency routes demographics money headline figures national overview united kingdom england"
  },
  {
    href: "/regional/",
    title: "Regional",
    kind: "page",
    kicker: "Regions and nations",
    description: "Nine English regions plus Scotland, Wales, and Northern Ireland with comparable pressure, money, and demographic readings.",
    priority: 113,
    searchText: "regional regions english regions scotland wales northern ireland nations regional pressure comparable readings nine regions"
  },
  {
    href: "/councils/",
    title: "Councils",
    kind: "page",
    kicker: "By council",
    description: "Local authority view of supported asylum and contingency accommodation, with named-hotel evidence layered on each council page.",
    priority: 114,
    searchText: "councils local authorities council accommodation supported asylum contingency named hotels council pages by-council view"
  },
  {
    href: "/spending/",
    title: "Spending",
    kind: "page",
    kicker: "Money trail",
    description: "Contracts, suppliers and public money rows, with disclosed values, contractual control and scrutiny estimates kept separate rather than collapsed into one total.",
    priority: 117,
    searchText: "spending true cost money asylum costs billion departments suppliers contracts routes money trail expenditure budget annual report accounts"
  },
  {
    href: "/entities/",
    title: "Entities",
    kind: "page",
    kicker: "Suppliers and contractors",
    description: "Profiles of the suppliers, contractors, and corporate vehicles attached to the public asylum money trail and the named hotel estate.",
    priority: 115,
    searchText: "entities suppliers contractors providers corporate vehicles serco mears clearsprings prime providers contractors profiles ownership"
  },
  {
    href: "/compare/",
    title: "Compare",
    kind: "page",
    kicker: "Advanced place explorer",
    description: "Advanced compare surface for filtered local-authority views once the map and region directory are clear.",
    priority: 111,
    searchText: "compare advanced places local authorities pressure supported asylum contingency explorer filters"
  },
  {
    href: "/routes/",
    title: "Routes",
    kind: "page",
    kicker: "National chapters",
    description: "Official route families, stock-flow logic, trend charts, and national system context.",
    priority: 116,
    searchText: "routes national route families small boats asylum trend charts backlog support appeals returns"
  },
  {
    href: "/findings/",
    title: "Findings",
    kind: "page",
    kicker: "Published investigations",
    description: "Every published investigation: data-backed findings with full source citations across spending, routes, demographics, backlog, accountability, crime, SEND, and social care.",
    priority: 115,
    searchText: "findings investigations research analysis published findings data-backed evidence citations spending routes demographics backlog accountability crime send social care pressure"
  },
  {
    href: "/news/",
    title: "News",
    kind: "page",
    kicker: "Dated pieces",
    description: "News on asylum figures and announcements, newest first, each linking on to the explainer or table that stays current.",
    priority: 112,
    searchText: "news latest this week announcement new figures release day asylum news"
  },
  {
    href: "/about/",
    title: "About",
    kind: "page",
    kicker: "Who runs the site",
    description: "Who runs asylumstats, where its figures come from, how they are checked, corrections, reuse and contact.",
    priority: 103,
    searchText: "about who runs it author publisher contact corrections licence reuse cite open government licence"
  },
  {
    href: "/releases/",
    title: "Releases",
    kind: "page",
    kicker: "Update diary",
    description: "Release log tracking when national tables, local authority data, and the site itself moved.",
    priority: 110,
    searchText: "releases update diary freshness chronology release log"
  },
  {
    href: "/sources/",
    title: "Sources",
    kind: "page",
    kicker: "Source ledger",
    description:
      "Source inventory showing what evidence is in scope, which regional feeds are worth mining, and where historic backfill and archive-only hotel leads live.",
    priority: 108,
    searchText:
      "sources source ledger evidence scope source inventory regional migration partnerships historic backfill archive nwrsmp workbooks dashboards migration observatory aida archived hotel map"
  },
  {
    href: "/methodology/",
    title: "Methodology",
    kind: "page",
    kicker: "Scope rules",
    description: "Editorial and data rules for route specificity, local relevance, and publishability.",
    priority: 109,
    searchText: "methodology scope rules route specificity local relevance publishability"
  },
  {
    href: "/cited-by/",
    title: "Cited by",
    kind: "page",
    kicker: "Where our figures are used",
    description: "News outlets and other bodies that have cited asylumstats as a source, with the figures they used and our check of each.",
    priority: 104,
    searchText: "cited by citations press media coverage daily express aol news used our figures source"
  },
  {
    href: "/glossary/",
    title: "Glossary",
    kind: "page",
    kicker: "Terms and definitions",
    description: "Definitions for every term, acronym, route family, and statutory framework used across the site.",
    priority: 105,
    searchText: "glossary terms definitions acronyms route families statutory frameworks asylum support contingency definitions"
  }
];

function buildPlaceDescription(
  supportedAsylum: number,
  supportedAsylumRate: number | null,
  contingencyAccommodation: number
): string {
  const rateLabel = supportedAsylumRate !== null ? `${formatRatePer10k(supportedAsylumRate)} per 10,000` : "rate not published";
  return `${supportedAsylum.toLocaleString()} on supported asylum, ${rateLabel}, ${contingencyAccommodation.toLocaleString()} in contingency accommodation.`;
}

/** A share for the search index: one decimal place, or null where there is none. */
const oneDecimal = (share: number | null | undefined): number | null =>
  share == null ? null : Number(share.toFixed(1));

export function getPublicSearchEntries(): SiteSearchEntry[] {
  const placeDirectory = getPlaceDirectory();
  const placeEntries = getPublicPlaceAreas().map((area) => {
    const ep = getEthnicProjection(area.areaCode);
    return {
    href: `/places/${area.areaName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}/`,
    title: area.areaName,
    kind: "place" as const,
    kicker: `${area.regionName} | ${area.countryName}`,
    description: buildPlaceDescription(
      area.supportedAsylum,
      area.supportedAsylumRate,
      area.contingencyAccommodation
    ),
    priority: Math.min(99, Math.max(20, Math.round(area.supportedAsylum / 40))),
    areaCode: area.areaCode,
    areaName: area.areaName,
    regionName: area.regionName,
    supportedAsylum: area.supportedAsylum,
    supportedAsylumRate: area.supportedAsylumRate,
    wbiNow: oneDecimal(census2021Shares(ep)?.white_british),
    wbi2051: oneDecimal(ep?.projections?.["2051"]?.white_british),
    searchText: [
      area.areaName,
      area.areaCode,
      area.regionName,
      area.countryName,
      "place",
      "local authority",
      "supported asylum",
      "contingency accommodation",
      "homes for ukraine",
      "afghan programme"
    ]
      .join(" ")
      .toLowerCase()
  };
  });
  const regionEntries = placeDirectory.regions.map((region) => ({
    href: region.regionPath,
    title: region.regionName,
    kind: "region" as const,
    kicker: `${region.countryName} region`,
    description: `${region.supportedAsylum.toLocaleString()} on supported asylum across ${region.publicPlaceCount.toLocaleString()} public place pages, with ${region.hotelLinkedPlaceCount.toLocaleString()} place pages already carrying hotel evidence.`,
    priority: 112,
    searchText: [
      region.regionName,
      region.countryName,
      "region",
      "regional map",
      "regional pressure",
      "supported asylum",
      "contingency accommodation",
      "hotel visibility",
      "place directory"
    ]
      .join(" ")
      .toLowerCase()
  }));

  // One "page" entry per recorded nationality, opening its own page or its view of the convictions table. The name comes
  // last in the title and the priority is low, so a search for a country still leads with the pages about
  // it, and no part of the UK is named, so a search for one does not match them.
  const nationalityEntries = tableNationalities().map((name) => ({
    href: nationalityHref(name),
    title: `Convictions by recorded nationality: ${name}`,
    kind: "page" as const,
    kicker: "Convictions by nationality",
    description: "Conviction occasions recorded under this nationality, 2020 to 2025, by offence, beside the number expected from age and sex.",
    priority: 15,
    searchText: `${name} convictions by recorded nationality conviction occasions offence`.toLowerCase()
  }));

  // The asylum system by nationality (scope label route_specific): the hub, and one entry per nationality
  // with a page. Above the convictions entry for the same country, below every static page.
  const asylumNationalityEntries = [
    {
      href: NATIONALITIES_PATH,
      title: HUB_HEADING,
      kind: "page" as const,
      kicker: "Home Office, Immigration system statistics",
      description: "Asylum claims, grant rates, people waiting, people on support and returns, for every nationality the Home Office names.",
      priority: 90,
      searchText: "asylum by nationality asylum claims by nationality grant rate by nationality asylum seekers by country of origin returns by nationality"
    },
    ...nationalityProfiles().map((p) => ({
      href: p.path,
      title: `${p.displayName}: asylum claims, decisions and returns`,
      kind: "page" as const,
      kicker: "Asylum by nationality",
      description: `Asylum claims, how people arrived, decisions, support, returns and detention for people recorded with ${p.displayName} nationality.`,
      priority: 20,
      searchText: `${p.displayName} ${p.name} asylum claims grant rate decisions returns detention nationality`.toLowerCase()
    }))
  ];

  const kindOrder: Record<SiteSearchEntry["kind"], number> = { page: 0, region: 1, place: 2 };

  return [...STATIC_PAGE_ENTRIES, ...asylumNationalityEntries, ...nationalityEntries, ...regionEntries, ...placeEntries].sort((left, right) => {
    if (left.kind !== right.kind) {
      return kindOrder[left.kind] - kindOrder[right.kind];
    }

    return right.priority - left.priority || left.title.localeCompare(right.title);
  });
}
