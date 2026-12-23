import rawReturns from "../data/live/council-returns.json";
import areaCodeAliases from "../data/area-code-aliases.json";
import { getParentUtla } from "./area-hierarchy";
import { assertSameBasis, type CouncilMoneyBasis } from "./council-money-basis";

/**
 * What councils report in their own returns about asylum and refugee money and children:
 * MHCLG Revenue Outturn spending lines and the grant they say they received, the 2026-27
 * Revenue Account budget lines, and the Department for Education's count of unaccompanied
 * asylum-seeking children looked after at 31 March. Built by
 * scripts/transform/transform-council-returns.mjs (npm run ingest:councilreturns, by hand,
 * once a year) into data/marts/council_returns/council-returns.json, copied here by sync-live.
 *
 * Money is in £ thousand as published. Each series has one basis, and figures from different
 * series are never added together or set against each other: the spending lines are a floor
 * (placements sit in general lines), the grant line mixes schemes, and a budget is not outturn.
 */

export type ReturnsSeries = "outturn_spending" | "grants_reported" | "budget" | "children_looked_after";

export const SERIES_BASIS: Readonly<Record<ReturnsSeries, CouncilMoneyBasis>> = {
  outturn_spending: "council_outturn",
  grants_reported: "council_outturn",
  budget: "council_budget",
  children_looked_after: "published_count"
};

export interface ReturnsSource {
  publisher: string;
  title: string;
  page: string;
  pageUrl: string;
  url: string;
  downloadUrl?: string;
  edition: string;
  file: string;
  sha256: string;
  updated: string;
  units?: string;
  unitsStatement?: string;
  table?: string;
}

interface Figure<B extends CouncilMoneyBasis> {
  year: string;
  basis: B;
  /** Key into the mart's sources. */
  source: string;
}

export interface OutturnFigure extends Figure<"council_outturn"> {
  line: "18" | "26" | "49";
  status: "submitted" | "not_submitted";
  /** £ thousand; null when the return was not submitted. */
  totalExpenditure: number | null;
  totalIncome: number | null;
  netCurrentExpenditure: number | null;
}

export interface GrantReportedFigure extends Figure<"council_outturn"> {
  grant: "Asylum Seekers" | "Homes for Ukraine";
  status: "submitted" | "not_submitted";
  /** £ thousand; null when not submitted, or when the grant name is on more than one line. */
  amount: number | null;
  lines?: number[];
  note?: "same_name_lines";
}

export interface BudgetFigure extends Figure<"council_budget"> {
  line: "326" | "349";
  status: "submitted" | "not_received";
  amount: number | null;
  marker?: string;
}

export interface ChildrenFigure extends Figure<"published_count"> {
  date: string;
  /** Null where the publisher suppressed (c) or marked not applicable (z). */
  count: number | null;
  marker?: string;
}

export interface SeriesFigures {
  outturn_spending: OutturnFigure;
  grants_reported: GrantReportedFigure;
  budget: BudgetFigure;
  children_looked_after: ChildrenFigure;
}

export interface CouncilReturns {
  areaCode: string;
  areaName: string;
  sourceNames: string[];
  class: string | null;
  /** Set for a council abolished in the period; its rows stay under the code the file used. */
  former: { ended: string; successorCodes: string[]; note: string } | null;
  outturn_spending: OutturnFigure[];
  grants_reported: GrantReportedFigure[];
  budget: BudgetFigure[];
  children_looked_after: ChildrenFigure[];
}

export interface CouncilReturnsMart {
  dataset: "council-returns";
  description: string;
  units: { money: string; children: string };
  notSubmittedNote: string;
  duplicateLinesNote: string;
  markers: Record<string, string>;
  sources: Record<string, ReturnsSource>;
  series: Record<ReturnsSeries, { basis: CouncilMoneyBasis; unit: string; [key: string]: unknown }>;
  definitions: Array<{ id: string; appliesTo: string; heading: string; text: string; source: string; url: string; updated: string }>;
  cautions: Array<{ id: string; text: string }>;
  knownDifferences: Array<{ series: string; year: string; line: string; class: string; reason: string; sourceTitle: string; sourceUrl: string }>;
  reconciliation: Array<{ series: string; year: string; line: string; measure: string; england: number; classTotalSum: number; verdict: string; classes: unknown[] }>;
  childrenChecks: Array<{ year: string; national: number; councils: number; councilSum: number; suppressed: number; notApplicable: number; difference: number }>;
  england: { [S in ReturnsSeries]: SeriesFigures[S][] };
  councils: CouncilReturns[];
}

const data = rawReturns as unknown as CouncilReturnsMart;

export function loadCouncilReturns(): CouncilReturnsMart {
  return data;
}

export function returnsSource(id: string): ReturnsSource {
  const source = data.sources[id];
  if (!source) throw new Error(`council returns: no source "${id}"`);
  return source;
}

/**
 * Barnsley and Sheffield are E08000038 and E08000039 on this site and E08000016 and E08000019
 * in MHCLG and Department for Education files. The mart holds the site's codes; this accepts either.
 */
const SITE_CODE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(areaCodeAliases.aliases).map(([siteCode, otherCode]) => [otherCode, siteCode])
);

export function returnsAreaCode(areaCode: string): string {
  return SITE_CODE[areaCode] ?? areaCode;
}

export interface AreaReturns extends CouncilReturns {
  /** Set when this is the parent county's entry, shown on a district page. Never add it to the district's own. */
  viaCounty: { countyCode: string; countyName: string } | null;
}

const byCode = new Map(data.councils.map((c) => [c.areaCode, c]));

/**
 * The returns that apply to an area: its own council's, and for a two-tier district (E07) its
 * county's as well, labelled with viaCounty. Children's services are the county's; a district
 * page shows the county's figures as the county's and never sums the two councils.
 */
export function returnsForArea(areaCode: string): {
  areaCode: string;
  entries: AreaReturns[];
  viaCounty: { countyCode: string; countyName: string } | null;
} {
  const code = returnsAreaCode(areaCode);
  const own = byCode.get(code);
  const parent = getParentUtla(code);
  const county = parent ? byCode.get(parent.countyCode) : undefined;
  const entries: AreaReturns[] = [];
  if (own) entries.push({ ...own, viaCounty: null });
  if (county && parent) entries.push({ ...county, viaCounty: parent });
  return { areaCode: code, entries, viaCounty: county ? parent : null };
}

/**
 * One series for an area, own council first then county, each figure labelled. Every figure
 * returned shares one basis; the guard throws if the mart ever says otherwise.
 */
export function seriesForArea<S extends ReturnsSeries>(
  areaCode: string,
  series: S
): Array<SeriesFigures[S] & { areaCode: string; viaCounty: AreaReturns["viaCounty"] }> {
  const rows = returnsForArea(areaCode).entries.flatMap((entry) =>
    (entry[series] as SeriesFigures[S][]).map((figure) => ({ ...figure, areaCode: entry.areaCode, viaCounty: entry.viaCounty }))
  );
  if (rows.length) assertSameBasis([...rows, { basis: SERIES_BASIS[series] }]);
  return rows;
}

/** The published England row for a series. No England row is published for the Asylum Seekers grant line. */
export function englandReturns<S extends ReturnsSeries>(series: S): SeriesFigures[S][] {
  const rows = data.england[series] as SeriesFigures[S][];
  if (rows.length) assertSameBasis([...rows, { basis: SERIES_BASIS[series] }]);
  return rows;
}
