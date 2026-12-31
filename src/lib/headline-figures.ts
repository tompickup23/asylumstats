/**
 * Headline figures that appear on more than one surface: the homepage cards, the
 * /explained/ pages and their social cards.
 *
 * Each has exactly one implementation here, for the reason the shared-figure guard gives
 * (tests/shared-figure-sources.test.ts): the homepage used to compute its grant rate
 * inline, dividing grants by every initial decision including withdrawals, and published
 * 31.5% as "Initial grant rate" beside a Home Office figure of 38% for the same year.
 */
import { loadRouteDashboard, type RouteSeriesPoint } from "./route-data";
import smallBoatsData from "../data/live/small-boats.json";
import ukRoutesManifest from "../../data/raw/manifests/uk_routes.json";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-06-30" -> "30 June 2026". Throws on a missing date rather than printing a blank. */
export function formatLongDate(iso: string | null | undefined): string {
  if (!iso) throw new Error("formatLongDate: missing date");
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  });
}

/** Throws on a missing value: a page printing "0" for a figure it could not find is worse than a failed build. */
export function fmtInt(value: number | null | undefined): string {
  if (value === null || value === undefined) throw new Error("fmtInt: missing value");
  return Math.round(value).toLocaleString("en-GB");
}

/** The Home Office quarterly release every route-driven figure comes from. */
export function routesRelease(): { publishedDate: string | null; nextEditionDueBy: string | null } {
  const manifest = ukRoutesManifest as { releaseDate?: string; nextEdition?: string };
  return {
    publishedDate: manifest.releaseDate && ISO_DATE.test(manifest.releaseDate) ? manifest.releaseDate : null,
    nextEditionDueBy: manifest.nextEdition && ISO_DATE.test(manifest.nextEdition) ? manifest.nextEdition : null
  };
}

export interface HotelPopulationPoint {
  /** ISO quarter end. */
  periodEnd: string;
  /** People in contingency hotel accommodation (Home Office Asy_D09). */
  hotel: number;
  /** Everyone in receipt of asylum support on the same day, any support type. */
  supported: number;
  /** hotel as a percentage of supported. */
  sharePct: number;
}

/**
 * People in asylum hotels at each quarter end, with the share of everyone on asylum support.
 * Both counts are the Home Office's Asy_D09; the share is ours, one divided by the other, and
 * matches the `hotelShareOfSupportPct` the dashboard mart holds for the latest quarter.
 */
export function hotelPopulationSeries(): HotelPopulationPoint[] {
  const { hotelAccommodation, supportedAsylum } = loadRouteDashboard().nationalSystemDynamics.stockSeries;
  if (hotelAccommodation.length === 0) throw new Error("hotelPopulationSeries: no hotel population series");
  return hotelAccommodation.map((point) => {
    const total = supportedAsylum.find((row) => row.periodEnd === point.periodEnd);
    if (!point.periodEnd || !total) throw new Error(`hotelPopulationSeries: no support total for ${point.periodLabel}`);
    return {
      periodEnd: point.periodEnd,
      hotel: point.value,
      supported: total.value,
      sharePct: (point.value / total.value) * 100
    };
  });
}

export interface GrantRate {
  pct: number;
  grants: number;
  refusals: number;
  windowLabel: string;
  /** The same four quarters one year earlier, when published. */
  previousPct: number | null;
}

function sumWindow(series: RouteSeriesPoint[], end: number): number | null {
  const window = series.slice(Math.max(0, end - 4), end);
  return window.length === 4 ? window.reduce((total, point) => total + point.value, 0) : null;
}

/**
 * The one sum behind every grant rate on the site: grants over grants plus refusals, as a
 * percentage to one decimal place. Null when nothing was granted or refused. The counts passed
 * in must be main applicants only, with withdrawals and administrative outcomes left out.
 */
export function grantRatePct(grants: number, refusals: number): number | null {
  return grants + refusals === 0 ? null : Number(((grants / (grants + refusals)) * 100).toFixed(1));
}

/**
 * The grant rate at initial decision on the Home Office's own basis: main applicants only,
 * grants over grants plus refusals, withdrawals and administrative outcomes excluded,
 * across the latest four published quarters.
 */
export function initialGrantRate(): GrantRate | null {
  const flow = loadRouteDashboard().nationalSystemDynamics.flowSeries;
  const grantsSeries = flow.mainApplicantGrants ?? [];
  const refusalsSeries = flow.mainApplicantRefusals ?? [];
  const end = grantsSeries.length;
  if (end < 4 || refusalsSeries.length !== end) return null;

  const rateAt = (at: number) => {
    const grants = sumWindow(grantsSeries, at);
    const refusals = sumWindow(refusalsSeries, at);
    const pct = grants === null || refusals === null ? null : grantRatePct(grants, refusals);
    return grants === null || refusals === null || pct === null ? null : { grants, refusals, pct };
  };

  const latest = rateAt(end);
  if (!latest) return null;
  return {
    ...latest,
    windowLabel: `${grantsSeries[end - 4].periodLabel} to ${grantsSeries[end - 1].periodLabel}`,
    previousPct: rateAt(end - 4)?.pct ?? null
  };
}

const QUARTER_END_MONTH: Record<string, string> = { Q1: "Mar", Q2: "Jun", Q3: "Sep", Q4: "Dec" };

/**
 * Year ending grant rates on the same basis, for a chart: one point every four quarters,
 * counted back from the latest, so the last point is the headline rate. Each label names
 * the quarter its window ends in ("YE Sep 2026"), read from the data: the labels said
 * "YE Jun" for every point until the September 2026 release moved the window on.
 */
export function grantRateSeries(): Array<{ label: string; value: number }> {
  const flow = loadRouteDashboard().nationalSystemDynamics.flowSeries;
  const grants = flow.mainApplicantGrants ?? [];
  const refusals = flow.mainApplicantRefusals ?? [];
  const points: Array<{ label: string; value: number }> = [];
  for (let end = grants.length; end >= 4; end -= 4) {
    const g = sumWindow(grants, end);
    const r = sumWindow(refusals, end);
    if (g === null || r === null || g + r === 0) break;
    const [year, quarter] = grants[end - 1].periodLabel.split(" ");
    const month = QUARTER_END_MONTH[quarter];
    if (!month) throw new Error(`grantRateSeries: unreadable quarter "${grants[end - 1].periodLabel}"`);
    points.unshift({ label: `YE ${month} ${year}`, value: Number(((g / (g + r)) * 100).toFixed(1)) });
  }
  return points;
}

export interface SmallBoats {
  asAt: string;
  /** The day the time series file was published, read from its name ("25_September_2026_..."). */
  published: string;
  year: number;
  arrivals: number;
  priorYear: number;
  priorYearArrivals: number;
  changePct: number | null;
  /** Days of the year the figures cover: 1 when the series ends on 1 January. */
  days: number;
  /** True when the series ends on 31 December, so `arrivals` is the whole year. */
  complete: boolean;
  /**
   * `changePct` when it is safe to print, otherwise null. See SMALL_BOATS_PERCENT_RULE:
   * in January a percentage is a few days against a few days, and swings by hundreds.
   */
  quotableChangePct: number | null;
  latestWeek: { weekEnding: string; arrivals: number; boats: number; migrantsPrevented: number | null; eventsPrevented: number | null };
  completeCalendarYears: Record<string, number>;
  sourceUrl: string;
  cadence: string;
  /** Boats detected arriving over the same days as `arrivals`, from the daily series. */
  boats: number;
  priorYearBoats: number;
}

/**
 * A year's daily small boats series added up from 1 January to a month and day ("11-12"),
 * the cut the transform uses for the year to date (scripts/transform/transform-small-boats.mjs).
 */
function smallBoatsTotalTo(field: "arrivals" | "boats", year: number, monthDay: string): number {
  return smallBoatsData.daily.reduce(
    (sum, day) => (day.date.startsWith(`${year}-`) && day.date.slice(5) <= monthDay ? sum + day[field] : sum),
    0
  );
}

/**
 * When a year-to-date percentage change is printed. Crossings come in bursts on calm
 * days: by 21 January 2026 the running total was 933 and it was still 933 on 31 January,
 * while by 14 January it had been 203. A percentage on those bases swings by hundreds in
 * a week and says nothing about the year, so until the year is four weeks old, and the
 * previous year's total to the same date is at least 1,000 people, pages give the two
 * counts and no percentage. The thresholds are editorial, not statistical.
 */
export const SMALL_BOATS_PERCENT_RULE = { minDays: 28, minPriorArrivals: 1_000 } as const;

/** 1 on 1 January, 365 or 366 on 31 December. */
export function dayOfYear(iso: string): number {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${iso.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000) + 1;
}

/** Year-to-date small boat arrivals against the same point last year. */
export function smallBoats(): SmallBoats {
  const data = smallBoatsData as typeof smallBoatsData & { yearToDate: { changePct: number | null } };
  const named = /^(\d{1,2})_([A-Za-z]+)_(\d{4})_/.exec(data.sourceFile);
  const parsed = named ? new Date(`${named[1]} ${named[2]} ${named[3]} UTC`) : null;
  const published = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : data.coverageEnd;
  const cut = data.coverageEnd.slice(5);
  const days = dayOfYear(data.coverageEnd);
  const { changePct, priorYearArrivals } = data.yearToDate;
  const quotable =
    changePct !== null &&
    days >= SMALL_BOATS_PERCENT_RULE.minDays &&
    priorYearArrivals >= SMALL_BOATS_PERCENT_RULE.minPriorArrivals;
  return {
    asAt: data.coverageEnd,
    days,
    complete: cut === "12-31",
    quotableChangePct: quotable ? changePct : null,
    published,
    year: data.yearToDate.year,
    arrivals: data.yearToDate.arrivals,
    priorYear: data.yearToDate.priorYear,
    priorYearArrivals: data.yearToDate.priorYearArrivals,
    boats: smallBoatsTotalTo("boats", data.yearToDate.year, cut),
    priorYearBoats: smallBoatsTotalTo("boats", data.yearToDate.priorYear, cut),
    changePct: data.yearToDate.changePct,
    latestWeek: data.latestWeek,
    completeCalendarYears: data.completeCalendarYears,
    sourceUrl: data.landing,
    cadence: data.cadence
  };
}

export interface RunningTotalPoint {
  /** ISO date in the current year. */
  date: string;
  /** Arrivals from 1 January to this month and day, current year. */
  current: number;
  /** The same, in the year before. */
  prior: number;
}

/** Below this many days of the year the running total is read every day, not every seven. */
export const SMALL_BOATS_DAILY_POINTS_BELOW_DAYS = 21;

/**
 * Small boat arrivals added up from 1 January, in this year and the last, read every seven
 * days back from the latest day in the series, so the last point is that day. In the
 * first three weeks of January that would be one or two points, so it is read every day
 * instead. The prior
 * year is cut at the same month and day, by the rule the transform uses for the year to
 * date figure (scripts/transform/transform-small-boats.mjs), so the two final points are
 * exactly `arrivals` and `priorYearArrivals`; tests/small-boats.test.ts holds them equal.
 */
export function smallBoatsRunningTotals(): RunningTotalPoint[] {
  const { yearToDate, coverageEnd } = smallBoatsData;
  const points: RunningTotalPoint[] = [];
  const end = new Date(`${coverageEnd}T00:00:00Z`);
  const step = dayOfYear(coverageEnd) < SMALL_BOATS_DAILY_POINTS_BELOW_DAYS ? 1 : 7;
  for (let at = end; at.getUTCFullYear() === yearToDate.year; at = new Date(at.getTime() - step * 86_400_000)) {
    const date = at.toISOString().slice(0, 10);
    points.unshift({
      date,
      current: smallBoatsTotalTo("arrivals", yearToDate.year, date.slice(5)),
      prior: smallBoatsTotalTo("arrivals", yearToDate.priorYear, date.slice(5))
    });
  }
  return points;
}
