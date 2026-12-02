import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Guards the one rule that makes lastmod worth publishing at all.
 *
 * Google decides whether to trust the field once, for the whole domain. Stamping build
 * time on every URL is not a smaller version of doing it properly, it is the thing that
 * makes the accurate dates on the findings stop counting too. These tests fail if a
 * future change starts emitting today's date, emits a date in the future, or reaches for
 * changefreq and priority, which Google ignores.
 */
const DIST = resolve(__dirname, "../dist/sitemap.xml");

describe.skipIf(!existsSync(DIST))("sitemap lastmod", () => {
  const xml = existsSync(DIST) ? readFileSync(DIST, "utf8") : "";
  const entries = [...xml.matchAll(/<loc>(.*?)<\/loc>(?:\s*<lastmod>(.*?)<\/lastmod>)?/g)]
    .map(([, loc, lastmod]) => ({ loc, lastmod }));

  it("has entries to check", () => {
    expect(entries.length).toBeGreaterThan(100);
  });

  it("never stamps the build date across the site", () => {
    // Breadth, not the date itself. This used to fail on ANY URL dated today, which made
    // it impossible to publish anything on the day it was written: a correction logged
    // this morning legitimately moves /corrections/ to today, and the guard called that a
    // build stamp. What a build stamp actually looks like is today's date on everything,
    // so that is what is asserted. A handful of same-day edits is publishing working.
    // Editorial dates use the British calendar. UTC is still yesterday just
    // after midnight during BST, so it would reject a valid correction date.
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London",
      year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const dated = entries.filter((e) => e.lastmod);
    // lastmod carries a time and UK offset now; its first ten characters are the UK date.
    const stampedToday = dated.filter((e) => e.lastmod.slice(0, 10) === today);
    const share = stampedToday.length / Math.max(dated.length, 1);

    expect(
      share < 0.1,
      `${stampedToday.length} of ${dated.length} URLs carry today's date. That is the shape ` +
        "of a build stamp rather than a day's edits. Derive lastmod from the release the " +
        "page renders, or leave it off."
    ).toBe(true);
  });

  it("never dates a page in the future", () => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London",
      year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const ahead = entries.filter((e) => e.lastmod && e.lastmod.slice(0, 10) > today);
    expect(ahead.map((e) => `${e.loc} ${e.lastmod}`)).toEqual([]);
  });

  it("emits only W3C datetimes with a UK offset", () => {
    // Date, time and zone since December 2026: Bing reads a real time as a freshness
    // signal. The time is 09:30 for an official release or the start of the day, never
    // the build time. See src/lib/page-dates.ts and tests/engine-sitemap.test.ts.
    const malformed = entries.filter((e) => e.lastmod && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+0[01]:00$/.test(e.lastmod));
    expect(malformed.map((e) => `${e.loc} ${e.lastmod}`)).toEqual([]);
  });

  it("omits changefreq and priority, which Google ignores", () => {
    expect(xml).not.toContain("<changefreq>");
    expect(xml).not.toContain("<priority>");
  });

  it("dates every place page from the routes release", () => {
    const places = entries.filter((e) => /\/places\/[^/]+\/$/.test(e.loc));
    expect(places.length).toBeGreaterThan(300);
    expect(places.filter((e) => !e.lastmod).map((e) => e.loc)).toEqual([]);
  });
});
