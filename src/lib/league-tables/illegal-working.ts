/**
 * Penalties on the Home Office's named illegal working lists, by council (scope label
 * enforcement_context). Built from the committed mart, so the period in the title and
 * every sentence move with each named list.
 *
 * What the table is not, and says so on the page: it counts named penalties (an employer
 * penalised twice counts twice), not all penalties issued; it says nothing about the workers, whose immigration status the lists
 * do not publish; list years are not a trend; and the council is the employer's published
 * address. The rate column (named penalties in the last four lists per 10,000 business sites)
 * is derived from two sources, both named, and given only for councils with at least
 * RATE_FLOOR named penalties in those lists.
 */
import { formatFindingDate } from "../finding-dates";
import { commonAreaName, firstThatFits, DESCRIPTION_LIMIT_PX, DESCRIPTION_FONT_PX } from "../serp";
import { OGL_V3 } from "../datasets";
import { PENALTY_TABLE_SLUG, penaltiesForArea, penaltyMart, penaltyPeriod, penaltySourceLine } from "../illegal-working-data";
import { areas, baseRow, byValueThenName, competitionRanks, n, tableCsvPath } from "./shared";
import type { ColumnSource, LeagueColumn, LeagueSource, LeagueTable } from "./types";
import { RATE_FLOOR, businessSitesSource, ratePer10kSites } from "../illegal-working-figures";

export const ILLEGAL_WORKING_HUB = "/illegal-working/";

function businessSitesColumnSource(): ColumnSource {
  const s = businessSitesSource;
  return {
    id: "ons-business-sites",
    columns: ["rate"],
    publisher: s.publisher,
    title: s.title,
    table: s.table,
    url: s.url,
    releasePage: s.landing,
    published: s.published,
    licence: s.licence,
    line: `Business sites: ${s.publisher}, ${s.title}, ${s.table} (${s.tableTitle.charAt(0).toLowerCase()}${s.tableTitle.slice(1)}), local units at ${formatFindingDate(s.asAt)}, published ${formatFindingDate(s.published)}`
  };
}

const pounds = (value: number) =>
  value >= 1_000_000 ? `£${(value / 1_000_000).toLocaleString("en-GB", { maximumFractionDigits: 1 })} million` : `£${n(Math.round(value))}`;

function penaltySource(): LeagueSource {
  const mart = penaltyMart();
  const { latestList } = mart.source;
  const home = { "@type": "Organization", name: "Home Office", url: "https://www.gov.uk/government/organisations/home-office" };
  return {
    publisher: mart.source.publisher,
    title: mart.source.title,
    table: "named lists",
    edition: latestList.periodAsPublished ?? latestList.periodEnd,
    url: mart.source.collectionUrl,
    releasePage: mart.source.collectionUrl,
    published: latestList.published,
    asAt: latestList.periodEnd,
    line: penaltySourceLine(),
    urlLabel: "The Home Office's current list on GOV.UK",
    temporalCoverage: `2009-09-01/${latestList.periodEnd}`,
    datasetNode: {
      "@type": "Dataset",
      name: `${mart.source.title}: named lists`,
      url: mart.source.collectionUrl,
      creator: home,
      publisher: home,
      license: OGL_V3,
      ...(latestList.published ? { datePublished: latestList.published } : {})
    }
  };
}

export function illegalWorkingPenaltiesByCouncil(): LeagueTable {
  const mart = penaltyMart();
  const list = areas();
  const period = penaltyPeriod();
  const span = `${period.fromYear} to ${period.to}`;
  const window = `${period.windowFrom} to ${period.windowTo}`;
  const cells = (code: string) => {
    const p = penaltiesForArea(code);
    return { named: p.named, latest: p.latestFourQuarters.named, rate: ratePer10kSites(code), value: Math.round(p.value) };
  };
  // Ranked on the last four lists: one national quarterly format under the current naming
  // rule, so every council is counted the same way. The total since 2009 mixes earlier rules.
  const ranks = competitionRanks(list, (a) => cells(a.areaCode).latest);
  const sorted = [...list].sort(byValueThenName((a) => cells(a.areaCode).latest));
  const [latest1, latest2, latest3] = sorted;
  const [first, second, third] = [...list].sort(byValueThenName((a) => cells(a.areaCode).named));
  const none = list.filter((a) => cells(a.areaCode).named === 0).map((a) => commonAreaName(a.areaName));
  const placedTotal = mart.totals.placed;
  const unplacedSince = mart.totals.namedFromSep2009 - placedTotal;
  const blankPlaced = (mart.areas as { valueBlank: number }[]).reduce((sum, a) => sum + a.valueBlank, 0);
  const published = mart.source.latestList.published ? formatFindingDate(mart.source.latestList.published) : null;
  const latestName = mart.source.latestList.periodAsPublished;

  const columns: LeagueColumn[] = [
    {
      key: "rank",
      label: "Rank",
      counts: `Rank on penalties named in the four lists covering ${window}, most first. Councils on the same number share a rank.`,
      kind: "rank"
    },
    {
      key: "latest",
      label: `Named in the last four lists (${window})`,
      short: "Named, last four lists",
      sub: window,
      counts: `Penalties the Home Office named for illegal working in the four quarterly lists covering ${window}, placed in the council by the postcode each list prints. An employer named for two penalties counts twice.`,
      kind: "count",
      bar: true,
      basis: { basis: "derived", from: "the rows of those four lists, placed through the ONS Postcode Directory" }
    },
    {
      key: "rate",
      label: "Per 10,000 business sites, last four lists",
      short: "Per 10,000 business sites",
      sub: "last four lists",
      counts: `Penalties named in the four lists covering ${window}, per 10,000 VAT and/or PAYE based business sites (ONS local units) in the council at ${formatFindingDate(businessSitesSource.asAt)}. Given only where at least ${RATE_FLOOR} penalties were named in those lists.`,
      kind: "rate",
      nullLabel: `Under ${RATE_FLOOR} named`,
      basis: { basis: "derived", from: `the last-four-lists column divided by ONS ${businessSitesSource.table} local units, times 10,000` }
    },
    {
      key: "named",
      label: `Named penalties, ${period.from} to ${period.to}`,
      short: `Named since ${period.fromYear}`,
      sub: `${period.from} to ${period.to}`,
      counts: `Penalties the Home Office named for illegal working in its lists from ${period.from} to ${period.to}, placed in the council by the postcode each list prints. Each named penalty counts once, so an employer named for two penalties counts twice.`,
      kind: "count",
      basis: { basis: "derived", from: "the rows of every named list, repeat printings removed, placed through the ONS Postcode Directory" }
    },
    {
      key: "value",
      label: "Value as published (£)",
      short: "Value as published",
      sub: `£, since ${period.fromYear}`,
      counts: `The sum of the final penalty values the lists print for those penalties, ${period.from} to ${period.to}. To the nearest pound. This is the value once appeal rights were exhausted, not money paid.`,
      kind: "count",
      secondary: true,
      basis: { basis: "derived", from: "the values the lists print, summed" }
    }
  ];

  return {
    slug: PENALTY_TABLE_SLUG,
    title: `Named illegal working penalties by council, ${span}`,
    seoTitle: firstThatFits([
      `Named illegal working penalties by council, ${span}`,
      `Illegal working penalties by council (${span})`
    ]),
    seoDescription: firstThatFits(
      [
        `Every UK council by illegal working penalties the Home Office named, ${period.from} to ${period.to}, and in the last four lists. Built from every named list, with the gaps stated.`,
        `Every UK council by illegal working penalties the Home Office named, ${period.from} to ${period.to}. Built from every named list.`
      ],
      DESCRIPTION_LIMIT_PX,
      DESCRIPTION_FONT_PX
    ),
    answer:
      `The Home Office named ${n(placedTotal)} illegal working penalties in its lists from ${period.from} to ${period.to} whose published postcode places them in a UK council; an employer penalised more than once is counted each time. ` +
      `${commonAreaName(first.areaName)} had the most, ${n(cells(first.areaCode).named)}, followed by ${commonAreaName(second.areaName)} (${n(cells(second.areaCode).named)}) and ${commonAreaName(third.areaName)} (${n(cells(third.areaCode).named)}). ` +
      `In the four lists covering ${window}, ${n(mart.latestFourQuarters.placed)} named penalties were placed in a council, the most in ${commonAreaName(latest1.areaName)} (${n(cells(latest1.areaCode).latest)}), ${commonAreaName(latest2.areaName)} (${n(cells(latest2.areaCode).latest)}) and ${commonAreaName(latest3.areaName)} (${n(cells(latest3.areaCode).latest)}); the table is ranked on those four lists.`,
    figure: n(placedTotal),
    figureLabel: `Named illegal working penalties placed in a council, ${period.from} to ${period.to}`,
    summary: `All ${list.length} councils by illegal working penalties the Home Office named since ${period.fromYear}, and in the last four lists.`,
    limits: [
      "Named penalties, not all penalties. The Home Office names an employer only if it has not paid 28 days after its appeal rights end, or when it receives a second or later penalty.",
      "Nothing about the workers. The lists do not publish the immigration status of the people found working illegally.",
      "Not a trend. The rule on who is named dates from a publishing policy of January 2012, and earlier lists followed different rules; one national list replaced the six regional lists from October 2024; the maximum penalty rose on 13 February 2024; and some lists are missing.",
      "The employer's address as published, which can differ from where the work was done."
    ],
    columns,
    rows: sorted.map((a) => baseRow(a, { rank: ranks.get(a) ?? null, ...cells(a.areaCode) })),
    defaultSort: { key: "latest", direction: "descending" },
    source: penaltySource(),
    columnSources: [businessSitesColumnSource()],
    hub: { href: ILLEGAL_WORKING_HUB, label: "Illegal working: what is published and what is not", text: "the section's hub, with the national figures, the findings and the explainers" },
    counts: [
      `Every list of illegal working civil penalties the Home Office (and before it the UK Border Agency) published by name, from ${period.from} to the list for ${latestName}${published ? `, published ${published}` : ""}. The Home Office overwrites its list each quarter; earlier lists were read from the UK Government Web Archive and the Internet Archive.`,
      "A penalty printed in more than one list counts once. Penalties the Home Office later removed from its page, some because they were cancelled, are left out.",
      `Each penalty is placed in a council by the postcode the list prints, looked up in the ${mart.source.postcodeDirectory.title} (${mart.source.postcodeDirectory.publisher}, ${mart.source.postcodeDirectory.edition}). A postcode is used as printed, ignoring stray punctuation (${n(mart.totals.punctuationIgnored)} ${mart.totals.punctuationIgnored === 1 ? "penalty" : "penalties"}); none is guessed or corrected. ${n(unplacedSince)} of the ${n(mart.totals.namedFromSep2009)} named since ${period.from} could not be placed and are in no council's row.`,
      `The year of a list is the period it covers, not when the work was found or the penalty imposed. One list covers 1 October 2019 to 31 December 2020, after a pause in publication; the four lists covering ${window} are the four quarterly national lists.`
    ],
    excludes: [
      "Penalties that were a first penalty and were paid in time: the Home Office does not name those employers, and publishes no count of all penalties by council.",
      `Lists before ${period.from}, which printed a location but no postcode, so cannot be placed in a council: ${n(mart.totals.named - mart.totals.namedFromSep2009)} named penalties from July 2008 to June 2009.`,
      "Lists that were not published or could not be found: October 2010 to June 2011 (none expected), three quarters of 2012 and 2013, January to March 2016, and five single regional lists between 2016 and 2022.",
      "Names of employers, people or addresses. The current list, with names, is on GOV.UK."
    ],
    notes: [
      `The table is ranked on penalties named in the four lists covering ${window}, most first, because those four lists share one format and the current rule on who is named; the total since ${period.fromYear} mixes earlier rules and is there to sort by, not ranked. Sort by any column with its heading, or on a phone with the sort menu. The counts are not adjusted for the size of each council's economy; the rate column is, and the table is not ranked on it because a council with a handful of business sites can move far on one penalty.`,
      `The rate is given only where a council had at least ${RATE_FLOOR} penalties named in the last four lists: below that, one penalty moves it too far to read. It sets four lists of named penalties against a count of business sites in March, so it is a rough scale for comparing councils, not a measure of how much illegal working there is; ONS rounds each site count to the nearest 5.`,
      `The value column leaves out ${blankPlaced} named ${blankPlaced === 1 ? "penalty" : "penalties"} whose printed value cannot be read as one sum; they are counted in the first column.`,
      none.length === 0
        ? "Every council has at least one named penalty placed in it."
        : `${none.join(" and ")} ${none.length === 1 ? "has" : "have"} no named penalty placed in ${none.length === 1 ? "it" : "them"}, shown as 0.`,
      `Value as published sums to ${pounds(mart.totals.placedValue)} across the councils. It is the final value of each penalty, not what the Home Office collected.`
    ],
    nextRelease: null,
    topCount: 10,
    related: ["asylum-seekers-by-council", "asylum-hotels-by-council"],
    csvPath: tableCsvPath(PENALTY_TABLE_SLUG)
  };
}
