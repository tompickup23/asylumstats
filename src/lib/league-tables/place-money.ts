/**
 * The council money block on a place page: every figure the four money tables hold for the
 * council, and for a district its county council's, read off the built table rows so the
 * place page and /tables/ print the same thing. Nothing is computed here but the order.
 *
 * Each figure keeps its basis word and its year beside it, in a fixed order: awarded,
 * reported received, reported spent, budgeted, then the Home Office's published payment lines.
 * A county council's figures are labelled as the county's and never added to the district's.
 * No figure is set against another.
 */
import { COUNCIL_MONEY_BASES, type CouncilMoneyBasis } from "../council-money-basis";
import { loadHomeOfficeGrantLines } from "../home-office-grants";
import { getParentUtla } from "../area-hierarchy";
import { projectionCode } from "../ethnic-projections";
import { getLeagueTable } from "./index";
import { councilRowId } from "./place-comparison";
import { formatCell, sourceLine, tablePath } from "./shared";
import { LINES_CAUTION } from "./council-money";
import { DISPERSAL_TABLE_SLUG } from "./dispersal-grant";
import { RETURNS_TABLE_SLUG } from "./council-returns-table";
import { REFUGEE_TABLE_SLUG } from "./refugee-schemes-grants";
import { CHILDREN_TABLE_SLUG, monthSpan } from "./children-grants";
import type { ColumnSource, LeagueColumn, LeagueRow, LeagueTable } from "./types";

export type MoneyKind = "awarded" | "reported_received" | "reported_spent" | "budgeted" | "paid_lines";

export const MONEY_KINDS: ReadonlyArray<{ kind: MoneyKind; word: string; heading: string; basis: CouncilMoneyBasis }> = [
  { kind: "awarded", word: "Awarded", heading: "Awarded by central government", basis: "awarded" },
  { kind: "reported_received", word: "Reported received", heading: "Grant the council reported receiving", basis: "council_outturn" },
  { kind: "reported_spent", word: "Reported spent", heading: "What the council reported spending", basis: "council_outturn" },
  { kind: "budgeted", word: "Budgeted", heading: "What the council budgeted", basis: "council_budget" },
  { kind: "paid_lines", word: "Paid (Home Office lines)", heading: "Home Office payment lines", basis: "published_transaction" }
];

export interface MoneyFigure {
  kind: MoneyKind;
  /** "Burnley" or "Lancashire County Council". */
  council: string;
  viaCounty: boolean;
  /** What the figure is: the column's full heading. */
  what: string;
  /** "£474,750", or the reason the figure is missing ("Not submitted"). */
  value: string;
  missing: boolean;
  /** The year as the column states it ("2024-25", "claim year 2025-26"). */
  year: string;
  source: string;
  sourceUrl: string;
  /**
   * The day the source was published or last updated, for the sitemap. Null for the Home
   * Office payment lines, whose files carry no publication date.
   */
  published: string | null;
  href: string;
  tableTitle: string;
}

export interface PlaceMoney {
  figures: MoneyFigure[];
  groups: Array<{ kind: MoneyKind; word: string; heading: string; basisSentence: string; figures: MoneyFigure[] }>;
  countyName: string | null;
  inEngland: boolean;
  /** The Home Office's not-published caution, always shown with the payment lines. */
  linesCaution: string;
  /** "August to September 2026": the months the payment lines cover. */
  linesSpan: string | null;
  /** Set when there is nothing at all to show. */
  empty: boolean;
}

function table(slug: string): LeagueTable {
  const found = getLeagueTable(slug);
  if (!found) throw new Error(`No league table "${slug}".`);
  return found;
}

function rowFor(t: LeagueTable, code: string): LeagueRow | null {
  const wanted = projectionCode(code);
  return t.rows.find((r) => r.areaCode === code) ?? t.rows.find((r) => projectionCode(r.areaCode) === wanted) ?? null;
}

/** The year a column describes, as its heading's sub line or label gives it. */
function yearOf(column: LeagueColumn): string {
  const claim = column.label.match(/claim year (\d{4}) to (\d{4})/);
  if (claim) return `claim year ${claim[1]}-${claim[2].slice(2)}`;
  const span = column.label.match(/(\d{4}) to (\d{4})/);
  return span ? `${span[1]}-${span[2].slice(2)}` : "";
}

function sourceFor(t: LeagueTable, key: string): { line: string; url: string; published: string | null } {
  const extra = (t.columnSources ?? []).find((s: ColumnSource) => s.columns.includes(key));
  return extra
    ? { line: extra.line, url: extra.url, published: extra.published }
    : { line: sourceLine(t.source), url: t.source.url, published: t.source.published };
}

interface Pick {
  slug: string;
  kind: MoneyKind;
  keys: (t: LeagueTable) => string[];
  /** Show a missing figure only for these reasons; otherwise a missing figure is left out. */
  showMissing?: (reason: string, own: boolean) => boolean;
}

const drawnCurrency = (t: LeagueTable) => t.columns.filter((c) => c.kind === "currency" && !c.csvOnly);

const PICKS: Pick[] = [
  { slug: DISPERSAL_TABLE_SLUG, kind: "awarded", keys: (t) => drawnCurrency(t).map((c) => c.key), showMissing: (reason, own) => own && reason === "Not in the register" },
  { slug: REFUGEE_TABLE_SLUG, kind: "awarded", keys: (t) => drawnCurrency(t).map((c) => c.key) },
  { slug: CHILDREN_TABLE_SLUG, kind: "awarded", keys: (t) => drawnCurrency(t).filter((c) => c.key.startsWith("award")).map((c) => c.key) },
  { slug: RETURNS_TABLE_SLUG, kind: "reported_received", keys: () => ["grant839"], showMissing: (reason) => reason !== "No row for this council" },
  { slug: RETURNS_TABLE_SLUG, kind: "reported_spent", keys: () => ["line26", "line49", "line18"], showMissing: (reason) => reason !== "No row for this council" },
  { slug: RETURNS_TABLE_SLUG, kind: "budgeted", keys: () => ["budget326", "budget349"], showMissing: (reason) => reason !== "No row for this council" },
  { slug: CHILDREN_TABLE_SLUG, kind: "paid_lines", keys: (t) => drawnCurrency(t).filter((c) => !c.key.startsWith("award")).map((c) => c.key) }
];

export function placeMoney(areaCode: string, countryName: string): PlaceMoney {
  const parent = getParentUtla(areaCode);
  const figures: MoneyFigure[] = [];
  for (const pick of PICKS) {
    const t = table(pick.slug);
    const targets: Array<{ code: string; own: boolean }> = [{ code: areaCode, own: true }, ...(parent ? [{ code: parent.countyCode, own: false }] : [])];
    for (const { code, own } of targets) {
      const row = rowFor(t, code);
      if (!row) continue;
      for (const key of pick.keys(t)) {
        const column = t.columns.find((c) => c.key === key)!;
        const value = row.cells[key];
        const reason = row.reasons?.[key];
        const missing = typeof value !== "number";
        if (missing && !(reason && pick.showMissing?.(reason, own))) continue;
        const source = sourceFor(t, key);
        figures.push({
          kind: pick.kind,
          council: row.rowKind === "county" ? `${row.displayName} County Council` : row.displayName,
          viaCounty: !own,
          what: column.label,
          value: formatCell(column, value ?? null, reason),
          missing,
          year: yearOf(column),
          source: source.line,
          sourceUrl: source.url,
          published: pick.kind === "paid_lines" ? null : source.published,
          href: `${tablePath(t.slug)}#${councilRowId(row.areaCode)}`,
          tableTitle: t.title
        });
      }
    }
  }
  // The shared basis sentences cover both outturn lines and one payment; a block group needs its own.
  const GROUP_SENTENCE: Partial<Record<MoneyKind, string>> = {
    reported_received: "A grant the council recorded on line 839 of its grants return to MHCLG after the year ended.",
    reported_spent: "Net spending the council recorded on an asylum line of its Revenue Outturn return to MHCLG after the year ended.",
    paid_lines:
      "Payment lines the Home Office published in its spending over £25,000 files, added up by scheme for the months shown. The claim year is the financial year the transaction number gives."
  };
  const { coverage } = loadHomeOfficeGrantLines();
  const span = coverage.firstMonth && coverage.lastMonth ? monthSpan(coverage.firstMonth, coverage.lastMonth) : null;
  const groups = MONEY_KINDS.map((k) => ({
    kind: k.kind,
    word: k.word,
    heading: k.kind === "paid_lines" && span ? `Home Office payment lines, ${span}` : k.heading,
    basisSentence: GROUP_SENTENCE[k.kind] ?? COUNCIL_MONEY_BASES[k.basis],
    figures: figures.filter((f) => f.kind === k.kind)
  })).filter((g) => g.figures.length);
  return {
    figures,
    groups,
    countyName: parent && figures.some((f) => f.viaCounty) ? `${parent.countyName} County Council` : null,
    inEngland: countryName === "England",
    linesCaution: LINES_CAUTION,
    linesSpan: span,
    empty: figures.length === 0
  };
}
