/**
 * Area comparisons: each council's asylum support and refugee scheme figures beside HMRC
 * median taxpayer income, and councils grouped into income fifths.
 *
 * The only reader of src/data/live/area-comparisons.json (built by
 * scripts/transform/transform-area-comparisons.mjs, synced from
 * data/marts/area_comparisons/). Pages read it through these helpers;
 * tests/shared-figure-sources.test.ts enforces that.
 *
 * Counts and median income are basis "published". Rates, ranks, fifths, shares and
 * correlations are "derived" and name their inputs. Homes for Ukraine is a count of
 * arrivals, while the asylum and Afghan figures are stocks on the snapshot date: compare
 * them side by side with that said, never as one measure.
 *
 * Deprivation is the MHCLG English indices of deprivation 2025 (File 10, IMD worksheet),
 * England only: councils elsewhere carry nulls and a note. Rank 1 is the most deprived.
 */
import data from "../data/live/area-comparisons.json";
import { projectionCode } from "./ethnic-projections";

export type ComparisonMeasure = "supported" | "dispersal" | "contingency" | "ukraine" | "afghan";
export type RankedMeasure = ComparisonMeasure | "income";
export const COMPARISON_MEASURES: readonly ComparisonMeasure[] = ["supported", "dispersal", "contingency", "ukraine", "afghan"];

export type SourceKey = "homeOffice" | "homeOfficeEngland" | "hmrc" | "iod";

export interface ComparisonSource {
  publisher: string;
  title: string;
  table: string;
  edition: string;
  date: string;
  publishedAt: string;
  sourceUrl: string;
  [key: string]: string;
}

export interface MeasureValue {
  count: number | null;
  countBasis: "published";
  source: "homeOffice";
  column: string;
  suppressed?: boolean;
  note?: string;
  ratePer10k: number | null;
  rateBasis: "derived";
  rateInputs: string;
  countRank: number | null;
  rateRank: number | null;
  rankBasis: "derived";
}

export type DeprivationMeasure =
  | "averageRank" | "rankOfAverageRank" | "averageScore" | "rankOfAverageScore"
  | "proportionMostDeprived10" | "rankOfProportionMostDeprived10"
  | "extent" | "rankOfExtent" | "localConcentration" | "rankOfLocalConcentration";

/** Published IoD 2025 values, as stored in File 10. All null outside England. */
export type Deprivation = Record<DeprivationMeasure, number | null> & {
  basis: "published";
  source: "iod";
  code: string | null;
  sheet: string | null;
  row: number | null;
  note?: string;
};

export interface AreaComparison {
  areaCode: string;
  incomeCode: string;
  areaName: string;
  regionName: string;
  countryName: string;
  snapshotDate: string;
  population: { value: number; basis: "published"; source: "homeOffice"; column: string };
  measures: Record<ComparisonMeasure, MeasureValue>;
  income: {
    medianIncome: number | null;
    basis: "published";
    source: "hmrc";
    sheet: string | null;
    row: number | null;
    cell: string | null;
    edition: string;
    rank: number | null;
    fifth: number | null;
    rankBasis: "derived";
    fifthBasis: "derived";
    note?: string | null;
  };
  deprivation: Deprivation;
}

export interface FifthMeasure {
  count: number;
  sharePct: number | null;
  ratePer10k: number | null;
  populationCovered: number;
  councilsWithCount: number;
}

export interface IncomeFifth {
  fifth: number;
  label: string;
  councils: number;
  incomeMin: number;
  incomeMax: number;
  population: number;
  basis: "derived";
  measures: Record<ComparisonMeasure, FifthMeasure>;
  areaCodes: string[];
}

export interface RankCorrelation {
  id: string;
  label: string;
  rho: number;
  n: number;
  method: string;
  basis: "derived";
  inputs: string[];
}

export interface AreaComparisons {
  schemaVersion: number;
  snapshotDate: string;
  incomeEdition: string;
  coverage: { countries: string[]; councils: number; rule: string; cautions: string[] };
  sources: Record<SourceKey, ComparisonSource>;
  definitions: {
    measures: Record<ComparisonMeasure, { label: string; column: string; counts: string; kind: "stock" | "arrivals"; inputField: string; date: string; dateMeaning: string; definitionSource?: string }>;
    [key: string]: unknown;
  };
  incomeExceptions: { areaCode: string; areaName: string; reason: string }[];
  deprivationJoin: {
    fileCouncils: number; englishCouncilsInHomeOffice: number; joined: number; outsideEngland: number; rule: string;
    joinedThroughAlias: { areaCode: string; areaName: string; fileCode: string }[];
    englishCouncilsNotJoined: string[];
    fileCouncilsNotJoined: string[];
    nameDifferences: { areaCode: string; homeOfficeName: string; fileName: string }[];
  };
  suppressedCells: { areaCode: string; areaName: string; measure: ComparisonMeasure; reason: string }[];
  totals: { councils: number; population: number; measures: Record<ComparisonMeasure, Omit<FifthMeasure, "sharePct">>; basis: "derived"; note: string };
  fifths: IncomeFifth[];
  correlations: RankCorrelation[];
  reconciliation: {
    englandAgainstReg01: { measure: ComparisonMeasure; councilSum: number; publishedEnglandTotal: number; difference: number; reason: string }[];
    fifthsAgainstAllCouncils: { measure: ComparisonMeasure; fifthsSum: number; allCouncilsSum: number; excludedForNoIncome: number; agrees: boolean }[];
    sharesSumPct: Record<ComparisonMeasure, number>;
    note: string;
  };
  councils: AreaComparison[];
}

const comparisons = data as unknown as AreaComparisons;

/** Every council, keyed under both its Home Office code and the code HMRC uses. */
const byCode = new Map<string, AreaComparison>();
for (const council of comparisons.councils) {
  byCode.set(council.areaCode, council);
  byCode.set(projectionCode(council.areaCode), council);
}

export function loadAreaComparisons(): AreaComparisons {
  return comparisons;
}

export function getIncomeFifths(): IncomeFifth[] {
  return comparisons.fifths;
}

/** One council, found under either of its codes (Barnsley and Sheffield have two). */
export function getAreaComparison(code: string): AreaComparison | null {
  return byCode.get(code) ?? byCode.get(projectionCode(code)) ?? null;
}

/**
 * A council's rank on a measure: 1 = highest, ties share a rank. For the five counts this
 * is the rank of the rate per 10,000 residents; "income" is the median income rank. Null
 * where the value is suppressed or unpublished.
 */
export function rankOf(code: string, measure: RankedMeasure): number | null {
  const council = getAreaComparison(code);
  if (!council) return null;
  return measure === "income" ? council.income.rank : council.measures[measure].rateRank;
}

/** The source record behind a value block's `source` key. */
export function comparisonSource(key: SourceKey): ComparisonSource {
  return comparisons.sources[key];
}

/** A council's IoD 2025 block, or null when the council is not in the mart. */
export function deprivationOf(code: string): Deprivation | null {
  return getAreaComparison(code)?.deprivation ?? null;
}
