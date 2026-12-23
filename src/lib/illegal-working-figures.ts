/**
 * The illegal working section's figures, recorded once in the Estate Kit's figure record
 * (src/vendor/estate-kit, `defineFigures`) and built at build time from the two marts and
 * from official-figures.ts. No number here is typed: every value is read from
 * src/data/live/illegal-working-penalties.json (the named lists), the enforcement mart
 * (CP_02 and the activity note), PENALTY_DEBT_COLLECTED (written answer UIN 48370),
 * TRUST_STATEMENT_CIVIL_PENALTIES_2025_26 (HC 440) or the ONS business sites extract.
 *
 * Every chart, stat tile and caption on /illegal-working/ and the two findings takes its
 * figure from here by key, so the source line under it is the record's own.
 *
 * Bases (CLAUDE.md): the list counts are counts of published rows (derived from the lists);
 * CP_02 and the activity note are published statistics; UIN 48370 is a written answer; HC 440
 * is an audited account. They may sit side by side, each named, and are never summed,
 * subtracted or divided into one another. The one cross-source figure, named penalties per
 * 10,000 business sites, is labelled derived and names both inputs.
 */
import { defineFigures, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import penaltyMart from "../data/live/illegal-working-penalties.json";
import businessSites from "../../data/canonical/ons_business/local-units-by-council.json";
import regionalHistory from "../data/live/regional-support-history.json";
import { loadEnforcement, quarterLabel } from "./illegal-working";
import { PENALTY_DEBT_COLLECTED, TRUST_STATEMENT_CIVIL_PENALTIES_2025_26 as TRUST } from "./official-figures";
import { formatFindingDate } from "./finding-dates";

export type Basis = "list_rows" | "published_statistic" | "written_answer" | "audited_account" | "derived";

export const BASIS_LABEL: Record<Basis, string> = {
  list_rows: "Counted from the published lists",
  published_statistic: "Published statistic",
  written_answer: "Written answer to Parliament",
  audited_account: "Audited account",
  derived: "Derived"
};

/** A council needs this many named penalties in the four lists before a rate is given. */
export const RATE_FLOOR = 5;

const mart = penaltyMart;
const { latestList } = mart.source;
const fourLists = mart.latestFourQuarters;
const monthYear = (iso: string) => formatFindingDate(iso).replace(/^\d{1,2} /, "");
const millions = (gbp: number) => `£${(gbp / 1_000_000).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} million`;
const millionsShort = (gbp: number) => `£${(gbp / 1_000_000).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}m`;
const money = (gbp: number) => ({ full: millions(gbp), round: millions(gbp), short: millionsShort(gbp) });
const thousands = (gbpThousand: number) => gbpThousand * 1000;

const listsEdition = `list for ${latestList.periodAsPublished}, published ${formatFindingDate(latestList.published)}`;
const LISTS = {
  publisher: mart.source.publisher,
  title: mart.source.title,
  table: `every named list from ${monthYear(mart.source.firstList)}`,
  edition: listsEdition,
  url: mart.source.collectionUrl,
  publicationDate: latestList.published
};
const PLACED = {
  ...LISTS,
  table: `named lists from September 2009, placed by postcode in the ${mart.source.postcodeDirectory.title}, ${mart.source.postcodeDirectory.edition}`
};
const FOUR = {
  ...LISTS,
  table: `the four national lists, ${formatFindingDate(fourLists.from)} to ${formatFindingDate(fourLists.to)}`
};

const enforcement = loadEnforcement();
const cp02 = enforcement.penalties;
const CP02 = {
  publisher: cp02.source.publisher,
  title: cp02.source.title,
  table: `table ${cp02.source.table}`,
  edition: `published ${formatFindingDate(cp02.source.published)}`,
  url: cp02.source.url,
  publicationDate: cp02.source.published
};
const activity = enforcement.activity;
const ACTIVITY = {
  publisher: activity.source.publisher,
  title: activity.source.title,
  table: "visits and arrests by half-year",
  edition: `published ${formatFindingDate(activity.source.published)}${activity.source.updated ? `, updated ${formatFindingDate(activity.source.updated)}` : ""}`,
  url: activity.source.url,
  publicationDate: activity.source.published
};
const breakdown = (kind: "region" | "sector") => {
  const src = (kind === "region" ? enforcement.regionYears : enforcement.sectorYears).source;
  return {
    publisher: src.publisher,
    title: src.title,
    table: kind === "region" ? "visits and arrests by region and nation, by calendar year" : "visits and arrests by sector, by calendar year",
    edition: `published ${formatFindingDate(src.published)}${src.updated ? `, updated ${formatFindingDate(src.updated)}` : ""}`,
    url: src.url,
    publicationDate: src.published
  };
};
const REGION = breakdown("region");
const SECTOR = breakdown("sector");

/**
 * Residents by region and nation: the latest edition of the Home Office's regional and local
 * authority data (table Reg_01), whose notes name the ONS, NRS and NISRA mid-2025
 * estimates. Each region's figure is checked against the sum of its councils' populations in
 * local-route-latest.json by tests/illegal-working-figures.test.ts.
 */
const populationEdition = regionalHistory.editions[regionalHistory.editions.length - 1];
const regionPopulation = (name: string): number => {
  const area = (populationEdition.areas as Record<string, { population: number | null }>)[name];
  if (!area || typeof area.population !== "number") throw new Error(`No Reg_01 population for ${name}`);
  return area.population;
};
const VISITS_PER_HEAD = {
  publisher: "Home Office",
  title: `${REGION.title}; ${regionalHistory.dataset}`,
  table: `${REGION.table}; table ${populationEdition.table}, mid-2025 population estimates`,
  edition: `${REGION.edition}; edition to ${formatFindingDate(populationEdition.snapshotDate)}`,
  url: REGION.url,
  publicationDate: REGION.publicationDate
};

const UIN = {
  publisher: "UK Parliament",
  title: "Written question UIN 48370, Home Office answer",
  table: "the answer's table of debt collected by quarter",
  edition: `answered ${formatFindingDate(PENALTY_DEBT_COLLECTED.published)}`,
  url: PENALTY_DEBT_COLLECTED.url,
  publicationDate: PENALTY_DEBT_COLLECTED.published
};
const trust = (note: string, page: number) => ({
  publisher: TRUST.publisher,
  title: TRUST.title,
  table: `Trust Statement, note ${note}`,
  page: `page ${page}`,
  edition: `${TRUST.year}, published ${formatFindingDate(TRUST.published)}`,
  url: TRUST.url,
  publicationDate: TRUST.published
});
const sites = businessSites.source;
const RATE = {
  publisher: `${mart.source.publisher} and ${sites.publisher}`,
  title: `${mart.source.title}; ${sites.title}`,
  table: `the four national lists ${monthYear(fourLists.from)} to ${monthYear(fourLists.to)}, placed by postcode; ${sites.table}, local units at ${formatFindingDate(sites.asAt)}`,
  edition: `${listsEdition}; workbook published ${formatFindingDate(sites.published)}`,
  url: sites.url,
  publicationDate: sites.published
};

/**
 * The newest publication date among the hub's sources (the lists, CP_02, the activity note,
 * UIN 48370, HC 440 and the ONS workbook): the hub changes when one of them is republished.
 * Used for its sitemap lastmod and its Dataset's dateModified; never a build stamp.
 */
export function hubChangedOn(): string {
  const dates = [LISTS, CP02, ACTIVITY, REGION, SECTOR, UIN, RATE].map((s) => s.publicationDate)
    .concat(TRUST.published)
    .filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d));
  return dates.sort().at(-1)!;
}

/** Quarters where CP_02 and UIN 48370 both report, oldest first. */
export const OVERLAP_QUARTERS = PENALTY_DEBT_COLLECTED.quarters.map(([quarter]) => quarter);

function cp02Quarter(quarter: string) {
  const row = cp02.quarters.find((q) => q.quarter === quarter);
  if (!row) throw new Error(`CP_02 has no ${quarter}, which UIN 48370 reports`);
  return row;
}

const latestCp02 = cp02.quarters[cp02.quarters.length - 1];
const regionYears = enforcement.regionYears;
const sectorYears = enforcement.sectorYears;
/** The latest calendar year both breakdowns publish. */
export const BREAKDOWN_YEAR = regionYears.years[regionYears.years.length - 1];
if (sectorYears.years[sectorYears.years.length - 1] !== BREAKDOWN_YEAR) throw new Error("The region and sector notes end in different years");
const yearIndex = regionYears.years.indexOf(BREAKDOWN_YEAR);
const sectorIndex = sectorYears.years.indexOf(BREAKDOWN_YEAR);
/** The English regions and the three other nations, in the note's order: never England or the UK row. */
export const BREAKDOWN_REGIONS = regionYears.visits.filter((r) => r.level === "region" || (r.level === "country" && r.name !== "England"));
const ukRow = (rows: typeof regionYears.visits, level: string) => {
  const row = rows.find((r) => r.level === level);
  if (!row) throw new Error(`No ${level} total row`);
  return row;
};
const visitsAt = (row: { values: Array<number | null> }, index: number): number => {
  const v = row.values[index];
  if (typeof v !== "number") throw new Error("A breakdown value is missing for the latest year");
  return v;
};
/** Visits per 100,000 residents in a region or nation, the latest year: derived from two sources. */
export function visitsPer100k(name: string): number {
  const row = BREAKDOWN_REGIONS.find((r) => r.name === name);
  if (!row) throw new Error(`No region ${name}`);
  return Math.round((visitsAt(row, yearIndex) / regionPopulation(name)) * 1_000_000) / 10;
}
export const breakdownPopulation = regionPopulation;
const latestHalf = activity.halfYears[activity.halfYears.length - 1];
const unitsFor = (code: string): number => {
  const value = (businessSites.units as Record<string, number>)[code];
  if (typeof value !== "number") throw new Error(`No business sites count for ${code}`);
  return value;
};
const fourListsNamedIn = (code: string): number =>
  (mart.areas as Array<{ areaCode: string; latestFourQuarters: { named: number } }>).find((a) => a.areaCode === code)?.latestFourQuarters.named ?? 0;

/** Named penalties in the four lists per 10,000 business sites, or null under the floor. */
export function ratePer10kSites(code: string): number | null {
  const named = fourListsNamedIn(code);
  if (named < RATE_FLOOR) return null;
  return Math.round((named / unitsFor(code)) * 100_000) / 10;
}

export const rateKey = (code: string) => `rate.${code}`;

function buildRecords(): Record<string, unknown> {
  const records: Record<string, unknown> = {
    namedAll: { kind: "value", label: `Penalties on the Home Office's named lists for illegal working, every list ${monthYear(mart.source.firstList)} to ${monthYear(latestList.periodEnd)}`, name: "Named penalties, all lists", unit: "count", value: mart.totals.named, source: LISTS },
    namedFromSep2009: { kind: "value", label: `Named penalties in the lists from ${monthYear("2009-09-01")}`, unit: "count", value: mart.totals.namedFromSep2009, source: LISTS },
    placed: { kind: "value", label: "Named penalties placed in a council by their published postcode", unit: "count", value: mart.totals.placed, source: PLACED },
    valueAll: { kind: "value", label: "Value of the named penalties as the lists print them, every list", unit: "gbp", value: mart.totals.value, display: money(mart.totals.value), source: LISTS },
    valuePlaced: { kind: "value", label: "Value as published of the penalties placed in a council", unit: "gbp", value: mart.totals.placedValue, display: money(mart.totals.placedValue), source: PLACED },
    fourListsNamed: { kind: "value", label: `Named penalties in the four lists, ${monthYear(fourLists.from)} to ${monthYear(fourLists.to)}`, unit: "count", value: fourLists.named, source: FOUR },
    fourListsValue: { kind: "value", label: `Value as published, four lists ${monthYear(fourLists.from)} to ${monthYear(fourLists.to)}`, unit: "gbp", value: fourLists.value, display: money(fourLists.value), source: FOUR },
    namedByListYear: {
      kind: "series",
      axis: "category",
      label: "Illegal working penalties the Home Office named, by list year",
      name: "Named penalties",
      unit: "count",
      points: mart.national.map((row) => ({ label: String(row.year), value: row.named })),
      source: LISTS
    },
    cp02IssuedLatest: { kind: "value", label: `Illegal working civil penalties issued, ${quarterLabel(latestCp02.quarter)}`, unit: "count", value: latestCp02.penaltiesIssued, source: CP02 },
    cp02GrossLatest: { kind: "value", label: `Gross value of penalties issued, ${quarterLabel(latestCp02.quarter)}`, unit: "gbp", value: latestCp02.grossValueGbpMillion * 1_000_000, display: money(latestCp02.grossValueGbpMillion * 1_000_000), source: CP02 },
    cp02IssuedByQuarter: {
      kind: "series", axis: "category", label: "Illegal working civil penalties issued, by quarter", name: "Penalties issued", unit: "count",
      points: cp02.quarters.map((q) => ({ label: q.quarter, value: q.penaltiesIssued })), source: CP02
    },
    cp02GrossOverlap: {
      kind: "series", axis: "category", label: "Gross value of illegal working civil penalties issued, by quarter", name: "Gross value issued", unit: "gbp", dp: 1,
      points: OVERLAP_QUARTERS.map((quarter) => {
        const value = cp02Quarter(quarter).grossValueGbpMillion * 1_000_000;
        return { label: quarter, value, display: money(value) };
      }),
      source: CP02
    },
    collectedByQuarter: {
      kind: "series", axis: "category", label: "Illegal working civil penalty debt collected, by quarter", name: "Debt collected", unit: "gbp", dp: 1,
      points: PENALTY_DEBT_COLLECTED.quarters.map(([quarter, m]) => ({ label: quarter, value: m * 1_000_000, display: money(m * 1_000_000) })),
      source: UIN
    },
    collectedLatest: (() => {
      const [quarter, m] = PENALTY_DEBT_COLLECTED.quarters[PENALTY_DEBT_COLLECTED.quarters.length - 1];
      return { kind: "value", label: `Illegal working penalty debt collected, ${quarterLabel(quarter)}`, unit: "gbp", value: m * 1_000_000, display: money(m * 1_000_000), source: UIN };
    })(),
    collectedStatedTotal: {
      kind: "value", label: `Illegal working penalty debt collected, ${PENALTY_DEBT_COLLECTED.appliesTo}, as the answer totals it`, unit: "gbp",
      value: PENALTY_DEBT_COLLECTED.statedTotal * 1_000_000, display: money(PENALTY_DEBT_COLLECTED.statedTotal * 1_000_000), source: UIN
    },
    visitsLatestHalf: { kind: "value", label: `Illegal working visits, ${latestHalf.period}`, unit: "count", value: latestHalf.visits, source: ACTIVITY },
    arrestsLatestHalf: { kind: "value", label: `Illegal working arrests, ${latestHalf.period}`, unit: "count", value: latestHalf.arrests, source: ACTIVITY },
    arrestsByHalfYear: {
      kind: "series", axis: "category", label: "Illegal working arrests, by half-year", name: "Arrests", unit: "count",
      points: activity.halfYears.map((h) => ({ label: h.period, value: h.arrests })), source: ACTIVITY
    },
    visitsByYear: {
      kind: "series", axis: "category", label: "Illegal working visits, UK, by calendar year, as the regional note gives them", name: "Visits", unit: "count",
      points: regionYears.years.map((year, i) => ({ label: String(year), value: visitsAt(ukRow(regionYears.visits, "uk"), i) })), source: REGION
    },
    arrestsByYear: {
      kind: "series", axis: "category", label: "Illegal working arrests, UK, by calendar year, as the regional note gives them", name: "Arrests", unit: "count",
      points: regionYears.years.map((year, i) => ({ label: String(year), value: visitsAt(ukRow(regionYears.arrests, "uk"), i) })), source: REGION
    },
    visitsByRegionLatest: {
      kind: "series", axis: "category", label: `Illegal working visits by region and nation, ${BREAKDOWN_YEAR}`, name: "Visits", unit: "count",
      points: BREAKDOWN_REGIONS.map((r) => ({ label: r.name, value: visitsAt(r, yearIndex) })), source: REGION
    },
    visitsPer100kByRegionLatest: {
      kind: "series", axis: "category", label: `Illegal working visits per 100,000 residents, by region and nation, ${BREAKDOWN_YEAR}`, name: "Visits per 100,000 residents", unit: "rate", dp: 1,
      points: BREAKDOWN_REGIONS.map((r) => ({ label: r.name, value: visitsPer100k(r.name) })), source: VISITS_PER_HEAD,
      note: `Derived: the region's or nation's visits in ${BREAKDOWN_YEAR} from the Home Office's regional note, divided by its residents in table ${populationEdition.table} of the Home Office's regional and local authority data (ONS, NRS and NISRA mid-2025 estimates), times 100,000.`
    },
    visitsBySectorLatest: {
      kind: "series", axis: "category", label: `Illegal working visits by sector, ${BREAKDOWN_YEAR}`, name: "Visits", unit: "count",
      points: sectorYears.visits.filter((r) => r.level === "sector").map((r) => ({ label: r.name, value: visitsAt(r, sectorIndex) })), source: SECTOR
    },
    visitsRegionTotalLatest: { kind: "value", label: `Illegal working visits, UK, ${BREAKDOWN_YEAR}, the total of the regional note`, unit: "count", value: visitsAt(ukRow(regionYears.visits, "uk"), yearIndex), source: REGION },
    visitsSectorTotalLatest: { kind: "value", label: `Illegal working visits, UK, ${BREAKDOWN_YEAR}, the total of the sector note`, unit: "count", value: visitsAt(ukRow(sectorYears.visits, "uk"), sectorIndex), source: SECTOR },
    trustIllegalWorkersRevenue: {
      kind: "value", label: `Revenue from illegal workers' civil penalties, ${TRUST.year}, net of prompt payment discounts`, unit: "gbp",
      value: thousands(TRUST.illegalWorkersRevenueGbpThousand), display: money(thousands(TRUST.illegalWorkersRevenueGbpThousand)), source: trust("2.2", TRUST.illegalWorkersRevenuePage)
    },
    trustReceivables: {
      kind: "value", label: "Civil penalty receivables before impairment at 31 March 2026, all immigration civil penalties", unit: "gbp",
      value: thousands(TRUST.allPenaltiesReceivablesBeforeImpairmentGbpThousand), display: money(thousands(TRUST.allPenaltiesReceivablesBeforeImpairmentGbpThousand)), source: trust("3.1", TRUST.receivablesPage)
    },
    trustImpairment: {
      kind: "value", label: "Estimated impairment of those receivables at 31 March 2026, all immigration civil penalties", unit: "gbp",
      value: thousands(TRUST.allPenaltiesImpairmentGbpThousand), display: money(thousands(TRUST.allPenaltiesImpairmentGbpThousand)), source: trust("3.1", TRUST.receivablesPage)
    },
    trustWrittenOff: {
      kind: "value", label: `Civil penalty debts written off in ${TRUST.year}, all immigration civil penalties`, unit: "gbp",
      value: thousands(TRUST.allPenaltiesWrittenOffGbpThousand), display: money(thousands(TRUST.allPenaltiesWrittenOffGbpThousand)), source: trust("3.3", TRUST.writtenOffPage)
    }
  };
  for (const code of Object.keys(businessSites.units)) {
    records[rateKey(code)] = {
      kind: "value",
      label: "Named penalties per 10,000 business sites",
      unit: "rate",
      dp: 1,
      value: ratePer10kSites(code),
      source: RATE,
      note: "Derived: penalties named in the four lists and placed in the council, divided by the council's VAT and/or PAYE based local units, times 10,000."
    };
  }
  return records;
}

let cached: FigureSet | undefined;
/** The section's figure set, validated by the kit (any malformed record throws the build). */
export function illegalWorkingFigures(): FigureSet {
  cached ??= defineFigures(buildRecords());
  return cached;
}

/** The basis of each value figure key shown on a tile. */
export const FIGURE_BASIS: Record<string, Basis> = {
  namedAll: "list_rows",
  namedFromSep2009: "list_rows",
  placed: "list_rows",
  valueAll: "list_rows",
  valuePlaced: "list_rows",
  fourListsNamed: "list_rows",
  fourListsValue: "list_rows",
  namedByListYear: "list_rows",
  cp02IssuedLatest: "published_statistic",
  cp02GrossLatest: "published_statistic",
  cp02IssuedByQuarter: "published_statistic",
  cp02GrossOverlap: "published_statistic",
  collectedByQuarter: "written_answer",
  collectedLatest: "written_answer",
  collectedStatedTotal: "written_answer",
  visitsLatestHalf: "published_statistic",
  arrestsLatestHalf: "published_statistic",
  arrestsByHalfYear: "published_statistic",
  visitsByYear: "published_statistic",
  arrestsByYear: "published_statistic",
  visitsByRegionLatest: "published_statistic",
  visitsPer100kByRegionLatest: "derived",
  visitsBySectorLatest: "published_statistic",
  visitsRegionTotalLatest: "published_statistic",
  visitsSectorTotalLatest: "published_statistic",
  trustIllegalWorkersRevenue: "audited_account",
  trustReceivables: "audited_account",
  trustImpairment: "audited_account",
  trustWrittenOff: "audited_account"
};

export const businessSitesSource = sites;
export const rateUnitsFor = unitsFor;
export const fourListsNamedInCouncil = fourListsNamedIn;
