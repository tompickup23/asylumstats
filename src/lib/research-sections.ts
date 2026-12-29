/**
 * How /findings/ is ordered. Three kinds of piece do three jobs, so they are not one
 * reverse-chronological list:
 *
 *   Latest       the newest three by the date shown, whatever their type, with at most one from
 *                the sections kept apart and foreign offenders (src/lib/kept-apart.ts): the strip draws each piece's
 *                figure, and those sections' figures may not sit side by side
 *   Featured     the flagship investigations, in the order set by `featured`
 *   By topic     everything else, grouped, money first and demographics last
 *
 * Sorting all of them by date alone meant a strong investigation sank the week anything
 * newer landed.
 */
import { findingDisplayDate } from "./finding-dates";
import { KEPT_APART, drawnAlone, keptApartSection } from "./kept-apart";

type Category =
  | "spending"
  | "routes"
  | "demographics"
  | "backlog"
  | "accountability"
  | "crime"
  | "send"
  | "social-care"
  | "pressure-index"
  | "asylum-crime";

export interface ResearchItem {
  id: string;
  data: {
    category: Category;
    date: string;
    updated?: string;
    /** Carried for completeness. No ordering here may read it. */
    corrected?: string;
    featured?: number;
    content_type: "finding" | "article" | "news";
    superseded_by?: string;
    draft?: boolean;
    withdrawn?: boolean;
  };
}

/** A section kept apart has a group of its own, whatever its findings' category, headed by a link to its landing page. */
const sectionGroup = ({ id, label, hub, linkText }: (typeof KEPT_APART)[keyof typeof KEPT_APART]) => ({ id, label, categories: [] as Category[], hub, linkText });

export const RESEARCH_GROUPS: Array<{ id: string; label: string; categories: Category[]; hub?: string; linkText?: string }> = [
  { id: "money", label: "Money and contracts", categories: ["spending", "accountability"] },
  { id: "arrivals", label: "Arrivals, decisions and returns", categories: ["routes", "backlog"] },
  { id: "local", label: "Local pressure", categories: ["pressure-index", "crime", "send", "social-care"] },
  sectionGroup(KEPT_APART["asylum-crime"]),
  sectionGroup(KEPT_APART["illegal-working"]),
  sectionGroup(KEPT_APART.convictions),
  { id: "demographics", label: "Demographic change", categories: ["demographics"] }
];

// Newest shown date first. On a tie, news before anything else, then the piece first
// published most recently, so a refresh of an old finding does not push today's news off.
const byDisplayDate = <T extends ResearchItem>(a: T, b: T) =>
  findingDisplayDate(b.data).localeCompare(findingDisplayDate(a.data)) ||
  Number(b.data.content_type === "news") - Number(a.data.content_type === "news") ||
  b.data.date.localeCompare(a.data.date);

const groupIdOf = (item: ResearchItem): string | undefined =>
  keptApartSection(item.id)?.id ?? RESEARCH_GROUPS.find((group) => group.categories.includes(item.data.category))?.id;

export function arrangeResearch<T extends ResearchItem>(items: T[]) {
  // Drafts are built at their URL for checking but are not promoted anywhere until published.
  const live = items.filter((item) => !item.data.superseded_by && !item.data.draft);
  const newest = [...live].sort(byDisplayDate);
  const firstApart = newest.find((item) => drawnAlone(item.id));
  const latest = newest.filter((item) => item === firstApart || !drawnAlone(item.id)).slice(0, 3);
  const featured = live
    .filter((item) => item.data.featured !== undefined)
    .sort((a, b) => (a.data.featured ?? 0) - (b.data.featured ?? 0));
  const placed = new Set([...latest, ...featured].map((item) => item.id));
  const groups = RESEARCH_GROUPS.map((group) => ({
    ...group,
    items: live
      .filter((item) => groupIdOf(item) === group.id && !placed.has(item.id))
      .sort(byDisplayDate)
  })).filter(
    // A section's group stays while the section has any live piece, so its landing page is always linked.
    (group) => group.items.length > 0 || (group.hub && live.some((item) => groupIdOf(item) === group.id))
  );

  const grouped = new Set(groups.flatMap((group) => group.items.map((item) => item.id)));
  const orphans = live.filter((item) => !placed.has(item.id) && !grouped.has(item.id));
  if (orphans.length > 0) {
    throw new Error(`Findings with no research group: ${orphans.map((item) => item.id).join(", ")}`);
  }
  return { latest, featured, groups };
}

/**
 * True for a piece whose frontmatter says `draft: true`. It takes any object so that a
 * collection entry type-checks whether or not its schema declares the flag.
 */
export const isDraft = (data: object): boolean => (data as { draft?: unknown }).draft === true;

/** Every published finding, newest shown date first: no draft, superseded or withdrawn piece. */
export const newestFirst = <T extends ResearchItem>(items: T[]): T[] =>
  items.filter((item) => !item.data.superseded_by && !item.data.draft && !item.data.withdrawn).sort(byDisplayDate);

/**
 * Every published news piece, newest shown date first: the /news/ index, the news sitemap and
 * the Latest strip all order by the same rule, so the three never disagree about what is newest.
 * A draft is built at its URL for checking and is left out here, as it is everywhere else.
 */
export function arrangeNews<T extends ResearchItem>(items: T[]): T[] {
  return items
    .filter((item) => item.data.content_type === "news" && !item.data.superseded_by && !isDraft(item.data))
    .sort(byDisplayDate);
}
