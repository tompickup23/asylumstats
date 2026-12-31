/**
 * The figure record for the homelessness after asylum support chart: the councils that
 * recorded the most households, read from the league table's rows so the chart, the table
 * and the finding cannot disagree. Nothing is typed; every figure names MHCLG's tables.
 */
import { defineFigures, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import { HOUSING_SOURCES } from "./housing-pressure";
import { getLeagueTable, tablePath } from "./league-tables";
import { HOMELESSNESS_TABLE_SLUG } from "./league-tables/homelessness";

/** The quarter the finding homeless-after-asylum-accommodation-apr-jun-2026 describes. */
export const HOMELESSNESS_FINDING_PERIOD = "April to June 2026";
export const HOMELESSNESS_TABLE_PATH = tablePath(HOMELESSNESS_TABLE_SLUG);
const CHART_ROWS = 10;
const LABEL = "Households owed a prevention or relief duty";

export function homelessnessChart() {
  const table = getLeagueTable(HOMELESSNESS_TABLE_SLUG);
  if (!table) throw new Error("homelessness figures: the table is missing");
  const hclic = HOUSING_SOURCES.hclic;
  const source = {
    publisher: table.source.publisher,
    title: hclic.title,
    table: table.source.table,
    edition: `${hclic.periodLabel}, ${hclic.status}`,
    url: hclic.landing,
    publicationDate: hclic.released
  };
  const withFigure = table.rows.filter((row) => typeof row.cells.leaving === "number");
  // The tenth place and every council tied with it, so a tie never drops a council.
  const tenth = withFigure[Math.min(CHART_ROWS, withFigure.length) - 1]?.cells.leaving as number | undefined;
  const rows = withFigure.filter((row) => tenth !== undefined && (row.cells.leaving as number) >= tenth && (row.cells.leaving as number) > 0);
  const int = (value: number) => value.toLocaleString("en-GB");
  const set: FigureSet = defineFigures(Object.fromEntries(rows.map((row) => {
    const value = row.cells.leaving as number;
    return [`council.${row.areaCode}`, {
      kind: "value", unit: "count", dp: 0, value, name: row.displayName, label: LABEL,
      display: { full: int(value), round: int(value), short: int(value) }, source
    }];
  })));
  return {
    set,
    keys: rows.map((row) => `council.${row.areaCode}`),
    period: hclic.periodLabel,
    councils: table.rows.length,
    /** True while the mart holds the quarter the dated finding describes. */
    matchesFinding: hclic.periodLabel === HOMELESSNESS_FINDING_PERIOD
  };
}
