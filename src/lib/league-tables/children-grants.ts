/**
 * Unaccompanied asylum-seeking children and care leavers, by council: the Department for
 * Education's count of unaccompanied children looked after on 31 March, the Home Office's
 * published payment lines since August 2026 by claim year, and the grants register's awards
 * for the last years it lists the main schemes (scope label local_route_relevant).
 *
 * A table of its own, not columns of the council returns table, because these are three
 * other publications on three bases (published_count, published_transaction, awarded) for
 * upper-tier councils only, and a row that also carried a council's own return would set
 * four bases and four years in one line.
 *
 * Rule 3 of the money layer: the count of children comes only from the Department for
 * Education, keeps its suppression, and is never divided into or worked out from money.
 */
import { combinable } from "../council-money-basis";
import { loadCouncilGrants, nationalGrants, type GrantGroup } from "../council-grants";
import { loadCouncilReturns, returnsSource } from "../council-returns";
import { grantLineSource, loadHomeOfficeGrantLines } from "../home-office-grants";
import { formatFindingDate } from "../finding-dates";
import { DESCRIPTION_FONT_PX, DESCRIPTION_LIMIT_PX, firstThatFits } from "../serp";
import { OGL_V3 } from "../datasets";
import {
  AWARDED_NOTE, LINES_CAUTION, MONEY_HUB, awardFor, schemeList, countyCouncils, countyRow, listWords, moneyOrder, placeRow, poundsWords,
  registerLine, rowName, yearWords
} from "./council-money";
import { areas, competitionRanks, n, tableCsvPath } from "./shared";
import type { ColumnSource, LeagueColumn, LeagueRow, LeagueTable } from "./types";

export const CHILDREN_TABLE_SLUG = "unaccompanied-asylum-seeking-children-grants-by-council";

const CHILD_GROUPS = ["unaccompanied_children", "leaving_care"] as const;
const GROUP_SHORT: Record<(typeof CHILD_GROUPS)[number], string> = { unaccompanied_children: "Children", leaving_care: "Care leavers" };

/** "2026-08" as "August 2026". */
const monthWords = (month: string) => formatFindingDate(`${month}-01`).replace(/^1 /, "");

/** "August to September 2026", or "December 2026 to January 2027" across a year end. */
export function monthSpan(first: string, last: string): string {
  if (first === last) return monthWords(first);
  const [a, b] = [monthWords(first), monthWords(last)];
  return first.slice(0, 4) === last.slice(0, 4) ? `${a.replace(/ \d{4}$/, "")} to ${b}` : `${a} to ${b}`;
}

/** Register editions where the main children's schemes reach more than one council. */
export function childRegisterEditions(): string[] {
  const rows = loadCouncilGrants().councils.filter((r) => r.group === "unaccompanied_children");
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.edition, (counts.get(r.edition) ?? 0) + 1);
  return [...counts.entries()].filter(([, c]) => c > 1).map(([e]) => e).sort();
}

/** Claim year tags on the Home Office children's and leaving care lines, oldest first. */
export function childLineYears(): string[] {
  const tags = loadHomeOfficeGrantLines().councils.filter((r) => (CHILD_GROUPS as readonly string[]).includes(r.group)).map((r) => r.yearTag);
  return [...new Set(tags)].sort();
}

export function childLinesFor(code: string, group: GrantGroup, yearTag: string): number | null {
  const rows = loadHomeOfficeGrantLines().councils.filter((r) => r.areaCode === code && r.group === group && r.yearTag === yearTag);
  if (!rows.length) return null;
  combinable(rows);
  return rows.reduce((sum, r) => sum + Math.round(r.amountGbp * 100), 0) / 100;
}

export function unaccompaniedChildrenGrantsByCouncil(): LeagueTable {
  const returns = loadCouncilReturns();
  const lines = loadHomeOfficeGrantLines();
  const dfe = returnsSource(returns.series.children_looked_after.source as string);
  const countYear = [...new Set(returns.children_looked_after.map((r) => r.year))].sort().at(-1)!;
  const countRows = new Map(returns.children_looked_after.filter((r) => r.year === countYear).map((r) => [r.areaCode, r]));
  const atDate = formatFindingDate(countRows.values().next().value!.atDate);
  const editions = childRegisterEditions();
  const shownEdition = editions.at(-1)!;
  const lineYears = childLineYears().slice(-2);
  const olderLineYears = childLineYears().slice(0, -2);
  const span = monthSpan(lines.coverage.firstMonth!, lines.coverage.lastMonth!);
  const counties = new Map(countyCouncils().map((c) => [c.code, c]));

  // Upper-tier councils: children's services sit there. Districts are left out, and say so.
  const lineCountries = new Set(lines.councils.map((r) => r.areaCode[0]));
  const awardCountries = new Set(loadCouncilGrants().councils.filter((r) => r.group === "unaccompanied_children").map((r) => r.areaCode[0]));
  const inScope = areas().filter((a) => !a.areaCode.startsWith("E07") && (a.countryName === "England" || lineCountries.has(a.areaCode[0]) || awardCountries.has(a.areaCode[0])));

  const lineKey = (group: string, tag: string) => `${group === "unaccompanied_children" ? "lines" : "leaving"}${tag.replace("-", "")}`;
  const awardKey = (group: string, edition: string) => `${group === "unaccompanied_children" ? "award" : "awardLeaving"}${edition.replace("-", "")}`;
  const cellsFor = (code: string, england: boolean) => {
    const count = countRows.get(code);
    const reasons: Record<string, string> = {};
    if (!england) reasons.children = "England only";
    else if (!count) reasons.children = "No row for this council";
    else if (count.marker === "c") reasons.children = "Suppressed";
    else if (count.marker === "z") reasons.children = "Not applicable";
    const cells: Record<string, number | null> = { rank: null, children: england && count ? count.count : null };
    for (const group of CHILD_GROUPS) {
      for (const tag of [...lineYears, ...olderLineYears]) {
        cells[lineKey(group, tag)] = childLinesFor(code, group, tag);
        if (cells[lineKey(group, tag)] === null && lineYears.includes(tag)) reasons[lineKey(group, tag)] = "No line published";
      }
      for (const edition of editions) {
        cells[awardKey(group, edition)] = awardFor(code, edition, group)?.amountAwarded ?? null;
        if (cells[awardKey(group, edition)] === null && edition === shownEdition) reasons[awardKey(group, edition)] = "Not in the register";
      }
    }
    return { cells, reasons };
  };
  const rows: LeagueRow[] = [
    ...inScope.map((a) => {
      const { cells, reasons } = cellsFor(a.areaCode, a.countryName === "England");
      return placeRow(a.areaCode, cells, reasons);
    }),
    ...[...counties.values()].map((c) => {
      const { cells, reasons } = cellsFor(c.code, true);
      return countyRow(c, cells, reasons);
    })
  ].sort(moneyOrder("children"));
  const ranks = competitionRanks(rows, (r) => (typeof r.cells.children === "number" ? (r.cells.children as number) : null));
  for (const row of rows) row.cells.rank = ranks.get(row) ?? null;

  const lineColumn = (group: (typeof CHILD_GROUPS)[number], tag: string, csvOnly: boolean): LeagueColumn => ({
    key: lineKey(group, tag),
    label: `Home Office ${group === "unaccompanied_children" ? "unaccompanied children" : "leaving care"} grant lines, ${span}, claim year ${yearWords(tag)}`,
    short: `${GROUP_SHORT[group]} lines, claim ${tag}`,
    sub: `£, paid ${span}`,
    counts: `Payment lines the Home Office published to the council in its spending over £25,000 files for ${span}, under the ${group === "unaccompanied_children" ? "unaccompanied asylum-seeking children" : "former unaccompanied children leaving care"} references, whose transaction number tags them to the ${yearWords(tag)} claim. When the support was given is not stated. Payments under £25,000 are not published.`,
    kind: "currency",
    ...(csvOnly ? { csvOnly: true } : { secondary: group === "leaving_care" }),
    basis: { basis: "published" }
  });
  const awardColumn = (group: (typeof CHILD_GROUPS)[number], edition: string): LeagueColumn => {
    const titles = nationalGrants(edition).filter((s) => s.group === group).map((s) => s.schemeTitle);
    return {
      key: awardKey(group, edition),
      label: `${group === "unaccompanied_children" ? "Unaccompanied children" : "Leaving care"} grant awarded, ${yearWords(edition)}`,
      short: `${GROUP_SHORT[group]} awarded ${edition}`,
      sub: "£, awarded",
      counts: `What the ${edition} grants register lists as awarded to the council under ${schemeList(titles)}. Awarded, not paid; a year before the payment lines, never added to them.`,
      kind: "currency",
      ...(edition === shownEdition ? { secondary: true } : { csvOnly: true }),
      basis: { basis: "published" }
    };
  };
  const columns: LeagueColumn[] = [
    { key: "rank", label: "Rank", counts: `Rank on unaccompanied children looked after on ${atDate}, most first. Councils on the same count share a rank.`, kind: "rank" },
    {
      key: "children",
      label: `Unaccompanied asylum-seeking children looked after, ${atDate}`,
      short: "Children looked after",
      sub: atDate,
      counts: `${returns.series.children_looked_after.definition as string} Department for Education figures, England only, with its suppression kept. A count of children, never set against an amount of money.`,
      kind: "count",
      bar: true,
      basis: { basis: "published" }
    },
    ...lineYears.flatMap((tag) => CHILD_GROUPS.map((group) => lineColumn(group, tag, false))).sort((a, b) => Number(a.secondary ?? false) - Number(b.secondary ?? false)),
    ...CHILD_GROUPS.map((group) => awardColumn(group, shownEdition)),
    ...olderLineYears.flatMap((tag) => CHILD_GROUPS.map((group) => lineColumn(group, tag, true))),
    ...editions.slice(0, -1).flatMap((edition) => CHILD_GROUPS.map((group) => awardColumn(group, edition)))
  ];

  const england = returns.england.children_looked_after.find((r) => r.year === countYear);
  const [first, second, third] = rows.filter((r) => typeof r.cells.children === "number");
  const childWords = (row: LeagueRow) => `${rowName(row)} (${n(row.cells.children as number)})`;
  const linesTotal = (group: (typeof CHILD_GROUPS)[number]) => {
    const list = lines.councils.filter((r) => r.group === group);
    if (!list.length) return 0;
    combinable(list);
    return list.reduce((sum, r) => sum + Math.round(r.amountGbp * 100), 0) / 100;
  };
  const linesCouncils = new Set(lines.councils.filter((r) => r.group === "unaccompanied_children").map((r) => r.areaCode)).size;
  const answer =
    `The Department for Education counted ${england?.count != null ? n(england.count) : "an unpublished number of"} unaccompanied asylum-seeking children looked after by councils in England on ${atDate}, the most looked after by ${[first, second, third].filter(Boolean).map((r) => childWords(r!)).join(", ").replace(/, ([^,]*)$/, " and $1")}. ` +
    `In its spending files for ${span}, the Home Office published ${poundsWords(linesTotal("unaccompanied_children"))} of paid unaccompanied children's grant lines to ${n(linesCouncils)} councils and ${poundsWords(linesTotal("leaving_care"))} of paid leaving care lines. ` +
    `Payments under £25,000 are not published, so a council with no line may still have been paid.`;

  const dfeSource: LeagueTable["source"] = {
    publisher: dfe.publisher,
    title: dfe.title.replace(/\s+-\s+/g, ": "),
    table: dfe.table,
    edition: dfe.edition,
    url: dfe.url,
    releasePage: dfe.pageUrl,
    published: dfe.edition.match(/published (\d{4}-\d{2}-\d{2})/)?.[1] ?? null,
    asAt: countRows.values().next().value!.atDate,
    line: `${dfe.publisher}, ${dfe.page}, ${dfe.title.replace(/\s+-\s+/g, ": ").replace(`${dfe.page}: `, "")}, ${dfe.edition}`,
    urlLabel: "The Department for Education data set",
    datasetNode: {
      "@type": "Dataset",
      name: dfe.page,
      url: dfe.pageUrl,
      creator: { "@type": "Organization", name: dfe.publisher },
      publisher: { "@type": "Organization", name: dfe.publisher },
      license: OGL_V3
    }
  };
  const lineSources = Object.keys(lines.sources).sort();
  const columnSources: ColumnSource[] = [
    {
      id: "home-office-lines",
      columns: columns.filter((c) => c.key.startsWith("lines") || c.key.startsWith("leaving")).map((c) => c.key),
      publisher: "Home Office",
      title: "Home Office spending over £25,000",
      table: `monthly files, ${span}`,
      url: grantLineSource(lineSources.at(-1)!).url,
      releasePage: "https://www.gov.uk/government/publications/home-office-spending-over-25000-2026",
      published: `${lines.coverage.lastMonth}-01`,
      licence: "Open Government Licence v3.0",
      line: `Home Office, spending over £25,000, monthly files ${span}, grant lines by the scheme reference in the transaction number, read against the Home Office funding instructions`
    },
    {
      id: `register-${shownEdition}`,
      columns: columns.filter((c) => c.key.startsWith("award")).map((c) => c.key),
      publisher: "Cabinet Office",
      title: loadCouncilGrants().editions.find((e) => e.edition === shownEdition)!.title.replace(/\s+-\s+/g, ": "),
      table: "sheet #Awards, Amount Awarded",
      url: loadCouncilGrants().editions.find((e) => e.edition === shownEdition)!.url,
      releasePage: loadCouncilGrants().editions.find((e) => e.edition === shownEdition)!.pageUrl,
      published: loadCouncilGrants().editions.find((e) => e.edition === shownEdition)!.updated.slice(0, 10),
      licence: "Open Government Licence v3.0",
      line: registerLine(shownEdition)
    }
  ];
  const kentOnly = loadCouncilGrants().councils.filter((r) => r.group === "unaccompanied_children" && !editions.includes(r.edition));

  return {
    slug: CHILDREN_TABLE_SLUG,
    title: `Unaccompanied asylum-seeking children and the grants for them, by council`,
    seoTitle: firstThatFits([
      "Unaccompanied asylum-seeking children by council, and grants",
      "Unaccompanied asylum-seeking children by council"
    ]),
    seoDescription: firstThatFits(
      [
        `Unaccompanied asylum-seeking children looked after by each council on ${atDate}, with the Home Office grant lines paid since ${monthWords(lines.coverage.firstMonth!)} and the awards.`,
        `Unaccompanied asylum-seeking children looked after by each council on ${atDate}, with the Home Office grant lines.`
      ],
      DESCRIPTION_LIMIT_PX,
      DESCRIPTION_FONT_PX
    ),
    answer,
    figure: england?.count != null ? n(england.count) : "Not published",
    figureLabel: `Unaccompanied asylum-seeking children looked after in England, ${atDate}`,
    summary: `Every council that runs children's services, by unaccompanied children looked after and the Home Office grant lines since ${monthWords(lines.coverage.firstMonth!)}.`,
    limits: [
      "A count of children and amounts of money sit side by side. Nothing here divides one by the other, or turns money into a number of children, nights or weeks.",
      LINES_CAUTION,
      `The register's main children's schemes are listed by council only for ${listWords(editions.map(yearWords))}. ${AWARDED_NOTE.split(". ")[0]}.`
    ],
    columns,
    rows,
    defaultSort: { key: "children", direction: "descending" },
    source: dfeSource,
    columnSources,
    hub: MONEY_HUB,
    counts: [
      `Every council that runs children's services: unitary, metropolitan and London councils, the ${counties.size} county councils of the two-tier areas (marked and not linked, because the site has no county pages), and councils in ${listWords([...new Set(inScope.filter((a) => a.countryName !== "England").map((a) => a.countryName))].sort())} where a grant line or award reaches them.`,
      `The Home Office lines are read by the scheme reference in each transaction number, which the funding instructions print; the claim year comes from the same number. ${lines.coverage.history}`,
      `The CSV adds the earlier register edition${editions.length > 2 ? "s" : ""} and any older claim years.`
    ],
    excludes: [
      "District councils in two-tier areas, which run no children's services: their county council's row holds the figures.",
      "A split by nation inside the children's and leaving care reference ranges, which the Home Office does not print.",
      ...(kentOnly.length ? [`The ${listWords([...new Set(kentOnly.map((r) => r.edition))].sort().map(yearWords))} register${kentOnly.length > 1 ? "s, which list" : ", which lists"} a Kent scheme alone for unaccompanied children, so ${kentOnly.length > 1 ? "those editions are" : "that edition is"} not drawn here.`] : []),
      "Any number of children, nights or weeks worked out from an amount."
    ],
    notes: [
      `"Suppressed" is the Department for Education's c: a count withheld to protect children. "Not applicable" is its z. Neither is a zero, and neither is filled.`,
      `"No line published" means no grant line to that council under the scheme appears in the Home Office files for ${span}. Payments under £25,000 are not published.`
    ],
    nullMeaning: `"Suppressed", "Not applicable", "No line published" and "Not in the register" each say why a cell is empty; none is a zero.`,
    csvBlank: "blank where nothing was published, with the reason in the notes column",
    nextRelease: "The Home Office lines move each month its spending file is published and the data is refreshed; the Department for Education count moves each November.",
    topCount: 10,
    related: ["council-asylum-spending-and-grants", "refugee-scheme-grants-by-council"],
    csvPath: tableCsvPath(CHILDREN_TABLE_SLUG)
  };
}

