/**
 * Illegal working penalties the Home Office named, by council, from the committed
 * mart src/data/live/illegal-working-penalties.json (built by
 * scripts/transform/transform-illegal-working-penalties.mjs from a private store of every
 * named list; the store is not in the repository and CI cannot see it).
 *
 * Scope label enforcement_context (src/lib/scope-labels.ts). Every count is of penalties
 * on the Home Office's named lists (an employer named twice counts twice), never of
 * penalties issued, and never of distinct employers, and the lists do not publish the
 * workers' immigration status, so nothing built from here may mention asylum seekers as
 * the workers. List years are list periods and are not a trend.
 *
 * `byKind` splits each count by the kind of liable party the list prints. `companies`
 * counts distinct companies by Companies House number, for certain matches only: a floor,
 * and a count of companies, never of employers (individuals are not counted as people).
 * Council company counts do not add up to the total. No page reads either yet.
 */
import mart from "../data/live/illegal-working-penalties.json";
import { formatFindingDate } from "./finding-dates";

export interface PenaltyYear {
  year: number;
  named: number;
  value: number;
}

export type PartyKind = "company" | "individual" | "noPartyPrinted" | "otherBody";

export type PenaltiesByKind = Record<PartyKind, { named: number; value: number }>;

export interface PenaltyCompanies {
  /** Penalties whose liable party is a company. */
  penalties: number;
  /** Of those, the penalties matched to one company on the register with certainty. */
  matchedPenalties: number;
  /** Distinct Companies House numbers among the matched penalties. */
  distinctCompanies: number;
  companiesNamedMoreThanOnce: number;
  penaltiesOnThoseCompanies: number;
  /** Company penalties counted as penalties only, by why no company is counted. */
  penaltiesNotMatched: { probable: number; ambiguous: number; notFound: number };
}

export interface PenaltyArea {
  areaCode: string;
  named: number;
  value: number;
  valueBlank: number;
  latestFourQuarters: { named: number; value: number };
  byKind: PenaltiesByKind;
  companies: PenaltyCompanies;
  byYear: PenaltyYear[];
}

const noKinds = (): PenaltiesByKind => ({
  company: { named: 0, value: 0 },
  individual: { named: 0, value: 0 },
  noPartyPrinted: { named: 0, value: 0 },
  otherBody: { named: 0, value: 0 }
});

const noCompanies = (): PenaltyCompanies => ({
  penalties: 0,
  matchedPenalties: 0,
  distinctCompanies: 0,
  companiesNamedMoreThanOnce: 0,
  penaltiesOnThoseCompanies: 0,
  penaltiesNotMatched: { probable: 0, ambiguous: 0, notFound: 0 }
});

export type PenaltyMart = typeof mart;

export const penaltyMart = (): PenaltyMart => mart;

const byCode = new Map<string, PenaltyArea>((mart.areas as PenaltyArea[]).map((area) => [area.areaCode, area]));

/** A council's named penalties, or zeros where the lists name none placed in it. */
export function penaltiesForArea(areaCode: string): PenaltyArea {
  return (
    byCode.get(areaCode) ?? {
      areaCode,
      named: 0,
      value: 0,
      valueBlank: 0,
      latestFourQuarters: { named: 0, value: 0 },
      byKind: noKinds(),
      companies: noCompanies(),
      byYear: []
    }
  );
}

const monthYear = (iso: string) => formatFindingDate(iso).replace(/^\d{1,2} /, "");

/** "September 2009" and "June 2026": the span the council counts cover. */
export function penaltyPeriod() {
  const placedFrom = "2009-09-01";
  return {
    from: monthYear(placedFrom),
    fromYear: placedFrom.slice(0, 4),
    to: monthYear(mart.source.latestList.periodEnd),
    windowFrom: monthYear(mart.latestFourQuarters.from),
    windowTo: monthYear(mart.latestFourQuarters.to)
  };
}

/** The source line every figure from the mart carries. */
export function penaltySourceLine(): string {
  const { latestList, publisher, title } = mart.source;
  const published = latestList.published ? `, published ${formatFindingDate(latestList.published)}` : "";
  return (
    `${publisher}, ${title}, every named list from September 2009 to the list for ${latestList.periodAsPublished}${published}; ` +
    `council from the employer's published postcode, ${mart.source.postcodeDirectory.publisher}, ${mart.source.postcodeDirectory.title}, ${mart.source.postcodeDirectory.edition}`
  );
}

export const PENALTY_TABLE_SLUG = "illegal-working-penalties-by-council";
