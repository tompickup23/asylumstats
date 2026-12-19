import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface RouteCard {
  id: string;
  label: string;
  value: number;
  period: string;
  detail: string;
  sourceUrl: string;
  valueSuffix?: string;
}

export interface RouteSeriesPoint {
  periodLabel: string;
  periodEnd: string | null;
  value: number;
  /** True when the point covers fewer than four quarters, so it must not be
   * compared directly against a full year. */
  isPartialYear?: boolean;
  // Present on MOJ tribunal series, where each period is marked final, revised or provisional.
  seriesStatus?: "final" | "revised" | "provisional";
}

export interface RouteFamily {
  id: string;
  label: string;
  group: string;
  schemeStatus: string;
  localBreakdown: string;
  sourceUrl: string;
  note: string;
  latestValue: number;
  latestPeriod: string;
  firstPeriod: string | null;
  series: RouteSeriesPoint[];
}

export interface TopMetricAreaRow {
  areaCode: string;
  areaName: string;
  regionName: string;
  value: number;
}

export interface TopMetricGroup {
  metricId: string;
  label: string;
  rows: TopMetricAreaRow[];
}

export interface RouteOutcomeCohort {
  claimYear: string;
  totalClaims: number;
  initialDecisions: number;
  initialGrantCount: number;
  initialRefusalCount: number;
  initialWithdrawalCount: number;
  initialAdministrativeCount: number;
  latestGrantCount: number;
  latestRefusalCount: number;
  latestWithdrawalCount: number;
  latestAdministrativeCount: number;
  initialGrantRatePct: number | null;
  latestGrantRatePct: number | null;
  latestOutcomeKnownPct: number | null;
  /** Enforced and voluntary returns recorded for this claim cohort. */
  enforcedReturns: number;
  voluntaryReturns: number;
  returnsCount: number;
  /**
   * Refusals plus withdrawals. NOT refusals alone: a withdrawn claim still leaves
   * someone liable to removal, and the 2022 Albania returns were overwhelmingly
   * withdrawals, so a refusals-only denominator puts that cohort at 179%.
   */
  returnableOutcomeCount: number;
  returnRatePct: number | null;
  cohortAgeYears: number;
  /**
   * False while a cohort's returns are still accruing. The Home Office warns this
   * dataset is not comparable over time; comparing an unsettled cohort against a
   * settled one is the specific error that warning is about.
   */
  returnsSettled: boolean;
}

export interface RouteQuarterBreakdownRow {
  label: string;
  value: number;
  metricId: string;
}

export interface RoutePostDecisionSeries {
  receipts?: RouteSeriesPoint[];
  disposals?: RouteSeriesPoint[];
  openCaseload?: RouteSeriesPoint[];
  allowedRatePct?: RouteSeriesPoint[];
  total?: RouteSeriesPoint[];
  voluntary?: RouteSeriesPoint[];
  enforced?: RouteSeriesPoint[];
  refusedEntryDeparted?: RouteSeriesPoint[];
}

export interface RouteAppealCaseType {
  id: string;
  label: string;
  receipts: number | null;
  disposals: number | null;
  openCaseload: number | null;
  allowedRatePct: number | null;
  meanWeeksToClear: number | null;
}

export interface RouteDashboard {
  generatedAt: string;
  localSnapshotDate: string;
  routeFamilies: RouteFamily[];
  nationalCards: RouteCard[];
  illegalEntryMethodsLatestYear: Array<{ method: string; value: number }>;
  /** Period the entry-method split actually covers, e.g. "Year ending March 2026". */
  illegalEntryMethodsPeriodLabel: string;
  smallBoatDecisionGroupsLatestYear: {
    year: string;
    rows: Array<{ outcomeGroup: string; value: number }>;
  };
  nationalSystemDynamics: {
    stockFlowCards: RouteCard[];
    flowSeries: {
      claims: RouteSeriesPoint[];
      initialDecisions: RouteSeriesPoint[];
      initialGrants: RouteSeriesPoint[];
      initialRefusals: RouteSeriesPoint[];
      initialWithdrawals: RouteSeriesPoint[];
      /** Main applicants only: the basis of the Home Office's published grant rate. */
      mainApplicantGrants: RouteSeriesPoint[];
      mainApplicantRefusals: RouteSeriesPoint[];
    };
    stockSeries: {
      awaitingInitialDecision: RouteSeriesPoint[];
      supportedAsylum: RouteSeriesPoint[];
      hotelAccommodation: RouteSeriesPoint[];
    };
    latestQuarter: {
      quarterLabel: string | null;
      stockPeriodLabel: string | null;
      claims: number;
      initialDecisions: number;
      initialGrants: number;
      initialRefusals: number;
      initialWithdrawals: number;
      initialAdministrativeOutcomes: number;
      awaitingInitialDecision: number;
      supportedAsylum: number;
      hotelAccommodation: number;
      hotelShareOfSupportPct: number | null;
      decisionMinusClaims: number;
    };
    latestQuarterDecisionBreakdown: RouteQuarterBreakdownRow[];
    latestSupportBreakdown: RouteQuarterBreakdownRow[];
    outcomeCohorts: RouteOutcomeCohort[];
    recentOutcomeCohorts: RouteOutcomeCohort[];
    postDecisionPath: {
      // First-tier Tribunal Immigration and Asylum Chamber caseload, from the MOJ tribunal
      // statistics. Periods are financial-year quarters ("Q4 2025/26"), unlike the calendar
      // quarters used by every Home Office series on this dashboard.
      appeals: {
        latestQuarterLabel: string | null;
        dataCompleteThroughLabel: string | null;
        periodBasis: string;
        periodBasisNote: string;
        scopeLabel: string;
        scopeNote: string;
        provisionalNote: string;
        sourceLabel: string;
        sourceReleaseDate: string;
        nextEditionDate: string;
        meanWeeksToClear: number | null;
        meanWeeksToClearChange: number | null;
        allowedRatePct: number | null;
        allowedRatePctPrevious: number | null;
        series: RoutePostDecisionSeries;
        latestDeterminationBreakdown: RouteQuarterBreakdownRow[];
        caseTypes: RouteAppealCaseType[];
      };
      returns: {
        latestQuarterLabel: string | null;
        scopeLabel: string;
        scopeNote: string;
        series: RoutePostDecisionSeries;
        latestBreakdown: RouteQuarterBreakdownRow[];
      };
      readingNotes: string[];
    };
    outcomeRateSeries: {
      initialGrantRate: RouteSeriesPoint[];
      latestGrantRate: RouteSeriesPoint[];
    };
    readingNotes: string[];
  };
  topAreasByMetric: TopMetricGroup[];
  limitations: string[];
  sources: Array<{
    source_id: string;
    source_url: string;
    attachment_url: string;
    methodology_url: string;
    release_date: string;
  }>;
}

export interface LocalRouteAreaSummary {
  areaCode: string;
  areaName: string;
  regionName: string;
  countryName: string;
  population: number;
  /**
   * Null where Reg_02 prints "*" (suppressed: fewer than 5 people, or secondary
   * suppression, the Homes for Ukraine note on disclosure control). The reason is in
   * notPublished. Never 0 for that.
   */
  homesForUkraineArrivals: number | null;
  homesForUkraineRate: number | null;
  /** Why a count is null, keyed by field, in the Home Office's terms (R758). */
  notPublished?: { homesForUkraineArrivals?: string };
  afghanProgrammePopulation: number;
  afghanProgrammeRate: number | null;
  afghanProgrammeLaHousing: number;
  afghanProgrammePrsHousing: number;
  supportedAsylum: number;
  supportedAsylumRate: number | null;
  contingencyAccommodation: number;
  contingencyAccommodationRate: number | null;
  initialAccommodation: number;
  otherAccommodation: number;
  dispersalAccommodation: number;
  subsistenceOnly: number;
  allThreePathwaysTotal: number;
  shareOfPopulationPct: number | null;
  snapshotDate: string;
  resettlementCumulativeTotal: number;
  afghanResettlementCumulative: number;
  ukResettlementFamilyCumulative: number;
  communitySponsorshipCumulative: number;
  resettlementLatestYearTotal: number;
  latestResettlementQuarterLabel: string;
  latestResettlementQuarterValue: number;
}

export interface LocalRouteLatest {
  generatedAt: string;
  snapshotDate: string;
  defaultCompareCodes: string[];
  /** The England row of Reg_01 in the same edition, for reconciling summed authorities. */
  publishedEnglandTotals: {
    sourceTable: string;
    snapshotDate: string;
    supportedAsylum: number;
    afghanProgrammePopulation: number;
    homesForUkraineArrivals: number;
  };
  areas: LocalRouteAreaSummary[];
  topAreasByMetric: TopMetricGroup[];
  routeMetricFamilies: Array<{
    id: string;
    label: string;
    unit: string;
    description: string;
  }>;
}

function readProjectJson<T>(projectRelativePath: string): T {
  return JSON.parse(readFileSync(join(process.cwd(), projectRelativePath), "utf8")) as T;
}

export function loadRouteDashboard(): RouteDashboard {
  return readProjectJson<RouteDashboard>("src/data/live/route-dashboard.json");
}

export function loadLocalRouteLatest(): LocalRouteLatest {
  return readProjectJson<LocalRouteLatest>("src/data/live/local-route-latest.json");
}
