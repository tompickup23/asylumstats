/**
 * The two tables built on the asylum support columns of Reg_02: everyone on support, and
 * the people in contingency accommodation, the Home Office category that includes hotels.
 *
 * Contingency accommodation in the Home Office's own words (the Reg_02 Notes sheet, the
 * supported asylum note on accommodation types):
 * temporary accommodation, including hotels, used when there is not enough initial or
 * dispersal accommodation. The column counts people at the quarter end, not hotels, and
 * nothing here names, lists or locates a site.
 */
import { formatFindingDate } from "../finding-dates";
import { formatRatePer10k } from "../rate-format";
import { commonAreaName, firstThatFits, shortPeriod, DESCRIPTION_LIMIT_PX, DESCRIPTION_FONT_PX } from "../serp";
import {
  POPULATION_FLOOR, areas, baseRow, byValueThenName, competitionRanks, leaders, leagueSource, n, tableCsvPath
} from "./shared";
import { DEPRIVATION_COLUMNS, deprivationCells, deprivationNote, deprivationSource } from "./deprivation";
import type { LeagueColumn, LeagueTable } from "./types";
import { regNotes } from "../reg-notes";

const fitDescription = (candidates: string[]) => firstThatFits(candidates, DESCRIPTION_LIMIT_PX, DESCRIPTION_FONT_PX);
const fitTitle = (candidates: string[]) => firstThatFits(candidates);

const PLACE_COLUMNS = (rateLabel: string): LeagueColumn[] => [
  { key: "rateRank", label: "Rank per head", counts: `Rank on ${rateLabel}, councils with at least ${n(POPULATION_FLOOR)} residents only.`, kind: "rank", nullLabel: "Not ranked", secondary: true }
];

const SUPPORT_SCOPE = [
  `People in receipt of Home Office asylum support under sections 4, 95 and 98 of the Immigration and Asylum Act 1999, including dependants, counted where they were on the last day of the quarter (Reg_02 ${regNotes("supportSections", "supportLocation")}).`,
  "The count is a snapshot of people on support on one day. It is not the number of claims made, or the number of different people who passed through support over the year."
];

const SUPPORT_EXCLUDES = [
  `Unaccompanied asylum seeking children and care leavers, who are looked after by councils and counted by the Department for Education (${regNotes("unaccompaniedChildren")}).`,
  "People seeking asylum who are not on Home Office support, and people whose location the Home Office records as unknown.",
  `Being on support is not the same as being housed: people on subsistence only receive cash support and no accommodation (${regNotes("accommodationTypes")}).`
];

export function asylumSeekersByCouncil(): LeagueTable {
  const list = areas();
  const source = leagueSource();
  const when = formatFindingDate(source.asAt);
  const ranks = competitionRanks(list, (a) => a.supportedAsylum);
  const rateRanks = competitionRanks(list, (a) => a.supportedAsylumRate, (a) => a.population >= POPULATION_FLOOR);
  const excluded = list.filter((a) => a.population < POPULATION_FLOOR).length;
  const sorted = [...list].sort(byValueThenName((a) => a.supportedAsylum));
  const lead = leaders(list, (a) => a.supportedAsylum);
  const [second, third] = sorted.filter((a) => a.supportedAsylum < lead.top);
  const floored = list.filter((a) => a.population >= POPULATION_FLOOR);
  const rateLead = leaders(floored, (a) => a.supportedAsylumRate ?? 0);
  const total = list.reduce((sum, a) => sum + a.supportedAsylum, 0);
  const period = shortPeriod(source.asAt);

  return {
    slug: "asylum-seekers-by-council",
    title: "People on asylum support, by council",
    seoTitle: fitTitle([
      `Asylum seekers by council: all ${list.length} UK councils ranked (${period})`,
      `Asylum seekers by council, UK league table (${period})`
    ]),
    seoDescription: fitDescription([
      `Which councils have the most asylum seekers? ${lead.joined} had ${n(lead.top)} people on asylum support at ${when}, then ${commonAreaName(second.areaName)} and ${commonAreaName(third.areaName)}. Every UK council, per 10,000 residents, with Home Office source.`,
      `Which councils have the most asylum seekers? ${lead.joined} had ${n(lead.top)} people on asylum support at ${when}. Every UK council ranked, with the Home Office source.`,
      `Which councils have the most asylum seekers? ${lead.joined} had ${n(lead.top)} on asylum support at ${when}. All ${list.length} UK councils ranked.`
    ]),
    answer:
      `At ${when}, ${lead.joined} had the most people on asylum support of any UK council, ${n(lead.top)}, ` +
      `followed by ${commonAreaName(second.areaName)} (${n(second.supportedAsylum)}) and ${commonAreaName(third.areaName)} (${n(third.supportedAsylum)}). ` +
      `Among councils with at least ${n(POPULATION_FLOOR)} residents, ${rateLead.joined} had the highest rate, ${formatRatePer10k(rateLead.top)} per 10,000. ` +
      `The table lists all ${list.length} councils in the Home Office table.`,
    figure: n(lead.top),
    figureLabel: `People on asylum support in ${lead.joined}, the most of any council`,
    summary: `All ${list.length} councils by people on asylum support, with the rate per 10,000 residents and the type of accommodation.`,
    columns: [
      { key: "rank", label: "Rank", counts: "Rank on the number of people on asylum support. Councils on the same number share a rank.", kind: "rank" },
      { key: "supported", label: "People on asylum support", counts: "People on asylum support in the council at the date.", kind: "count", bar: true },
      { key: "rate", label: "Per 10,000 residents", counts: "People on asylum support per 10,000 residents, using the population the Home Office prints in the same table.", kind: "rate" },
      ...PLACE_COLUMNS("people on asylum support per 10,000 residents"),
      { key: "dispersal", label: "Dispersal", counts: "In dispersal accommodation: longer term housing for people whose support has been agreed.", kind: "count" },
      { key: "contingency", label: "Contingency (includes hotels)", counts: "In contingency accommodation: temporary accommodation, including hotels, used when there is not enough initial or dispersal accommodation.", kind: "count" },
      { key: "initial", label: "Initial", counts: "In initial accommodation, while a request for support is assessed.", kind: "count", secondary: true },
      { key: "other", label: "Other sites", counts: "In other accommodation: sites procured as an alternative to hotels.", kind: "count", secondary: true },
      { key: "subsistence", label: "Subsistence only", counts: "Receiving cash support only, with no accommodation.", kind: "count", secondary: true },
      { key: "population", label: "Population", counts: "The population the Home Office prints in the same table, from the ONS, NRS and NISRA mid-year estimates its notes name.", kind: "count", secondary: true },
      ...DEPRIVATION_COLUMNS
    ],
    rows: sorted.map((a) =>
      baseRow(a, {
        rank: ranks.get(a) ?? null,
        supported: a.supportedAsylum,
        rate: a.supportedAsylumRate,
        rateRank: rateRanks.get(a) ?? null,
        dispersal: a.dispersalAccommodation,
        contingency: a.contingencyAccommodation,
        initial: a.initialAccommodation,
        other: a.otherAccommodation,
        subsistence: a.subsistenceOnly,
        population: a.population,
        ...deprivationCells(a.areaCode)
      })
    ),
    defaultSort: { key: "supported", direction: "descending" },
    rateRank: { rateKey: "rate", rankKey: "rateRank", populationFloor: POPULATION_FLOOR, excluded },
    source,
    columnSources: [deprivationSource()],
    counts: [
      ...SUPPORT_SCOPE,
      `The councils in the table hold ${n(total)} people on asylum support between them. The five accommodation columns add up to the total in every row.`
    ],
    excludes: SUPPORT_EXCLUDES,
    notes: [deprivationNote()],
    topCount: 10,
    related: ["asylum-hotels-by-council", "councils-with-no-asylum-seekers", "asylum-ukraine-afghan-by-council"],
    csvPath: tableCsvPath("asylum-seekers-by-council")
  };
}

export function asylumHotelsByCouncil(): LeagueTable {
  const list = areas();
  const source = leagueSource();
  const when = formatFindingDate(source.asAt);
  const ranks = competitionRanks(list, (a) => a.contingencyAccommodation);
  const rateRanks = competitionRanks(list, (a) => a.contingencyAccommodationRate, (a) => a.population >= POPULATION_FLOOR);
  const excluded = list.filter((a) => a.population < POPULATION_FLOOR).length;
  const sorted = [...list].sort(byValueThenName((a) => a.contingencyAccommodation));
  const lead = leaders(list, (a) => a.contingencyAccommodation);
  const [second, third] = sorted.filter((a) => a.contingencyAccommodation < lead.top);
  const withAny = list.filter((a) => a.contingencyAccommodation > 0).length;
  const share = (a: (typeof list)[number]) =>
    a.supportedAsylum > 0 ? Math.round((a.contingencyAccommodation / a.supportedAsylum) * 1000) / 10 : null;
  const period = shortPeriod(source.asAt);

  return {
    slug: "asylum-hotels-by-council",
    title: "People in asylum hotels and other contingency accommodation, by council",
    seoTitle: fitTitle([
      `Asylum hotels by council: people in contingency accommodation (${period})`,
      `Asylum hotels by council, UK league table (${period})`
    ]),
    seoDescription: fitDescription([
      `Which councils have the most people in asylum hotels? ${lead.joined} had ${n(lead.top)} people in contingency accommodation, which includes hotels, at ${when}. ${withAny} of ${list.length} councils had anyone in it.`,
      `Asylum hotels by council: ${lead.joined} had ${n(lead.top)} people in contingency accommodation, which includes hotels, at ${when}.`,
      `Asylum hotels by council: ${lead.joined} had ${n(lead.top)} people in contingency accommodation at ${when}.`
    ]),
    answer:
      `At ${when}, ${lead.joined} had the most people in contingency accommodation, the Home Office category that includes hotels, ${n(lead.top)}, ` +
      `followed by ${commonAreaName(second.areaName)} (${n(second.contingencyAccommodation)}) and ${commonAreaName(third.areaName)} (${n(third.contingencyAccommodation)}). ` +
      `${withAny} of the ${list.length} councils in the Home Office table had anyone in it; ${list.length - withAny} had nobody.`,
    figure: n(lead.top),
    figureLabel: `People in contingency accommodation in ${lead.joined}, the most of any council`,
    summary: `All ${list.length} councils by people in contingency accommodation, which includes hotels, with the share of each council's people on support.`,
    columns: [
      { key: "rank", label: "Rank", counts: "Rank on the number of people in contingency accommodation. Councils on the same number share a rank, so every council with nobody in it shares the last rank.", kind: "rank" },
      { key: "contingency", label: "In contingency accommodation (includes hotels)", counts: "People in contingency accommodation at the date: temporary accommodation, including hotels, used when there is not enough initial or dispersal accommodation. A count of people, not of hotels.", kind: "count", bar: true },
      { key: "rate", label: "Per 10,000 residents", counts: "People in contingency accommodation per 10,000 residents.", kind: "rate" },
      ...PLACE_COLUMNS("people in contingency accommodation per 10,000 residents"),
      { key: "share", label: "Share of people on support", counts: "People in contingency accommodation as a share of everyone on asylum support in the same council, to one decimal place.", kind: "share", nullLabel: "No one on support" },
      { key: "supported", label: "All on asylum support", counts: "Everyone on asylum support in the council at the date, in any accommodation or none.", kind: "count", secondary: true },
      ...DEPRIVATION_COLUMNS
    ],
    rows: sorted.map((a) =>
      baseRow(a, {
        rank: ranks.get(a) ?? null,
        contingency: a.contingencyAccommodation,
        rate: a.contingencyAccommodationRate,
        rateRank: rateRanks.get(a) ?? null,
        share: share(a),
        supported: a.supportedAsylum,
        ...deprivationCells(a.areaCode)
      })
    ),
    defaultSort: { key: "contingency", direction: "descending" },
    rateRank: { rateKey: "rate", rankKey: "rateRank", populationFloor: POPULATION_FLOOR, excluded },
    source,
    columnSources: [deprivationSource()],
    counts: [
      `People on asylum support who were in contingency accommodation on the last day of the quarter. The Home Office describes it as temporary accommodation, including hotels, used when there is not enough initial or dispersal accommodation (Reg_02 ${regNotes("accommodationTypes")}).`,
      "The Home Office table does not split hotels from other contingency accommodation by council, so the column is the whole category. It counts people, not hotels."
    ],
    excludes: [
      "The names, addresses or number of hotels. This site does not list or locate any site.",
      "Other accommodation, the sites procured as an alternative to hotels, which is a separate column in the source and in the table of everyone on support.",
      ...SUPPORT_EXCLUDES.slice(0, 1)
    ],
    notes: [deprivationNote()],
    topCount: 10,
    related: ["asylum-seekers-by-council", "councils-with-no-asylum-seekers", "asylum-ukraine-afghan-by-council"],
    csvPath: tableCsvPath("asylum-hotels-by-council")
  };
}
