/**
 * The asylum system by nationality: the typed loader for the mart that
 * scripts/transform/transform-nationalities.mjs builds from the Home Office detailed datasets
 * (`npm run ingest:routes`, so it moves with the data refresh).
 *
 * What a page must know before using a number from here:
 *
 *  - Every series is a different count. Claims by main applicants are claims; dependants are
 *    people; returns and entries to detention are events, and one person can be counted twice;
 *    support and waiting are people on one day. `series.counts` says which, in words.
 *  - null is "the Home Office does not split this period by nationality", never zero. The
 *    publisher's marker is in `gapMarker()`. A nationality with no row has 0.
 *  - The latest calendar year is usually part of a year. Use `completeYears()` for a line and
 *    `yearEnding()` for the latest twelve months. Never compare a part year with a full one.
 *  - The grant rate is main applicants, grants over grants plus refusals, through
 *    `grantRatePct()` in headline-figures.ts: the same sum as the national figure.
 *  - Nothing here sits beside a conviction or prison count (CLAUDE.md, convictions section).
 */
import mart from "../data/live/asylum-nationalities.json";
import { formatLongDate, grantRatePct } from "./headline-figures";

export type SeriesId =
  | "claims" | "entryRoutes" | "initialDecisions" | "awaitingInitialDecision" | "onSupport" | "returns"
  | "returnsToCountry" | "asylumRelatedReturns" | "enteringDetention" | "inDetention" | "leavingDetention"
  | "ageDisputes" | "resettlement";

export type Count = number | null;
export interface MeasureValues { all?: Count[]; recent?: Count[] }
export interface Measure { id: string; label: string; group?: string; recentOnly?: boolean; notByNationality: Record<string, string> }
export interface SeriesSource {
  publisher: string; collection: string; dataset: string; edition: string; releaseDate: string; sourceUrl: string;
  releasePage: string; attachmentUrl: string; fileName: string; sha256: string; licence: string; table: string; sheet: string;
}
export interface Reconciliation { against: string; measures: string[]; periods: string[]; sheetTotals: number[]; nationalitySums: number[]; difference: number }
export interface NationalitySeries {
  table: string; sheet: string; title: string; counts: string; unit: string; keyedBy: string;
  periodType: "calendar_year" | "quarter_end";
  /** Calendar years for a flow, ISO quarter ends for a snapshot. */
  periods: (number | string)[];
  partYears?: { year: number; quarters: string[] }[];
  /** The latest eight quarters (flows) or quarter ends (snapshots). */
  recentPeriods: string[];
  periodsWithNoRows: string[];
  measures: Measure[];
  totals: Record<string, MeasureValues>;
  reconciliation: Reconciliation[];
  rows: Record<string, Record<string, MeasureValues>>;
  source: SeriesSource;
  status?: string;
  notes: { number: number; text: string }[];
  notices?: { number: number; text: string }[];
}
export interface NationalityEntry {
  name: string; displayName: string; slug: string; region: string; regionsPrinted?: string[]; namesCountry: boolean; inSeries: string[];
}
export interface NationalityMart {
  title: string; scope: string; basis: string;
  release: { label: string; edition: string; releaseDate: string; releasePage: string };
  rules: Record<string, string>;
  notBuilt: { tables: string[]; reason: string }[];
  aliasesApplied: { asPublished: string; use: string; sheet: string }[];
  nationalities: NationalityEntry[];
  series: Record<SeriesId, NationalitySeries>;
  national: Record<string, { title: string; status: string; nationalityPublished: boolean; source: SeriesSource; columns: string[]; rows: (string | number)[][]; notes: { number: number; text: string }[] }>;
}

const data = mart as unknown as NationalityMart;
export const loadNationalityMart = (): NationalityMart => data;
export const nationalitySeries = (id: SeriesId): NationalitySeries => {
  const series = data.series[id];
  if (!series) throw new Error(`No nationality series "${id}"`);
  return series;
};
export const nationalityEntries = (): NationalityEntry[] => data.nationalities;
const bySlug = new Map(data.nationalities.map((n) => [n.slug, n]));
const byName = new Map(data.nationalities.map((n) => [n.name, n]));
export const nationalityBySlug = (slug: string) => bySlug.get(slug);
export const nationalityByName = (name: string) => byName.get(name);

function measureOf(series: NationalitySeries, measureId: string): Measure {
  const measure = series.measures.find((m) => m.id === measureId);
  if (!measure) throw new Error(`${series.table} has no measure "${measureId}"`);
  return measure;
}

/** The quarters or quarter ends behind one entry of `periods`. */
function membersOf(series: NationalitySeries, period: number | string): string[] {
  if (typeof period === "string") return [period];
  const part = series.partYears?.find((p) => p.year === period);
  return part ? part.quarters : [1, 2, 3, 4].map((q) => `${period} Q${q}`);
}

/** The publisher's marker where a measure is not split by nationality in a period, else null. */
export function gapMarker(id: SeriesId, measureId: string, period: number | string): string | null {
  const series = nationalitySeries(id);
  const gaps = measureOf(series, measureId).notByNationality;
  for (const member of membersOf(series, period)) if (gaps[member]) return gaps[member];
  return null;
}

/**
 * One nationality's counts for one measure, over `periods` and over `recentPeriods`. A
 * nationality the sheet never names gets 0 wherever the sheet covers the period and null
 * wherever it does not split by nationality.
 */
export function valuesFor(id: SeriesId, name: string, measureId: string): { all: Count[]; recent: Count[] } {
  const series = nationalitySeries(id);
  const measure = measureOf(series, measureId);
  const held = series.rows[name]?.[measureId];
  const blank = (periods: (number | string)[]) => periods.map((p) => (gapMarker(id, measureId, p) ? null : 0));
  const snapshot = series.periodType === "quarter_end";
  const all = measure.recentOnly ? [] : held?.all ?? blank(series.periods);
  const recent = snapshot && !measure.recentOnly ? all.slice(-series.recentPeriods.length) : held?.recent ?? blank(series.recentPeriods);
  return { all, recent };
}

/** The all-nationality total for one measure: every label in the sheet, markers included. */
export function totalsFor(id: SeriesId, measureId: string): { all: Count[]; recent: Count[] } {
  const series = nationalitySeries(id);
  const measure = measureOf(series, measureId);
  const held = series.totals[measureId] ?? {};
  const all = measure.recentOnly ? [] : held.all ?? [];
  const snapshot = series.periodType === "quarter_end";
  return { all, recent: snapshot && !measure.recentOnly ? all.slice(-series.recentPeriods.length) : held.recent ?? [] };
}

const sum = (values: Count[]): Count => (values.length === 0 || values.some((v) => v === null) ? null : values.reduce<number>((a, v) => a + (v as number), 0));

/** Add measures together, period by period; null wherever any of them is null. */
export function addMeasures(lists: Count[][]): Count[] {
  return (lists[0] ?? []).map((_, i) => sum(lists.map((list) => list[i] ?? null)));
}

/** Calendar years with all four quarters in the sheet, as indexes into `periods`. */
export function completeYears(id: SeriesId): { year: number; index: number }[] {
  const series = nationalitySeries(id);
  if (series.periodType !== "calendar_year") throw new Error(`${series.table} is a snapshot series: it has no calendar years`);
  const part = new Set((series.partYears ?? []).map((p) => p.year));
  return series.periods.flatMap((year, index) => (typeof year === "number" && !part.has(year) ? [{ year, index }] : []));
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const quarterEndMonth = (quarter: string) => MONTHS[Number(quarter.slice(-1)) * 3 - 1];
const quarterStartMonth = (quarter: string) => MONTHS[Number(quarter.slice(-1)) * 3 - 3];

export interface YearWindow { label: string; range: string; quarters: string[] }
/** The latest four quarters of a flow ("year ending September 2026") and the four before them. */
export function latestYearWindows(id: SeriesId): { latest: YearWindow; previous: YearWindow } {
  const series = nationalitySeries(id);
  if (series.periodType !== "calendar_year" || series.recentPeriods.length !== 8) throw new Error(`${series.table}: no eight quarter window`);
  const window = (quarters: string[]): YearWindow => {
    const last = quarters[3];
    const first = quarters[0];
    return {
      label: `year ending ${quarterEndMonth(last)} ${last.slice(0, 4)}`,
      range: `${quarterStartMonth(first)} ${first.slice(0, 4)} to ${quarterEndMonth(last)} ${last.slice(0, 4)}`,
      quarters
    };
  };
  return { latest: window(series.recentPeriods.slice(4)), previous: window(series.recentPeriods.slice(0, 4)) };
}

/** One measure over the latest four quarters and the four before; null if any quarter is not split. */
export function yearEnding(id: SeriesId, name: string | null, measureId: string): { latest: Count; previous: Count } {
  const { recent } = name === null ? totalsFor(id, measureId) : valuesFor(id, name, measureId);
  return { latest: sum(recent.slice(4)), previous: sum(recent.slice(0, 4)) };
}

/** The latest quarter end of a snapshot series, and a nationality's count on it. */
export function latestSnapshot(id: SeriesId, name: string | null, measureId: string): { date: string; value: Count; yearEarlier: Count; yearEarlierDate: string } {
  const series = nationalitySeries(id);
  if (series.periodType !== "quarter_end") throw new Error(`${series.table} is not a snapshot series`);
  const { recent } = name === null ? totalsFor(id, measureId) : valuesFor(id, name, measureId);
  return {
    date: series.recentPeriods.at(-1) as string,
    value: recent.at(-1) ?? null,
    yearEarlier: recent.at(-5) ?? null,
    yearEarlierDate: series.recentPeriods.at(-5) as string
  };
}

export interface NationalityGrantRate { grants: number; refusals: number; decisions: number; pct: number | null; window: YearWindow }
const GRANTS = ["mainGrantsOfProtection", "mainGrantsOfOtherLeave"];
/**
 * Initial decisions on main applicants in the latest four quarters, and the grant rate on the
 * Home Office's basis. `name` null is every nationality together. Withdrawals and
 * administrative outcomes are in neither number.
 */
export function nationalityGrantRate(name: string | null, which: "latest" | "previous" = "latest"): NationalityGrantRate {
  const of = (measure: string) => yearEnding("initialDecisions", name, measure)[which] ?? 0;
  const grants = GRANTS.reduce((total, measure) => total + of(measure), 0);
  const refusals = of("mainRefusals");
  return { grants, refusals, decisions: grants + refusals, pct: grantRatePct(grants, refusals), window: latestYearWindows("initialDecisions")[which] };
}

/** "Home Office, Immigration system statistics, year ending September 2026, table Asy_D01 (Asylum claims), published 26 November 2026". */
export function seriesSourceLine(id: SeriesId): string {
  const { source, title } = nationalitySeries(id);
  return `${source.publisher}, ${source.collection}, ${source.edition.replace(/^Year/, "year")}, table ${source.table} (${title}), published ${formatLongDate(source.releaseDate)}`;
}

/** A note from the table's own Notes sheet, found by its words: the numbers move between editions. */
export function seriesNote(id: SeriesId, about: RegExp): { number: number; text: string } {
  const note = nationalitySeries(id).notes.find((n) => about.test(n.text));
  if (!note) throw new Error(`${nationalitySeries(id).table}: no note matching ${about}`);
  return note;
}
