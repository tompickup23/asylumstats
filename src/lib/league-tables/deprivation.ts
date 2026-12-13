/**
 * Two deprivation columns for a league table, read from the area comparisons mart (MHCLG,
 * English indices of deprivation 2025, File 10 v2, IMD worksheet). Context beside the
 * Home Office counts, not a finding: nothing here compares, correlates or ranks the two.
 *
 * The rank shown is the rank of average score, the File 10 summary that covers a whole
 * council, deprived and non-deprived neighbourhoods alike. The proportion in the most
 * deprived 10% sits beside it because it looks only at the most deprived neighbourhoods,
 * and the two can place the same council quite differently (File 10, Notes sheet). Both
 * are the published values: no rank is recomputed, and outside England the cell is null,
 * drawn "England only".
 */
import { comparisonSource, deprivationOf, loadAreaComparisons } from "../area-comparisons";
import { formatFindingDate } from "../finding-dates";
import type { CellValue, ColumnSource, LeagueColumn } from "./types";

const NOT_ENGLAND = "England only";

export const DEPRIVATION_COLUMNS: LeagueColumn[] = [
  {
    key: "imdRank",
    label: "Deprivation rank, England (IMD 2025)",
    counts:
      "The council's rank on the average score of the Index of Multiple Deprivation 2025, among the 296 councils in England: 1 is the most deprived, 296 the least. The average score is the population weighted average of the IMD scores of the council's neighbourhoods. As published by MHCLG; England only.",
    kind: "rank",
    nullLabel: NOT_ENGLAND,
    secondary: true
  },
  {
    key: "imdTenth",
    label: "Neighbourhoods in England's most deprived 10% (IMD 2025)",
    counts:
      "The share of the council's neighbourhoods (lower layer super output areas) that are among the most deprived 10% in England on the Index of Multiple Deprivation 2025. As published by MHCLG, as a proportion in the CSV and a percentage here; zero where none are. England only.",
    kind: "proportion",
    nullLabel: NOT_ENGLAND,
    secondary: true
  }
];

/** The published values for one council, or nulls outside England. */
export function deprivationCells(areaCode: string): Record<string, CellValue> {
  const block = deprivationOf(areaCode);
  return { imdRank: block?.rankOfAverageScore ?? null, imdTenth: block?.proportionMostDeprived10 ?? null };
}

/** The source of the two columns, for the caption, the notes and the CSV. */
export function deprivationSource(): ColumnSource {
  const iod = comparisonSource("iod");
  return {
    id: "deprivation",
    columns: DEPRIVATION_COLUMNS.map((c) => c.key),
    publisher: iod.publisher,
    title: iod.title,
    table: iod.table,
    url: iod.sourceUrl,
    releasePage: iod.landingPage,
    published: iod.publishedAt,
    reissued: iod.reissuedAt,
    licence: iod.licence,
    line: `${iod.publisher}, ${iod.title}, ${iod.table}, published ${formatFindingDate(iod.publishedAt)} (reissued ${formatFindingDate(iod.reissuedAt)})`
  };
}

/** The plain note on what the two columns are, generated from the mart. */
export function deprivationNote(): string {
  const { deprivationJoin } = loadAreaComparisons();
  return (
    `The two deprivation columns are England only. The English indices of deprivation rank the ${deprivationJoin.fileCouncils} councils in England against each other; ` +
    `the ${deprivationJoin.outsideEngland} councils in Scotland, Wales and Northern Ireland are marked "${NOT_ENGLAND}", which is not a zero. ` +
    "The indices measure how deprived neighbourhoods are relative to each other, across income, employment, education, health, crime, barriers to housing and services, and living environment. " +
    "They describe the council, not the people on asylum support in it, and they are shown beside the Home Office counts without any comparison drawn between the two."
  );
}
