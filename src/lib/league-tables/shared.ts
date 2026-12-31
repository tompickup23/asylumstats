/**
 * The parts every league table shares: the source block, the base row, ranking and the
 * CSV. Nothing here types a figure; everything is read from the routes mart and the
 * fetch manifest.
 */
import ukRoutes from "../../../data/raw/manifests/uk_routes.json";
import { loadLocalRouteLatest, type LocalRouteAreaSummary } from "../route-data";
import { commonAreaName } from "../serp";
import { buildPlacePath } from "../site-identity";
import { formatFindingDate } from "../finding-dates";
import { formatRatePer10k } from "../rate-format";
import type { CellValue, LeagueColumn, LeagueRow, LeagueSource, LeagueTable } from "./types";

/**
 * Below this many residents a council is listed in a per-head table but not ranked on the
 * rate. At 50,000 residents each person adds 0.2 per 10,000 to the rate, so in the
 * smallest councils (the Isles of Scilly has about 2,300 residents) one family moves a
 * council up or down the whole table. The number of councils the floor leaves out is
 * counted from the data and printed beside it.
 */
export const POPULATION_FLOOR = 50_000;

export const areas = (): LocalRouteAreaSummary[] => loadLocalRouteLatest().areas;

export const n = (value: number) => value.toLocaleString("en-GB");

export function leagueSource(): LeagueSource {
  const file = ukRoutes.files.find((entry) => entry.sourceId === "local_immigration_groups");
  const { snapshotDate } = loadLocalRouteLatest();
  return {
    publisher: "Home Office",
    title: `${ukRoutes.release}: regional and local authority data`,
    table: "Reg_02, Immigration groups, by Local Authority",
    edition: ukRoutes.release.replace(/^Immigration system statistics, /, ""),
    url: file?.sourceUrl ?? ukRoutes.releasePage,
    releasePage: ukRoutes.releasePage,
    published: ukRoutes.releaseDate ?? null,
    asAt: snapshotDate
  };
}

/** "Home Office, <title>, table Reg_02, as at 30 September 2026": the caption and cite line. */
export function sourceLine(source: LeagueSource): string {
  if (source.line) return source.line;
  return `${source.publisher}, ${source.title}, table ${source.table}, as at ${formatFindingDate(source.asAt)}`;
}

export function baseRow(area: LocalRouteAreaSummary, cells: Record<string, CellValue>): LeagueRow {
  return {
    areaCode: area.areaCode,
    areaName: area.areaName,
    displayName: commonAreaName(area.areaName),
    href: buildPlacePath(area),
    regionName: area.regionName,
    countryName: area.countryName,
    cells
  };
}

/**
 * Standard competition ranking ("1, 2, 2, 4"): councils on the same value share a rank
 * and the next rank skips. Values that are null, or rows the filter leaves out, get null.
 */
export function competitionRanks<T>(
  items: T[],
  value: (item: T) => number | null,
  include: (item: T) => boolean = () => true
): Map<T, number | null> {
  const ranked = items.filter((item) => include(item) && value(item) !== null);
  const sorted = [...ranked].sort((a, b) => (value(b) as number) - (value(a) as number));
  const ranks = new Map<T, number | null>(items.map((item) => [item, null]));
  sorted.forEach((item, index) => {
    const previous = sorted[index - 1];
    ranks.set(item, previous !== undefined && value(previous) === value(item) ? ranks.get(previous)! : index + 1);
  });
  return ranks;
}

/** Councils by a value, largest first, name second, so the default order is stable. */
export function byValueThenName<T extends { areaName: string }>(value: (item: T) => number) {
  return (a: T, b: T) => value(b) - value(a) || a.areaName.localeCompare(b.areaName);
}

/** The councils sharing the top value, named in a list ("Glasgow" or "A and B"). */
export function leaders(list: LocalRouteAreaSummary[], value: (a: LocalRouteAreaSummary) => number) {
  const top = Math.max(...list.map(value));
  const names = list.filter((a) => value(a) === top).map((a) => commonAreaName(a.areaName));
  const joined = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return { top, names, joined };
}

/**
 * Homes for Ukraine arrivals, or null where the Home Office did not print a number.
 *
 * Reg_02 suppresses counts under 5 with "*" (the Homes for Ukraine note on disclosure
 * control). Since R758 the routes transform carries "*" as null with the reason in
 * notPublished; before it, "*" was read as 0. In the year ending September 2026 workbook,
 * as in March and June 2026, the only "*" cells in the column are City of London and the
 * Isles of Scilly, which a table note names as suppressed. A zero in a mart written before R758 is still shown as not
 * published, because no council has a printed 0 in this column in any edition held.
 */
export function ukraineArrivals(area: LocalRouteAreaSummary): number | null {
  const value = area.homesForUkraineArrivals;
  return value !== null && value > 0 ? value : null;
}

/** Whole pounds: "£474,750", "-£12,000", "£0". */
export const formatPounds = (value: number) => `${value < 0 ? "-" : ""}£${n(Math.abs(Math.round(value)))}`;

/**
 * A cell as text, for the CSV and the no-script table. A null cell reads as the row's own
 * reason where it has one, else the column's null label, else "Not published": never zero.
 */
export function formatCell(column: LeagueColumn, value: CellValue, reason?: string): string {
  if (value === null || value === undefined) return reason ?? column.nullLabel ?? "Not published";
  if (typeof value === "string") return value;
  if (column.kind === "currency") return formatPounds(value);
  if (column.kind === "rate") return formatRatePer10k(value);
  if (column.kind === "proportion") return `${(value * 100).toFixed(2)}%`;
  if (column.kind === "share") {
    const places = column.decimals ?? 1;
    const text = `${value.toLocaleString("en-GB", { minimumFractionDigits: places, maximumFractionDigits: places })}%`;
    return column.signed && value > 0 ? `+${text}` : text;
  }
  if (column.kind === "ratio") return value.toFixed(2);
  return column.signed && value > 0 ? `+${n(value)}` : n(value);
}

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * The whole table as a CSV, in its default order: raw numbers (blank where the publisher
 * printed none), each column headed with what it counts, the source on every row.
 */
export function buildLeagueCsv(table: LeagueTable): string {
  const extra = table.columnSources ?? [];
  // A currency column is written in whole pounds and says so; where the publisher printed
  // another unit, the header names it.
  const heading = (c: LeagueColumn) =>
    c.kind === "currency" ? `${c.label} (£${c.published ? `, published in ${c.published}` : ""})` : c.label;
  const withReasons = table.rows.some((row) => row.reasons && Object.keys(row.reasons).length);
  const withKinds = table.rows.some((row) => row.rowKind);
  const header = [
    "area_code", "area_name", ...(withKinds ? ["council_type"] : []), "region", "country", ...table.columns.map(heading),
    ...(withReasons ? ["notes"] : []), "as_at", "source_table", "source_edition", "source_url",
    ...extra.flatMap((s) => [`${s.id}_source`, `${s.id}_source_url`])
  ];
  const lines = [header.map(csvCell).join(",")];
  const label = (key: string) => table.columns.find((c) => c.key === key)?.label ?? key;
  for (const row of table.rows) {
    const notes = Object.entries(row.reasons ?? {}).map(([key, reason]) => `${label(key)}: ${reason}`).join("; ");
    const cell = (c: LeagueColumn) => {
      const value = row.cells[c.key];
      return c.kind === "currency" && typeof value === "number" ? Math.round(value) : value;
    };
    lines.push(
      [
        row.areaCode, row.areaName, ...(withKinds ? [row.rowKind === "county" ? "county council" : ""] : []), row.regionName, row.countryName,
        ...table.columns.map(cell),
        ...(withReasons ? [notes] : []),
        table.source.asAt, table.source.table, table.source.title, table.source.url,
        ...extra.flatMap((s) => [s.line, s.url])
      ].map((value) => csvCell(value as string | number | null)).join(",")
    );
  }
  return `${lines.join("\n")}\n`;
}

export const tablePath = (slug: string) => `/tables/${slug}/`;
export const tableCsvPath = (slug: string) => `/data/tables/${slug}.csv`;
