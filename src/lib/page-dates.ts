/**
 * Date and time stamps for the sitemap's lastmod and for Article JSON-LD, from one place
 * so the two always agree.
 *
 * Bing treats a lastmod with a real date AND time as a freshness signal, and Google asks
 * for datePublished and dateModified with a time zone, assuming its own zone otherwise.
 * Every stamp here is built from a date the site already holds for a real content change
 * (see src/lib/data-releases.ts for why build time is never one of them), plus a time
 * chosen so the stamp is never later than the change it describes:
 *
 * - 09:30 UK time for a page showing an accredited official statistics release, because
 *   the Code of Practice for Statistics fixes 09:30 as the standard release time and the
 *   Home Office and Ministry of Justice quarterly releases keep to it.
 * - 00:00 UK time, the start of the day, for everything else (a finding's own date, a
 *   ministerial letter, the weekly small boats file), where the date is known and the
 *   hour is not. The start of the day can only understate how fresh the page is.
 *
 * The offset is worked out for the date itself: +01:00 under British Summer Time, +00:00
 * under Greenwich Mean Time.
 */
import ukRoutes from "../../data/raw/manifests/uk_routes.json";
import mojTribunals from "../../data/raw/manifests/moj_tribunals.json";

/** The standard release time for UK official statistics. */
export const OFFICIAL_RELEASE_TIME = "09:30";
/** Used where only the day of a change is known. */
export const START_OF_DAY = "00:00";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The last Sunday of a month, as a UTC day of the month. */
function lastSunday(year: number, monthIndex: number): number {
  const last = new Date(Date.UTC(year, monthIndex + 1, 0));
  return last.getUTCDate() - last.getUTCDay();
}

/** True when a UTC instant falls inside British Summer Time. */
function inBst(utcMs: number): boolean {
  const year = new Date(utcMs).getUTCFullYear();
  // BST runs from 01:00 UTC on the last Sunday of March to 01:00 UTC on the last Sunday of October.
  const start = Date.UTC(year, 2, lastSunday(year, 2), 1);
  const end = Date.UTC(year, 9, lastSunday(year, 9), 1);
  return utcMs >= start && utcMs < end;
}

/** The UK offset in force at a local date and time: "+01:00" under BST, "+00:00" under GMT. */
export function ukOffset(date: string, time: string = START_OF_DAY): "+00:00" | "+01:00" {
  if (!ISO_DATE.test(date)) throw new Error(`Not an ISO date: ${date}`);
  if (!HH_MM.test(time)) throw new Error(`Not an HH:MM time: ${time}`);
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const asIfUtc = Date.UTC(y, m - 1, d, hh, mm);
  // Read the local time as BST first; in the repeated hour each October this picks BST.
  return inBst(asIfUtc - 3_600_000) ? "+01:00" : "+00:00";
}

/** A UK local date and time as W3C datetime / ISO 8601 with its offset, e.g. 2026-11-26T09:30:00+00:00. */
export function ukDateTime(date: string, time: string = START_OF_DAY): string {
  return `${date}T${time}:00${ukOffset(date, time)}`;
}

/** The latest of a set of stamps by instant, ignoring nulls. Null when there are none. */
export function newestDateTime(...values: Array<string | null | undefined>): string | null {
  const valid = values.filter((v): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v)));
  if (!valid.length) return null;
  return valid.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a));
}

/** An official statistics release the site renders: the day it came out and its GOV.UK page. */
interface OfficialRelease {
  date: string;
  page: string;
}

function release(date: unknown, page: unknown): OfficialRelease | null {
  return typeof date === "string" && ISO_DATE.test(date) && typeof page === "string" && page.startsWith("https://www.gov.uk/")
    ? { date, page }
    : null;
}

/** Read from the fetch manifests, so they move only when a new release is pulled. */
export const OFFICIAL_RELEASES: OfficialRelease[] = [
  release(ukRoutes.releaseDate, ukRoutes.releasePage),
  release(mojTribunals.releaseDate, mojTribunals.landingUrl)
].filter((r): r is OfficialRelease => r !== null);

/** The stamp for a page showing the Home Office quarterly immigration statistics. */
export function routesReleaseDateTime(date: string | null): string | null {
  return date ? ukDateTime(date, OFFICIAL_RELEASE_TIME) : null;
}

/**
 * An explainer's stamp: 09:30 when its date is the day of an official statistics release
 * it cites, the start of that day otherwise.
 */
export function explainerDateTime(explainer: { published: string; sources: Array<{ url: string }> }): string {
  const official = OFFICIAL_RELEASES.some(
    (r) => r.date === explainer.published && explainer.sources.some((s) => s.url.startsWith(r.page))
  );
  return ukDateTime(explainer.published, official ? OFFICIAL_RELEASE_TIME : START_OF_DAY);
}

/** A date-only editorial date (a finding, a correction, a diary entry) as the start of that UK day. */
export function editorialDateTime(date: string): string {
  return ukDateTime(date, START_OF_DAY);
}
