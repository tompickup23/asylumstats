import rawGrantLines from "../data/live/ho-grant-lines.json";
import areaCodeAliases from "../data/area-code-aliases.json";
import { getParentUtla } from "./area-hierarchy";
import { combinable } from "./council-money-basis";

/**
 * Home Office grant lines to councils from its spending over £25,000 files, from August 2026,
 * by the scheme reference in each transaction number. Built by
 * scripts/transform/transform-ho-spend.mjs with scripts/lib/ho-grant-lines.mjs (npm run
 * ingest:hospend, which the refresh job runs) into data/marts/ho_spend/ho-grant-lines.json,
 * copied here by sync-live.
 *
 * Every figure is basis "published_transaction": what the Home Office published as paid, line
 * by line. Never add one to an amount awarded (grants register), a council return or an audited
 * account. Payments under £25,000 are not published, so an area with no line is returned with
 * no figure at all, never with zero. Nothing here is a count of anything but payment lines.
 */

export type GrantGroup =
  | "unaccompanied_children"
  | "leaving_care"
  | "afghan_schemes"
  | "resettlement"
  | "dispersal"
  | "regional_partnership";

interface Amount {
  lines: number;
  amountGbp: number;
}

interface Figure extends Amount {
  key: string;
  basis: "published_transaction";
  /** Keys into the mart's sources block. */
  sources: string[];
}

export interface GrantSource {
  publisher: string;
  title: string;
  publication: string;
  url: string;
}

export interface GrantInstruction {
  reference: string;
  financialYear: string;
  title: string;
  issued: string;
  version: string;
  pageUrl: string;
  url: string;
  urlKind: "govuk" | "internet_archive_of_govuk";
  printedWhere: string;
  printedNumber: string;
  rateParagraph: string | null;
  incentiveParagraph: string | null;
}

export interface GrantScheme {
  key: string;
  reference: string;
  group: GrantGroup;
  name: string;
  /** True where no funding instruction prints the reference; inferredReason says why it is read as it is. */
  inferred: boolean;
  inferredReason: string | null;
  /** Keys into the mart's instructions block. */
  instructions: string[];
}

export interface CouncilGrantRow extends Figure {
  areaCode: string;
  group: GrantGroup;
  yearTag: string;
  references: string[];
}

export interface ReferenceTotal extends Figure {
  reference: string;
  group: GrantGroup;
  yearTags: Record<string, Amount>;
  council: Amount;
  nonCouncil: Amount;
  unmatched: Amount;
}

export interface HomeOfficeGrantLinesMart {
  dataset: "ho-grant-lines";
  generatedAt: string;
  basis: "published_transaction";
  licence: string;
  description: string;
  coverage: {
    firstMonth: string | null;
    lastMonth: string | null;
    monthsWithLines: string[];
    filesFrom: string | null;
    filesTo: string | null;
    monthsWithoutLines: string[];
    threshold: string;
    history: string;
  };
  cautions: string[];
  notPublishedCaution: string;
  groups: GrantGroup[];
  sources: Record<string, GrantSource>;
  instructions: Record<string, GrantInstruction>;
  schemes: GrantScheme[];
  national: {
    byReference: ReferenceTotal[];
    byMonth: Array<Figure & { month: string }>;
  };
  councils: CouncilGrantRow[];
  nonCouncil: Array<Figure & { payee: string; recipientType: string; reference: string; group: GrantGroup }>;
  unmatched: Array<Figure & { payee: string; reason: string; reference: string; group: GrantGroup }>;
  rateFit: Array<{ key: string; group: GrantGroup; financialYear: string; test: string; incentiveTest: string | null; lines: number; exactMultiple: number; incentive: number; neither: number }>;
  outOfScope: Array<{ kind: string; value: string; reason: string; lines: number; amountGbp: number; basis: "published_transaction" }>;
}

const data = rawGrantLines as unknown as HomeOfficeGrantLinesMart;

export function loadHomeOfficeGrantLines(): HomeOfficeGrantLinesMart {
  return data;
}

export function grantLineSource(id: string): GrantSource {
  const source = data.sources[id];
  if (!source) throw new Error(`Home Office grant lines: no source "${id}"`);
  return source;
}

/** Barnsley and Sheffield: either code works, the mart holds the site's. */
const SITE_CODE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(areaCodeAliases.aliases).map(([siteCode, otherCode]) => [otherCode, siteCode])
);

export function grantLinesAreaCode(areaCode: string): string {
  return SITE_CODE[areaCode] ?? areaCode;
}

type ViaCounty = { countyCode: string; countyName: string } | null;

export interface SchemeLines {
  group: GrantGroup;
  /** The council the lines were paid to: the area's own, or its county's (then viaCounty is set). */
  areaCode: string;
  /** Set when the lines are the parent county's, shown on a district page. Never add them to the district's own. */
  viaCounty: ViaCounty;
  references: string[];
  lines: number;
  amountGbp: number;
  yearTags: Record<string, Amount>;
  basis: "published_transaction";
  sources: string[];
}

export interface AreaGrantLines {
  areaCode: string;
  viaCounty: ViaCounty;
  /** Empty when no line was published for the area or its county. Never filled with zeros. */
  schemes: SchemeLines[];
  coverage: { firstMonth: string | null; lastMonth: string | null };
  cautions: string[];
  /** Always attached: payments under £25,000 are not published, so no line is not no payment. */
  notPublishedCaution: string;
}

function schemesFor(code: string, viaCounty: ViaCounty): SchemeLines[] {
  const rows = data.councils.filter((row) => row.areaCode === code);
  const groups = [...new Set(rows.map((row) => row.group))].sort((a, b) => data.groups.indexOf(a) - data.groups.indexOf(b));
  return groups.map((group) => {
    const own = rows.filter((row) => row.group === group);
    combinable(own);
    const pence = own.reduce((total, row) => total + Math.round(row.amountGbp * 100), 0);
    return {
      group,
      areaCode: code,
      viaCounty,
      references: [...new Set(own.flatMap((row) => row.references))].sort(),
      lines: own.reduce((total, row) => total + row.lines, 0),
      amountGbp: pence / 100,
      yearTags: Object.fromEntries(own.map((row) => [row.yearTag, { lines: row.lines, amountGbp: row.amountGbp }]).sort(([a], [b]) => String(a).localeCompare(String(b)))),
      basis: "published_transaction" as const,
      sources: [...new Set(own.flatMap((row) => row.sources))].sort()
    };
  });
}

/**
 * The grant lines published for an area, by scheme group: its own council's, and for a two-tier
 * district (E07) its county's as well, labelled with viaCounty and kept apart. Children's and
 * leaving care money goes to the county. An area with no published line gets an empty list and
 * the not-published caution, never a zero.
 */
export function grantLinesForArea(areaCode: string): AreaGrantLines {
  const code = grantLinesAreaCode(areaCode);
  const parent = getParentUtla(code);
  const own = schemesFor(code, null);
  const county = parent ? schemesFor(parent.countyCode, parent) : [];
  return {
    areaCode: code,
    viaCounty: county.length ? parent : null,
    schemes: [...own, ...county],
    coverage: { firstMonth: data.coverage.firstMonth, lastMonth: data.coverage.lastMonth },
    cautions: data.cautions,
    notPublishedCaution: data.notPublishedCaution
  };
}

export function grantReferenceTotals(): ReferenceTotal[] {
  return data.national.byReference;
}
