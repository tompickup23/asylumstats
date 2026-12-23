/**
 * What councils in England reported on the asylum lines of their returns to MHCLG, for the
 * latest outturn year held, with the 2026-27 budget lines beside them (scope label
 * local_route_relevant: named asylum lines of a statutory return).
 *
 * Three rules hold here, and the tests read the built page for them:
 * - The spending lines are a floor. Foster and residential placements for unaccompanied
 *   children are on RO3 lines 16 and 17 with every other child's, so nothing here is the cost
 *   of asylum to a council.
 * - The grant line mixes schemes. Line 839 is the Home Office asylum grants each council chose
 *   to record there, and it is never set against a spending line.
 * - Spending, grant and budget sit side by side, each named with its basis and year. Nothing
 *   is added, subtracted or divided between them.
 * Money is published in £ thousand and converted to whole pounds here, once.
 */
import { combinable } from "../council-money-basis";
import { englandReturns, loadCouncilReturns, returnsSource } from "../council-returns";
import { DESCRIPTION_FONT_PX, DESCRIPTION_LIMIT_PX, firstThatFits } from "../serp";
import { MONEY_HUB, countyCouncils, countyRow, isCountyCode, listWords, moneyOrder, placeRow, poundsWords, returnsLeagueSource, returnsLine, rowName, yearWords } from "./council-money";
import { areas, competitionRanks, n, tableCsvPath } from "./shared";
import type { ColumnSource, LeagueColumn, LeagueRow, LeagueTable } from "./types";

export const RETURNS_TABLE_SLUG = "council-asylum-spending-and-grants";

const THOUSAND = 1000;
const pounds = (thousands: number | null | undefined) => (typeof thousands === "number" ? Math.round(thousands * THOUSAND) : null);

/** The two rules in a sentence each, for the place page block beside the figures. */
export const FLOOR_RULE =
  "These lines leave out foster and residential placements for unaccompanied children, so they are a floor, not the cost of asylum to a council.";
export const MIXED_RULE =
  "The line mixes Home Office schemes, as each council chose to record them, and is never set against a spending line.";

/** The latest outturn year in the mart: the year the table describes. */
export function returnsYear(): string {
  return [...new Set(loadCouncilReturns().outturn_spending.map((row) => row.year))].sort().at(-1)!;
}

/** The definitions the cautions quote, by RO or RG line. */
export function returnsDefinition(line: string): string {
  const found = loadCouncilReturns().definitions.find((d) => d.line === line);
  if (!found) throw new Error(`council returns: no definition for line ${line}`);
  return found.quote;
}

/** The two cautions that sit directly under the table, quoting the guidance. */
export function returnsCautions(): NonNullable<LeagueTable["cautions"]> {
  const guidance = returnsSource("ro-specific-guidance");
  const cite = `${guidance.publisher}, ${guidance.title}, ${guidance.edition}`;
  const firstLine = (line: string) => returnsDefinition(line).split("\n").find((l, i) => i > 0 && l.trim())!.trim();
  return [
    {
      text: "The spending lines are a floor, not the cost of asylum to a council. Foster and residential placements for unaccompanied children are recorded on the general lines with every other child's (RO3 lines 16 and 17), and cannot be separated. Line 18 holds only what is not recorded there.",
      quote: firstLine("18"),
      cite: `${cite}, RO3 line 18`,
      url: guidance.pageUrl
    },
    {
      text: "The grant line mixes schemes. The guidance describes line 839 as the grants for unaccompanied asylum-seeking children and for care leavers, yet shire districts, which run no children's services, report on it, and some councils record their asylum dispersal grant there. Read it as the Home Office asylum grants each council chose to put on that line. It is never set against a spending line here.",
      // The sentence stops before the nightly rates the guidance still quotes, which are years out of date.
      quote: returnsDefinition("839").split("\n")[1].split(" up to £")[0],
      cite: `${cite}, RG line 839`,
      url: guidance.pageUrl
    }
  ];
}

export function councilAsylumSpendingAndGrants(): LeagueTable {
  const mart = loadCouncilReturns();
  const year = returnsYear();
  const words = yearWords(year);
  const budgetYear = mart.series.budget.year as string;
  const budgetWords = yearWords(budgetYear);
  const siteCodes = new Set(areas().filter((a) => a.countryName === "England").map((a) => a.areaCode));
  const counties = new Map(countyCouncils().map((c) => [c.code, c]));
  const outturn = mart.outturn_spending.filter((r) => r.year === year);
  const grant = new Map(mart.grants_reported.filter((r) => r.year === year && r.line === "839").map((r) => [r.areaCode, r]));
  const budget = new Map(mart.budget.filter((r) => r.year === budgetYear).map((r) => [r.areaCode, r]));
  const skipped = outturn.filter((r) => !siteCodes.has(r.areaCode) && !counties.has(r.areaCode));
  combinable(outturn.map((r) => ({ basis: r.basis, series: "outturn_spending" })));

  const rows: LeagueRow[] = outturn
    .filter((r) => siteCodes.has(r.areaCode) || counties.has(r.areaCode))
    .map((r) => {
      const reasons: Record<string, string> = {};
      const line = (key: "18" | "26" | "49") => {
        if (r.status === "not submitted") {
          reasons[`line${key}`] = "Not submitted";
          return null;
        }
        const measures = r.lines[key];
        if (measures === undefined) reasons[`line${key}`] = "Line not collected that year";
        return pounds(measures?.net);
      };
      const g = grant.get(r.areaCode);
      if (!g) reasons.grant839 = "No row for this council";
      else if (g.status === "not submitted") reasons.grant839 = "Not submitted";
      else if (g.note === "two-rows") reasons.grant839 = "Two rows of that name in the return";
      const b = budget.get(r.areaCode);
      for (const key of ["326", "349"] as const) {
        if (!b) reasons[`budget${key}`] = "No row for this council";
        else if (b.status === "not submitted" || !b.lines) reasons[`budget${key}`] = "Not submitted";
      }
      const cells = {
        rank: null as number | null,
        line26: line("26"),
        line49: line("49"),
        line18: line("18"),
        grant839: g && g.status !== "not submitted" ? pounds(g.amount) : null,
        budget326: b?.lines ? pounds(b.lines["326"]) : null,
        budget349: b?.lines ? pounds(b.lines["349"]) : null
      };
      return isCountyCode(r.areaCode) ? countyRow(counties.get(r.areaCode)!, cells, reasons) : placeRow(r.areaCode, cells, reasons);
    })
    .sort(moneyOrder("line26"));
  const ranks = competitionRanks(rows, (r) => (typeof r.cells.line26 === "number" ? (r.cells.line26 as number) : null));
  for (const row of rows) row.cells.rank = ranks.get(row) ?? null;

  const england = englandReturns("outturn_spending").find((r) => r.year === year);
  const englandBudget = englandReturns("budget").find((r) => r.year === budgetYear);
  const englandNet = (key: "18" | "26" | "49") => pounds(england?.lines[key]?.net);
  const [first, second, third] = rows.filter((r) => typeof r.cells.line26 === "number" && (r.cells.line26 as number) > 0);
  const notSubmitted = mart.notSubmitted.filter((x) => x.year === year && x.series.includes("outturn_spending"));
  const twoRows = rows.filter((r) => r.reasons?.grant839?.startsWith("Two rows")).map(rowName);
  const outturnSource = returnsSource(mart.series.outturn_spending.source as string);
  const rgLines = mart.series.grants_reported.lines as Record<string, { sourceByYear?: Record<string, string> }>;
  const rgSource = returnsSource(rgLines["839"].sourceByYear?.[year] ?? `rg-detailed-${year}`);
  const raSource = returnsSource(mart.series.budget.source as string);
  const lineLabel = (key: "18" | "26" | "49") => (mart.series.outturn_spending.lines as Record<string, { label: string }>)[key].label;
  const net = (row: LeagueRow, key: string) => poundsWords(row.cells[key] as number);

  const spending = (key: "18" | "26" | "49", short: string, extra: string): LeagueColumn => ({
    key: `line${key}`,
    label: `RO3 line ${key}, net current expenditure, ${words}`,
    short,
    sub: `£, spent, ${year}`,
    counts: `${lineLabel(key)}: net current expenditure the council reported on its Revenue Outturn return for ${words}. ${extra}`,
    kind: "currency",
    published: "£ thousand",
    ...(key === "26" ? { bar: true } : {}),
    basis: { basis: "published" }
  });

  const columns: LeagueColumn[] = [
    { key: "rank", label: "Rank", counts: `Rank on RO3 line 26 net current expenditure in ${words}, largest first. Councils on the same amount share a rank.`, kind: "rank" },
    spending("26", "Line 26, children not looked after", "Services to unaccompanied children and families who are not looked after."),
    spending("49", "Line 49, adult asylum support", "Services or interventions for registered asylum seekers, in adult social care."),
    spending("18", "Line 18, looked after children", "Only what is not recorded under residential care or fostering: placements are on lines 16 and 17 with every other child's."),
    {
      key: "grant839",
      label: `RG line 839 Asylum Seekers, grant as the council reported it, ${words}`,
      short: "Line 839 grant, as reported",
      sub: `£, reported received, ${year}`,
      counts: `What the council recorded on the pre-filled "Asylum Seekers" line of its ${words} detailed grants return. A mix of Home Office schemes, as each council chose to record them; never set against a spending line.`,
      kind: "currency",
      published: "£ thousand",
      basis: { basis: "published" }
    },
    {
      key: "budget326",
      label: `RA line 326 Children's social care: Asylum seekers, budget ${budgetWords}`,
      short: `Budget ${budgetYear}, children`,
      sub: `£, budgeted, ${budgetYear}`,
      counts: `What the council planned before ${budgetWords} began, on its Revenue Account budget return, line 326. A plan for a later year, on another basis from the outturn columns.`,
      kind: "currency",
      published: "£ thousand",
      secondary: true,
      basis: { basis: "published" }
    },
    {
      key: "budget349",
      label: `RA line 349 Social support: Asylum seeker support, budget ${budgetWords}`,
      short: `Budget ${budgetYear}, adults`,
      sub: `£, budgeted, ${budgetYear}`,
      counts: `What the council planned before ${budgetWords} began, on its Revenue Account budget return, line 349.`,
      kind: "currency",
      published: "£ thousand",
      secondary: true,
      basis: { basis: "published" }
    }
  ];

  const e26 = englandNet("26");
  const e49 = englandNet("49");
  const e18 = englandNet("18");
  const answer =
    `In ${words} councils in England reported ${e26 !== null ? poundsWords(e26) : "an unpublished amount"} of net spending on children's social care for asylum seekers (RO3 line 26). ` +
    `They reported ${e49 !== null ? poundsWords(e49) : "an unpublished amount"} on adult asylum seeker support (line 49) and ${e18 !== null ? poundsWords(e18) : "an unpublished amount"} on looked after asylum-seeking children outside their placements (line 18). These are MHCLG's England rows. ` +
    (first ? `${rowName(first)} (${net(first, "line26")})${second ? `${third ? "," : " and"} ${rowName(second)} (${net(second, "line26")})` : ""}${third ? ` and ${rowName(third)} (${net(third, "line26")})` : ""} reported the most on line 26. ` : "") +
    "These lines leave out foster and residential placements, so they are a floor, not the cost of asylum to a council.";

  const lines: ColumnSource[] = [
    {
      id: "rg-839",
      columns: ["grant839"],
      publisher: rgSource.publisher,
      title: rgSource.title.replace(/\s+-\s+/g, ": "),
      table: rgSource.table,
      url: rgSource.url,
      releasePage: rgSource.pageUrl,
      published: rgSource.edition.match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? year,
      licence: rgSource.licence,
      line: returnsLine(rgSource, "line 839 Asylum Seekers")
    },
    {
      id: "ra-budget",
      columns: ["budget326", "budget349"],
      publisher: raSource.publisher,
      title: raSource.title,
      table: raSource.table,
      url: raSource.url,
      releasePage: raSource.pageUrl,
      published: raSource.edition.match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? budgetYear,
      licence: raSource.licence,
      line: returnsLine(raSource)
    }
  ];

  return {
    slug: RETURNS_TABLE_SLUG,
    title: `Asylum spending and grants as councils reported them, England, ${words}`,
    seoTitle: firstThatFits([
      `Council asylum spending and grants, England, ${words}`,
      `Council asylum spending and grants, England (${year})`
    ]),
    seoDescription: firstThatFits(
      [
        `What every council in England reported spending on its asylum lines in ${words}, the Home Office grant it recorded, and its ${budgetWords} budget, from MHCLG returns.`,
        `What every council in England reported on its asylum lines in ${words}, from MHCLG returns.`
      ],
      DESCRIPTION_LIMIT_PX,
      DESCRIPTION_FONT_PX
    ),
    answer,
    figure: e26 !== null ? poundsWords(e26) : "Not published",
    figureLabel: `Reported net spending, children's social care, asylum seekers (RO3 line 26), England, ${words}`,
    summary: `Every council in England by the asylum lines of its ${words} return, with the grant it recorded and its ${budgetWords} budget.`,
    limits: [
      "A floor, not the cost. Foster and residential placements for unaccompanied children are on the general children's lines and cannot be separated.",
      "The grant line is a mix of Home Office schemes, as each council chose to record them.",
      `Spending, grant and budget are different bases and, for the budget, a different year. They sit side by side and are never added or set against each other.`,
      "England only. Councils in Scotland, Wales and Northern Ireland make other returns."
    ],
    cautions: returnsCautions(),
    columns,
    rows,
    defaultSort: { key: "line26", direction: "descending" },
    source: returnsLeagueSource(mart.series.outturn_spending.source as string, year, `${returnsLine(outturnSource)}, ${words}`, `${outturnSource.title}: RO3 asylum lines`),
    columnSources: lines,
    hub: MONEY_HUB,
    counts: [
      `Every council in England on MHCLG's Revenue Outturn time series for ${words}: the councils the site has a page for, and the ${rows.filter((r) => r.rowKind === "county").length} county councils of the two-tier areas, which run children's and adult social care for their districts. County rows are marked and not linked, because the site has no county pages.`,
      `Money is published in £ thousand and shown here in whole pounds; the CSV says so in each heading. Net current expenditure is spending less the income the council booked against the line, so it can be below zero.`,
      `England figures in the answer are MHCLG's published England rows, which are grossed up for returns not received; they are not sums of the rows below.`
    ],
    excludes: [
      "Foster and residential placements for unaccompanied children (RO3 lines 16 and 17), which hold every child's placements.",
      "Grants councils typed in under names of their own (asylum dispersal, Afghan resettlement and others): only the pre-filled line is read, so every council is read from the same line.",
      ...(skipped.length ? [`${n(skipped.length)} authorities on the file that are neither a council with a place page nor a county council (national parks, fire and other authorities).`] : []),
      "Councils outside England."
    ],
    notes: [
      notSubmitted.length
        ? `${n(notSubmitted.length)} ${notSubmitted.length === 1 ? "council had" : "councils had"} not sent ${notSubmitted.length === 1 ? "its" : "their"} ${words} return when the file was published, marked "Not submitted": that is not a zero.`
        : `Every council's ${words} return was in when the file was published.`,
      twoRows.length
        ? `${listWords(twoRows)} ${twoRows.length === 1 ? "has" : "have"} two rows named Asylum Seekers in the ${words} grants return, and the file does not say which is line 839, so none is shown; both are in the MHCLG file.`
        : `No council's ${words} grants return has two rows named Asylum Seekers.`,
      "A zero is a zero the council reported. Most district councils report nothing on the children's lines because the county runs those services."
    ],
    nullMeaning: `"Not submitted" means the council had not sent that return when MHCLG published the file; "Two rows of that name in the return" means the file cannot say which row is line 839. Neither is a zero.`,
    csvBlank: "blank where no figure was published, with the reason in the notes column",
    nextRelease: "MHCLG revises the outturn file twice a year. The table moves to a new year when it is added to the council returns data.",
    topCount: 10,
    related: [ "asylum-dispersal-grant-by-council", "unaccompanied-asylum-seeking-children-grants-by-council" ],
    csvPath: tableCsvPath(RETURNS_TABLE_SLUG)
  };
}
