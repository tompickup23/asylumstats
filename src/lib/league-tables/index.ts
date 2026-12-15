/**
 * Every /tables/ page, in one list. The page route, the hub, the CSV endpoints, the
 * sitemap, the search index, llms.txt and the social cards all read this, so adding a
 * table is one entry and none of them can disagree about which exist. Modelled on
 * getExplainers() in src/lib/explainers.
 */
import { asylumHotelsByCouncil, asylumSeekersByCouncil } from "./support";
import { councilsWithNoAsylumSeekers, schemesByCouncil } from "./schemes";
import { asylumSupportShareByCouncil } from "./fair-share";
import { illegalWorkingPenaltiesByCouncil } from "./illegal-working";
import type { LeagueTable } from "./types";

export type { LeagueColumn, LeagueRow, LeagueSource, LeagueTable, CellValue, RateRank, ColumnSource, ColumnBasis } from "./types";
export { POPULATION_FLOOR, buildLeagueCsv, formatCell, sourceLine, tableCsvPath, tablePath, competitionRanks } from "./shared";
export { LOW_SUPPORT_THRESHOLD } from "./schemes";

let cache: LeagueTable[] | null = null;

export function getLeagueTables(): LeagueTable[] {
  cache ??= [
    asylumSeekersByCouncil(), asylumHotelsByCouncil(), asylumSupportShareByCouncil(), schemesByCouncil(), councilsWithNoAsylumSeekers(),
    illegalWorkingPenaltiesByCouncil()
  ];
  return cache;
}

export function getLeagueTable(slug: string): LeagueTable | undefined {
  return getLeagueTables().find((table) => table.slug === slug);
}

/** The hub's own title and description, measured in tests beside the tables'. */
export const TABLES_HUB = {
  path: "/tables/",
  title: "Council asylum league tables, from Home Office data",
  heading: "Council league tables",
  description:
    "Every UK council ranked on Home Office figures: asylum support, hotels and other contingency accommodation, Ukraine and Afghan schemes."
};
