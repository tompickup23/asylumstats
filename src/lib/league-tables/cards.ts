/**
 * Share cards: a 1080 by 1350 image of a league table or an area view, for people to post.
 * Every string and number on a card is read here from the table or view object, so a card
 * can never show a figure the page does not show. src/lib/og/share-card.ts draws it.
 *
 * What a card draws: the column the table ranks on, as bars from zero, top 10 (all rows
 * when a view has 20 or fewer; never more than 20), each with its UK rank. The two asylum
 * tables draw their per 10,000 residents column and its per head rank, with the UK rate as
 * a dashed reference; the penalties table draws its last-four-lists count and its rank,
 * with no reference, because a count has no UK level to compare with.
 */
import { formatFindingDate } from "../finding-dates";
import { formatRatePer10k } from "../rate-format";
import { PENALTY_TABLE_SLUG, penaltyFourListsSourceLine, penaltyPeriod } from "../illegal-working-data";
import { getLeagueTables } from "./index";
import { POPULATION_FLOOR, formatCell, n } from "./shared";
import { VIEW_TABLE_SLUGS, getLeagueTableViews, ukRatePer10k } from "./views";
import type { LeagueRow, LeagueTable } from "./types";

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;
/** Rows a card draws at most, and the number it shows when there are more than that. */
export const CARD_MAX_ROWS = 20;
export const CARD_TOP = 10;

export interface ShareCardRow {
  rank: string;
  label: string;
  value: number;
  display: string;
}

export interface ShareCard {
  /** The table or view slug, "asylum-seekers-by-council/lancashire". */
  slug: string;
  /** The page the card comes from. */
  pageHref: string;
  /** The view's area, or null for a whole UK table. */
  area: string | null;
  /** The PNG, under /og/share/tables/. */
  imagePath: string;
  kicker: string;
  date: string;
  title: string;
  subtitle: string;
  rows: ShareCardRow[];
  reference: { label: string; value: number; display: string } | null;
  notes: { lead: string; text: string }[];
  /** One line under the download link: the source, short. */
  sourceLine: string;
}

/** The /charts/ page's own title and description, measured in tests beside the tables'. */
export const CHARTS_PAGE = {
  title: "Council league table charts to download and share",
  description: "Every council league table chart as an image to download: asylum support, contingency accommodation and named illegal working penalties."
};

export const cardImagePath = (slug: string) => `/og/share/tables/${slug}.png`;

/** What each table's card draws: the column and the rank column beside it. */
const CARD_COLUMNS: Record<string, { value: string; rank: string }> = {
  "asylum-seekers-by-council": { value: "rate", rank: "rateRank" },
  "asylum-hotels-by-council": { value: "rate", rank: "rateRank" },
  [PENALTY_TABLE_SLUG]: { value: "latest", rank: "rank" }
};

const HOUSING_NOTE = "The Home Office and its accommodation contractors decide where people on support are housed; councils do not set the number.";

function listNames(names: string[]): string {
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** The ranks shared by more than one council in the whole UK table. */
function sharedRanks(parent: LeagueTable, rankKey: string): Set<number> {
  const seen = new Map<number, number>();
  for (const row of parent.rows) {
    const rank = row.cells[rankKey];
    if (typeof rank === "number") seen.set(rank, (seen.get(rank) ?? 0) + 1);
  }
  return new Set([...seen].filter(([, count]) => count > 1).map(([rank]) => rank));
}

/** A tie group at the cut may take the card to this many rows; a larger one is left off whole. */
export const CARD_TIE_ROOM = 12;

/**
 * The rows a card draws: ranked rows above zero, in rank order. All of them when there are
 * 20 or fewer; otherwise the top 10, with any councils tied with the 10th while that keeps
 * the card to 12 rows, else without that tie group. A tie is never split.
 */
export function cardRows(table: LeagueTable, parent: LeagueTable) {
  const { rank, value } = CARD_COLUMNS[parent.slug];
  const ranked = table.rows
    .filter((row) => typeof row.cells[rank] === "number")
    .sort((a, b) => (a.cells[rank] as number) - (b.cells[rank] as number) || a.displayName.localeCompare(b.displayName));
  const unranked = table.rows.filter((row) => typeof row.cells[rank] !== "number");
  const above = ranked.filter((row) => (row.cells[value] as number) > 0);
  const zero = ranked.length - above.length;
  if (above.length <= CARD_MAX_ROWS) return { drawn: above, ranked, unranked, zero };
  const cut = above[CARD_TOP - 1].cells[rank] as number;
  const withTies = above.filter((row) => (row.cells[rank] as number) <= cut);
  const drawn = withTies.length <= CARD_TIE_ROOM ? withTies : above.filter((row) => (row.cells[rank] as number) < cut);
  return { drawn, ranked, unranked, zero };
}

export function shareCard(table: LeagueTable): ShareCard | null {
  const parentSlug = table.view?.parentSlug ?? table.slug;
  const columns = CARD_COLUMNS[parentSlug];
  if (!columns) return null;
  const parent = getLeagueTables().find((t) => t.slug === parentSlug)!;
  const valueColumn = table.columns.find((c) => c.key === columns.value)!;
  const { drawn, ranked, unranked, zero } = cardRows(table, parent);
  // A card of empty bars says nothing a sentence would not: no card.
  if (!drawn.some((row) => (row.cells[columns.value] as number) > 0)) return null;
  const ties = sharedRanks(parent, columns.rank);
  const rows = drawn.map((row) => {
    const rank = row.cells[columns.rank] as number;
    const value = row.cells[columns.value] as number;
    return { rank: `${ties.has(rank) ? "=" : ""}${rank}`, label: row.displayName, value, display: formatCell(valueColumn, value) };
  });
  const area = table.view?.area;
  const scope = area ? `councils in ${area.inName}` : "UK councils";
  const shown = drawn.length + zero < ranked.length
    ? `top ${drawn.length} of ${ranked.length} ${scope}`
    : `${drawn.length === table.rows.length ? "all " : ""}${drawn.length} of ${table.rows.length} ${scope}`.replace(/^all (\d+) of \d+/, "all $1");
  const pageHref = `/tables/${table.slug}/`;
  const ranksNote = area ? " Ranks are UK ranks." : "";

  if (parentSlug === PENALTY_TABLE_SLUG) {
    const period = penaltyPeriod();
    const window = `${period.windowFrom} to ${period.windowTo}`;
    return {
      slug: table.slug,
      pageHref,
      area: area?.name ?? null,
      imagePath: cardImagePath(table.slug),
      kicker: "Illegal working penalties",
      date: window,
      title: area ? `Penalties on the Home Office's named lists in ${area.inName}` : "Penalties on the Home Office's named lists",
      subtitle: `Named in the last four lists, ${shown}`,
      rows,
      reference: null,
      notes: [
        { lead: "Counts", text: `Penalties on the Home Office's named lists, placed by the employer's published postcode; an employer penalised more than once is counted each time.${ranksNote}` },
        { lead: "Source", text: `${penaltyFourListsSourceLine()}.` },
        { lead: "Left out", text: `Penalties the lists do not name, and named penalties whose postcode places them in no council${zero > 0 ? "; councils with none in these lists are 0 in the table" : ""}.` },
        { lead: "Note", text: "Civil penalties, not criminal convictions; the lists do not publish the workers' immigration status." }
      ],
      sourceLine: `Home Office named illegal working lists, ${window}`
    };
  }

  const uk = ukRatePer10k(parent);
  const below = unranked.map((row) => row.displayName);
  const hotels = parentSlug === "asylum-hotels-by-council";
  const when = formatFindingDate(table.source.asAt);
  const edition = table.source.edition;
  return {
    slug: table.slug,
    pageHref,
    area: area?.name ?? null,
    imagePath: cardImagePath(table.slug),
    kicker: "Asylum support",
    date: when,
    title: `${hotels ? "Contingency accommodation (includes hotels)" : "People on asylum support"}${area ? ` in ${area.inName}` : ""}`,
    subtitle: `People per 10,000 residents, ${shown}`,
    rows,
    reference: uk === null ? null : { label: "UK", value: uk, display: formatRatePer10k(uk) },
    notes: [
      { lead: "Counts", text: hotels
        ? `People on asylum support in contingency accommodation, the Home Office category that includes hotels, on the last day of the quarter, per 10,000 residents.${ranksNote}`
        : `People on Home Office asylum support, including dependants, on the last day of the quarter, per 10,000 residents.${ranksNote}` },
      { lead: "Source", text: `Home Office, Immigration system statistics, ${edition}, table Reg_02, with the populations it prints. The UK line is derived: all councils' people over their residents.` },
      ...(below.length > 0 || zero > 0
        ? [{ lead: "Left out", text: [
          below.length > 0 ? `${listNames(below)} (under ${n(POPULATION_FLOOR)} residents, not ranked per head)` : "",
          zero > 0 ? `councils with ${hotels ? "nobody in contingency accommodation" : "nobody on support"}, 0 in the table` : ""
        ].filter(Boolean).join("; ").replace(/^c/, (c) => (below.length > 0 ? c : c.toUpperCase())) + "." }]
        : []),
      { lead: "Note", text: HOUSING_NOTE }
    ],
    sourceLine: `Home Office, Immigration system statistics, ${edition}, table Reg_02`
  };
}

let cache: ShareCard[] | null = null;

/** Every share card: each table that has views, then its views. */
export function getShareCards(): ShareCard[] {
  cache ??= VIEW_TABLE_SLUGS.flatMap((slug) => {
    const table = getLeagueTables().find((t) => t.slug === slug);
    if (!table) return [];
    return [table, ...getLeagueTableViews().filter((v) => v.view.parentSlug === slug)].map(shareCard).filter((c): c is ShareCard => c !== null);
  });
  return cache;
}

export function shareCardFor(slug: string): ShareCard | undefined {
  return getShareCards().find((card) => card.slug === slug);
}
