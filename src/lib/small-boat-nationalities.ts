/**
 * Small boat arrivals by recorded nationality: the typed loader for the mart that
 * transform-routes.mjs builds from Data_IER_D01 (scripts/lib/small-boat-nationalities.mjs), the
 * sums the page and the explainer share, and the Estate Kit figure record behind the charts.
 *
 * What it counts: people detected arriving in small boats, by the nationality recorded. Not
 * asylum claims, grants or people still in the UK. Nothing here may be set beside convictions,
 * penalties or offenders. It is the Home Office's quarterly statistics series, never mixed
 * with the daily series in small-boats.json.
 *
 * No nationality is typed. "Largest" is read from the data and only among labels that name a
 * country: "Not currently recorded", "Other and unknown", "Refugee" and "Stateless" are kept
 * as published, counted in every total, and never named as the largest nationality.
 */
import { defineFigures, line, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import mart from "../data/live/small-boat-nationalities.json";
import { formatFindingDate } from "./finding-dates";

export interface BoatNationality {
  /** As the Home Office publishes it. */
  name: string;
  region: string;
  /** False for the labels that name no country. */
  namesCountry: boolean;
  /** One count for each entry in `quarters`. */
  values: number[];
}

export interface BoatNationalityMart {
  title: string;
  scope: "route_specific";
  basis: "published_statistic";
  measure: string;
  notToBeMixedWith: string;
  source: {
    publisher: string;
    title: string;
    table: string;
    sheet: string;
    edition: string;
    releaseDate: string;
    sourceUrl: string;
    attachmentUrl: string;
    fileName: string;
    sha256: string;
    licence: string;
  };
  quarters: string[];
  totals: number[];
  nationalities: BoatNationality[];
}

export interface NationalityCount {
  name: string;
  value: number;
}

/** The kit's Line takes four series colours. */
export const MAX_LINES = 4;
/** Nationalities named in the latest four quarters chart, before "All other nationalities". */
export const BARS_NAMED = 10;

export function loadBoatNationalities(): BoatNationalityMart {
  return mart as BoatNationalityMart;
}

const MONTH_ENDING = ["March", "June", "September", "December"];
const QUARTER_END = ["03-31", "06-30", "09-30", "12-31"];
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
/** Larger first; the same count goes by name, so the order never depends on the file. */
const bySize = (a: NationalityCount, b: NationalityCount) => b.value - a.value || a.name.localeCompare(b.name, "en-GB");

export interface BoatYear {
  year: string;
  quarters: string[];
  complete: boolean;
  total: number;
  /** Labels that name a country, largest first, zeros left out. */
  ranked: NationalityCount[];
}

export interface BoatNationalitySummary {
  years: BoatYear[];
  completeYears: BoatYear[];
  /** The unfinished latest year, or null when the release ends in Q4. */
  partYear: BoatYear | null;
  /** The largest recorded nationality in runs of consecutive complete years. */
  leaderRuns: Array<{ name: string; from: string; to: string }>;
  /** Series on the lead chart. */
  lines: string[];
  /** True when more nationalities have led than the chart can draw. */
  linesCut: boolean;
  window: {
    label: string;
    periodEnd: string;
    total: number;
    ranked: NationalityCount[];
    named: NationalityCount[];
    other: number;
    /** People in `other` whose label names no country. */
    withoutCountry: number;
    notRecorded: number;
  };
}

export function summariseBoatNationalities(data: BoatNationalityMart): BoatNationalitySummary {
  const { quarters, totals, nationalities } = data;
  const over = (indexes: number[]) => ({
    total: sum(indexes.map((i) => totals[i])),
    ranked: nationalities
      .filter((row) => row.namesCountry)
      .map((row) => ({ name: row.name, value: sum(indexes.map((i) => row.values[i])) }))
      .filter((row) => row.value > 0)
      .sort(bySize)
  });

  const years = [...new Set(quarters.map((quarter) => quarter.slice(0, 4)))].map((year) => {
    const indexes = quarters.flatMap((quarter, i) => (quarter.startsWith(year) ? [i] : []));
    return { year, quarters: indexes.map((i) => quarters[i].slice(5)), complete: indexes.length === 4, ...over(indexes) };
  });
  const completeYears = years.filter((year) => year.complete);
  if (completeYears.length < 2 || quarters.length < 4) throw new Error("Small boat nationalities: fewer than two complete years");

  const leaderRuns: BoatNationalitySummary["leaderRuns"] = [];
  for (const { year, ranked } of completeYears) {
    const name = ranked[0]?.name;
    if (!name) throw new Error(`Small boat nationalities: no nationality recorded in ${year}`);
    const run = leaderRuns.at(-1);
    if (run?.name === name) run.to = year;
    else leaderRuns.push({ name, from: year, to: year });
  }

  const totalOverYears = (name: string) => sum(completeYears.map((y) => y.ranked.find((row) => row.name === name)?.value ?? 0));
  const leaders = [...new Set(leaderRuns.map((run) => run.name))];
  const linesCut = leaders.length > MAX_LINES;
  const lines = linesCut
    ? leaders.map((name) => ({ name, value: totalOverYears(name) })).sort(bySize).slice(0, MAX_LINES).map((row) => row.name)
    : leaders;

  const windowIndexes = quarters.map((_, i) => i).slice(-4);
  const window = over(windowIndexes);
  const named = window.ranked.slice(0, BARS_NAMED);
  const inWindow = (rows: BoatNationality[]) => sum(rows.map((row) => sum(windowIndexes.map((i) => row.values[i]))));
  const [endYear, endQuarter] = quarters.at(-1)!.split(" Q");

  return {
    years,
    completeYears,
    partYear: years.find((year) => !year.complete) ?? null,
    leaderRuns,
    lines,
    linesCut,
    window: {
      label: `year ending ${MONTH_ENDING[Number(endQuarter) - 1]} ${endYear}`,
      periodEnd: `${endYear}-${QUARTER_END[Number(endQuarter) - 1]}`,
      ...window,
      named,
      other: window.total - sum(named.map((row) => row.value)),
      withoutCountry: inWindow(nationalities.filter((row) => !row.namesCountry)),
      notRecorded: inWindow(nationalities.filter((row) => row.region === "Not currently recorded"))
    }
  };
}

let summary: BoatNationalitySummary | undefined;
export function boatNationalitySummary(): BoatNationalitySummary {
  summary ??= summariseBoatNationalities(loadBoatNationalities());
  return summary;
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${WORDS[n] ?? n} times`);

/** The finding in words. "Largest" is a complete calendar year's largest recorded nationality. */
export function leaderSentence({ leaderRuns, completeYears }: BoatNationalitySummary): string {
  const first = completeYears[0].year;
  const last = completeYears.at(-1)!.year;
  const now = leaderRuns.at(-1)!.name;
  const changes = leaderRuns.length - 1;
  return changes === 0
    ? `The largest recorded nationality in small boat arrivals has been ${now} in every year from ${first} to ${last}`
    : `The largest recorded nationality in small boat arrivals has changed ${times(changes)} since ${first}, and in ${last} it was ${now}`;
}

/** "Iran from 2018 to 2021, Afghanistan in 2023 and 2024, and Eritrea in 2025". */
export function leaderRunsText({ leaderRuns }: BoatNationalitySummary): string {
  const runs = leaderRuns.map(({ name, from, to }) =>
    from === to ? `${name} in ${from}` : Number(to) === Number(from) + 1 ? `${name} in ${from} and ${to}` : `${name} from ${from} to ${to}`
  );
  // A comma before the last "and", because a run can hold an "and" of its own.
  return runs.length < 2 ? runs[0] : `${runs.slice(0, -1).join(", ")}, and ${runs.at(-1)}`;
}

export function listOf(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** "January to September 2026", for the unfinished year. */
export function partYearLabel(year: BoatYear): string {
  return `January to ${MONTH_ENDING[Number(year.quarters.at(-1)!.slice(1)) - 1]} ${year.year}`;
}

const lineKey = (name: string) => `line.${name}`;
const barKey = (name: string) => `bar.${name}`;
const OTHER = "All other nationalities";

/** Figure keys in drawing order. */
export const lineKeys = (s: BoatNationalitySummary) => s.lines.map(lineKey);
export const barKeys = (s: BoatNationalitySummary) => [...s.window.named.map((row) => barKey(row.name)), ...(s.window.other > 0 ? [barKey(OTHER)] : [])];

let figures: FigureSet | undefined;
export function boatNationalityFigures(): FigureSet {
  figures ??= LABEL_UNITS.map(buildFigures).find((set) => !lineLabelCut(set)) ?? buildFigures("");
  return figures;
}

/**
 * Kit 0.10.1 fault: Line measures its widest end label, adds 30, then takes 30 away and compares,
 * and a rounding error of one part in a quadrillion can cut that label ("Afghanistan 4,8…"). It
 * turns on the exact text, so the first wording the kit draws whole is used. Drop this, and
 * build with "" alone, once the kit is fixed.
 */
const LABEL_UNITS = ["", " people", " arrivals", " detected"];
const lineLabelCut = (set: FigureSet) =>
  line({ set, series: lineKeys(boatNationalitySummary()), site: "asylumstats", titlePlacement: "html", sourcePlacement: "html" }).svg.includes("…");

function buildFigures(unitWord: string): FigureSet {
  const data = loadBoatNationalities();
  const s = boatNationalitySummary();
  const source = {
    publisher: data.source.publisher,
    title: data.source.title,
    table: `table ${data.source.table}`,
    edition: `${data.source.edition.replace(/^Year/, "year")}, published ${formatFindingDate(data.source.releaseDate)}`,
    url: data.source.sourceUrl,
    publicationDate: data.source.releaseDate
  };
  const records: Record<string, unknown> = {};
  for (const name of s.lines) {
    records[lineKey(name)] = {
      kind: "series",
      axis: "category",
      label: `Small boat arrivals detected with nationality recorded as ${name}, by calendar year`,
      name,
      unit: "count",
      points: s.completeYears.map((y) => {
        const value = y.ranked.find((row) => row.name === name)?.value ?? 0;
        return { label: y.year, value, ...(unitWord && { display: { full: `${value.toLocaleString("en-GB")}${unitWord}` } }) };
      }),
      source
    };
  }
  for (const row of [...s.window.named, ...(s.window.other > 0 ? [{ name: OTHER, value: s.window.other }] : [])]) {
    records[barKey(row.name)] = {
      kind: "value",
      label: `Small boat arrivals detected, ${row.name}, ${s.window.label}`,
      name: row.name,
      unit: "count",
      value: row.value,
      source
    };
  }
  return defineFigures(records);
}

/** The table by year: the nationalities named in either chart, the rest, and the total. */
export function boatNationalityTable(s: BoatNationalitySummary = boatNationalitySummary()) {
  const names = [...new Set([...s.window.named.map((row) => row.name), ...s.lines])];
  const valueIn = (year: BoatYear, name: string) => year.ranked.find((row) => row.name === name)?.value ?? 0;
  return {
    columns: s.years.map((y) => (y.complete ? y.year : partYearLabel(y))),
    rows: [
      ...names.map((name) => ({ name, values: s.years.map((y) => valueIn(y, name)) })),
      { name: OTHER, values: s.years.map((y) => y.total - sum(names.map((name) => valueIn(y, name)))) },
      { name: "All small boat arrivals detected", values: s.years.map((y) => y.total) }
    ]
  };
}
