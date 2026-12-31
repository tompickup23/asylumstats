/**
 * The Estate Kit figure record behind every chart and tile on a nationality page. One set per
 * nationality, built from the profile in src/lib/nationality-pages.ts, so a figure on a chart
 * and the same figure in a sentence are one number. Each figure carries its table and edition.
 * A count the Home Office does not split by nationality has no figure: the tile is left out.
 */
import { defineFigures, line, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import boatsMart from "../data/live/small-boat-nationalities.json";
import { formatLongDate } from "./headline-figures";
import { nationalitySeries, type Count, type SeriesId } from "./nationalities";
import { ratePlacedClass, type NationalityProfile, type Row } from "./nationality-pages";

const editionWords = (edition: string, published: string) => `${edition.replace(/^Year/, "year")}, published ${formatLongDate(published)}`;

/** The anchor of a table's full source line: the kit's short source lines in tiles link to it. */
export const sourceAnchor = (id: SeriesId) => `home-office-${nationalitySeries(id).source.table.toLowerCase().replace(/_/g, "-")}`;

/** The kit source for one table of the nationality mart. */
export function kitSource(id: SeriesId) {
  const { source, title } = nationalitySeries(id);
  return {
    id: sourceAnchor(id),
    publisher: source.publisher,
    title: source.collection,
    table: `table ${source.table} (${title})`,
    edition: editionWords(source.edition, source.releaseDate),
    url: source.sourceUrl,
    publicationDate: source.releaseDate
  };
}
const boatsSource = () => ({
  id: "home-office-ier-d01",
  publisher: boatsMart.source.publisher,
  title: boatsMart.source.title,
  table: `table ${boatsMart.source.table}`,
  edition: editionWords(boatsMart.source.edition, boatsMart.source.releaseDate),
  url: boatsMart.source.sourceUrl,
  publicationDate: boatsMart.source.releaseDate
});

/** The key of a figure, or null where there is no published number to draw. */
export const key = (group: string, id: string) => `${group}.${id}`;
export const RATE_CLASS_KEY = "rate.class";

const sets = new Map<string, FigureSet>();
const present = new Map<string, Set<string>>();

/**
 * Kit 0.10.1 fault, as on the small boats chart: Line can cut its end label ("Afghanistan 6,5…")
 * on a rounding error that turns on the exact text. The first wording the kit draws whole is
 * used. Drop this, and build with "" alone, once the kit is fixed.
 */
const LABEL_UNITS = ["", " people", " claimed", " in the year"];
const lineLabelCut = (set: FigureSet) =>
  set.keys().includes("claims.years") && line({ set, series: ["claims.years"], site: "asylumstats", titlePlacement: "html", sourcePlacement: "html" }).svg.includes("…");

export function profileFigures(p: NationalityProfile): FigureSet {
  const held = sets.get(p.slug);
  if (held) return held;
  let chosen: { set: FigureSet; keys: Set<string> } | undefined;
  for (const unitWord of LABEL_UNITS) {
    chosen = buildFigures(p, unitWord);
    if (!lineLabelCut(chosen.set)) break;
  }
  sets.set(p.slug, chosen!.set);
  present.set(p.slug, chosen!.keys);
  return chosen!.set;
}

function buildFigures(p: NationalityProfile, unitWord: string): { set: FigureSet; keys: Set<string> } {
  const records: Record<string, unknown> = {};
  const value = (k: string, id: SeriesId | "boats", label: string, name: string, v: Count, unit = "count", dp?: number) => {
    if (v === null) return;
    records[k] = { kind: "value", label, name, unit, value: v, ...(dp !== undefined && { dp }), source: id === "boats" ? boatsSource() : kitSource(id) };
  };
  const group = (prefix: string, id: SeriesId, label: string, rows: Row[]) => rows.forEach((row) => value(key(prefix, row.id), id, label, row.label, row.value));
  const on = (iso: string) => formatLongDate(iso);

  value("claims.people", "claims", `People claiming asylum, ${p.yearLabel}`, "People claiming", p.claims.people);
  value("claims.main", "claims", `Asylum claims by main applicants, ${p.yearLabel}`, "Main applicants", p.claims.main);
  value("claims.dependants", "claims", `Dependants on asylum claims, ${p.yearLabel}`, "Dependants", p.claims.dependants);
  value("claims.children", "claims", `Claims by unaccompanied children, ${p.yearLabel}`, "Unaccompanied children", p.claims.children);
  if (p.claims.years.length > 1) {
    records["claims.years"] = {
      kind: "series",
      axis: "category",
      label: `People claiming asylum (main applicants and dependants) recorded with ${p.displayName} nationality, by calendar year`,
      name: p.displayName,
      unit: "count",
      points: p.claims.years.map(({ year, value: v }) => ({ label: String(year), value: v, ...(unitWord && { display: { full: `${v.toLocaleString("en-GB")}${unitWord}` } }) })),
      source: kitSource("claims")
    };
  }

  group("route", "entryRoutes", `People claiming asylum, by route recorded before the claim, ${p.yearLabel}`, p.routes.rows);
  if (p.boats) value("boats.arrivals", "boats", `Small boat arrivals detected, ${p.boats.label}`, "Small boat arrivals", p.boats.value);

  group("decision", "initialDecisions", `Initial decisions on main applicants, ${p.yearLabel}`, p.decisions.rows);
  const { rate } = p.decisions;
  value("rate.own", "initialDecisions", `Grant rate at initial decision, main applicants, ${p.yearLabel}`, p.displayName, rate.pct, "percent", 1);
  const placed = ratePlacedClass();
  if (p.decisions.placed && placed.length >= 10) {
    records[RATE_CLASS_KEY] = {
      kind: "series",
      axis: "category",
      label: `Grant rate at initial decision, main applicants, ${p.yearLabel}, by nationality`,
      name: "Grant rate by nationality",
      unit: "percent",
      dp: 1,
      points: placed.map((row) => ({ label: row.name, value: row.pct })),
      source: kitSource("initialDecisions")
    };
  }

  value("waiting.people", "awaitingInitialDecision", `People awaiting an initial decision on ${on(p.waiting.date)}`, "People waiting", p.waiting.people);
  value("waiting.main", "awaitingInitialDecision", `Main applicants awaiting an initial decision on ${on(p.waiting.date)}`, "Main applicants", p.waiting.main);
  value("waiting.dependants", "awaitingInitialDecision", `Dependants awaiting an initial decision on ${on(p.waiting.date)}`, "Dependants", p.waiting.dependants);
  value("waiting.long", "awaitingInitialDecision", `Main applicants waiting 12 months or more on ${on(p.waiting.date)}`, "Waiting 12 months or more", p.waiting.overTwelveMonths);

  value("support.total", "onSupport", `People receiving asylum support on ${on(p.support.date)}`, "People on support", p.support.total);
  group("support", "onSupport", `People receiving asylum support on ${on(p.support.date)}, by accommodation`, p.support.accommodation);

  group("returns", "returns", `Returns from the UK, ${p.yearLabel}`, p.returns.rows);
  value("returns.all", "returns", `Returns from the UK, ${p.yearLabel}`, "All returns", p.returns.total);
  value("returns.asylum", "asylumRelatedReturns", `Asylum-related returns from the UK, ${p.yearLabel}`, "Asylum-related returns", p.returns.asylumRelated);

  value("detention.entering", "enteringDetention", `Entries into immigration detention, ${p.yearLabel}`, "Entries into detention", p.detention.entering);
  value("detention.held", "inDetention", `People held in immigration detention on ${on(p.detention.date)}`, "People held", p.detention.held);
  value("detention.leaving", "leavingDetention", `Occasions of leaving immigration detention, ${p.yearLabel}`, "Occasions of leaving", p.detention.leavingTotal);
  group("leaving", "leavingDetention", `Occasions of leaving immigration detention, by reason, ${p.yearLabel}`, p.detention.leaving);

  value("age.raised", "ageDisputes", `Age disputes raised, ${p.yearLabel}`, "Age disputes raised", p.age.raised);
  value("age.under18", "ageDisputes", `Age disputes closed with the person found to be 17 or under, ${p.yearLabel}`, "Found to be 17 or under", p.age.under18);
  value("age.adult", "ageDisputes", `Age disputes closed with the person found to be 18 or over, ${p.yearLabel}`, "Found to be 18 or over", p.age.adult);

  group("scheme", "resettlement", `People arriving under a resettlement scheme, ${p.yearLabel}`, p.resettlement.rows);

  return { set: defineFigures(records), keys: new Set(Object.keys(records)) };
}

/** The key if the figure exists for this nationality, else null: SummaryRow leaves a null fact out. */
export function has(p: NationalityProfile, k: string): string | null {
  profileFigures(p);
  return present.get(p.slug)!.has(k) ? k : null;
}

/** Figure keys of the rows with a count above zero, in the sheet's order; zero rows are listed in words. */
export function barRows(p: NationalityProfile, prefix: string, rows: Row[]): { figure: string }[] {
  return rows.filter((row) => (row.value ?? 0) > 0 && has(p, key(prefix, row.id))).map((row) => ({ figure: key(prefix, row.id) }));
}
export const zeroRows = (rows: Row[]) => rows.filter((row) => row.value === 0).map((row) => row.label);
export const unpublishedRows = (rows: Row[]) => rows.filter((row) => row.value === null).map((row) => row.label);
