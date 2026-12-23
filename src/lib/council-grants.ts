import rawGrants from "../data/live/council-grants.json";
import areaCodeAliases from "../data/area-code-aliases.json";
import { getParentUtla } from "./area-hierarchy";
import type { CouncilMoneyBasis } from "./council-money-basis";

/**
 * Grants awarded to councils for asylum and refugee schemes, from the Cabinet Office
 * government grants registers. Built by scripts/transform/transform-grants-register.mjs
 * (npm run ingest:grantsregister, by hand, once a year) into
 * data/marts/grants_register/council-grants.json, copied here by sync-live.
 *
 * Every amount is awarded, as per the funding agreement: never call it paid or received,
 * and never add it to a figure on another basis (published transactions, council returns).
 */

export type GrantGroup =
  | "dispersal"
  | "unaccompanied_children"
  | "leaving_care"
  | "afghan_schemes"
  | "resettlement"
  | "homes_for_ukraine"
  | "large_sites"
  | "regional_partnership"
  | "other";

export type CouncilTier =
  | "unitary"
  | "district"
  | "metropolitan_district"
  | "london_borough"
  | "county"
  | "scottish_council"
  | "welsh_council"
  | "northern_ireland_district"
  | "other";

export interface GrantSource {
  publisher: string;
  title: string;
  edition: string;
  sheet: string;
  url: string;
}

interface AwardedFigure {
  basis: Extract<CouncilMoneyBasis, "awarded">;
  source: GrantSource;
}

export interface CouncilGrantRow extends AwardedFigure {
  areaCode: string;
  areaName: string;
  tier: CouncilTier;
  edition: string;
  group: GrantGroup;
  awards: number;
  negativeAwards: number;
  /** Net of any negative awards, GBP. */
  amountAwarded: number;
  /** Sum of the negative awards alone (zero or below), GBP. */
  negativeAmount: number;
  schemes: Array<{ schemeCode: string; schemeTitle: string; awards: number; amountAwarded: number }>;
  /** The register's spellings that were placed on this council. */
  recipientNames: string[];
}

export interface NationalSchemeFigure extends AwardedFigure {
  edition: string;
  group: GrantGroup;
  schemeCode: string;
  schemeTitle: string;
  department: string;
  awards: number;
  negativeAwards: number;
  amountAwarded: number;
  negativeAmount: number;
  councilAwards: number;
  councilAmount: number;
  unmatchedAwards: number;
  unmatchedAmount: number;
  nonCouncilAwards: number;
  nonCouncilAmount: number;
}

export interface UnplacedAward extends AwardedFigure {
  edition: string;
  group: GrantGroup;
  schemeCode: string;
  schemeTitle: string;
  recipient: string;
  awards: number;
  amountAwarded: number;
}

export interface UnmatchedAward extends UnplacedAward {
  reason: string;
}

export interface NonCouncilAward extends UnplacedAward {
  recipientType: string;
  hostAreaCode?: string;
}

export interface CouncilGrantsMart {
  dataset: "council-grants";
  basis: "awarded";
  description: string;
  amountNote: string;
  negativeNote: string;
  regionalNote: string;
  gapsNote: string;
  editions: Array<{
    edition: string;
    publisher: string;
    title: string;
    page: string;
    pageUrl: string;
    url: string;
    sheet: string;
    sha256: string;
    updated: string;
  }>;
  groups: Record<GrantGroup, string>;
  schemes: Array<{ edition: string; schemeCode: string; schemeTitle: string; department: string; group: GrantGroup; reason: string }>;
  national: NationalSchemeFigure[];
  councils: CouncilGrantRow[];
  unmatched: UnmatchedAward[];
  nonCouncil: NonCouncilAward[];
}

const data = rawGrants as unknown as CouncilGrantsMart;

export function loadCouncilGrants(): CouncilGrantsMart {
  return data;
}

/**
 * Barnsley and Sheffield are E08000038 and E08000039 in the Home Office data this site's
 * areas come from, and E08000016 and E08000019 in ONS and MHCLG files. The mart holds the
 * site's codes; this accepts either.
 */
const SITE_CODE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(areaCodeAliases.aliases).map(([siteCode, otherCode]) => [otherCode, siteCode])
);

export function grantAreaCode(areaCode: string): string {
  return SITE_CODE[areaCode] ?? areaCode;
}

export interface AreaGrantRow extends CouncilGrantRow {
  /** Set when the row is the parent county's, shown on a district page. Never add it to the district's own rows. */
  viaCounty: { countyCode: string; countyName: string } | null;
}

/**
 * The register rows that apply to an area: its own council's awards, and for a two-tier
 * district (E07) its county's as well, labelled with viaCounty. Children's and Ukraine money
 * goes to the county; dispersal money goes to the district. The two councils are separate
 * bodies, so a page shows them apart and never sums them.
 */
export function grantsForArea(areaCode: string): {
  areaCode: string;
  rows: AreaGrantRow[];
  viaCounty: { countyCode: string; countyName: string } | null;
} {
  const code = grantAreaCode(areaCode);
  const own: AreaGrantRow[] = data.councils.filter((row) => row.areaCode === code).map((row) => ({ ...row, viaCounty: null }));
  const parent = getParentUtla(code);
  const county: AreaGrantRow[] = parent
    ? data.councils.filter((row) => row.areaCode === parent.countyCode).map((row) => ({ ...row, viaCounty: parent }))
    : [];
  return { areaCode: code, rows: [...own, ...county], viaCounty: county.length ? parent : null };
}

/** National totals for one edition, every in-scope scheme. */
export function nationalGrants(edition?: string): NationalSchemeFigure[] {
  return edition ? data.national.filter((row) => row.edition === edition) : data.national;
}
