/**
 * The door's matching, with no DOM: one field takes a place, a postcode or a topic, and the
 * list it searches is names and addresses only. Results are ordered by how well the name
 * matches, then A to Z (en-GB), then address: never by a figure, because a search result is
 * not a ranking (docs/top-of-page/STANDARD.md section 6; donor UK Demographics
 * src/lib/search-match.ts). header.client.ts imports these; tests/header.test.ts holds them.
 */

/** One row of the door's index: name, address, kind, then region and GSS code where known. */
export type DoorEntry = [name: string, href: string, kind: string, region?: string, gss?: string];

/** The index file: a bare array of entries, or `{ source, entries }` as the prototype wrote it. */
export type DoorIndex = DoorEntry[] | { source?: string; entries: DoorEntry[] };

export const entriesOf = (d: DoorIndex): DoorEntry[] => (Array.isArray(d) ? d : d.entries);

/** Accents, case, apostrophes and full stops folded; "&" read as "and", "Saint" as "St". */
export const fold = (s: string): string =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/\bsaint\b/g, "st").replace(/[.'’]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();

/** 0 exact, 1 starts with, 2 every word of the query starts a word of the name, in any order; -1 no match ("ingst" finds nothing). */
export function quality(name: string, q: string): number {
  const n = fold(name);
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  const words = q.split(" ");
  const nw = n.split(" ");
  return words.every((w) => nw.some((x) => x.startsWith(w))) ? 2 : -1;
}

/** Every entry that matches the folded query, best match first, then A to Z, then address. */
export function rank(entries: DoorEntry[], raw: string): DoorEntry[] {
  const q = fold(raw);
  if (!q) return [];
  return entries.map((e) => ({ e, k: quality(e[0], q) })).filter((x) => x.k >= 0)
    .sort((a, b) => a.k - b.k || a.e[0].localeCompare(b.e[0], "en-GB") || a.e[1].localeCompare(b.e[1]))
    .map((x) => x.e);
}

/** A page of the site (from the menu) or a finding, rather than a place. */
export const isPage = (e: DoorEntry): boolean => /^(Page|Finding)$/.test(e[2] ?? "");

/** A full or outward UK postcode. Group 2 is the inward part, absent for an outward code alone. */
export const POSTCODE = /^([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})?$/i;

/** The postcode as written for reading, or null: upper case, one space before the inward part. */
export function postcode(raw: string): { code: string; full: boolean } | null {
  const m = raw.trim().match(POSTCODE);
  if (!m) return null;
  return { code: (m[2] ? `${m[1]} ${m[2]}` : m[1]).toUpperCase(), full: Boolean(m[2]) };
}

/** The place a lookup's council points at: by GSS code where the site matches on it, else by name. */
export function placeFor(entries: DoorEntry[], council: { name?: string; gss?: string }, match: "name" | "gss" = "name"): DoorEntry | undefined {
  const name = council.name ? fold(council.name) : "";
  return entries.find((e) => !isPage(e) && ((match === "gss" && council.gss && e[4] === council.gss) || (name && fold(e[0]) === name)));
}

/** The code a place is remembered by, shared with the league and the map: its GSS code, else its address. */
export const placeCode = (e: DoorEntry): string => e[4] ?? e[1];
