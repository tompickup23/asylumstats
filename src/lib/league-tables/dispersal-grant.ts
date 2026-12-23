/**
 * The Asylum Dispersal grant the Cabinet Office grants register lists as awarded to each
 * council, for the two latest editions that hold it (scope label local_route_relevant: a
 * named Home Office asylum scheme). Built from the register mart, so the years, the order
 * and every sentence move with the next edition without an edit here.
 *
 * Beside it, as dated context, people on asylum support in the council from the routes
 * mart. No ratio is computed between the two: the award was set on a count at another date
 * under that year's rates, and the support count is a later snapshot.
 */
import { combinable } from "../council-money-basis";
import { loadCouncilGrants, nationalGrants } from "../council-grants";
import { formatFindingDate } from "../finding-dates";
import { DESCRIPTION_FONT_PX, DESCRIPTION_LIMIT_PX, firstThatFits } from "../serp";
import {
  AWARDED_NOTE, MONEY_HUB, awardFor, schemeList, countyCouncils, countyRow, listWords, moneyOrder, placeRow, poundsWords,
  registerEditions, registerLeagueSource, registerLine, rowName, yearWords
} from "./council-money";
import { areas, competitionRanks, leagueSource, n, sourceLine, tableCsvPath } from "./shared";
import type { ColumnSource, LeagueColumn, LeagueRow, LeagueTable } from "./types";

export const DISPERSAL_TABLE_SLUG = "asylum-dispersal-grant-by-council";

/** The editions that list the dispersal grant, oldest first. */
export function dispersalEditions(): string[] {
  const held = new Set(loadCouncilGrants().councils.filter((row) => row.group === "dispersal").map((row) => row.edition));
  return registerEditions().filter((edition) => held.has(edition));
}

function supportColumnSource(): ColumnSource {
  const s = leagueSource();
  return {
    id: "home-office-reg02",
    columns: ["supported"],
    publisher: s.publisher,
    title: s.title,
    table: `table ${s.table}`,
    url: s.url,
    releasePage: s.releasePage,
    published: s.published ?? s.asAt,
    licence: "Open Government Licence v3.0",
    line: `${sourceLine(s)}`
  };
}

export function asylumDispersalGrantByCouncil(): LeagueTable {
  const editions = dispersalEditions();
  if (editions.length === 0) throw new Error("council money: no dispersal awards in the register mart");
  const latest = editions.at(-1)!;
  const previous = editions.length > 1 ? editions.at(-2)! : null;
  const support = leagueSource();
  const supportDate = formatFindingDate(support.asAt);
  const keyFor = (edition: string) => `awarded${edition.replace("-", "")}`;
  const latestKey = keyFor(latest);
  const previousKey = previous ? keyFor(previous) : null;

  const amount = (code: string, edition: string) => awardFor(code, edition, "dispersal")?.amountAwarded ?? null;
  const placed = new Set(loadCouncilGrants().councils.filter((r) => r.group === "dispersal").map((r) => r.areaCode));
  // Every council in a nation the grant reached, so a council with no award is listed and says so.
  const nations = new Set(areas().filter((a) => placed.has(a.areaCode)).map((a) => a.countryName));
  const outside = [...new Set(areas().map((a) => a.countryName))].filter((c) => !nations.has(c));
  const cellsFor = (code: string, supported: number | null) => ({
    rank: null as number | null,
    [latestKey]: amount(code, latest),
    ...(previousKey ? { [previousKey]: amount(code, previous!) } : {}),
    supported
  });
  const noAward = "Not in the register";
  const reasonsFor = (cells: Record<string, number | null>, extra: Record<string, string> = {}) => ({
    ...Object.fromEntries([latestKey, previousKey].filter((k): k is string => k !== null && cells[k] === null).map((k) => [k, noAward])),
    ...extra
  });
  const placeRows = areas()
    .filter((a) => nations.has(a.countryName))
    .map((a) => {
      const cells = cellsFor(a.areaCode, a.supportedAsylum);
      return placeRow(a.areaCode, cells, reasonsFor(cells));
    });
  const counties = countyCouncils()
    .filter((c) => placed.has(c.code))
    .map((c) => {
      const cells = cellsFor(c.code, null);
      return countyRow(c, cells, reasonsFor(cells, { supported: "Counted in its districts" }));
    });
  const rows = [...placeRows, ...counties].sort(moneyOrder(latestKey));
  const ranks = competitionRanks(rows, (r) => (typeof r.cells[latestKey] === "number" ? (r.cells[latestKey] as number) : null));
  for (const row of rows) row.cells.rank = ranks.get(row) ?? null;

  const awarded = (edition: string) => loadCouncilGrants().councils.filter((r) => r.group === "dispersal" && r.edition === edition);
  const total = (edition: string) => {
    const list = awarded(edition);
    combinable(list);
    return list.reduce((sum, r) => sum + Math.round(r.amountAwarded * 100), 0) / 100;
  };
  const schemes = (edition: string) => nationalGrants(edition).filter((s) => s.group === "dispersal").map((s) => s.schemeTitle);
  const withAward = rows.filter((r) => typeof r.cells[latestKey] === "number");
  const [first, second, third] = withAward;
  const value = (row: LeagueRow, key: string) => poundsWords(row.cells[key] as number);
  const latestWords = yearWords(latest);
  const listed = (edition: string) => awarded(edition).length;
  const without = rows.filter((r) => r.rowKind !== "county" && r.cells[latestKey] === null).length;

  const columns: LeagueColumn[] = [
    { key: "rank", label: "Rank", counts: `Rank on the amount awarded in ${latestWords}, largest first. Councils on the same amount share a rank.`, kind: "rank" },
    {
      key: latestKey,
      label: `Asylum Dispersal grant awarded, ${latestWords}`,
      short: `Awarded ${latest}`,
      sub: "£, awarded",
      counts: `What the ${latest} grants register lists as awarded to the council under ${schemeList(schemes(latest))}, summed over the council's awards in that edition. Awarded, as per the funding agreement: not an amount paid.`,
      kind: "currency",
      bar: true,
      basis: { basis: "published" }
    },
    ...(previous
      ? [{
          key: previousKey!,
          label: `Asylum Dispersal grant awarded, ${yearWords(previous)}`,
          short: `Awarded ${previous}`,
          sub: "£, awarded",
          counts: `What the ${previous} grants register lists as awarded to the council under ${schemeList(schemes(previous!))}, summed over the council's awards in that edition. A separate year under that year's instruction and rates: never added to the column before it.`,
          kind: "currency" as const,
          basis: { basis: "published" as const }
        }]
      : []),
    {
      key: "supported",
      label: `People on asylum support, ${supportDate}`,
      short: "On asylum support",
      sub: supportDate,
      counts: `People on Home Office asylum support in the council on ${supportDate}, from table ${support.table}. Context only, on a later date than the awards: the grant was set on a count at another date and is not worked out from this one. No ratio of the two is given.`,
      kind: "count",
      secondary: true,
      basis: { basis: "published" }
    }
  ];

  const answer =
    `The Cabinet Office grants register lists ${poundsWords(total(latest))} of Asylum Dispersal grant awarded to ${n(listed(latest))} councils in ${latestWords}. ` +
    (first
      ? `The largest awards were to ${rowName(first)} (${value(first, latestKey)})${second ? `, ${rowName(second)} (${value(second, latestKey)})` : ""}${third ? ` and ${rowName(third)} (${value(third, latestKey)})` : ""}. `
      : "") +
    (previous ? `The ${yearWords(previous)} register lists ${poundsWords(total(previous))} to ${n(listed(previous))} councils. ` : "") +
    "These are amounts awarded under the funding agreement, not payments.";

  return {
    slug: DISPERSAL_TABLE_SLUG,
    title: `Asylum dispersal grant awarded to each council, ${latestWords}`,
    seoTitle: firstThatFits([
      `Asylum dispersal grant by council, ${latestWords}`,
      `Asylum dispersal grant by council (${latest})`
    ]),
    seoDescription: firstThatFits(
      [
        `What the Home Office awarded each council under the Asylum Dispersal grant in ${latestWords}${previous ? ` and ${yearWords(previous)}` : ""}, from the Cabinet Office grants register. Awarded, not paid.`,
        `What each council was awarded under the Asylum Dispersal grant in ${latestWords}, from the Cabinet Office grants register.`
      ],
      DESCRIPTION_LIMIT_PX,
      DESCRIPTION_FONT_PX
    ),
    answer,
    figure: poundsWords(total(latest)),
    figureLabel: `Asylum Dispersal grant awarded to councils, ${latestWords}, grants register`,
    summary: `Every council in ${listWords([...nations].sort())} by the Asylum Dispersal grant awarded in ${latestWords}${previous ? ` and ${yearWords(previous)}` : ""}.`,
    limits: [
      AWARDED_NOTE,
      "A register row is an award, not every payment. A council not listed is not shown to have had nothing.",
      `The people on support column is a count on ${supportDate}, a later date than the awards, and is not what the grant was set on.`
    ],
    columns,
    rows,
    defaultSort: { key: latestKey, direction: "descending" },
    source: registerLeagueSource(latest, editions[0]),
    columnSources: [
      ...(previous ? [{
        id: `register-${previous}`,
        columns: [previousKey!],
        publisher: "Cabinet Office",
        title: loadCouncilGrants().editions.find((e) => e.edition === previous)!.title.replace(/\s+-\s+/g, ": "),
        table: "sheet #Awards, Amount Awarded",
        url: loadCouncilGrants().editions.find((e) => e.edition === previous)!.url,
        releasePage: loadCouncilGrants().editions.find((e) => e.edition === previous)!.pageUrl,
        published: loadCouncilGrants().editions.find((e) => e.edition === previous)!.updated.slice(0, 10),
        licence: "Open Government Licence v3.0",
        line: registerLine(previous)
      }] : []),
      supportColumnSource()
    ],
    hub: MONEY_HUB,
    counts: [
      `Every award the Cabinet Office government grants register lists under the Home Office's Asylum Dispersal scheme, in the ${editions.join(" and ")} editions, placed on a council by the recipient name the register prints. A council's awards in one edition are added together; editions are never added to each other.`,
      `The register places the grant on the council that received it: district councils in two-tier areas, which is why most county councils have no row. ${counties.length === 1 ? "One county council" : `${counties.length} county councils`} had an award of ${counties.length === 1 ? "its" : "their"} own and ${counties.length === 1 ? "has a row" : "have rows"}, marked county council and not linked, because the site has no county pages.`
    ],
    excludes: [
      ...(outside.length ? [`Councils in ${listWords(outside)}: the register lists no Asylum Dispersal award there.`] : []),
      "Large site grants and other asylum schemes, which the register lists under other names.",
      "Payments. The Home Office's payment files are a separate basis; from August 2026 they name the scheme of each grant line, and those lines are on each council's page, never added to an award."
    ],
    notes: [
      `${n(without)} ${without === 1 ? "council is" : "councils are"} not in the ${latest} register for this scheme, shown as "${noAward}". That is not a finding that ${without === 1 ? "it" : "they"} had nothing.`,
      "Amounts are as the register prints them, summed in pence and shown to the pound. No figure here is set against a council's own return or the Home Office's payment lines."
    ],
    nullMeaning: `"${noAward}" means the grants register lists no award to that council under this scheme in that edition; it is not a finding that nothing was paid. "Counted in its districts" marks a county council's support count, which the Home Office gives for each district.`,
    csvBlank: "blank where the register lists no award or no count applies",
    nextRelease: "The Cabinet Office publishes the register once a year. The table moves to the next edition when it is added to the register data.",
    topCount: 10,
    related: ["council-asylum-spending-and-grants", "asylum-seekers-by-council"],
    csvPath: tableCsvPath(DISPERSAL_TABLE_SLUG)
  };
}
