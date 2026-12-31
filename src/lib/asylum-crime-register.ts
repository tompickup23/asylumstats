/**
 * The asylum seeker crime register (scope label case_register): totals from a private list of court
 * cases, one row per case, in src/data/live/asylum-crime-register.json.
 *
 * Copy rules (CLAUDE.md, "Asylum seeker crime section"): the unit is a court case the register holds,
 * never "asylum seekers convicted" as a national count, a rate, a share of asylum seekers or a trend;
 * no name, place or case id; nothing here is set beside the Ministry of Justice convictions by
 * nationality, the prison counts, the illegal working lists or any count of asylum claims.
 * tests/asylum-crime-register.test.ts holds this.
 */
import { defineFigures, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import mart from "../data/live/asylum-crime-register.json";
import { formatLongDate } from "./headline-figures";

export const ASYLUM_CRIME_HUB_PATH = "/asylum-seeker-crime/";
export const ASYLUM_CRIME_FINDING_PREFIX = "asylum-seeker-crime-";
export const ASYLUM_CRIME_FINDINGS = [
  { slug: "asylum-seeker-crime-by-type", title: "Asylum seeker crime by type" },
  { slug: "asylum-seeker-crime-by-nationality", title: "Asylum seeker crime by nationality" }
] as const;
/** The day the section was written: its sitemap lastmod. Set it to the release day at merge. */
export const ASYLUM_CRIME_ADDED = "2026-12-31";
export const asylumCrimeFindingPath = (slug: string) => `/findings/${slug}/`;
export const isAsylumCrimeFinding = (id: string) => id.startsWith(ASYLUM_CRIME_FINDING_PREFIX);

const int = (n: number) => new Intl.NumberFormat("en-GB").format(n);
/** A share of the cases held, to the nearest whole per cent. */
const pct = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;

export const register = mart;
export const registerSummary = () => ({
  cases: int(mart.cases),
  asOf: formatLongDate(mart.asOf),
  from: mart.years.from,
  to: mart.years.to,
  decisions: int(mart.cases - mart.sources.reports),
  tribunal: int(mart.sources.tribunal),
  appeal: int(mart.sources.courtOfAppeal),
  appealSource: mart.sources.courtOfAppeal === 1 ? "1 from a Court of Appeal judgment" : `${int(mart.sources.courtOfAppeal)} from Court of Appeal judgments`,
  otherCourts: int(mart.sources.otherCourts),
  reports: int(mart.sources.reports),
  recent: int(mart.years.bands.at(-1)!.cases),
  stated: int(mart.nationality.stated),
  notStated: int(mart.nationality.notStated),
  smallNationalities: mart.nationality.smallNationalities,
  smallCases: int(mart.nationality.smallCases),
  minListed: mart.nationality.minListed
});

export const typeRows = () =>
  mart.types.map((t) => ({ name: t.name, cases: int(t.cases), share: pct(t.cases, mart.cases), decisions: int(t.decisions), reports: int(t.reports) }));
export const nationalityRows = () =>
  mart.nationality.listed.map((n) => ({ name: n.name, cases: int(n.cases), share: pct(n.cases, mart.nationality.stated) }));

const inSentence = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);
/**
 * Said under the type chart: the order of the groups comes from the years searched hardest. A caution
 * about where the site looked, never a comparison over time.
 */
export function typeOrderNote(): string {
  const h = mart.hardestYears;
  const lead = mart.types[0];
  const rest = mart.types.map((t) => ({ name: inSentence(t.name), cases: t.cases - t.hardestYears })).sort((a, b) => b.cases - a.cases);
  return `The order depends on where this site looked. In the ${int(h.cases)} cases from ${h.from} and ${h.to}, the years searched hardest, ${int(lead.hardestYears)} are ${inSentence(lead.name)}. In the other ${int(mart.cases - h.cases)}, ${rest[0].name} comes first with ${int(rest[0].cases)}, then ${rest[1].name} with ${int(rest[1].cases)} and ${rest[2].name} with ${int(rest[2].cases)}. This is not a trend.`;
}
/** Said under the nationality chart: the order differs between decisions and reports. */
export function nationalityOrderNote(): string {
  const list = (rows: Array<{ name: string; cases: number }>) => {
    const parts = rows.map((r) => `${r.name === "Democratic Republic of Congo" ? "the " : ""}${r.name} ${int(r.cases)}`);
    return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  };
  const { decisions, reports } = mart.nationality.bySource;
  return `The order depends on the kind of source. The four given most often in tribunal and court decisions: ${list(decisions)}. In news and other reports: ${list(reports)}.`;
}

const CHART_ROWS = 10;
/** Ten, or more where the tenth is a tie: a tie is never split. */
const tenthType = mart.types[CHART_ROWS - 1].cases;
export const typeKeys = mart.types.filter((t) => t.cases >= tenthType).map((t) => `type.${t.name}`);
const tenth = mart.nationality.listed[CHART_ROWS - 1].cases;
export const nationalityKeys = mart.nationality.listed.filter((n) => n.cases >= tenth).map((n) => `nat.${n.name}`);

export function registerFigures(): FigureSet {
  const source = {
    publisher: "Asylum Stats",
    title: "Asylum seeker crime register, compiled from tribunal decisions, court judgments, official homicide reviews, and news, police, prosecution and court reports",
    table: "totals",
    edition: `as at ${formatLongDate(mart.asOf)}`,
    url: `https://asylumstats.co.uk${ASYLUM_CRIME_HUB_PATH}`,
    publicationDate: mart.asOf
  };
  const value = (name: string, cases: number, label: string) => ({
    kind: "value", unit: "count", dp: 0, value: cases, name, label,
    display: { full: int(cases), round: int(cases), short: int(cases) }, source
  });
  return defineFigures(Object.fromEntries([
    ...mart.types.map((t) => [`type.${t.name}`, value(t.name, t.cases, "Court cases in the register")]),
    ...mart.nationality.listed.map((n) => [`nat.${n.name}`, value(n.name, n.cases, "Court cases in the register")])
  ]));
}
