/**
 * Each council's share of the UK's people on asylum support beside its share of the UK
 * population, and the one divided by the other (register row R745).
 *
 * Every input is a published Home Office figure from one edition of the regional and local
 * authority dataset: the council's count and population from table Reg_02, and the UK
 * count and population from the United Kingdom total row of table Reg_01. The two
 * shares and the ratio are derived here, and every row carries the four inputs so a
 * reader can redo it. The sum of the councils is computed beside the UK row and the
 * difference, if any, is printed, never hidden.
 *
 * A zero is shown as zero only where the raw Reg_02 cell is a number. The routes transform
 * reads a withheld "*" as 0, so the held copy of the raw column (local-route-releases.json,
 * read raw by scripts/lib/held-releases.mjs) decides: a withheld cell is null here, drawn
 * "Withheld", and gets no share and no ratio.
 *
 * Nothing here ranks councils. The ratio describes where people on support were on one
 * day against where residents live; it says nothing about the people or the councils.
 */
import { formatFindingDate } from "../finding-dates";
import { latestRegionalEdition } from "../regional-history";
import { heldReleases } from "../release-change";
import { commonAreaName, firstThatFits, shortPeriod, DESCRIPTION_LIMIT_PX, DESCRIPTION_FONT_PX } from "../serp";
import type { LocalRouteAreaSummary } from "../route-data";
import { POPULATION_FLOOR, areas, baseRow, leagueSource, n, tableCsvPath } from "./shared";
import type { CellValue, ColumnSource, LeagueColumn, LeagueSource, LeagueTable } from "./types";
import { regNotes } from "../reg-notes";

export const FAIR_SHARE_SLUG = "asylum-support-share-by-council";

const WITHHELD = "Withheld by the Home Office";

const round2 = (value: number) => Math.round(value * 100) / 100;
const pct2 = (value: number) => `${value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

export interface FairShareDenominators {
  /** People on asylum support in the UK, the United Kingdom total row of Reg_01. */
  ukSupported: number;
  /** UK population, the same row. */
  ukPopulation: number;
  /** The same two, summed over every council in Reg_02. */
  sumSupported: number;
  sumPopulation: number;
  /** Councils whose Reg_02 support cell is not a number. */
  withheld: string[];
}

/** The Reg_02 support cell is a published number for this council, not a withheld "*". */
function withheldCodes(asAt: string): Set<string> {
  const current = heldReleases()[0];
  if (!current || current.snapshotDate !== asAt) {
    throw new Error(`The held Reg_02 column is for ${current?.snapshotDate ?? "no date"}, the table for ${asAt}: rerun the routes transform.`);
  }
  return new Set(Object.entries(current.areas).filter(([, a]) => a.supportedAsylum === null).map(([code]) => code));
}

export function fairShareDenominators(): FairShareDenominators {
  const list = areas();
  const asAt = leagueSource().asAt;
  const edition = latestRegionalEdition();
  if (edition.snapshotDate !== asAt) {
    throw new Error(`Reg_01 is held for ${edition.snapshotDate}, Reg_02 for ${asAt}: the two must be one edition.`);
  }
  const uk = edition.areas["United Kingdom"];
  if (!uk || !uk.population) throw new Error("Reg_01 has no United Kingdom row with a population.");
  const withheld = withheldCodes(asAt);
  return {
    ukSupported: uk.supportedAsylum,
    ukPopulation: uk.population,
    sumSupported: list.filter((a) => !withheld.has(a.areaCode)).reduce((sum, a) => sum + a.supportedAsylum, 0),
    sumPopulation: list.reduce((sum, a) => sum + a.population, 0),
    withheld: list.filter((a) => withheld.has(a.areaCode)).map((a) => a.areaCode)
  };
}

/** The exact, unrounded shares (as percentages) and ratio for one council, or nulls where its count was withheld. */
export function fairShareExact(area: LocalRouteAreaSummary, d: FairShareDenominators) {
  const populationShare = (area.population / d.ukPopulation) * 100;
  if (d.withheld.includes(area.areaCode)) return { supportShare: null, populationShare, ratio: null };
  const supportShare = (area.supportedAsylum / d.ukSupported) * 100;
  return { supportShare, populationShare, ratio: supportShare / populationShare };
}

/** "the same as" or the difference, in words, between the UK row and the sum of the councils. */
function reconcile(label: string, published: number, summed: number, unit: string): string {
  const gap = published - summed;
  if (gap === 0) return `The ${label} in the UK row, ${n(published)}, is exactly the sum of the councils.`;
  return (
    `The ${label} in the UK row is ${n(published)}; the councils sum to ${n(summed)}, ` +
    `${n(Math.abs(gap))} ${unit} ${gap > 0 ? "fewer" : "more"} than the UK row. The shares use the UK row.`
  );
}

/** The two UK columns come from Reg_01 of the same file, named in the caption, notes and CSV. */
function ukRowSource(source: LeagueSource, when: string): ColumnSource {
  return {
    id: "uk_row",
    columns: ["ukSupported", "ukPopulation"],
    publisher: source.publisher,
    title: source.title,
    table: "Reg_01, Immigration groups, by Region and Devolved Administration, United Kingdom total row",
    url: source.url,
    releasePage: source.releasePage,
    published: source.published ?? source.asAt,
    licence: "Open Government Licence v3.0",
    line: `${source.publisher}, ${source.title}, table Reg_01, United Kingdom total row, as at ${when}`
  };
}

function joinList(names: string[]): string {
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function asylumSupportShareByCouncil(): LeagueTable {
  const list = areas();
  const source = leagueSource();
  const when = formatFindingDate(source.asAt);
  const period = shortPeriod(source.asAt);
  const d = fairShareDenominators();
  const exact = new Map(list.map((a) => [a, fairShareExact(a, d)]));
  const ratioOf = (a: LocalRouteAreaSummary) => exact.get(a)!.ratio;
  // Largest ratio first; withheld (null) last; name breaks ties so the order is stable.
  const sorted = [...list].sort((a, b) => {
    const ra = ratioOf(a);
    const rb = ratioOf(b);
    if (ra === null || rb === null) return (ra === null ? 1 : 0) - (rb === null ? 1 : 0) || a.areaName.localeCompare(b.areaName);
    return rb - ra || a.areaName.localeCompare(b.areaName);
  });
  const known = list.filter((a) => ratioOf(a) !== null);
  const above = known.filter((a) => ratioOf(a)! > 1).length;
  const none = known.filter((a) => a.supportedAsylum === 0).length;
  const below = known.length - above - none;
  const floored = sorted.filter((a) => a.population >= POPULATION_FLOOR && ratioOf(a) !== null);
  const top = floored[0];
  const topExact = exact.get(top)!;
  const small = list.filter((a) => a.population < POPULATION_FLOOR).length;
  const withheldNames = list.filter((a) => d.withheld.includes(a.areaCode)).map((a) => commonAreaName(a.areaName));

  const columns: LeagueColumn[] = [
    {
      key: "ratio",
      label: "Support share ÷ population share",
      counts: "The council's share of the UK's people on asylum support divided by its share of the UK population, to two decimal places. 1.00 means the same share of both; 2.00 twice the share of supported people as of residents; 0.50 half.",
      kind: "ratio",
      bar: true,
      nullLabel: WITHHELD,
      basis: { basis: "derived", from: "the two shares, unrounded, so from the council's count and population and the two UK totals" }
    },
    {
      key: "supportShare",
      label: "Share of UK people on asylum support",
      counts: "People on asylum support in the council as a percentage of people on asylum support in the UK, to two decimal places.",
      kind: "share",
      decimals: 2,
      nullLabel: WITHHELD,
      basis: { basis: "derived", from: "the council's count and the UK count of people on asylum support" }
    },
    {
      key: "populationShare",
      label: "Share of UK population",
      counts: "The council's population as a percentage of the UK population, to two decimal places.",
      kind: "share",
      decimals: 2,
      basis: { basis: "derived", from: "the council's population and the UK population" }
    },
    {
      key: "supported",
      label: "People on asylum support",
      counts: "People on Home Office asylum support in the council on the last day of the quarter (Reg_02).",
      kind: "count",
      nullLabel: WITHHELD,
      basis: { basis: "published" }
    },
    {
      key: "ukSupported",
      label: "UK people on asylum support",
      counts: "People on Home Office asylum support in the UK on the same day: the United Kingdom total row of Reg_01 in the same edition. The same in every row.",
      kind: "count",
      secondary: true,
      basis: { basis: "published" }
    },
    {
      key: "population",
      label: "Population",
      counts: "The council's population as the Home Office prints it in Reg_02.",
      kind: "count",
      basis: { basis: "published" }
    },
    {
      key: "ukPopulation",
      label: "UK population",
      counts: "The UK population in the United Kingdom total row of Reg_01 in the same edition. The same in every row.",
      kind: "count",
      secondary: true,
      basis: { basis: "published" }
    }
  ];

  const rows = sorted.map((a) => {
    const e = exact.get(a)!;
    const withheld = e.supportShare === null;
    const cells: Record<string, CellValue> = {
      ratio: e.ratio === null ? null : round2(e.ratio),
      supportShare: e.supportShare === null ? null : round2(e.supportShare),
      populationShare: round2(e.populationShare),
      supported: withheld ? null : a.supportedAsylum,
      ukSupported: d.ukSupported,
      population: a.population,
      ukPopulation: d.ukPopulation
    };
    return baseRow(a, cells);
  });

  const topName = commonAreaName(top.areaName);
  // The worked example carries four decimal places, so the division can be redone from it.
  const p4 = (value: number) => `${value.toFixed(4)}%`;
  const example =
    `For ${topName}: ${n(top.supportedAsylum)} ÷ ${n(d.ukSupported)} = ${p4(topExact.supportShare!)} of people on support; ` +
    `${n(top.population)} ÷ ${n(d.ukPopulation)} = ${p4(topExact.populationShare)} of the population; ` +
    `${p4(topExact.supportShare!)} ÷ ${p4(topExact.populationShare)} = ${topExact.ratio!.toFixed(2)}.`;
  const roundedToZero = known.filter((a) => a.supportedAsylum > 0 && round2(ratioOf(a)!) === 0).length;

  return {
    slug: FAIR_SHARE_SLUG,
    title: "Share of people on asylum support against share of population, by council",
    seoTitle: firstThatFits([
      `Asylum support share v population share by council (${period})`,
      `Asylum support v population by council (${period})`
    ]),
    seoDescription: firstThatFits(
      [
        `Every UK council's share of people on Home Office asylum support beside its share of the population at ${when}, with the working. Home Office data.`,
        `Every UK council's share of people on asylum support beside its share of the population at ${when}. Home Office data.`
      ],
      DESCRIPTION_LIMIT_PX,
      DESCRIPTION_FONT_PX
    ),
    answer:
      `At ${when}, ${above} of the ${list.length} councils in the Home Office table had a larger share of the UK's people on asylum support than of its population, ` +
      `${below} had a smaller share and ${none} had nobody on support. ` +
      `Among councils with at least ${n(POPULATION_FLOOR)} residents, the highest ratio was in ${topName}: ${pct2(topExact.supportShare!)} of the UK's people on support against ${pct2(topExact.populationShare)} of its population, a ratio of ${topExact.ratio!.toFixed(2)}. ` +
      "A ratio of 1.00 means the same share of both.",
    figure: String(above),
    figureLabel: `Councils with a larger share of the UK's people on asylum support than of its population, ${when}`,
    summary: `All ${list.length} councils by their share of the UK's people on asylum support against their share of its population, with the working.`,
    columns,
    rows,
    defaultSort: { key: "ratio", direction: "descending" },
    source,
    columnSources: [ukRowSource(source, when)],
    counts: [
      `People in receipt of Home Office asylum support under sections 4, 95 and 98 of the Immigration and Asylum Act 1999, including dependants, counted where they were on the last day of the quarter (Reg_02, ${regNotes("supportSections", "supportLocation")}), against the population the Home Office prints beside each council in the same table.`,
      `The populations are the mid-year estimates named in the table's notes: ONS for England and Wales (table ${regNotes("populationEnglandWales")}), National Records of Scotland for Scotland (table ${regNotes("populationScotland")}) and NISRA for Northern Ireland (table ${regNotes("populationNorthernIreland")}), all mid-2025.`,
      `The UK figures are the United Kingdom total row of table Reg_01 in the same edition: ${n(d.ukSupported)} people on asylum support and a population of ${n(d.ukPopulation)}. ` +
        `${reconcile("number of people on support", d.ukSupported, d.sumSupported, "people")} ${reconcile("population", d.ukPopulation, d.sumPopulation, "residents")}`,
      `The working, for every row: the council's count divided by the UK count gives its share of people on support; its population divided by the UK population gives its share of the population; the first share divided by the second gives the ratio. ${example}`
    ],
    excludes: [
      `Unaccompanied asylum seeking children and care leavers, who are looked after by councils and counted by the Department for Education (${regNotes("unaccompaniedChildren")}).`,
      `People seeking asylum who are not on Home Office support. Being on support is not the same as being housed: people on subsistence only receive cash support and no accommodation (${regNotes("accommodationTypes")}).`,
      "Other groups the Home Office publishes by council, such as Homes for Ukraine arrivals and the Afghan Resettlement Programme, which are in their own table."
    ],
    notes: [
      "The table opens in ratio order, largest first, so each figure can be checked against its neighbours. The order is not a rank and says nothing about the council or the people on support. Sort on any column to reorder it.",
      "The ratio is computed from the counts, not from the rounded shares. Redone from the two shares as printed to two decimal places it can differ in the second decimal place, and for the smallest councils, whose share of the population rounds to 0.00%, it cannot be redone from the printed shares at all.",
      ...(roundedToZero > 0
        ? [`${roundedToZero === 1 ? "One council has" : `${roundedToZero} councils have`} a few people on support but a share and ratio that round to 0.00; the count column shows they are not zero.`]
        : []),
      `In a council with few residents one family moves the ratio a long way. ${small} of the ${list.length} councils have fewer than ${n(POPULATION_FLOOR)} residents; their ratios are listed, and should be read with that in mind.`,
      d.withheld.length === 0
        ? `Every council's count is a published number. The ${none} zeros are zeros in the Home Office table, not withheld cells.`
        : `The Home Office withheld the count for ${joinList(withheldNames)}, shown as "${WITHHELD}" with no share or ratio; its people are in the UK row but in no council's row.`
    ],
    topCount: 10,
    related: ["asylum-seekers-by-council", "councils-with-no-asylum-seekers", "asylum-hotels-by-council"],
    csvPath: tableCsvPath(FAIR_SHARE_SLUG)
  };
}
