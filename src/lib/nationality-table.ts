/**
 * The one table on /nationalities/: every nationality the Home Office names with a figure in
 * at least one column, in the shape LeagueTable.astro draws. It is not in getLeagueTables():
 * it lists nationalities, not councils, and has no page under /tables/. No rank column and no
 * download (csvName null): the default order is by people claiming, largest first, and a reader
 * can sort by any column.
 */
import type { LeagueColumn, LeagueRow, LeagueSource } from "./league-tables";
import { formatLongDate } from "./headline-figures";
import { nationalitySeries } from "./nationalities";
import { PAGE_FLOOR, RATE_FLOOR, allNationalityProfiles, nationalityRelease, type NationalityProfile } from "./nationality-pages";

const first = () => allNationalityProfiles()[0];

export function nationalityTableColumns(): LeagueColumn[] {
  const p = first();
  const day = (iso: string) => formatLongDate(iso);
  const from = (id: Parameters<typeof nationalitySeries>[0]) => nationalitySeries(id).table;
  return [
    {
      key: "claims", label: "People claiming asylum", short: "Claimed", sub: p.yearLabel, kind: "count", bar: true, basis: { basis: "published" },
      counts: `Main applicants and dependants who claimed asylum in the ${p.yearLabel}, table ${from("claims")}. First claims only.`
    },
    {
      key: "grantRate", label: "Grant rate at initial decision", short: "Grant rate", sub: p.yearLabel, kind: "share", decimals: 1,
      basis: { basis: "derived", from: `table ${from("initialDecisions")}: grants to main applicants over grants plus refusals` },
      counts: `Grants of protection or other leave to main applicants as a share of grants and refusals, ${p.yearLabel}. Shown only where there were at least ${RATE_FLOOR} grants and refusals.`,
      nullLabel: `Under ${RATE_FLOOR} grants and refusals`
    },
    {
      key: "waiting", label: "People awaiting an initial decision", short: "Waiting", sub: day(p.waiting.date), kind: "count", secondary: true, basis: { basis: "published" },
      counts: `Main applicants and dependants whose claim had no initial decision on ${day(p.waiting.date)}, table ${from("awaitingInitialDecision")}.`
    },
    {
      key: "support", label: "People on asylum support", short: "On support", sub: day(p.support.date), kind: "count", secondary: true, basis: { basis: "published" },
      counts: `People receiving asylum support on ${day(p.support.date)}, table ${from("onSupport")}.`
    },
    {
      key: "returns", label: "Returns from the UK", short: "Returns", sub: p.yearLabel, kind: "count", secondary: true, basis: { basis: "published" },
      counts: `Enforced returns, voluntary returns and people refused entry at a port who then left, ${p.yearLabel}, table ${from("returns")}. Not only people who claimed asylum.`
    }
  ];
}

const cellsOf = (p: NationalityProfile) => ({
  claims: p.claims.people,
  grantRate: p.decisions.placed ? p.decisions.rate.pct : null,
  waiting: p.waiting.people,
  support: p.support.total,
  returns: p.returns.total
});

/** Rows with a figure above zero in at least one column, by people claiming, then by name. */
export function nationalityTableRows(): LeagueRow[] {
  return allNationalityProfiles()
    .map((p) => ({ p, cells: cellsOf(p) }))
    .filter(({ cells }) => Object.values(cells).some((v) => (v ?? 0) > 0))
    .sort((a, b) => b.cells.claims - a.cells.claims || a.p.displayName.localeCompare(b.p.displayName, "en-GB"))
    .map(({ p, cells }) => ({
      areaCode: p.slug,
      areaName: p.name,
      displayName: p.displayName,
      href: p.claims.people >= PAGE_FLOOR ? p.path : null,
      regionName: p.region,
      countryName: p.region,
      cells,
      reasons: p.decisions.rate.decisions === 0 ? { grantRate: "No grants or refusals" } : undefined
    }));
}

export function nationalityTableSource(): LeagueSource {
  const release = nationalityRelease();
  const tables = (["claims", "initialDecisions", "awaitingInitialDecision", "onSupport", "returns"] as const).map((id) => nationalitySeries(id).table);
  return {
    publisher: "Home Office",
    title: "Immigration system statistics",
    table: tables.join(", "),
    edition: release.edition,
    url: release.releasePage,
    releasePage: release.releasePage,
    published: release.published,
    asAt: first().waiting.date,
    line: `Home Office, Immigration system statistics, ${release.edition}, tables ${tables.slice(0, -1).join(", ")} and ${tables.at(-1)}, published ${formatLongDate(release.published)}`,
    urlLabel: "Home Office release"
  };
}

export const NATIONALITY_TABLE_SORT = { key: "claims", direction: "descending" } as const;
export const NATIONALITY_NOUNS = { one: "nationality", many: "nationalities", column: "Nationality", group: "World region", allGroups: "All world regions", idPrefix: "nationality" };
