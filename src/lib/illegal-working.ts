/**
 * The illegal working enforcement mart (scripts/transform/transform-enforcement.mjs), typed,
 * and the one place that sets penalties issued beside debt collected.
 *
 * Two bases meet here. Penalties issued (CP_02) are a published statistic: the gross value
 * of notices served in a quarter, before objections, appeals and the faster payment
 * discount. Debt collected (written answer UIN 48370) is cash received in a quarter, for
 * penalties issued in any year. `issuedBesideCollected()` returns them as two columns, each
 * with its own basis and source, and no total, difference or rate: the Home Office says
 * itself that one quarter's payments can belong to another year's penalties.
 */
import mart from "../data/live/illegal-working-enforcement.json";
import { PENALTY_DEBT_COLLECTED } from "./official-figures";

export interface SeriesSource {
  publisher: string;
  title: string;
  table: string | null;
  tableTitle?: string;
  edition: string;
  published: string;
  updated?: string;
  url: string;
  landing: string;
  basis: "published_statistic";
  notes: Array<{ number: number | null; text: string }> | string[];
}

export interface PenaltyQuarter {
  quarter: string;
  periodStart: string;
  periodEnd: string;
  penaltiesIssued: number;
  grossValueGbpMillion: number;
}

export interface HalfYear {
  period: string;
  periodStart: string;
  periodEnd: string;
  visits: number;
  arrests: number;
  warehousingVisits: number | null;
  warehousingArrests: number | null;
  detained: number | null;
  returnedAfterVisit: number | null;
}

export interface BreakdownRow {
  name: string;
  level: string;
  values: Array<number | null>;
}

export interface Disagreement {
  year: number;
  measure: "visits" | "arrests";
  values: Array<{ value: number; source: string; basis?: string; note?: string }>;
}

export interface EnforcementMart {
  basisRule: string;
  scope: string;
  nextEdition: string | null;
  penalties: { source: SeriesSource; quarters: PenaltyQuarter[] };
  sponsorActions: { source: SeriesSource; comparableFrom: string; quarters: Array<Record<string, number | string>> };
  activity: {
    source: SeriesSource;
    halfYears: HalfYear[];
    regions: { periods: Array<{ period: string; periodStart: string; periodEnd: string }>; visits: BreakdownRow[]; arrests: BreakdownRow[] };
    sectors: { periods: Array<{ period: string; periodStart: string; periodEnd: string }>; visits: BreakdownRow[]; arrests: BreakdownRow[] };
  };
  regionYears: { source: SeriesSource; years: number[]; visits: BreakdownRow[]; arrests: BreakdownRow[] };
  sectorYears: { source: SeriesSource; years: number[]; visits: BreakdownRow[]; arrests: BreakdownRow[] };
  disagreements: Disagreement[];
}

export function loadEnforcement(): EnforcementMart {
  return mart as unknown as EnforcementMart;
}

export interface BasisColumn {
  basis: "published_statistic" | "written_answer";
  label: string;
  source: string;
  url: string;
}

export interface IssuedBesideCollectedRow {
  quarter: string;
  issuedCount: number;
  issuedGrossGbpMillion: number;
  collectedGbpMillion: number;
}

/**
 * Quarters where both bases are published, oldest first. Two columns, each named; nothing
 * here adds, subtracts or divides one by the other.
 */
export function issuedBesideCollected(): { issued: BasisColumn; collected: BasisColumn; rows: IssuedBesideCollectedRow[] } {
  const { penalties } = loadEnforcement();
  const rows = PENALTY_DEBT_COLLECTED.quarters.map(([quarter, collected]) => {
    const issued = penalties.quarters.find((q) => q.quarter === quarter);
    if (!issued) throw new Error(`CP_02 has no ${quarter}, which UIN 48370 reports`);
    return {
      quarter,
      issuedCount: issued.penaltiesIssued,
      issuedGrossGbpMillion: issued.grossValueGbpMillion,
      collectedGbpMillion: collected
    };
  });
  return {
    issued: {
      basis: "published_statistic",
      label: "Gross value of penalties issued",
      source: `Home Office, ${penalties.source.title}, table ${penalties.source.table}`,
      url: penalties.source.url
    },
    collected: {
      basis: PENALTY_DEBT_COLLECTED.basis,
      label: "Penalty debt collected",
      source: PENALTY_DEBT_COLLECTED.source,
      url: PENALTY_DEBT_COLLECTED.url
    },
    rows
  };
}

/** "2026 Q3" -> "July to September 2026". */
export function quarterLabel(quarter: string): string {
  const match = quarter.match(/^(\d{4}) Q([1-4])$/);
  if (!match) throw new Error(`Not a quarter: ${quarter}`);
  const names = ["January to March", "April to June", "July to September", "October to December"];
  return `${names[Number(match[2]) - 1]} ${match[1]}`;
}

/** £ millions as the Home Office prints them, to one decimal place: 37.7 -> "£37.7 million". */
export function gbpMillion(value: number): string {
  return `£${value.toFixed(1)} million`;
}
