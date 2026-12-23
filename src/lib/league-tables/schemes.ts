/**
 * The three immigration groups Reg_02 publishes by council, side by side, and the councils
 * with nobody (or almost nobody) on asylum support.
 *
 * The three columns count different things and are never added together:
 * asylum support and the Afghan Resettlement Programme are stocks, people in the council
 * on the last day of the quarter (the Afghan note on stock population and the supported
 * asylum note on sections 98, 95 and 4, whose numbers src/lib/reg-notes.ts reads). Homes for Ukraine is cumulative
 * arrivals since the scheme opened, assigned by the sponsor's or the
 * accommodation postcode, excluding super sponsor arrivals and the Ukraine Family Scheme
 * (the Homes for Ukraine notes on the sponsor's postcode, the Ukraine Family Scheme and
 * super sponsor arrivals). The Home Office says itself that it "is not wholly
 * comparable" with the other two. The "All 3 pathways" total in the source adds them and
 * is left out here, as it is everywhere on the site.
 */
import { formatFindingDate } from "../finding-dates";
import { firstThatFits, shortPeriod, DESCRIPTION_LIMIT_PX, DESCRIPTION_FONT_PX } from "../serp";
import { areas, baseRow, byValueThenName, leaders, leagueSource, n, tableCsvPath, ukraineArrivals } from "./shared";
import type { LeagueColumn, LeagueTable } from "./types";

const fitDescription = (candidates: string[]) => firstThatFits(candidates, DESCRIPTION_LIMIT_PX, DESCRIPTION_FONT_PX);

const UKRAINE_COUNTS =
  "Homes for Ukraine arrivals since the scheme opened, to the date: a running total of arrivals, not people living in the council now. Assigned by the sponsor's or accommodation postcode; excludes super sponsor arrivals and the Ukraine Family Scheme. The Home Office suppresses counts under 5, shown here as not published.";

function ukraineColumn(asAt: string): LeagueColumn {
  return {
    key: "ukraine",
    label: `Homes for Ukraine arrivals, total to ${formatFindingDate(asAt)}`,
    counts: UKRAINE_COUNTS,
    kind: "count"
  };
}

export function schemesByCouncil(): LeagueTable {
  const list = areas();
  const source = leagueSource();
  const when = formatFindingDate(source.asAt);
  const sorted = [...list].sort(byValueThenName((a) => a.supportedAsylum));
  const asylum = leaders(list, (a) => a.supportedAsylum);
  const afghan = leaders(list, (a) => a.afghanProgrammePopulation);
  const ukraine = leaders(list, (a) => ukraineArrivals(a) ?? 0);
  const period = shortPeriod(source.asAt);

  return {
    slug: "asylum-ukraine-afghan-by-council",
    title: "Asylum support, Homes for Ukraine and Afghan resettlement, by council",
    seoTitle: firstThatFits([
      `Asylum seekers, Ukrainian and Afghan arrivals by council (${period})`,
      `Asylum, Ukraine and Afghan schemes by council (${period})`
    ]),
    seoDescription: fitDescription([
      `Asylum seekers, Homes for Ukraine and Afghan resettlement in every UK council, side by side. ${asylum.joined} had the most people on asylum support at ${when}, ${ukraine.joined} the most Ukrainian arrivals. Home Office data.`,
      `Asylum support, Homes for Ukraine and Afghan resettlement in every UK council, side by side, from the Home Office table at ${when}.`
    ]),
    answer:
      `At ${when}, ${asylum.joined} had the most people on asylum support (${n(asylum.top)}) and ${afghan.joined} the most people on the Afghan Resettlement Programme (${n(afghan.top)}). ` +
      `${ukraine.joined} had the most Homes for Ukraine arrivals since the scheme opened (${n(ukraine.top)}). ` +
      `The first two count people living in the council on that day; the third is a running total of arrivals, so the three are never added together.`,
    figure: String(list.length),
    figureLabel: "Councils, each with all three schemes side by side",
    summary: "Asylum support, the Afghan Resettlement Programme and Homes for Ukraine in every council, each column headed with what it counts.",
    columns: [
      { key: "supported", label: `People on asylum support at ${when}`, counts: "People on Home Office asylum support in the council on the last day of the quarter.", kind: "count", bar: true },
      { key: "afghan", label: `Afghan Resettlement Programme, people at ${when}`, counts: "People resettled or relocated under the Afghan Citizens Resettlement Scheme, the Afghan Relocations and Assistance Policy or the Afghanistan Response Route who were in the council on the last day of the quarter. A count of people there on the day, not of everyone resettled.", kind: "count" },
      ukraineColumn(source.asAt),
      { key: "population", label: "Population", counts: "The population the Home Office prints in the same table.", kind: "count", secondary: true }
    ],
    rows: sorted.map((a) =>
      baseRow(a, {
        supported: a.supportedAsylum,
        afghan: a.afghanProgrammePopulation,
        ukraine: ukraineArrivals(a),
        population: a.population
      })
    ),
    defaultSort: { key: "supported", direction: "descending" },
    source,
    counts: [
      "Three of the immigration groups the Home Office publishes by council in one table: people on asylum support, people on the Afghan Resettlement Programme, and arrivals under Homes for Ukraine.",
      "Asylum support and the Afghan programme are counts of people in the council on the last day of the quarter. Homes for Ukraine is a running total of arrivals since the scheme opened, assigned to the council of the sponsor's address, and many of those people have since moved or left. The Home Office notes that it is not wholly comparable with the other two."
    ],
    excludes: [
      "Super sponsor arrivals (people sponsored by the Scottish or Welsh Government) and the Ukraine Family Scheme, which the source does not break down by council.",
      "The source's \"All 3 pathways\" total, which adds a running total of arrivals to two counts of people on a day. It is left out of this table and its download.",
      "Unaccompanied asylum seeking children, and resettlement schemes other than the Afghan programme."
    ],
    notes: [
      "There is no rank: the three columns measure different things, and the table is ordered by people on asylum support. Sort on any column to reorder it.",
      "The Home Office notes a known undercount of Homes for Ukraine arrivals in Northern Ireland, from people entering through the Republic of Ireland."
    ],
    topCount: 10,
    related: ["asylum-seekers-by-council", "councils-with-no-asylum-seekers", "asylum-hotels-by-council"],
    csvPath: tableCsvPath("asylum-ukraine-afghan-by-council")
  };
}

/** Councils under this many people on asylum support are listed beside those with none. */
export const LOW_SUPPORT_THRESHOLD = 10;

export function councilsWithNoAsylumSeekers(): LeagueTable {
  const list = areas();
  const source = leagueSource();
  const when = formatFindingDate(source.asAt);
  const low = list
    .filter((a) => a.supportedAsylum < LOW_SUPPORT_THRESHOLD)
    .sort((a, b) => a.supportedAsylum - b.supportedAsylum || a.areaName.localeCompare(b.areaName));
  const none = low.filter((a) => a.supportedAsylum === 0);
  const some = low.length - none.length;
  const period = shortPeriod(source.asAt);
  const byCountry = new Map<string, number>();
  for (const a of none) byCountry.set(a.countryName, (byCountry.get(a.countryName) ?? 0) + 1);
  const countryList = [...byCountry].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c, k]) => `${k} in ${c}`);
  const countries = countryList.length === 1 ? countryList[0] : `${countryList.slice(0, -1).join(", ")} and ${countryList.at(-1)}`;

  return {
    slug: "councils-with-no-asylum-seekers",
    title: "Councils with nobody on asylum support",
    seoTitle: firstThatFits([
      `Councils with no asylum seekers: the full UK list (${period})`,
      `Councils with no asylum seekers (${period})`
    ]),
    seoDescription: fitDescription([
      `Which councils have no asylum seekers? ${none.length} of ${list.length} UK councils had nobody on asylum support at ${when}, and ${some} more had fewer than ${LOW_SUPPORT_THRESHOLD}. The full list, with population and region, from Home Office data.`,
      `Which councils have no asylum seekers? ${none.length} of ${list.length} UK councils had nobody on asylum support at ${when}. The full list.`,
      `${none.length} of ${list.length} UK councils had nobody on asylum support at ${when}, and ${some} more had fewer than ${LOW_SUPPORT_THRESHOLD}. Home Office data.`
    ]),
    answer:
      `At ${when}, ${none.length} of the ${list.length} councils in the Home Office table had nobody on asylum support: ${countries}. ` +
      `A further ${some} had between 1 and ${LOW_SUPPORT_THRESHOLD - 1}. ` +
      `The table lists all ${low.length}, with each council's population, region and Homes for Ukraine arrivals for context.`,
    figure: String(none.length),
    figureLabel: `Councils with nobody on asylum support at ${when}`,
    summary: `The ${none.length} councils with nobody on asylum support, and the ${some} with fewer than ${LOW_SUPPORT_THRESHOLD}, with population and region.`,
    columns: [
      { key: "supported", label: "People on asylum support", counts: "People on Home Office asylum support in the council on the last day of the quarter.", kind: "count", bar: true },
      { key: "subsistence", label: "Of whom, subsistence only", counts: "People receiving cash support only, with no accommodation.", kind: "count", secondary: true },
      { key: "population", label: "Population", counts: "The population the Home Office prints in the same table.", kind: "count" },
      ukraineColumn(source.asAt)
    ],
    rows: low.map((a) =>
      baseRow(a, {
        supported: a.supportedAsylum,
        subsistence: a.subsistenceOnly,
        population: a.population,
        ukraine: ukraineArrivals(a)
      })
    ),
    defaultSort: { key: "supported", direction: "ascending" },
    source,
    counts: [
      `Every council in the Home Office table with fewer than ${LOW_SUPPORT_THRESHOLD} people on asylum support on the last day of the quarter, fewest first.`,
      "Nobody on support means nobody in Home Office asylum accommodation and nobody receiving subsistence there on that day. It does not mean nobody seeking asylum lives in the council."
    ],
    excludes: [
      "Unaccompanied asylum seeking children looked after by the council, who are counted by the Department for Education, not in this table.",
      "Homes for Ukraine is a running total of arrivals since the scheme opened, shown for context only. It is not a count of people living in the council now and is not comparable with the asylum column."
    ],
    notes: ["There is no rank. Councils on the same number are listed alphabetically."],
    topCount: 10,
    related: ["asylum-seekers-by-council", "asylum-hotels-by-council", "asylum-ukraine-afghan-by-council"],
    csvPath: tableCsvPath("councils-with-no-asylum-seekers")
  };
}

