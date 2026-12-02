/**
 * Small helpers the explainers share for turning the marts' quarterly series into the
 * shapes people search for: calendar years, the latest four quarters, the last seven days.
 * Nothing here holds a figure; every number comes from the series passed in.
 */
import type { RouteSeriesPoint } from "../route-data";
import smallBoatsData from "../../data/live/small-boats.json";

export interface YearTotal {
  year: string;
  value: number;
}

/**
 * Quarterly flows summed by calendar year, keeping only years with all four quarters, so
 * a part-year never sits in a chart beside whole ones. Matches on the period end's year
 * and month, not on position.
 */
export function calendarYearTotals(series: RouteSeriesPoint[], fromYear?: number): YearTotal[] {
  const byYear = new Map<string, { value: number; quarters: Set<string> }>();
  for (const point of series) {
    if (!point.periodEnd) continue;
    const year = point.periodEnd.slice(0, 4);
    if (fromYear !== undefined && Number(year) < fromYear) continue;
    const entry = byYear.get(year) ?? { value: 0, quarters: new Set<string>() };
    entry.value += point.value;
    entry.quarters.add(point.periodEnd.slice(5, 7));
    byYear.set(year, entry);
  }
  return [...byYear.entries()]
    .filter(([, entry]) => entry.quarters.size === 4)
    .map(([year, entry]) => ({ year, value: entry.value }))
    .sort((a, b) => a.year.localeCompare(b.year));
}

/** The latest four quarters of a flow, summed, with the label of the year they end. */
export function latestFourQuarters(series: RouteSeriesPoint[]): { value: number; periodEnd: string; label: string } | null {
  const window = series.slice(-4);
  const last = window.at(-1);
  if (window.length !== 4 || !last?.periodEnd) return null;
  return {
    value: window.reduce((total, point) => total + point.value, 0),
    periodEnd: last.periodEnd,
    label: yearEndingLabel(last.periodEnd)
  };
}

/** "2026-09-30" -> "the year ending September 2026". */
export function yearEndingLabel(periodEnd: string): string {
  const month = new Date(`${periodEnd}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  return `the year ending ${month} ${periodEnd.slice(0, 4)}`;
}

/** The highest point in a list, the first one on a tie. */
export function peakOf<T extends { value: number }>(points: T[]): T {
  if (points.length === 0) throw new Error("peakOf: empty series");
  return points.reduce((max, point) => (point.value > max.value ? point : max));
}

/**
 * Small boat arrivals and boats over the seven days ending on the last day of the Home
 * Office's daily series, added up from that series.
 */
export function smallBoatsLastSevenDays(): { from: string; to: string; arrivals: number; boats: number } {
  const days = smallBoatsData.daily.slice(-7);
  if (days.length !== 7) throw new Error("smallBoatsLastSevenDays: fewer than seven days in the series");
  return {
    from: days[0].date,
    to: days[6].date,
    arrivals: days.reduce((sum, day) => sum + day.arrivals, 0),
    boats: days.reduce((sum, day) => sum + day.boats, 0)
  };
}
