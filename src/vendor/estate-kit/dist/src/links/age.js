/**
 * The one age limit. `LINK_RULES.maxAgeDays` in the family register is the only setting; nothing
 * here or in a site takes another number. A consuming site's tests call `assertFresh`, which fails
 * past the limit. Its build calls `linksForBuild`, which does what the register's `onStale` says for
 * that site: `fail` throws, `drop` warns once and returns the file with no links.
 */
import { LINK_RULES, SITE_LINKS } from "../family/registry.js";
const DAY = 86_400_000;
export const isoToday = () => new Date().toISOString().slice(0, 10);
/** Whole days from the snapshot's date to `today`, both ISO dates. */
export function snapshotAgeDays(taken, today = isoToday()) {
    const a = Date.parse(`${taken}T00:00:00Z`), b = Date.parse(`${today}T00:00:00Z`);
    if (Number.isNaN(a) || Number.isNaN(b))
        throw new Error(`not a date: ${Number.isNaN(a) ? taken : today}`);
    return Math.floor((b - a) / DAY);
}
export function freshness(taken, today = isoToday()) {
    const age = snapshotAgeDays(taken, today);
    const limit = LINK_RULES.maxAgeDays;
    const stale = age > limit || age < 0;
    const message = age < 0
        ? `the links snapshot is dated ${taken}, after ${today}`
        : `the links snapshot of ${taken} is ${age} days old (limit ${limit})${stale ? "; take a new one with estate-kit-links snapshot, then build" : ""}`;
    return { taken, today, age, limit, stale, message };
}
const takenOf = (x) => ("snapshot" in x ? x.snapshot.taken : x.taken);
/** For a consuming site's tests: throws past the limit. */
export function assertFresh(x, today) {
    const f = freshness(takenOf(x), today);
    if (f.stale)
        throw new Error(f.message);
    return f;
}
let warned = new Set();
/** For a consuming site's build: the file as it is, or what the site's `onStale` says to do with a stale one. */
export function linksForBuild(file, o = {}) {
    const f = freshness(file.snapshot.taken, o.today);
    if (!f.stale)
        return file;
    const mode = SITE_LINKS[file.site]?.onStale ?? "fail";
    if (mode === "fail")
        throw new Error(f.message);
    if (!warned.has(file.site)) {
        (o.warn ?? console.warn)(`[estate-kit-links] ${f.message}; sister links withheld from this build`);
        warned.add(file.site);
    }
    const pages = Object.fromEntries(Object.entries(file.pages).map(([k, rows]) => [k, Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, { code: r.code, links: [] }]))]));
    return { ...file, pages };
}
/** Test helper: forget which sites have been warned about. */
export const resetStaleWarnings = () => { warned = new Set(); };
