/**
 * Asylum grant rates by nationality, from src/data/live/grant-rates-nationality.json, built by
 * `npm run ingest:grantrates`. The finding asylum grant rates by nationality, the /national/ block
 * and the methodology note all read this, so they cannot be on different bases.
 *
 * Main applicants, grants / (grants + refusals), the basis of initialGrantRate() in
 * headline-figures.ts. The latest year leads; the pooled period is only ever shown beside it.
 */
import mart from "../data/live/grant-rates-nationality.json";
import { formatLongDate } from "./headline-figures";

export interface Rate { grants: number; refusals: number; decisions: number; grantRatePct: number }
export interface GrantRateRow extends Rate { nationality: string; region: string; pooled: Rate; sharplyDifferent: boolean }
export interface OutcomeRow { nationality: string; initial: Rate; latest: Rate; changePoints: number }

export const grantRates = mart;
/** Highest rate first, as the mart is written. */
export const grantRateRows: GrantRateRow[] = mart.table;
export const outcomeRows: OutcomeRow[] = mart.outcomeAnalysis.rows;

/** "81.0%"; a rate with no grants at all is "0%". */
export function ratePct(n: number): string {
  return n === 0 ? "0%" : `${n.toFixed(1)}%`;
}

/** "Gambia, The" -> "The Gambia"; every other name is as the Home Office prints it. */
export function nationalityName(name: string): string {
  return name.replace(/^(.+), The$/, "The $1");
}

const { source, latestYear, pooledPeriod } = mart;
const release = `${source.publisher}, ${source.title}, ${source.edition}`;
const published = `published ${formatLongDate(source.published)}`;
export const grantRateSource = {
  url: source.dataTables,
  line: `${release}, table ${source.table} (${source.tableTitle}), ${published}`
};
/** "October 2025 to September 2026". */
export const latestYearRange = `${latestYear.from} to ${latestYear.to}`;
export const pooledRange = pooledPeriod.label;
