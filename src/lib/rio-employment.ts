/**
 * The Home Office's Refugee Integration Outcomes (RIO) employment tables, as banked and read
 * cell by cell by scripts/transform/transform-rio.mjs. Every value is a published cell with
 * its sheet reference; nothing here computes a new figure.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface RioCell {
  value: number;
  cell: string;
}

export interface RioRatePoint {
  yearsSinceStatus: number;
  employed: RioCell;
  notEmployed: RioCell;
  employedPct: RioCell;
}

export interface RioEarningsPoint {
  yearsSinceStatus: number;
  count: RioCell;
  medianEarnings: RioCell;
}

export interface RioHoursPoint {
  yearsSinceStatus: number;
  fullTimePct: RioCell;
  partTimePct: RioCell;
  noRegularPatternPct: RioCell;
}

export interface RioEmploymentMart {
  dataset: "home_office_rio";
  release: string;
  publisher: string;
  published: string;
  landing: string;
  statisticsStatus: string;
  licence: string;
  geography: string;
  population: string;
  measure: string;
  disclosure: string;
  sources: Record<"employment" | "hours" | "earnings", { title: string; file: string; url: string; sha256: string }>;
  people: Record<"all" | "asylum" | "vprsVcrs" | "ukrs" | "acrs", RioCell>;
  employmentRate: Record<"all" | "asylum" | "resettled" | "women" | "men", RioRatePoint[]>;
  hoursOfEmployed: RioHoursPoint[];
  medianAnnualEarnings: Record<"fullTime" | "partTime" | "noRegularPattern", RioEarningsPoint[]>;
}

let cache: RioEmploymentMart | null = null;

export function loadRioEmployment(): RioEmploymentMart {
  cache ??= JSON.parse(
    readFileSync(join(process.cwd(), "src/data/live/rio-employment.json"), "utf8")
  ) as RioEmploymentMart;
  return cache;
}

/** The point for a given number of years since status, or an error naming what is missing. */
export function atYears<T extends { yearsSinceStatus: number }>(series: T[], years: number, what: string): T {
  const point = series.find((entry) => entry.yearsSinceStatus === years);
  if (!point) throw new Error(`RIO: no ${what} point at ${years} years since status`);
  return point;
}
