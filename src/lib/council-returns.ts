import rawReturns from "../data/live/council-returns.json";
import areaCodeAliases from "../data/area-code-aliases.json";
import { getParentUtla } from "./area-hierarchy";
import type { CouncilMoneyBasis } from "./council-money-basis";

/**
 * What councils in England reported to central government on the asylum lines of their
 * returns, from MHCLG's Revenue Outturn and Revenue Account files and the Department for
 * Education's children looked after statistics. Built by
 * scripts/transform/transform-council-returns.mjs (npm run ingest:councilreturns, by hand)
 * into data/marts/council_returns/council-returns.json, copied here by sync-live.
 *
 * Four series, each on its own basis, never added to one another or to the grants register:
 *   outturn_spending       council_outturn   RO3 lines 18, 26 and 49, GBP thousand
 *   grants_reported        council_outturn   RG line 839 (Asylum Seekers) and 541 (Homes for Ukraine), GBP thousand
 *   budget                 council_budget    RA 2026-27 lines 326 and 349, GBP thousand
 *   children_looked_after  published_count   unaccompanied asylum-seeking children on 31 March
 * The spending lines are a floor (placements are recorded elsewhere) and the grant line mixes
 * schemes: read the mart's cautions before using either.
 */

export type ReturnsSeries = "outturn_spending" | "grants_reported" | "budget" | "children_looked_after";

export const SERIES_BASIS: Readonly<Record<ReturnsSeries, CouncilMoneyBasis>> = {
  outturn_spending: "council_outturn",
  grants_reported: "council_outturn",
  budget: "council_budget",
  children_looked_after: "published_count"
};

export type ReturnStatus = "submitted" | "not submitted" | "total";

export interface ReturnsSource {
  publisher: string;
  title: string;
  edition: string;
  page: string;
  pageUrl: string;
  url: string;
  sha256: string;
  table: string;
  licence: string;
}

/** GBP thousand, as published. */
export interface LineMeasures {
  exp: number;
  inc: number;
  net: number;
}

interface Figure<B extends CouncilMoneyBasis> {
  areaCode: string;
  year: string;
  basis: B;
  /** Key into the mart's sources block. */
  source: string;
}

export interface OutturnFigure extends Figure<"council_outturn"> {
  status: ReturnStatus;
  /** By RO3 line ("18", "26", "49"). A line not collected that year is absent; a return not submitted is null. */
  lines: Partial<Record<"18" | "26" | "49", LineMeasures | null>>;
}

export interface GrantReportedFigure extends Figure<"council_outturn"> {
  line: "839" | "541";
  status: ReturnStatus;
  /** GBP thousand, or null where the return was not submitted or the line cannot be told apart. */
  amount: number | null;
  /** Both rows as published where a council's sheet holds two rows with the pre-filled name. */
  rowsAsPublished?: number[];
  note?: "two-rows";
}

export interface BudgetFigure extends Figure<"council_budget"> {
  status: ReturnStatus;
  lines: Record<"326" | "349", number> | null;
}

export interface ChildrenLookedAfterFigure extends Figure<"published_count"> {
  atDate: string;
  /** Null where the publisher gives a marker instead of a count. */
  count: number | null;
  /** The publisher's marker: c suppressed, z not applicable. Never filled or estimated. */
  marker?: string;
}

export interface CouncilReturnsMart {
  dataset: "council-returns";
  description: string;
  unit: { money: string; children: string };
  unitStatement: string;
  series: Record<ReturnsSeries, { basis: CouncilMoneyBasis; unit: string; [key: string]: unknown }>;
  definitions: Array<{ form: string; line: string; quote: string; source: string; updated: string; heading?: string }>;
  cautions: string[];
  reconciliationRule: string;
  grossingNote: string;
  uplifts: Array<{ year: string; lines: string; classes: string[]; quote: string; source: string }>;
  sources: Record<string, ReturnsSource>;
  england: {
    outturn_spending: OutturnFigure[];
    grants_reported: GrantReportedFigure[];
    grantsReportedNote: string;
    budget: BudgetFigure[];
    children_looked_after: ChildrenLookedAfterFigure[];
  };
  reconciliation: Record<ReturnsSeries, Array<Record<string, unknown>>>;
  notSubmitted: Array<{ areaCode: string; name: string; year: string; series: string }>;
  otherAuthorities: Array<{ code: string; name: string; year: string }>;
  councils: Record<string, { name: string; tier: string | null; fileCodes?: string[]; abolished?: { lastYear: string; publisherNote: string } }>;
  outturn_spending: OutturnFigure[];
  grants_reported: GrantReportedFigure[];
  budget: BudgetFigure[];
  children_looked_after: ChildrenLookedAfterFigure[];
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
 * Barnsley and Sheffield are E08000038 and E08000039 on this site and E08000016 and
 * E08000019 in older MHCLG and Department for Education rows. The mart holds the site's
 * codes; this accepts either.
 */
const SITE_CODE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(areaCodeAliases.aliases).map(([siteCode, otherCode]) => [otherCode, siteCode])
);

export function returnsAreaCode(areaCode: string): string {
  return SITE_CODE[areaCode] ?? areaCode;
}

type ViaCounty = { countyCode: string; countyName: string } | null;
export type AreaRow<T> = T & {
  /** Set when the row is the parent county's, shown on a district page. Never add it to the district's own rows. */
  viaCounty: ViaCounty;
};

export interface AreaReturns {
  areaCode: string;
  viaCounty: ViaCounty;
  outturn_spending: AreaRow<OutturnFigure>[];
  grants_reported: AreaRow<GrantReportedFigure>[];
  budget: AreaRow<BudgetFigure>[];
  children_looked_after: AreaRow<ChildrenLookedAfterFigure>[];
}

function rowsFor<T extends { areaCode: string }>(rows: T[], code: string, parent: ViaCounty): AreaRow<T>[] {
  const own = rows.filter((row) => row.areaCode === code).map((row) => ({ ...row, viaCounty: null }));
  const county = parent ? rows.filter((row) => row.areaCode === parent.countyCode).map((row) => ({ ...row, viaCounty: parent })) : [];
  return [...own, ...county];
}

/**
 * The returns that apply to an area: its own council's rows in each series, and for a
 * two-tier district (E07) its county's rows as well, labelled with viaCounty. Children's
 * services and most children looked after sit with the county; a district reports its own
 * lines too. The two councils are separate bodies, so a page shows them apart and never sums
 * them. Each series keeps its own basis: no row here mixes bases.
 */
export function returnsForArea(areaCode: string): AreaReturns {
  const code = returnsAreaCode(areaCode);
  const parent = getParentUtla(code);
  const result: AreaReturns = {
    areaCode: code,
    viaCounty: null,
    outturn_spending: rowsFor(data.outturn_spending, code, parent),
    grants_reported: rowsFor(data.grants_reported, code, parent),
    budget: rowsFor(data.budget, code, parent),
    children_looked_after: rowsFor(data.children_looked_after, code, parent)
  };
  const anyCounty = (["outturn_spending", "grants_reported", "budget", "children_looked_after"] as const).some((series) =>
    result[series].some((row) => row.viaCounty)
  );
  result.viaCounty = anyCounty ? parent : null;
  return result;
}

/** The published England rows for one series. MHCLG grosses these up for missing returns: they are not sums of councils. */
export function englandReturns<S extends ReturnsSeries>(series: S): CouncilReturnsMart["england"][S] {
  return data.england[series];
}
