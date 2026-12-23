/**
 * The sitemap's lastmod for a league table and a place page: the newest publication date
 * among the sources the page prints, never a build time (src/lib/data-releases.ts has why).
 *
 * The Home Office payment lines are left out. Their files carry no publication date, only
 * the months they cover, so the date on that column source is not one a page changed on.
 */
import { ROUTES_RELEASE_DATE } from "./data-releases";
import { newestDateTime, ukDateTime, OFFICIAL_RELEASE_TIME, START_OF_DAY } from "./page-dates";
import { projectionCode } from "./ethnic-projections";
import { PENALTY_TABLE_SLUG } from "./illegal-working-data";
import { getLeagueTable } from "./league-tables";
import { placeMoney } from "./league-tables/place-money";
import type { LeagueTable } from "./league-tables/types";

const UNDATED_SOURCES = new Set(["home-office-lines"]);

/** The routes release came out at 09:30; for any other date only the day is known. */
const stamp = (date: string) => ukDateTime(date, date === ROUTES_RELEASE_DATE ? OFFICIAL_RELEASE_TIME : START_OF_DAY);

const newestStamp = (dates: Array<string | null | undefined>) =>
  newestDateTime(...dates.map((date) => (date ? stamp(date) : null)));

/** The publication dates of everything a table prints. */
export function tableSourceDates(table: LeagueTable): string[] {
  return [table.source.published, ...(table.columnSources ?? []).filter((s) => !UNDATED_SOURCES.has(s.id)).map((s) => s.published)]
    .filter((date): date is string => Boolean(date));
}

export const tableLastmod = (table: LeagueTable) => newestStamp(tableSourceDates(table));

/**
 * The dated sources of a place page: the routes release it is built on, the money block's
 * publications, and the illegal working lists where the council has a row in them.
 */
export function placeSourceDates(area: { areaCode: string; countryName: string }): string[] {
  const penalties = getLeagueTable(PENALTY_TABLE_SLUG);
  const wanted = projectionCode(area.areaCode);
  const hasPenaltyRow = penalties?.rows.some((row) => projectionCode(row.areaCode) === wanted);
  return [
    ROUTES_RELEASE_DATE,
    ...placeMoney(area.areaCode, area.countryName).figures.map((figure) => figure.published),
    hasPenaltyRow ? penalties!.source.published : null
  ].filter((date): date is string => Boolean(date));
}

export const placeLastmod = (area: { areaCode: string; countryName: string }) => newestStamp(placeSourceDates(area));
