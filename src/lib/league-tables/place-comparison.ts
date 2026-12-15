/**
 * One council's own figures from two league tables, for its place page: the support
 * share against population share row (R745) and the deprivation rank column (IMD 2025).
 *
 * Nothing is computed from the marts here. Every value is read off the built table rows
 * that /tables/ draws, so the place page and the table cannot disagree: if a table's
 * rounding or ordering changes, the place page changes with it. The one thing derived
 * here is the position in the ratio order, counted over those same rows on the rounded
 * value the reader sees, with ties shared.
 */
import { formatFindingDate } from "../finding-dates";
import { projectionCode } from "../ethnic-projections";
import { loadAreaComparisons } from "../area-comparisons";
import { FAIR_SHARE_SLUG } from "./fair-share";
import { getLeagueTable } from "./index";
import { POPULATION_FLOOR, competitionRanks, formatCell, sourceLine, tablePath } from "./shared";
import type { LeagueRow, LeagueTable } from "./types";

/** The table that carries the deprivation columns beside the support counts. */
export const DEPRIVATION_TABLE_SLUG = "asylum-seekers-by-council";

/** The id a council's row carries in a league table, so a link can land on it. */
export const councilRowId = (areaCode: string) => `council-${areaCode}`;

function table(slug: string): LeagueTable {
  const found = getLeagueTable(slug);
  if (!found) throw new Error(`No league table "${slug}".`);
  return found;
}

/** A council's row, found under either of its codes (Barnsley and Sheffield have two). */
function rowFor(t: LeagueTable, areaCode: string): LeagueRow | null {
  const wanted = projectionCode(areaCode);
  return t.rows.find((row) => row.areaCode === areaCode) ?? t.rows.find((row) => projectionCode(row.areaCode) === wanted) ?? null;
}

const column = (t: LeagueTable, key: string) => {
  const found = t.columns.find((c) => c.key === key);
  if (!found) throw new Error(`Table "${t.slug}" has no column "${key}".`);
  return found;
};

export type ShareState = "published" | "zero" | "withheld" | "missing";

export interface PlaceShareComparison {
  state: ShareState;
  /** As the table prints them: "0.42%", "0.15%", "2.80". Null where the table has none. */
  supportShare: string | null;
  populationShare: string | null;
  ratio: string | null;
  /** The ratio as the table rounds it, for tests and the sentence. */
  ratioValue: number | null;
  /** Position in the table's ratio order, largest first; ties on the printed ratio share it. */
  position: number | null;
  tied: boolean;
  /** Councils with a published, non-zero ratio: the field the position is counted in. */
  positionOf: number;
  /** Councils with nobody on support, for the zero case. */
  zeroCount: number;
  /** All councils in the table. */
  councilCount: number;
  smallPopulation: boolean;
  /** The table's label for a withheld count. */
  withheldLabel: string;
  href: string;
  tableTitle: string;
  sources: string[];
  asAt: string;
}

export function placeShareComparison(areaCode: string, population: number): PlaceShareComparison {
  const t = table(FAIR_SHARE_SLUG);
  const row = rowFor(t, areaCode);
  const ratioColumn = column(t, "ratio");
  const ratioOf = (r: LeagueRow) => (typeof r.cells.ratio === "number" ? r.cells.ratio : null);
  const ranked = t.rows.filter((r) => (ratioOf(r) ?? 0) > 0);
  const ranks = competitionRanks(ranked, ratioOf);
  const zeroCount = t.rows.filter((r) => r.cells.supported === 0).length;
  const ratioValue = row ? ratioOf(row) : null;
  const state: ShareState = !row
    ? "missing"
    : row.cells.supported === null
      ? "withheld"
      : row.cells.supported === 0
        ? "zero"
        : "published";
  const position = row && state === "published" ? ranks.get(row) ?? null : null;
  const tied = position !== null && ranked.filter((r) => ranks.get(r) === position).length > 1;
  const extra = (t.columnSources ?? []).map((s) => `${s.line}.`);
  return {
    state,
    supportShare: row && row.cells.supportShare !== null ? formatCell(column(t, "supportShare"), row.cells.supportShare) : null,
    populationShare: row ? formatCell(column(t, "populationShare"), row.cells.populationShare) : null,
    ratio: row && ratioValue !== null ? formatCell(ratioColumn, ratioValue) : null,
    ratioValue,
    position,
    tied,
    positionOf: ranked.length,
    zeroCount,
    councilCount: t.rows.length,
    smallPopulation: population < POPULATION_FLOOR,
    withheldLabel: ratioColumn.nullLabel ?? "Not published",
    href: row ? `${tablePath(t.slug)}#${councilRowId(row.areaCode)}` : tablePath(t.slug),
    tableTitle: t.title,
    sources: [`${sourceLine(t.source)}.`, ...extra],
    asAt: formatFindingDate(t.source.asAt)
  };
}

export type DeprivationState = "ranked" | "outside-england" | "missing";

export interface PlaceDeprivation {
  state: DeprivationState;
  rank: number | null;
  /** Councils in England the indices rank, read from the mart's join record. */
  of: number;
  /** The nation named in the note for a council outside England. */
  countryName: string;
  href: string;
  tableTitle: string;
  source: string;
}

export function placeDeprivation(areaCode: string, countryName: string): PlaceDeprivation {
  const t = table(DEPRIVATION_TABLE_SLUG);
  const row = rowFor(t, areaCode);
  column(t, "imdRank");
  const rank = row && typeof row.cells.imdRank === "number" ? row.cells.imdRank : null;
  const nation = row?.countryName ?? countryName;
  const state: DeprivationState = rank !== null ? "ranked" : nation !== "England" ? "outside-england" : "missing";
  const iod = (t.columnSources ?? []).find((s) => s.columns.includes("imdRank"));
  if (!iod) throw new Error(`Table "${t.slug}" names no source for its deprivation columns.`);
  return {
    state,
    rank,
    of: loadAreaComparisons().deprivationJoin.fileCouncils,
    countryName: nation,
    href: row ? `${tablePath(t.slug)}#${councilRowId(row.areaCode)}` : tablePath(t.slug),
    tableTitle: t.title,
    source: `${iod.line}.`
  };
}

/** "larger", "smaller" or "the same", from the ratio as printed. */
export function ratioWords(ratio: number): "larger" | "smaller" | "same" {
  if (ratio > 1) return "larger";
  if (ratio < 1) return "smaller";
  return "same";
}
