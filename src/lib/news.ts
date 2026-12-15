/**
 * News: dated pieces on this week's events, at /findings/<slug>/ like every other piece,
 * listed at /news/ and offered to Google News through /news-sitemap.xml.
 *
 * Kept apart from research-sections.ts because these rules are about how a news piece is
 * described to search engines, not how the research page is ordered.
 */
import { editorialDateTime } from "./page-dates";

/** Google's limit for a NewsArticle headline in structured data, in characters. */
export const NEWS_HEADLINE_LIMIT = 110;

/** How far back the news sitemap reaches. Google asks for the last two days only. */
export const NEWS_SITEMAP_WINDOW_DAYS = 2;

interface NewsData {
  headline: string;
  seo_title?: string;
}

/**
 * The headline a NewsArticle declares. The page headline where it fits; otherwise the
 * search title, which is written to a tighter budget. Throws when neither fits, so a news
 * piece cannot ship with a headline Google would reject.
 */
export function newsHeadline(data: NewsData, slug = "a news piece"): string {
  if ([...data.headline].length <= NEWS_HEADLINE_LIMIT) return data.headline;
  if (data.seo_title && [...data.seo_title].length <= NEWS_HEADLINE_LIMIT) return data.seo_title;
  throw new Error(
    `${slug}: headline is over ${NEWS_HEADLINE_LIMIT} characters and has no seo_title inside it.`
  );
}

/**
 * True when a piece first published on `date` falls inside the news sitemap's window at
 * `now`. Publication date only: Google wants articles published in the window, and a
 * revision does not make an old piece news again.
 */
export function inNewsWindow(date: string, now: Date): boolean {
  const published = Date.parse(editorialDateTime(date));
  if (Number.isNaN(published)) return false;
  const age = now.getTime() - published;
  return age >= 0 && age <= NEWS_SITEMAP_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * Pages a news piece may point a reader on to: the pages that keep the search traffic
 * once the news has passed. CLAUDE.md asks every news piece to link to at least one.
 */
export const EVERGREEN_LINK = /\]\((\/(?:explained|tables|places|findings)\/[^)\s]*)\)/g;

export function evergreenLinks(body: string): string[] {
  return [...body.matchAll(EVERGREEN_LINK)].map(([, href]) => href);
}
