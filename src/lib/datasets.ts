/**
 * The site's downloadable datasets, and the schema.org Dataset markup that describes them.
 *
 * Google Dataset Search reads Dataset markup and lists a dataset only when it can say who
 * made it, under what licence, and where to get it. Until October 2026 the place pages
 * declared a Dataset with no licence, no source and no download, and named its creator
 * by an @id that only the homepage defined, so on every place page the creator had no
 * name. This module is the one place those facts live.
 *
 * WHAT THE CSV MAY CONTAIN. Only columns that come from the Home Office regional and
 * local authority table, plus one rate derived from two of them. The combined
 * "all three pathways" total is left out on purpose: it adds a stock (people on asylum
 * support) to a flow (Homes for Ukraine arrivals), which county-directory.ts and
 * transform-routes.mjs both forbid. A download is the easiest place for that sum to
 * escape into someone else's chart.
 */
import ukRoutes from "../../data/raw/manifests/uk_routes.json";
import { ROUTES_RELEASE_DATE } from "./data-releases";
import { formatFindingDate } from "./finding-dates";
import { loadLocalRouteLatest, loadRouteDashboard } from "./route-data";
import { SITE_NAME, SITE_URL } from "./site-identity";

export const OGL_V3 = "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";

/** The site as a named organisation, inline, so a Dataset's creator always has a name. */
export const SITE_ORGANIZATION = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: SITE_URL
} as const;

const HOME_OFFICE = {
  "@type": "Organization",
  name: "Home Office",
  url: "https://www.gov.uk/government/organisations/home-office"
} as const;

/** One file of the Home Office quarterly release, as a source a Dataset is based on. */
function homeOfficeReleaseFile(sourceId: string, contents: string) {
  const file = ukRoutes.files.find((entry) => entry.sourceId === sourceId);
  return {
    "@type": "Dataset",
    name: `${ukRoutes.release}: ${contents}`,
    url: ukRoutes.releasePage,
    ...(file ? { sameAs: file.sourceUrl } : {}),
    creator: HOME_OFFICE,
    publisher: HOME_OFFICE,
    license: OGL_V3,
    ...(ROUTES_RELEASE_DATE ? { datePublished: ROUTES_RELEASE_DATE } : {})
  };
}

/** The Home Office release every local authority figure on the site comes from. */
export const HOME_OFFICE_LOCAL_AUTHORITY_SOURCE = homeOfficeReleaseFile(
  "local_immigration_groups",
  "regional and local authority data"
);

/**
 * The national figures on /national/, declared as the Dataset they are.
 *
 * Until November 2026 the page carried a WebPage node and nothing else, so the figures a
 * search engine could read on it had no source, no licence and no date. They come from
 * three files of the same Home Office release, named here by the tables the routes
 * transform reads: claims and initial decisions (Asy_D01, Asy_D02), people awaiting an
 * initial decision (Asy_D03) and people on asylum support with their accommodation
 * (Asy_D09). dateModified is the day that release was published, from the fetch manifest,
 * which is also the page's lastmod in the sitemap.
 */
export function buildNationalDataset() {
  const dynamics = loadRouteDashboard().nationalSystemDynamics;
  const quarter = {
    quarterLabel: dynamics.latestQuarter.quarterLabel ?? "the latest quarter",
    stockPeriodLabel: dynamics.latestQuarter.stockPeriodLabel ?? "the last day of that quarter"
  };
  const quarterEnd = dynamics.stockSeries.supportedAsylum.at(-1)?.periodEnd ?? null;
  const end = quarterEnd ? new Date(`${quarterEnd}T00:00:00Z`) : null;
  const quarterStart = end
    ? new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 2, 1)).toISOString().slice(0, 10)
    : null;
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": `${SITE_URL}/national/#dataset`,
    name: `UK asylum claims, decisions, backlog and support: national figures, ${quarter.quarterLabel}`,
    description:
      `National figures for the UK asylum system from the Home Office's ${ukRoutes.release}: ` +
      `asylum claims and initial decisions in ${quarter.quarterLabel}, and the number of people ` +
      `awaiting an initial decision, on asylum support and in hotel accommodation on ` +
      `${quarter.stockPeriodLabel}.`,
    url: `${SITE_URL}/national/`,
    isAccessibleForFree: true,
    license: OGL_V3,
    creator: SITE_ORGANIZATION,
    publisher: SITE_ORGANIZATION,
    isBasedOn: [
      homeOfficeReleaseFile("asylum_claims", "asylum claims and initial decisions (Asy_D01, Asy_D02)"),
      homeOfficeReleaseFile("asylum_awaiting_decision", "asylum claims awaiting an initial decision (Asy_D03)"),
      homeOfficeReleaseFile("asylum_support", "asylum seekers in receipt of support (Asy_D09)")
    ],
    ...(ROUTES_RELEASE_DATE ? { dateModified: ROUTES_RELEASE_DATE } : {}),
    ...(quarterStart && quarterEnd ? { temporalCoverage: `${quarterStart}/${quarterEnd}` } : {}),
    spatialCoverage: { "@type": "Country", name: "United Kingdom" },
    keywords: ["asylum claims", "asylum decisions", "asylum backlog", "asylum support", "asylum hotels"],
    variableMeasured: [
      "Asylum claims in the quarter",
      "Initial decisions on asylum claims in the quarter",
      "People awaiting an initial decision at the quarter end",
      "People on asylum support at the quarter end",
      "People on asylum support in hotel accommodation at the quarter end"
    ]
  };
}

export const LOCAL_AUTHORITY_CSV_PATH = "/data/local-authority-asylum-support.csv";
export const LOCAL_AUTHORITY_DATASET_ID = `${SITE_URL}/places/#dataset`;

const CSV_COLUMNS = [
  ["area_code", (a) => a.areaCode],
  ["area_name", (a) => a.areaName],
  ["region", (a) => a.regionName],
  ["country", (a) => a.countryName],
  ["snapshot_date", (a) => a.snapshotDate],
  ["supported_asylum", (a) => a.supportedAsylum],
  ["initial_accommodation", (a) => a.initialAccommodation],
  ["dispersal_accommodation", (a) => a.dispersalAccommodation],
  ["contingency_accommodation", (a) => a.contingencyAccommodation],
  ["other_accommodation", (a) => a.otherAccommodation ?? null],
  ["subsistence_only", (a) => a.subsistenceOnly],
  ["population", (a) => a.population],
  ["supported_asylum_per_10000", (a) => a.supportedAsylumRate]
] as const satisfies ReadonlyArray<readonly [string, (area: CsvArea) => string | number | null]>;

type CsvArea = ReturnType<typeof loadLocalRouteLatest>["areas"][number] & { otherAccommodation?: number };

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One row per local authority, in area code order, so diffs between releases are readable. */
export function buildLocalAuthorityCsv(): string {
  const areas = [...(loadLocalRouteLatest().areas as CsvArea[])].sort((a, b) => a.areaCode.localeCompare(b.areaCode));
  const lines = [CSV_COLUMNS.map(([name]) => name).join(",")];
  for (const area of areas) {
    lines.push(CSV_COLUMNS.map(([, pick]) => csvCell(pick(area))).join(","));
  }
  return `${lines.join("\n")}\n`;
}

/**
 * One council's figures, as on its page: one row per measure, each with what kind of
 * figure it is, its date and its source. Long rather than wide, because the page mixes a
 * stock (people at the quarter end) with a cumulative count (Homes for Ukraine arrivals),
 * and a row per measure lets each say which it is. There is no total of the two.
 */
export const placeCsvPath = (slug: string) => `/data/places/${slug}.csv`;

export const PLACE_CSV_COLUMNS = [
  "area_code", "area_name", "measure", "value", "kind", "as_at", "source_table", "source_edition", "source_url", "note"
] as const;

const PLACE_CSV_MEASURES: ReadonlyArray<{
  measure: string;
  pick: (area: CsvArea) => number | null | undefined;
  kind: string;
  note: string;
}> = [
  { measure: "supported_asylum", pick: (a) => a.supportedAsylum, kind: "people at the date", note: "People in receipt of asylum support under sections 4, 95 and 98" },
  { measure: "initial_accommodation", pick: (a) => a.initialAccommodation, kind: "people at the date", note: "" },
  { measure: "dispersal_accommodation", pick: (a) => a.dispersalAccommodation, kind: "people at the date", note: "" },
  { measure: "contingency_accommodation", pick: (a) => a.contingencyAccommodation, kind: "people at the date", note: "Temporary accommodation including hotels; a count of people, not of hotels" },
  { measure: "other_accommodation", pick: (a) => a.otherAccommodation ?? null, kind: "people at the date", note: "" },
  { measure: "subsistence_only", pick: (a) => a.subsistenceOnly, kind: "people at the date", note: "Cash support with no accommodation" },
  { measure: "population", pick: (a) => a.population, kind: "population estimate", note: "The population the Home Office prints in the same table" },
  { measure: "supported_asylum_per_10000", pick: (a) => a.supportedAsylumRate, kind: "rate derived by asylumstats.co.uk", note: "supported_asylum divided by population, times 10,000" },
  { measure: "afghan_resettlement_programme", pick: (a) => a.afghanProgrammePopulation, kind: "people at the date", note: "People in the area at the date, not a cumulative count of people resettled" },
  { measure: "homes_for_ukraine_arrivals", pick: (a) => a.homesForUkraineArrivals, kind: "cumulative arrivals to the date", note: "Arrivals since the scheme opened, excluding super sponsors; blank where the Home Office suppresses the count (fewer than 5 people, or secondary suppression)" }
];

/** The CSV behind /data/places/<slug>.csv, from the same area record the page reads. */
export function buildPlaceCsv(area: CsvArea): string {
  const file = ukRoutes.files.find((entry) => entry.sourceId === "local_immigration_groups");
  const lines = [PLACE_CSV_COLUMNS.join(",")];
  for (const row of PLACE_CSV_MEASURES) {
    lines.push([
      area.areaCode, area.areaName, row.measure, row.pick(area), row.kind, area.snapshotDate,
      "Reg_02", `${ukRoutes.release}, regional and local authority data`, file?.sourceUrl ?? ukRoutes.releasePage, row.note
    ].map((cell) => csvCell(cell as string | number | null | undefined)).join(","));
  }
  return `${lines.join("\n")}\n`;
}

/** The download, for a council page's Dataset node. */
export function placeCsvDistribution(slug: string) {
  return [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${SITE_URL}${placeCsvPath(slug)}` }];
}

/** The national dataset, described once and declared on /places/. */
export function buildLocalAuthorityDataset(description: string) {
  const { snapshotDate } = loadLocalRouteLatest();
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": LOCAL_AUTHORITY_DATASET_ID,
    name: `People on asylum support by UK local authority, ${formatFindingDate(snapshotDate)}`,
    description,
    url: `${SITE_URL}/places/`,
    isAccessibleForFree: true,
    license: OGL_V3,
    creator: SITE_ORGANIZATION,
    publisher: SITE_ORGANIZATION,
    isBasedOn: HOME_OFFICE_LOCAL_AUTHORITY_SOURCE,
    ...(ROUTES_RELEASE_DATE ? { dateModified: ROUTES_RELEASE_DATE } : {}),
    temporalCoverage: snapshotDate,
    spatialCoverage: { "@type": "Country", name: "United Kingdom" },
    keywords: ["asylum support", "contingency accommodation", "dispersal accommodation", "local authority"],
    variableMeasured: [
      "People on asylum support",
      "People in initial accommodation",
      "People in dispersal accommodation",
      "People in contingency accommodation (hotels and other sites)",
      "People receiving subsistence only",
      "Population",
      "People on asylum support per 10,000 population"
    ],
    measurementTechnique: "Count of people in receipt of support under sections 4, 95 and 98, as at the snapshot date",
    distribution: [
      {
        "@type": "DataDownload",
        encodingFormat: "text/csv",
        contentUrl: `${SITE_URL}${LOCAL_AUTHORITY_CSV_PATH}`
      }
    ]
  };
}

/**
 * The council file of employers named for illegal working, declared on /illegal-working/.
 * Built from the named lists (Open Government Licence) and, for the rate column, ONS local
 * units; the temporal coverage moves with the latest list in the mart.
 */
export const ILLEGAL_WORKING_DATASET_ID = `${SITE_URL}/illegal-working/#dataset`;

export function buildIllegalWorkingDataset(input: {
  description: string;
  csvPath: string;
  coverage: { from: string; to: string };
  listsUrl: string;
  listsTitle: string;
  businessSites: { title: string; url: string; published: string };
  modified: string;
}) {
  const ons = { "@type": "Organization", name: "Office for National Statistics", url: "https://www.ons.gov.uk/" };
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": ILLEGAL_WORKING_DATASET_ID,
    name: `Employers named for illegal working by UK council, ${input.coverage.from.slice(0, 4)} to ${input.coverage.to.slice(0, 4)}`,
    description: input.description,
    url: `${SITE_URL}/illegal-working/`,
    isAccessibleForFree: true,
    license: OGL_V3,
    creator: SITE_ORGANIZATION,
    publisher: SITE_ORGANIZATION,
    isBasedOn: [
      { "@type": "Dataset", name: input.listsTitle, url: input.listsUrl, creator: HOME_OFFICE, publisher: HOME_OFFICE, license: OGL_V3 },
      { "@type": "Dataset", name: input.businessSites.title, url: input.businessSites.url, creator: ons, publisher: ons, license: OGL_V3, datePublished: input.businessSites.published }
    ],
    dateModified: input.modified,
    temporalCoverage: `${input.coverage.from}/${input.coverage.to}`,
    spatialCoverage: { "@type": "Country", name: "United Kingdom" },
    keywords: ["illegal working", "civil penalty", "employers named", "local authority", "Home Office"],
    variableMeasured: [
      "Employers named by the Home Office for illegal working, by council",
      "Employers named in the last four lists",
      "Employers named in the last four lists per 10,000 business sites (derived)",
      "Value of the named penalties as published"
    ],
    measurementTechnique:
      "Every named list kept and counted once per penalty, placed in a council by the employer's published postcode through the ONS Postcode Directory",
    distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${SITE_URL}${input.csvPath}` }]
  };
}
