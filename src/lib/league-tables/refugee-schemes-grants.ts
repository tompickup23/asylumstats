/**
 * Refugee scheme money the Cabinet Office grants register lists as awarded to each council:
 * Homes for Ukraine, the Afghan schemes and refugee resettlement (scope label
 * local_route_relevant: named schemes for the routes the site covers). The latest edition is
 * drawn; every earlier edition is in the CSV, one column per scheme group and year, never
 * added across years or across groups.
 *
 * Homes for Ukraine money goes to upper-tier councils, so in two-tier areas the county
 * council has a row of its own and its districts say so.
 */
import { combinable } from "../council-money-basis";
import { loadCouncilGrants, nationalGrants, type GrantGroup } from "../council-grants";
import { getParentUtla } from "../area-hierarchy";
import { DESCRIPTION_FONT_PX, DESCRIPTION_LIMIT_PX, firstThatFits } from "../serp";
import {
  AWARDED_NOTE, MONEY_HUB, awardFor, schemeList, countyCouncils, countyRow, listWords, moneyOrder, placeRow, poundsWords,
  registerEditions, registerLeagueSource, rowName, yearWords
} from "./council-money";
import { areas, n, tableCsvPath } from "./shared";
import type { LeagueColumn, LeagueRow, LeagueTable } from "./types";

export const REFUGEE_TABLE_SLUG = "refugee-scheme-grants-by-council";

export const REFUGEE_GROUPS: ReadonlyArray<{ group: GrantGroup; short: string; words: string }> = [
  { group: "homes_for_ukraine", short: "Homes for Ukraine", words: "Homes for Ukraine" },
  { group: "afghan_schemes", short: "Afghan schemes", words: "the Afghan resettlement and relocation schemes" },
  { group: "resettlement", short: "Resettlement", words: "refugee resettlement" }
];

export const groupKey = (group: GrantGroup, edition: string) => `${group}${edition.replace("-", "")}`;

/** Why a council's cell is empty: its county holds the award, or the register lists none. */
export function registerReason(code: string, edition: string, group: GrantGroup): string {
  const parent = getParentUtla(code);
  if (parent && awardFor(parent.countyCode, edition, group)) return "See county council row";
  return "Not in the register";
}

export function refugeeSchemeGrantsByCouncil(): LeagueTable {
  const editions = registerEditions();
  const latest = editions.at(-1)!;
  const earlier = editions.slice(0, -1);
  const latestWords = yearWords(latest);
  const lead = REFUGEE_GROUPS[0];
  const counties = countyCouncils();

  const cellsFor = (code: string) =>
    Object.fromEntries(editions.flatMap((edition) => REFUGEE_GROUPS.map(({ group }) => [groupKey(group, edition), awardFor(code, edition, group)?.amountAwarded ?? null])));
  const reasonsFor = (code: string, cells: Record<string, number | null>) =>
    Object.fromEntries(REFUGEE_GROUPS.filter(({ group }) => cells[groupKey(group, latest)] === null).map(({ group }) => [groupKey(group, latest), registerReason(code, latest, group)]));

  const rows: LeagueRow[] = [
    ...areas().map((a) => {
      const cells = cellsFor(a.areaCode);
      return placeRow(a.areaCode, cells, reasonsFor(a.areaCode, cells));
    }),
    ...counties.map((c) => {
      const cells = cellsFor(c.code);
      return countyRow(c, cells, reasonsFor(c.code, cells));
    })
  ].sort(moneyOrder(groupKey(lead.group, latest)));

  const total = (group: GrantGroup, edition: string) => {
    const list = loadCouncilGrants().councils.filter((r) => r.group === group && r.edition === edition);
    if (!list.length) return { amount: 0, councils: 0 };
    combinable(list);
    return { amount: list.reduce((sum, r) => sum + Math.round(r.amountAwarded * 100), 0) / 100, councils: list.length };
  };
  const top = (group: GrantGroup) =>
    rows.filter((r) => typeof r.cells[groupKey(group, latest)] === "number" && (r.cells[groupKey(group, latest)] as number) > 0).sort(moneyOrder(groupKey(group, latest)));
  const schemeTitles = (group: GrantGroup, edition: string) => nationalGrants(edition).filter((s) => s.group === group).map((s) => s.schemeTitle);
  const negatives = loadCouncilGrants().councils.filter((r) => r.negativeAwards > 0 && REFUGEE_GROUPS.some((g) => g.group === r.group));

  const column = (group: GrantGroup, edition: string, short: string, csvOnly: boolean, first: boolean): LeagueColumn => {
    const titles = schemeTitles(group, edition);
    return {
      key: groupKey(group, edition),
      label: `${short} awarded, ${yearWords(edition)}`,
      short: `${short}, ${edition}`,
      sub: "£, awarded",
      counts: titles.length
        ? `What the ${edition} grants register lists as awarded to the council under ${schemeList(titles)}, net of any negative award, summed over the council's awards in that edition. Awarded, not paid.`
        : `The ${edition} register lists no award to a council under this scheme group.`,
      kind: "currency",
      ...(first ? { bar: true } : {}),
      ...(csvOnly ? { csvOnly: true } : {}),
      basis: { basis: "published" }
    };
  };
  const columns: LeagueColumn[] = [
    ...REFUGEE_GROUPS.map(({ group, short }, i) => column(group, latest, short, false, i === 0)),
    ...[...earlier].reverse().flatMap((edition) => REFUGEE_GROUPS.map(({ group, short }) => column(group, edition, short, true, false)))
  ];

  const sentence = ({ group, words }: (typeof REFUGEE_GROUPS)[number]) => {
    const t = total(group, latest);
    const key = groupKey(group, latest);
    const ranked = top(group);
    // Compared at the whole pounds drawn: the register has the same award a penny apart.
    const value = (r: (typeof rows)[number]) => Math.round(r.cells[key] as number);
    const [first, second] = ranked;
    // Awards set at a flat or tiered rate tie: name the shared amount, never a tie-break order.
    const tied = first ? ranked.filter((r) => value(r) === value(first)).length : 0;
    const most = !first
      ? ""
      : tied === ranked.length
        ? `, each listed at ${poundsWords(value(first))}`
        : tied > 1
          ? `, the largest award, ${poundsWords(value(first))}, listed for ${n(tied)} councils`
          : `, the most to ${rowName(first)} (${poundsWords(value(first))})${second && value(second) !== value(first) && ranked.filter((r) => value(r) === value(second)).length === 1 ? ` and ${rowName(second)} (${poundsWords(value(second))})` : ""}`;
    return `${poundsWords(t.amount)} to ${n(t.councils)} councils under ${words}${most}`;
  };
  const [ukraine, afghan, resettlement] = REFUGEE_GROUPS.map(sentence);
  const answer =
    `In ${latestWords} the Cabinet Office grants register lists ${ukraine}. ` +
    `It lists ${afghan}, and ${resettlement}. ` +
    `Every figure is an amount awarded under the funding agreement, not a payment, and the earlier editions are in the CSV.`;

  return {
    slug: REFUGEE_TABLE_SLUG,
    title: `Homes for Ukraine, Afghan and resettlement grants awarded to each council, ${latestWords}`,
    seoTitle: firstThatFits([
      `Refugee scheme grants by council, ${latestWords}`,
      `Refugee scheme grants by council (${latest})`
    ]),
    seoDescription: firstThatFits(
      [
        `What every UK council was awarded under Homes for Ukraine, the Afghan schemes and refugee resettlement in ${latestWords}, from the Cabinet Office grants register.`,
        `Homes for Ukraine, Afghan and resettlement grants awarded to each council in ${latestWords}, from the grants register.`
      ],
      DESCRIPTION_LIMIT_PX,
      DESCRIPTION_FONT_PX
    ),
    answer,
    figure: poundsWords(total(lead.group, latest).amount),
    figureLabel: `Homes for Ukraine awarded to councils, ${latestWords}, grants register`,
    summary: `Every UK council by Homes for Ukraine, Afghan and resettlement grants awarded in ${latestWords}, earlier years in the CSV.`,
    limits: [
      AWARDED_NOTE,
      "Three schemes side by side. Each column is one scheme group and one year; they are never added together.",
      "Homes for Ukraine money goes to the upper-tier council: in two-tier areas the county council's row holds it."
    ],
    columns,
    rows,
    defaultSort: { key: groupKey(lead.group, latest), direction: "descending" },
    source: registerLeagueSource(latest, editions[0]),
    hub: MONEY_HUB,
    counts: [
      `Every award the Cabinet Office government grants register lists under Homes for Ukraine, the Afghan resettlement and relocation schemes and refugee resettlement, placed on a council by the recipient name the register prints. The page shows the ${latest} edition; the CSV has every edition held (${editions.join(", ")}), one column per scheme group and year.`,
      `County councils have rows of their own, marked and not linked, because the site has no county pages. A district whose county holds the award reads "See county council row".`
    ],
    excludes: [
      "Awards to charities, health bodies, the International Organisation for Migration and regional partnerships, which the register lists but which are not councils.",
      "Awards the register prints under a name that cannot be placed on one council, such as councils abolished with no single successor.",
      "The Local Authority Housing Fund and the Hong Kong welcome programme, which are not in this table's scope."
    ],
    notes: [
      negatives.length
        ? `${n(negatives.length)} council rows across the editions include a negative award (a recovery or correction the register prints as a minus figure); each column is net of them.`
        : "No negative award is printed for these schemes.",
      `"Not in the register" means the register lists no award to that council under the scheme in that edition. It is not a finding that nothing was paid.`
    ],
    nullMeaning: `"Not in the register" means the grants register lists no award to that council under that scheme in that edition, which is not the same as nothing paid. "See county council row" means the award went to the county council.`,
    csvBlank: "blank where the register lists no award",
    nextRelease: "The Cabinet Office publishes the register once a year. The table moves to the next edition when it is added to the register data.",
    topCount: 10,
    related: ["asylum-ukraine-afghan-by-council", "asylum-dispersal-grant-by-council"],
    csvPath: tableCsvPath(REFUGEE_TABLE_SLUG)
  };
}
