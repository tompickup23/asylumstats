/**
 * The asylum system by nationality: which nationalities have a page at /nationalities/<slug>/,
 * and every number those pages and the hub print (scope label route_specific).
 *
 * Nothing is typed. Every count is read from the nationality mart through src/lib/nationalities.ts,
 * and small boat arrivals from the small boats by nationality mart. Names are the Home Office's.
 *
 * The floor. A nationality has a page when at least PAGE_FLOOR people (main applicants and
 * dependants) claimed asylum under it in the latest four published quarters. Below that most
 * sections would be zeros or single figures. Labels that name no country ("Stateless",
 * "Refugee", "Other and unknown") have no page; they stay in every total.
 *
 * The rule that keeps this apart from the convictions section: no conviction or prison figure
 * is read here, and tests/nationality-profiles.test.ts fails if one is.
 */
import boatsMart from "../data/live/small-boat-nationalities.json";
import { firstThatFits, DESCRIPTION_LIMIT_PX, DESCRIPTION_FONT_PX } from "./serp";
import { fmtInt, formatLongDate } from "./headline-figures";
import {
  addMeasures,
  completeYears,
  latestSnapshot,
  latestYearWindows,
  loadNationalityMart,
  nationalityEntries,
  nationalityGrantRate,
  nationalitySeries,
  valuesFor,
  yearEnding,
  type Count,
  type NationalityEntry,
  type NationalityGrantRate,
  type SeriesId
} from "./nationalities";

export const NATIONALITIES_PATH = "/nationalities/";
export const nationalityProfilePath = (slug: string) => `${NATIONALITIES_PATH}${slug}/`;
/** People claiming asylum in the latest four quarters for a nationality to have a page. */
export const PAGE_FLOOR = 100;
/** Grants plus refusals to main applicants in the latest four quarters for a grant rate to be placed among others. */
export const RATE_FLOOR = 50;
/** Complete calendar years on the claims line: the kit prints every year label, and more than eight touch on a phone. */
export const CLAIMS_LINE_YEARS = 8;
/** The day the pages went live: their dates and sitemap lastmod. It must be the day the pull request that adds them is merged; change it if that day is not this one. */
export const NATIONALITIES_ADDED = "2026-12-31";

/** The exact route categories of table Asy_D01a, in the sheet's order. */
export const ROUTE_MEASURES = ["smallBoat", "clandestine", "withoutDocuments", "studyVisa", "workVisa", "visitorVisa", "otherLeave", "other"] as const;
export const DECISION_MEASURES = ["mainGrantsOfProtection", "mainGrantsOfOtherLeave", "mainRefusals", "mainWithdrawals", "mainAdministrativeOutcomes"] as const;
export const RETURN_MEASURES = ["enforced", "voluntary", "refusedAtPort"] as const;
export const LEAVING_MEASURES = ["returned", "bailedSecretaryOfState", "bailedImmigrationJudge", "grantedLeave", "otherReason"] as const;
export const SCHEME_MEASURES = ["afghanProgramme", "ukResettlementScheme", "mandateScheme", "vulnerablePersonsScheme", "vulnerableChildrenScheme", "gatewayProgramme"] as const;
export const ACCOMMODATION_MEASURES = ["hotel", "otherContingency", "dispersal", "initial", "otherAccommodation", "subsistenceOnly"] as const;

export interface Row { id: string; label: string; value: Count }
export interface NationalityProfile {
  name: string;
  displayName: string;
  slug: string;
  region: string;
  path: string;
  /** "year ending September 2026": the latest four quarters of every flow table. */
  yearLabel: string;
  previousYearLabel: string;
  claims: { people: number; main: number; dependants: number; children: Count; previousPeople: Count; years: { year: number; value: number }[] };
  routes: { rows: Row[]; total: Count };
  boats: { value: number; label: string } | null;
  decisions: { rows: Row[]; total: Count; rate: NationalityGrantRate; placed: boolean };
  waiting: { date: string; people: Count; main: Count; dependants: Count; overTwelveMonths: Count; yearEarlier: Count; yearEarlierDate: string };
  support: { date: string; total: Count; yearEarlier: Count; yearEarlierDate: string; accommodation: Row[] };
  returns: { rows: Row[]; total: Count; home: Count; eu: Count; elsewhere: Count; asylumRelated: Count; toCountry: Count };
  detention: { entering: Count; date: string; held: Count; leaving: Row[]; leavingTotal: Count };
  age: { raised: Count; under18: Count; adult: Count };
  resettlement: { rows: Row[]; total: Count };
}

const total = (values: Count[]): Count => (values.some((v) => v === null) ? null : values.reduce<number>((a, v) => a + (v as number), 0));
const labelOf = (id: SeriesId, measure: string) => nationalitySeries(id).measures.find((m) => m.id === measure)!.label;
const yearRows = (id: SeriesId, name: string, measures: readonly string[]): Row[] =>
  measures.map((measure) => ({ id: measure, label: labelOf(id, measure), value: yearEnding(id, name, measure).latest }));
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** "Contingency Accommodation - Hotel" as "Contingency accommodation: hotel": the Home Office's category, without its dash. */
const withoutDash = (label: string) => capital(label.replace(/\s+-\s+/g, ": ").toLowerCase());

/** People detected arriving in small boats under this recorded nationality, latest four quarters. */
function boatsFor(name: string): NationalityProfile["boats"] {
  const row = boatsMart.nationalities.find((n) => n.name === name);
  const quarters = boatsMart.quarters.slice(-4);
  const flow = nationalitySeries("claims").recentPeriods.slice(4);
  // The two workbooks are one release; if they ever end in different quarters the figure is not shown.
  if (quarters.join() !== flow.join()) return null;
  return { value: row ? row.values.slice(-4).reduce((a, v) => a + v, 0) : 0, label: latestYearWindows("claims").latest.label };
}

function build(entry: NationalityEntry): NationalityProfile {
  const { name } = entry;
  const windows = latestYearWindows("claims");
  const main = yearEnding("claims", name, "mainApplicants");
  const dependants = yearEnding("claims", name, "dependants");
  const yearly = addMeasures([valuesFor("claims", name, "mainApplicants").all, valuesFor("claims", name, "dependants").all]);
  const rate = nationalityGrantRate(name);
  const decisionRows = yearRows("initialDecisions", name, DECISION_MEASURES).map((row) => ({ ...row, label: capital(row.label.replace(/^Main applicants: /, "")) }));
  const returnRows = yearRows("returns", name, RETURN_MEASURES);
  const leaving = yearRows("leavingDetention", name, LEAVING_MEASURES);
  const schemes = yearRows("resettlement", name, SCHEME_MEASURES);
  const waitMain = latestSnapshot("awaitingInitialDecision", name, "mainApplicants");
  const waitDependants = latestSnapshot("awaitingInitialDecision", name, "dependants");
  const supported = latestSnapshot("onSupport", name, "total");
  const held = latestSnapshot("inDetention", name, "people");
  const toCountry = nationalitySeries("returnsToCountry").rows[name]
    ? total(RETURN_MEASURES.map((measure) => yearEnding("returnsToCountry", name, measure).latest))
    : null;
  const routeRows = yearRows("entryRoutes", name, ROUTE_MEASURES);
  return {
    name,
    displayName: entry.displayName,
    slug: entry.slug,
    region: entry.region,
    path: nationalityProfilePath(entry.slug),
    yearLabel: windows.latest.label,
    previousYearLabel: windows.previous.label,
    claims: {
      people: (main.latest ?? 0) + (dependants.latest ?? 0),
      main: main.latest ?? 0,
      dependants: dependants.latest ?? 0,
      children: yearEnding("claims", name, "unaccompaniedChildren").latest,
      previousPeople: total([main.previous, dependants.previous]),
      years: completeYears("claims").slice(-CLAIMS_LINE_YEARS).flatMap(({ year, index }) => (yearly[index] !== null ? [{ year, value: yearly[index] as number }] : []))
    },
    routes: { rows: routeRows, total: total(routeRows.map((r) => r.value)) },
    boats: boatsFor(name),
    decisions: { rows: decisionRows, total: total(decisionRows.map((r) => r.value)), rate, placed: rate.decisions >= RATE_FLOOR },
    waiting: {
      date: waitMain.date,
      main: waitMain.value,
      dependants: waitDependants.value,
      people: total([waitMain.value, waitDependants.value]),
      overTwelveMonths: latestSnapshot("awaitingInitialDecision", name, "mainApplicantsOverTwelveMonths").value,
      yearEarlier: total([waitMain.yearEarlier, waitDependants.yearEarlier]),
      yearEarlierDate: waitMain.yearEarlierDate
    },
    support: {
      date: supported.date,
      total: supported.value,
      yearEarlier: supported.yearEarlier,
      yearEarlierDate: supported.yearEarlierDate,
      accommodation: ACCOMMODATION_MEASURES.map((measure) => ({ id: measure, label: withoutDash(labelOf("onSupport", measure)), value: valuesFor("onSupport", name, measure).recent.at(-1) ?? null }))
    },
    returns: {
      rows: returnRows,
      total: total(returnRows.map((r) => r.value)),
      home: yearEnding("returns", name, "toHomeCountry").latest,
      eu: yearEnding("returns", name, "toEuMemberState").latest,
      elsewhere: yearEnding("returns", name, "toOtherCountry").latest,
      asylumRelated: total(RETURN_MEASURES.map((measure) => yearEnding("asylumRelatedReturns", name, measure).latest)),
      toCountry
    },
    detention: { entering: yearEnding("enteringDetention", name, "entering").latest, date: held.date, held: held.value, leaving, leavingTotal: total(leaving.map((r) => r.value)) },
    age: {
      raised: yearEnding("ageDisputes", name, "raised").latest,
      under18: yearEnding("ageDisputes", name, "closedUnder18").latest,
      adult: yearEnding("ageDisputes", name, "closed18AndOver").latest
    },
    resettlement: { rows: schemes, total: total(schemes.map((r) => r.value)) }
  };
}

let profiles: NationalityProfile[] | undefined;
/** Every label that names a country, alphabetical, whether or not it has a page. */
export function allNationalityProfiles(): NationalityProfile[] {
  profiles ??= nationalityEntries()
    .filter((entry) => entry.namesCountry)
    .map(build)
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "en-GB"));
  return profiles;
}
/** The nationalities with a page: at or above the floor. */
export const nationalityProfiles = (): NationalityProfile[] => allNationalityProfiles().filter((p) => p.claims.people >= PAGE_FLOOR);
export const nationalityProfile = (slug: string) => nationalityProfiles().find((p) => p.slug === slug);
/** The page for a Home Office nationality name, or null where it has none. */
export const nationalityProfileHref = (name: string): string | null => nationalityProfiles().find((p) => p.name === name)?.path ?? null;

/** Nationalities whose grant rate rests on at least RATE_FLOOR decisions, with the rate to one decimal place. */
export function ratePlacedClass(): { name: string; displayName: string; pct: number }[] {
  return allNationalityProfiles().flatMap((p) => (p.decisions.placed && p.decisions.rate.pct !== null ? [{ name: p.name, displayName: p.displayName, pct: p.decisions.rate.pct }] : []));
}

export interface Release { edition: string; published: string; releasePage: string; label: string }
export function nationalityRelease(): Release {
  const { release } = loadNationalityMart();
  return { edition: release.edition.replace(/^Year/, "year"), published: release.releaseDate, releasePage: release.releasePage, label: release.label };
}

/** How many claims the pages cover, for the hub and the methodology block. */
export function coverage() {
  const all = (yearEnding("claims", null, "mainApplicants").latest ?? 0) + (yearEnding("claims", null, "dependants").latest ?? 0);
  const paged = nationalityProfiles().reduce((a, p) => a + p.claims.people, 0);
  return { pages: nationalityProfiles().length, named: allNationalityProfiles().length, allClaims: all, pagedClaims: paged, sharePct: Number(((paged / all) * 100).toFixed(1)) };
}

/** "5,265 people" or "1 person". */
export const people = (value: number) => `${fmtInt(value)} ${value === 1 ? "person" : "people"}`;
export const longDate = (iso: string) => formatLongDate(iso);

export function profileTitle(p: NationalityProfile): string {
  return firstThatFits([
    `${p.displayName}: asylum claims, decisions and returns in the UK`,
    `${p.displayName}: UK asylum claims, decisions and returns`,
    `${p.displayName}: UK asylum claims and decisions`,
    `${p.displayName}: UK asylum figures`
  ]);
}
export const profileHeading = (p: NationalityProfile) => `${p.displayName}: asylum claims, decisions, support and returns`;

export function profileDescription(p: NationalityProfile): string {
  const rate = p.decisions.rate.pct;
  const lead = `${p.displayName}: ${people(p.claims.people)} claimed asylum in the UK in the ${p.yearLabel.replace("year ending", "year to")}.`;
  return firstThatFits(
    [
      `${lead}${rate === null ? "" : ` Grant rate ${rate}%.`} Arrival routes, support and returns.`,
      `${lead} Decisions, support and returns.`,
      lead
    ],
    DESCRIPTION_LIMIT_PX,
    DESCRIPTION_FONT_PX
  );
}

/** The one sentence under the heading: the first question, answered. */
export function profileAnswer(p: NationalityProfile): string {
  const before = p.claims.previousPeople;
  const then = before === null ? "" : ` In the ${p.previousYearLabel} it was ${fmtInt(before)}.`;
  return `${people(p.claims.people)} recorded with ${p.displayName} nationality claimed asylum in the UK in the ${p.yearLabel}: ${fmtInt(p.claims.main)} main applicants and ${fmtInt(p.claims.dependants)} dependants.${then}`;
}

export const HUB_TITLE = "Asylum claims by nationality: claims, grant rates and returns";
export const HUB_HEADING = "The asylum system by nationality";
export function hubDescription(tableRows: number): string {
  const c = coverage();
  return firstThatFits(
    [
      `Asylum claims, initial grant rates, people waiting, people on support and returns for ${tableRows} nationalities, from Home Office tables, with a page for each of ${c.pages}.`,
      `Asylum claims, grant rates, people waiting, support and returns for ${tableRows} nationalities, from Home Office tables.`
    ],
    DESCRIPTION_LIMIT_PX,
    DESCRIPTION_FONT_PX
  );
}
