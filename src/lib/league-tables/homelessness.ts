/**
 * Households each English council owed a homelessness prevention or relief duty in the
 * quarter, where the main reason for losing the last settled home was the end of Home
 * Office asylum support (scope label local_route_relevant).
 *
 * Every count is one cell of MHCLG's statutory homelessness detailed local authority
 * tables, read by the housing transform and checked cell by cell by
 * scripts/audit/verify-housing-pressure.py. The sums and shares are derived here, inside
 * one table edition and one quarter: a household appears once in the assessment tables,
 * under the duty it was owed on initial assessment (the workbook's note on relief duties), so the two
 * duties can be added, and each share divides a count by the total of the same sheet.
 *
 * England's figures are MHCLG's own England row, which is rounded to the nearest 10 and
 * includes its estimates for councils with missing data. They are never a sum of councils.
 *
 * Beside it, as dated context from another source, people on Home Office asylum support
 * in the council (Reg_02). No ratio of the two is given: one counts households over a
 * quarter, the other people on one day.
 */
import { OGL_V3 } from "../datasets";
import { formatFindingDate } from "../finding-dates";
import {
  HOUSING_ENGLAND, HOUSING_SOURCES, getHousingPressure, leavingAsylumSupport, leavingAsylumSupportPrevious,
  type CellStatus, type HousingFigures, type HousingSource, type SourceCell
} from "../housing-pressure";
import { MOVE_ON_PERIOD } from "../official-figures";
import { heldReleases, releaseChange } from "../release-change";
import { DESCRIPTION_FONT_PX, DESCRIPTION_LIMIT_PX, firstThatFits } from "../serp";
import { areas, baseRow, n } from "./shared";
import type { CellValue, ColumnSource, LeagueColumn, LeagueRow, LeagueSource, LeagueTable } from "./types";

export const HOMELESSNESS_TABLE_SLUG = "homelessness-after-asylum-support-by-council";

/**
 * Below this many households owed either duty in the quarter, a council's share is listed
 * but is not named as the highest. At 100 households one household is a whole percentage
 * point, so below it a handful of cases decides the share.
 */
export const SHARE_FLOOR = 100;

const PUBLISHER = "Ministry of Housing, Communities and Local Government";

/** Why a cell has no number, in MHCLG's own terms: [c] is suppressed, [x] is missing data. */
export const HOMELESSNESS_REASON: Record<Exclude<CellStatus, "published">, string> = {
  suppressed: "Suppressed by MHCLG",
  not_submitted: "Missing data",
  not_applicable: "Not applicable"
};
const NO_EARLIER = "No earlier quarter held";
const NO_DUTIES = "No households owed the duty";

type Duties = HousingFigures["duties"];
const reasonOf = (cell: SourceCell) => (cell.status === "published" ? null : HOMELESSNESS_REASON[cell.status]);
const pct = (part: number, whole: number) => Math.round((part / whole) * 1000) / 10;
const pctWords = (part: number, whole: number) => `${pct(part, whole).toFixed(1)}%`;

/** "A2P_TOTAL!V34" as its sheet and column letters, so the source line follows the mart. */
function cellRef(cell: SourceCell) {
  const [sheet, at] = cell.cell.split("!");
  return { sheet, column: at.replace(/\d+$/, "") };
}

/** "2026-06-30" as "Apr to Jun 2026" and as the ISO range of the quarter it ends. */
function quarterOf(stockDate: string) {
  const [year, month] = stockDate.split("-").map(Number);
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const start = `${year}-${String(month - 2).padStart(2, "0")}-01`;
  return { short: `${names[month - 3]} to ${names[month - 1]} ${year}`, start, range: `${start}/${stockDate}` };
}

/** One quarter's cells for one council: values, with the reason beside each one that is empty. */
function quarterCells(d: Duties | null, prefix: string, withSplitShares: boolean) {
  const cells: Record<string, CellValue> = {};
  const reasons: Record<string, string> = {};
  const key = (name: string) => (prefix ? `${prefix}${name[0].toUpperCase()}${name.slice(1)}` : name);
  const put = (name: string, value: number | null, reason: string | null) => {
    cells[key(name)] = value;
    if (value === null && reason) reasons[key(name)] = reason;
  };
  const names = ["leaving", "share", "prevention", "relief", ...(withSplitShares ? ["preventionShare", "reliefShare", "owed"] : [])];
  if (!d) {
    for (const name of names) put(name, null, NO_EARLIER);
    return { cells, reasons };
  }
  const p = d.preventionLeavingAsylumSupport;
  const r = d.reliefLeavingAsylumSupport;
  const missing = reasonOf(p) ?? reasonOf(r);
  const totalMissing = reasonOf(d.prevention) ?? reasonOf(d.relief);
  const leaving = p.value !== null && r.value !== null ? p.value + r.value : null;
  const owed = d.prevention.value !== null && d.relief.value !== null ? d.prevention.value + d.relief.value : null;
  put("prevention", p.value, reasonOf(p));
  put("relief", r.value, reasonOf(r));
  put("leaving", leaving, missing);
  put("share", leaving !== null && owed ? pct(leaving, owed) : null, missing ?? totalMissing ?? NO_DUTIES);
  if (withSplitShares) {
    const split = (part: SourceCell, whole: SourceCell) =>
      [part.value !== null && whole.value ? pct(part.value, whole.value) : null, reasonOf(part) ?? reasonOf(whole) ?? NO_DUTIES] as const;
    put("preventionShare", ...split(p, d.prevention));
    put("reliefShare", ...split(r, d.relief));
    put("owed", owed, totalMissing);
  }
  return { cells, reasons };
}

function hclicLine(source: HousingSource, sheets: string, columns: string) {
  return `${PUBLISHER}, ${source.title}, tables ${sheets}, columns ${columns}, published ${formatFindingDate(source.released)} (${source.status})`;
}

function hclicLeagueSource(source: HousingSource, sheets: string, columns: string): LeagueSource {
  const publisher = { "@type": "Organization", name: PUBLISHER, url: "https://www.gov.uk/government/organisations/ministry-of-housing-communities-local-government" };
  const quarter = quarterOf(source.stockDate!);
  return {
    publisher: PUBLISHER,
    title: source.title,
    table: `${sheets}, columns ${columns}`,
    edition: source.periodLabel,
    url: source.url,
    releasePage: source.landing,
    published: source.released,
    asAt: source.stockDate!,
    line: hclicLine(source, sheets, columns),
    urlLabel: "The MHCLG workbook (ODS)",
    temporalCoverage: quarter.range,
    datasetNode: { "@type": "Dataset", name: source.title, url: source.landing, sameAs: source.url, creator: publisher, publisher, license: OGL_V3, datePublished: source.released }
  };
}

export function homelessnessAfterAsylumSupportByCouncil(): LeagueTable {
  const now = HOUSING_SOURCES.hclic;
  const before = HOUSING_SOURCES.hclicPrevious ?? null;
  if (!now.stockDate) throw new Error("homelessness table: the H-CLIC source has no quarter end date");
  const quarter = quarterOf(now.stockDate);
  const period = now.periodLabel;
  const earlier = before?.periodLabel ?? null;

  const eCells = HOUSING_ENGLAND.duties;
  const total = cellRef(eCells.prevention);
  const reason = cellRef(eCells.preventionLeavingAsylumSupport);
  const reliefSheet = cellRef(eCells.reliefLeavingAsylumSupport).sheet;
  const sheets = `${reason.sheet} and ${reliefSheet}`;
  const columnLetters = `${total.column} and ${reason.column}`;
  const england = leavingAsylumSupport(HOUSING_ENGLAND);
  if (!england || england.share === null) throw new Error("homelessness table: MHCLG's England row is not published for the latest quarter");
  const englandBefore = leavingAsylumSupportPrevious(HOUSING_ENGLAND);

  const held = heldReleases()[0];
  const supportDate = formatFindingDate(held.snapshotDate);

  const english = areas().filter((a) => getHousingPressure(a.areaCode));
  const rows: LeagueRow[] = english.map((a) => {
    const figures = getHousingPressure(a.areaCode)!;
    const current = quarterCells(figures.duties, "", true);
    const previous = quarterCells(figures.previousQuarterDuties, "previous", false);
    const support = releaseChange(a.areaCode).current;
    const row = baseRow(a, { ...current.cells, ...previous.cells, supported: support });
    const reasons = { ...current.reasons, ...previous.reasons, ...(support === null ? { supported: "Withheld by the Home Office" } : {}) };
    return Object.keys(reasons).length ? { ...row, reasons } : row;
  });
  const num = (row: LeagueRow, key: string) => row.cells[key] as number | null;
  rows.sort((a, b) => {
    const [x, y] = [num(a, "leaving"), num(b, "leaving")];
    if (x === null || y === null) return (x === null ? 1 : 0) - (y === null ? 1 : 0) || a.areaName.localeCompare(b.areaName);
    return y - x || a.areaName.localeCompare(b.areaName);
  });

  const published = rows.filter((row) => num(row, "leaving") !== null);
  const some = published.filter((row) => num(row, "leaving")! > 0).length;
  const none = published.length - some;
  const empty = rows.length - published.length;
  const [first, second, third] = published;
  const floored = published
    .filter((row) => (num(row, "owed") ?? 0) >= SHARE_FLOOR && num(row, "share") !== null)
    .sort((a, b) => num(b, "share")! - num(a, "share")! || a.areaName.localeCompare(b.areaName));
  const topShare = floored[0];
  const underFloor = published.filter((row) => (num(row, "owed") ?? 0) < SHARE_FLOOR).length;
  const named = (row: LeagueRow) => `${row.displayName} (${n(num(row, "leaving")!)})`;
  const reasonWords = "Required to leave accommodation following end of Home Office asylum support";
  const beforeRra = before?.stockDate ? quarterOf(before.stockDate).start < "2026-05-01" && now.stockDate >= "2026-05-01" : false;

  const columns: LeagueColumn[] = [
    {
      key: "leaving", label: `Households owed a prevention or relief duty after asylum support ended, ${period}`, short: "Households, both duties", sub: quarter.short,
      counts: `Households the council owed a prevention duty or a relief duty on initial assessment in ${period}, where the main reason for the loss, or threat of loss, of the last settled home was "${reasonWords}": the two columns that follow, added. A household is counted once, under the duty it was first owed.`,
      kind: "count", bar: true, basis: { basis: "derived", from: `the prevention and relief counts (${sheets}, column ${reason.column})` }
    },
    {
      key: "share", label: `Share of all households owed either duty, ${period}`, short: "Share of all duties", sub: "%",
      counts: `The column before as a percentage of every household the council owed a prevention or relief duty in the same quarter, for any reason (column ${total.column} of the same two tables, added). Same tables, same quarter, same households.`,
      kind: "share", basis: { basis: "derived", from: `column ${reason.column} divided by column ${total.column}, summed over ${sheets}` }
    },
    {
      key: "prevention", label: `Owed a prevention duty after asylum support ended, ${period}`, short: "Prevention duty", sub: "households",
      counts: `Households owed a prevention duty (threatened with homelessness within 56 days) in ${period} with this main reason: table ${reason.sheet}, column ${reason.column}.`,
      kind: "count", basis: { basis: "published" }
    },
    {
      key: "preventionShare", label: `Share of all households owed a prevention duty, ${period}`, short: "Share of prevention", sub: "%",
      counts: `The prevention count as a percentage of all households the council owed a prevention duty in the quarter (table ${reason.sheet}, column ${reason.column} divided by column ${total.column}).`,
      kind: "share", secondary: true, basis: { basis: "derived", from: `table ${reason.sheet}, column ${reason.column} divided by column ${total.column}` }
    },
    {
      key: "relief", label: `Owed a relief duty after asylum support ended, ${period}`, short: "Relief duty", sub: "households",
      counts: `Households owed a relief duty (already homeless) on initial assessment in ${period} with this main reason: table ${reliefSheet}, column ${reason.column}.`,
      kind: "count", basis: { basis: "published" }
    },
    {
      key: "reliefShare", label: `Share of all households owed a relief duty, ${period}`, short: "Share of relief", sub: "%",
      counts: `The relief count as a percentage of all households the council owed a relief duty in the quarter (table ${reliefSheet}, column ${reason.column} divided by column ${total.column}).`,
      kind: "share", secondary: true, basis: { basis: "derived", from: `table ${reliefSheet}, column ${reason.column} divided by column ${total.column}` }
    },
    {
      key: "owed", label: `All households owed a prevention or relief duty, ${period}`, short: "All duties owed", sub: "households",
      counts: `Every household the council owed a prevention or relief duty in ${period}, for any reason: column ${total.column} of ${sheets}, added. The number the share is worked from.`,
      kind: "count", secondary: true, basis: { basis: "derived", from: `column ${total.column} of ${sheets}` }
    },
    ...(earlier
      ? ([
          {
            key: "previousLeaving", label: `Households owed a prevention or relief duty after asylum support ended, ${earlier}`, short: `Both duties, ${quarterOf(before!.stockDate!).short}`, sub: "households",
            counts: `The same count for ${earlier}, from MHCLG's ${before!.status.includes("revised") ? "revised" : "published"} tables for that quarter.`,
            kind: "count", basis: { basis: "derived", from: `the prevention and relief counts for ${earlier}` }
          },
          {
            key: "previousShare", label: `Share of all households owed either duty, ${earlier}`, short: `Share, ${quarterOf(before!.stockDate!).short}`, sub: "%",
            counts: `The same share for ${earlier}, worked the same way from that quarter's tables.`,
            kind: "share", secondary: true, basis: { basis: "derived", from: `the same columns in the ${earlier} tables` }
          },
          {
            key: "previousPrevention", label: `Owed a prevention duty after asylum support ended, ${earlier}`, short: `Prevention, ${quarterOf(before!.stockDate!).short}`, sub: "households",
            counts: `Households owed a prevention duty with this main reason in ${earlier}.`, kind: "count", secondary: true, basis: { basis: "published" }
          },
          {
            key: "previousRelief", label: `Owed a relief duty after asylum support ended, ${earlier}`, short: `Relief, ${quarterOf(before!.stockDate!).short}`, sub: "households",
            counts: `Households owed a relief duty with this main reason in ${earlier}.`, kind: "count", secondary: true, basis: { basis: "published" }
          }
        ] satisfies LeagueColumn[])
      : []),
    {
      key: "supported", label: `People on asylum support, ${supportDate}`, short: "On asylum support", sub: `people, ${supportDate}`,
      counts: `People on Home Office asylum support in the council on ${supportDate}, from Home Office table ${held.table}. Another source, another unit (people, not households) and another date: it is context, and no figure in this table is divided by it.`,
      kind: "count", secondary: true, basis: { basis: "published" }
    }
  ];

  const columnSources: ColumnSource[] = [
    ...(before
      ? [{
          id: "hclic-previous", columns: ["previousLeaving", "previousShare", "previousPrevention", "previousRelief"], publisher: PUBLISHER, title: before.title,
          table: `tables ${sheets}, columns ${columnLetters}`, url: before.url, releasePage: before.landing, published: before.released,
          licence: "Open Government Licence v3.0", line: hclicLine(before, sheets, columnLetters)
        }]
      : []),
    {
      id: "home-office-reg02", columns: ["supported"], publisher: "Home Office", title: `${held.release}: regional and local authority data`,
      table: `table ${held.table}`, url: held.sourceUrl, releasePage: held.releasePage, published: held.releaseDate, licence: "Open Government Licence v3.0",
      line: `Home Office, ${held.release}: regional and local authority data, table ${held.table}, as at ${supportDate}`
    }
  ];

  const englandLine =
    `In ${period}, councils in England owed a homelessness prevention or relief duty to ${n(england.leaving)} households whose main reason for losing their last settled home was having to leave accommodation after Home Office asylum support ended. ` +
    `That is ${pctWords(england.leaving, england.owed)} of the ${n(england.owed)} households owed either duty, on MHCLG's England totals.`;
  const answer =
    `${englandLine} ` +
    (first && num(first, "leaving")! > 0
      ? `${named(first)} recorded the most${second ? `, then ${named(second)}` : ""}${third ? ` and ${named(third)}` : ""}. `
      : "") +
    (topShare
      ? `Among councils that owed either duty to at least ${SHARE_FLOOR} households, the share was highest in ${topShare.displayName}: ${n(num(topShare, "leaving")!)} of ${n(num(topShare, "owed")!)}, or ${num(topShare, "share")!.toFixed(1)}%. `
      : "") +
    "These are homelessness duties owed in England, not lettings and not people housed.";

  return {
    slug: HOMELESSNESS_TABLE_SLUG,
    title: `Homelessness duties owed after asylum support ended, by council, ${period}`,
    seoTitle: firstThatFits([
      `Homelessness after asylum support by council, ${quarter.short}`,
      `Homeless after asylum support by council, ${quarter.short}`,
      "Homelessness after asylum support, by council"
    ]),
    seoDescription: firstThatFits(
      [
        `Households each English council owed a homelessness duty in ${period} after Home Office asylum support ended, and the share of all duties. MHCLG data.`,
        `Households each English council owed a homelessness duty after Home Office asylum support ended, ${period}. MHCLG data.`,
        `Households each English council owed a homelessness duty after asylum support ended, ${quarter.short}.`
      ],
      DESCRIPTION_LIMIT_PX,
      DESCRIPTION_FONT_PX
    ),
    answer,
    figure: n(england.leaving),
    figureLabel: `Households in England owed a homelessness prevention or relief duty after Home Office asylum support ended, ${period}`,
    summary: `Every English council by the households it owed a homelessness duty after Home Office asylum support ended, ${period}${earlier ? ` and ${earlier}` : ""}, with the share of all duties.`,
    limits: [
      "Homelessness duties owed by councils: a legal duty to help a household that is homeless or threatened with homelessness. Not social housing lettings, not the housing register and not people housed. The table does not say what happened to a household after the duty was owed.",
      "Households, not people. A household can be one adult or a family, and the tables do not give the number of people.",
      "England only. Scotland, Wales and Northern Ireland publish their homelessness statistics separately, on other definitions.",
      `The reason is the main reason the council recorded for the loss, or threat of loss, of the household's last settled home. MHCLG's tables do not say why asylum support ended or what the Home Office decided in a household's case. MHCLG has described the group as "${MOVE_ON_PERIOD.mhclgOnTheCategory.quote}" (${MOVE_ON_PERIOD.mhclgOnTheCategory.source.replace(/^MHCLG, /, "")}).`,
      `The people on asylum support column is a Home Office count of people on ${supportDate}: another source, unit and date. Nothing here is divided by it.`
    ],
    columns,
    rows,
    defaultSort: { key: "leaving", direction: "descending" },
    source: hclicLeagueSource(now, sheets, columnLetters),
    columnSources,
    counts: [
      `When a household asks an English council for help and is homeless or threatened with homelessness, the council assesses which duty it owes: the prevention duty to a household threatened with homelessness within 56 days, the relief duty to one already homeless. For each it records the main reason for the loss, or threat of loss, of the last settled home. One of the reasons MHCLG publishes is "${reasonWords}" (tables ${sheets}, column ${reason.column}).`,
      `The counts are households assessed as owed a duty during ${period}, not a number at one date. The relief table counts only households owed that duty on initial assessment, so a household first owed a prevention duty that later became homeless is not counted twice (the workbook's note to the relief tables, which says this is "to avoid double counting"). That is why the two duties can be added.`,
      `The working, for every row: prevention plus relief gives the households in the first column; the same two tables' totals (column ${total.column}) added give all households owed either duty; the first divided by the second gives the share. ` +
        (first && num(first, "leaving")! > 0 && num(first, "share") !== null
          ? `For ${first.displayName}: ${n(num(first, "prevention")!)} + ${n(num(first, "relief")!)} = ${n(num(first, "leaving")!)}; ${n(num(first, "leaving")!)} ÷ ${n(num(first, "owed")!)} = ${num(first, "share")!.toFixed(1)}%.`
          : ""),
      `England, from MHCLG's own England row (${eCells.preventionLeavingAsylumSupport.cell} and ${eCells.reliefLeavingAsylumSupport.cell}): ${n(england.prevention)} prevention and ${n(england.relief)} relief, ${n(england.leaving)} together, out of ${n(england.owed)} households owed either duty (${pctWords(england.leaving, england.owed)}).` +
        (englandBefore && earlier
          ? ` In ${earlier}: ${n(englandBefore.prevention)} and ${n(englandBefore.relief)}, ${n(englandBefore.leaving)} together, out of ${n(englandBefore.owed)} (${pctWords(englandBefore.leaving, englandBefore.owed)}).`
          : "") +
        " MHCLG rounds its England totals to the nearest 10 and includes its estimates for councils with missing data, so they are not the sum of the rows here, and the England shares are worked from the rounded totals."
    ],
    excludes: [
      "Social housing lettings, the housing register and households placed in a home. A duty owed is the start of a council's help, not its outcome.",
      "Households in temporary accommodation, which MHCLG counts at the end of the quarter in another table. Each council's count is on its place page.",
      "People who left asylum accommodation and did not approach a council, or approached one and were not owed a duty.",
      "Households whose main recorded reason was something else, such as family or friends no longer being willing or able to accommodate them, even if they had earlier left asylum accommodation.",
      "Councils outside England."
    ],
    notes: [
      `${n(some)} of the ${n(rows.length)} English councils recorded at least one such household in ${period}, ${n(none)} recorded none and ${n(empty)} ${empty === 1 ? "has" : "have"} no figure. A zero here is a zero in MHCLG's table.`,
      `"${HOMELESSNESS_REASON.not_submitted}" is MHCLG's [x]: data missing because the council sent no return or the return failed its quality checks; the tables do not say which. "${HOMELESSNESS_REASON.suppressed}" is its [c], used where a breakdown rests on fewer than 5 households. Neither is drawn as zero, and no sum or share is worked from one.`,
      `The table opens with the largest number first so each figure can be checked against its neighbours. The order is not a rank of councils, and it says nothing about the households.`,
      `A share in a council that owed few duties moves a long way on a handful of households. ${n(underFloor)} of the councils with a figure owed either duty to fewer than ${SHARE_FLOOR} households in the quarter; their shares are listed and are not named as the highest.`,
      ...(earlier
        ? [
            `The two quarters sit side by side and no change is worked out between them. ${period} is ${now.status.includes("provisional") ? "provisional" : "as published"} and ${earlier} is ${before!.status.includes("revised") ? "MHCLG's revised edition" : "as published"}.` +
              (beforeRra
                ? ` MHCLG's definitions say the Renters' Rights Act 2025, whose main tenancy reforms began on 1 May 2026, also changed "the circumstances in which a household is considered threatened with homelessness", so quarters either side of that date are not counted on the same rules.`
                : "")
          ]
        : []),
      "Council figures are not rounded. Homelessness duties sit with district and unitary councils, so county councils have no row."
    ],
    nullMeaning: `"${HOMELESSNESS_REASON.not_submitted}" and "${HOMELESSNESS_REASON.suppressed}" are MHCLG's own markers, kept as published. Neither means zero.`,
    nextRelease: "MHCLG publishes these tables each quarter, with a revised edition of the quarter before. The table here moves on when the next edition is added to the site's data.",
    spatialCoverage: "England",
    topCount: 10,
    related: ["asylum-seekers-by-council", "asylum-hotels-by-council", "asylum-support-change-by-council"],
    csvPath: null
  };
}
