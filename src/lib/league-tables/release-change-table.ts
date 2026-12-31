/**
 * Change since the last Home Office release, for every council: people on asylum support
 * at the latest release of table Reg_02, at the release before it, and the difference.
 *
 * Both counts are published cells, one from each of the two editions held in
 * local-route-releases.json, read through releaseChange() so the table and the line on
 * each place page cannot disagree. The change is derived (one published count minus the
 * other, same table, same definition). Where a council's code is not in both editions, or
 * the Home Office withheld either count, the change is "not comparable" and no number is
 * printed. Nothing is estimated.
 *
 * The per cent change is printed only on a base of at least PERCENT_BASE people at the
 * earlier release. The site's small boats copy follows the same idea (no percentage on a
 * small base, SMALL_BOATS_PERCENT_RULE): on 12 people a move of 6 is "50%", which reads
 * as a trend and is one family.
 *
 * The builder takes the held editions as an argument so a test can hand it two made-up
 * ones and show that the title, answer and dates all move with a new edition.
 */
import { formatFindingDate } from "../finding-dates";
import { heldReleases, releaseChange, type HeldRelease, type ReleaseChange } from "../release-change";
import { DESCRIPTION_FONT_PX, DESCRIPTION_LIMIT_PX, firstThatFits, shortPeriod } from "../serp";
import { areas, baseRow, n } from "./shared";
import type { CellValue, ColumnSource, LeagueColumn, LeagueRow, LeagueSource, LeagueTable } from "./types";

export const RELEASE_CHANGE_SLUG = "asylum-support-change-by-council";

/**
 * The smallest count at the earlier release on which a per cent change is printed. At 100
 * people one person is one percentage point; below it one household moves the figure by
 * several points.
 */
export const PERCENT_BASE = 100;

const NOT_COMPARABLE: Record<Extract<ReleaseChange, { comparable: false }>["reason"], string> = {
  no_previous_release: "Not comparable: one release held",
  not_in_both_releases: "Not comparable: code not in both releases",
  withheld: "Not comparable: a count was withheld"
};
const WITHHELD = "Withheld by the Home Office";
const NOT_LISTED = "Not in this release";
const SMALL_BASE = `Base under ${PERCENT_BASE}`;

const editionOf = (release: HeldRelease) => release.release.replace(/^Immigration system statistics, /, "");

function releaseSource(release: HeldRelease): LeagueSource {
  return {
    publisher: "Home Office",
    title: `${release.release}: regional and local authority data`,
    table: `${release.table}, Immigration groups, by Local Authority`,
    edition: editionOf(release),
    url: release.sourceUrl,
    releasePage: release.releasePage,
    published: release.releaseDate,
    asAt: release.snapshotDate
  };
}

export function asylumSupportChangeByCouncil(releases: HeldRelease[] = heldReleases()): LeagueTable {
  const [current, previous = null] = releases;
  if (!current) throw new Error("release change table: no Home Office release is held");
  const when = formatFindingDate(current.snapshotDate);
  const since = previous ? formatFindingDate(previous.snapshotDate) : null;

  const listed = areas().filter((a) => current.areas[a.areaCode]);
  const changes = new Map(listed.map((a) => [a.areaCode, releaseChange(a.areaCode, releases)]));
  const rows: LeagueRow[] = listed.map((a) => {
    const change = changes.get(a.areaCode)!;
    const before = previous?.areas[a.areaCode];
    const reasons: Record<string, string> = {};
    const cells: Record<string, CellValue> = {
      current: change.current,
      previous: before?.supportedAsylum ?? null,
      change: change.comparable ? change.delta : null,
      percent: null
    };
    if (change.current === null) reasons.current = WITHHELD;
    if (cells.previous === null) reasons.previous = !previous ? NOT_COMPARABLE.no_previous_release : before ? WITHHELD : NOT_LISTED;
    if (change.comparable) {
      if (change.previous >= PERCENT_BASE) cells.percent = Math.round((change.delta / change.previous) * 1000) / 10;
      else reasons.percent = SMALL_BASE;
    } else {
      reasons.change = NOT_COMPARABLE[change.reason];
      reasons.percent = NOT_COMPARABLE[change.reason];
    }
    return { ...baseRow(a, cells), reasons };
  });
  const num = (row: LeagueRow, key: string) => row.cells[key] as number | null;
  rows.sort((a, b) => {
    const [x, y] = [num(a, "change"), num(b, "change")];
    if (x === null || y === null) return (x === null ? 1 : 0) - (y === null ? 1 : 0) || a.areaName.localeCompare(b.areaName);
    return y - x || a.areaName.localeCompare(b.areaName);
  });

  const comparable = rows.filter((row) => num(row, "change") !== null);
  const up = comparable.filter((row) => num(row, "change")! > 0);
  const down = comparable.filter((row) => num(row, "change")! < 0);
  const same = comparable.length - up.length - down.length;
  const notComparable = rows.length - comparable.length;
  const small = comparable.filter((row) => num(row, "previous")! < PERCENT_BASE).length;
  const rise = up[0];
  const fall = down.at(-1);
  const move = (row: LeagueRow) =>
    `${row.displayName} (${num(row, "change")! > 0 ? "up" : "down"} ${n(Math.abs(num(row, "change")!))}, from ${n(num(row, "previous")!)} to ${n(num(row, "current")!)})`;

  const columns: LeagueColumn[] = [
    {
      key: "change", label: since ? `Change, ${since} to ${when}` : "Change since the last release", short: "Change", sub: "people",
      counts: since
        ? `People on asylum support in the council on ${when} minus the number on ${since}. A plus sign is a rise, a minus sign a fall.`
        : "Only one release is held, so there is no change to give.",
      kind: "count", signed: true, basis: { basis: "derived", from: "the two published counts in the columns that follow" }
    },
    {
      key: "current", label: `People on asylum support, ${when}`, short: shortPeriod(current.snapshotDate), sub: "people",
      counts: `People in receipt of Home Office asylum support living in the council on ${when}: table ${current.table} of the ${editionOf(current)} edition.`,
      kind: "count", bar: true, basis: { basis: "published" }
    },
    {
      key: "previous", label: since ? `People on asylum support, ${since}` : "People on asylum support, release before", short: previous ? shortPeriod(previous.snapshotDate) : "Before", sub: "people",
      counts: previous
        ? `The same count on ${since}, as first published: table ${previous.table} of the ${editionOf(previous)} edition, not a later revision.`
        : "No earlier release is held.",
      kind: "count", basis: { basis: "published" }
    },
    {
      key: "percent", label: "Per cent change", short: "% change", sub: `base of ${PERCENT_BASE} or more`,
      counts: `The change as a percentage of the earlier count, to one decimal place. Given only where the earlier count was at least ${PERCENT_BASE} people; below that it is marked "${SMALL_BASE}".`,
      kind: "share", signed: true, basis: { basis: "derived", from: "the change divided by the earlier count" }
    }
  ];

  const columnSources: ColumnSource[] = previous
    ? [{
        id: "home-office-reg02-previous", columns: ["previous"], publisher: "Home Office", title: `${previous.release}: regional and local authority data`,
        table: `table ${previous.table}`, url: previous.sourceUrl, releasePage: previous.releasePage, published: previous.releaseDate,
        licence: "Open Government Licence v3.0",
        line: `Home Office, ${previous.release}: regional and local authority data, table ${previous.table}, as at ${since}`
      }]
    : [];

  const answer = previous
    ? `On ${when}, ${n(up.length)} of the ${n(rows.length)} councils in the Home Office table had more people on asylum support than on ${since}, ${n(down.length)} had fewer and ${n(same)} had the same number.` +
      (rise ? ` The largest rise was in ${move(rise)}.` : "") +
      (fall ? ` The largest fall was in ${move(fall)}.` : "") +
      (notComparable ? ` ${n(notComparable)} ${notComparable === 1 ? "council is" : "councils are"} not comparable between the two releases.` : "")
    : `The Home Office table for ${when} lists ${n(rows.length)} councils. Only that release is held, so no change is given yet.`;

  return {
    slug: RELEASE_CHANGE_SLUG,
    title: since
      ? `Change in people on asylum support by council, ${since} to ${when}`
      : `People on asylum support by council, ${when}: change since the last release`,
    seoTitle: firstThatFits(
      previous
        ? [
            `Asylum support change by council, ${shortPeriod(previous.snapshotDate)} to ${shortPeriod(current.snapshotDate)}`,
            `Asylum support change by council to ${shortPeriod(current.snapshotDate)}`
          ]
        : [`Asylum support change by council to ${shortPeriod(current.snapshotDate)}`]
    ),
    seoDescription: firstThatFits(
      [
        ...(since ? [
          `Every UK council: people on Home Office asylum support on ${when} against ${since}, and the change between the two releases. Home Office data.`,
          `Every UK council: people on asylum support on ${when} against ${since}, and the change. Home Office data.`
        ] : []),
        `Every UK council: people on Home Office asylum support on ${when}, and the change since the last release.`
      ],
      DESCRIPTION_LIMIT_PX,
      DESCRIPTION_FONT_PX
    ),
    answer,
    figure: previous ? n(up.length) : n(rows.length),
    figureLabel: since
      ? `Councils with more people on asylum support on ${when} than on ${since}; ${n(down.length)} had fewer`
      : `Councils in the Home Office table, ${when}`,
    summary: since
      ? `All ${n(rows.length)} councils: people on asylum support on ${when} and on ${since}, the change, and the per cent change where the base allows.`
      : `All ${n(rows.length)} councils: people on asylum support on ${when}.`,
    columns,
    rows,
    defaultSort: { key: "change", direction: "descending" },
    source: releaseSource(current),
    columnSources,
    counts: [
      `People in receipt of Home Office asylum support (sections 4, 95 and 98 of the Immigration and Asylum Act 1999, including dependants), counted where they were living on the last day of the quarter, from table ${current.table} of two releases of the Home Office's regional and local authority data${previous ? `: ${editionOf(current)} (published ${formatFindingDate(current.releaseDate)}) and ${editionOf(previous)} (published ${formatFindingDate(previous.releaseDate)})` : ""}.`,
      "Each count is the figure the Home Office first published for that date. The change is one count minus the other, worked out here; the Home Office does not publish it.",
      ...(rise ? [`The working, for ${rise.displayName}: ${n(num(rise, "current")!)} minus ${n(num(rise, "previous")!)} is ${n(num(rise, "change")!)}` + (num(rise, "percent") !== null ? `; ${n(num(rise, "change")!)} ÷ ${n(num(rise, "previous")!)} = ${num(rise, "percent")!.toFixed(1)}%.` : ".")] : [])
    ],
    excludes: [
      "Why a number moved. People on support are placed and moved by the Home Office and its accommodation providers; a rise or fall in one council can be a hotel opening or closing, people moved between areas, or decisions being made on claims. The table cannot tell these apart.",
      "People seeking asylum who are not on Home Office support, and unaccompanied children, who are looked after by councils and counted by the Department for Education.",
      "People who arrived or left between the two dates and are in neither count. The two counts are snapshots; the change is the net difference, not a count of arrivals."
    ],
    notes: [
      "The table opens with the largest rise first and the largest fall last, so the two ends can be read at once. The order is not a rank of councils and says nothing about the people on support. Sort on any column to reorder it.",
      `A per cent change is given only where the council had at least ${PERCENT_BASE} people on support at the earlier release. ${n(small)} ${small === 1 ? "council falls" : "councils fall"} below that; ${small === 1 ? "its" : "their"} change is given in people only, because on a small base a percentage swings on one household.`,
      notComparable
        ? `${n(notComparable)} ${notComparable === 1 ? "council is" : "councils are"} marked not comparable: either the council's code is not in both releases (a boundary or code change), or the Home Office withheld one of the two counts. No change is worked out for ${notComparable === 1 ? "it" : "them"}.`
        : "Every council in the latest release has a published count in both releases under the same code, so none is marked not comparable.",
      "Two dates are not a trend. Each council's page has its count for every quarter the Home Office has published."
    ],
    nullMeaning: `"${WITHHELD}" is a cell the Home Office printed no number in; "${NOT_LISTED}" a code the earlier release does not list. Neither is zero.`,
    topCount: 10,
    related: ["asylum-seekers-by-council", "asylum-hotels-by-council", "asylum-support-share-by-council"],
    csvPath: null
  };
}
