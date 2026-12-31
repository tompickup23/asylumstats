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
import { asylumDispersalGrantByCouncil } from "./dispersal-grant";
import { councilAsylumSpendingAndGrants } from "./council-returns-table";
import { refugeeSchemeGrantsByCouncil } from "./refugee-schemes-grants";
import { unaccompaniedChildrenGrantsByCouncil } from "./children-grants";
import { homelessnessAfterAsylumSupportByCouncil } from "./homelessness";
import { asylumSupportChangeByCouncil } from "./release-change-table";
import type { LeagueTable } from "./types";

export type { LeagueColumn, LeagueRow, LeagueSource, LeagueTable, CellValue, RateRank, ColumnSource, ColumnBasis } from "./types";
export { POPULATION_FLOOR, buildLeagueCsv, formatCell, formatPounds, sourceLine, tableCsvPath, tablePath, competitionRanks } from "./shared";
export { LOW_SUPPORT_THRESHOLD } from "./schemes";

let cache: LeagueTable[] | null = null;

export function getLeagueTables(): LeagueTable[] {
  cache ??= [
    asylumSeekersByCouncil(), asylumSupportChangeByCouncil(), asylumHotelsByCouncil(), asylumSupportShareByCouncil(), schemesByCouncil(), councilsWithNoAsylumSeekers(),
    homelessnessAfterAsylumSupportByCouncil(),
    illegalWorkingPenaltiesByCouncil(),
    asylumDispersalGrantByCouncil(), councilAsylumSpendingAndGrants(), refugeeSchemeGrantsByCouncil(), unaccompaniedChildrenGrantsByCouncil()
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
    "Every UK council ranked on official figures: asylum support, hotels, Ukraine and Afghan schemes, and the asylum grants and spending of councils."
};
