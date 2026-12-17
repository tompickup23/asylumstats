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
export type DoorIndex = DoorEntry[] | {
    source?: string;
    entries: DoorEntry[];
};
export declare const entriesOf: (d: DoorIndex) => DoorEntry[];
/** Accents, case, apostrophes and full stops folded; "&" read as "and", "Saint" as "St". */
export declare const fold: (s: string) => string;
/** 0 exact, 1 starts with, 2 every word of the query starts a word of the name, in any order; -1 no match ("ingst" finds nothing). */
export declare function quality(name: string, q: string): number;
/** Every entry that matches the folded query, best match first, then A to Z, then address. */
export declare function rank(entries: DoorEntry[], raw: string): DoorEntry[];
/** A page of the site (from the menu) or a finding, rather than a place. */
export declare const isPage: (e: DoorEntry) => boolean;
/** A full or outward UK postcode. Group 2 is the inward part, absent for an outward code alone. */
export declare const POSTCODE: RegExp;
/** The postcode as written for reading, or null: upper case, one space before the inward part. */
export declare function postcode(raw: string): {
    code: string;
    full: boolean;
} | null;
/** The place a lookup's council points at: by GSS code where the site matches on it, else by name. */
export declare function placeFor(entries: DoorEntry[], council: {
    name?: string;
    gss?: string;
}, match?: "name" | "gss"): DoorEntry | undefined;
/** The code a place is remembered by, shared with the league and the map: its GSS code, else its address. */
export declare const placeCode: (e: DoorEntry) => string;
