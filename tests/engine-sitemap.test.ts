import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

/**
 * The sitemap's lastmod carries a date, a time and a UK offset (Bing reads a real date
 * and time as a freshness signal), and the Article JSON-LD on explainers and findings
 * carries the same stamp. Shape only: no date from any one release is pinned here.
 */
const DIST = resolve(__dirname, "../dist");
const SITEMAP = join(DIST, "sitemap.xml");
const built = existsSync(SITEMAP);

/** Pages with no honest change date. Listed so a new page cannot slip in undated by accident. */
const UNDATED = new Set([
  "/spending/",
  "/entities/",
  "/what-the-home-office-publishes/",
  "/methodology/",
  "/sources/",
  "/glossary/",
  "/about/"
]);

const W3C_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/;

describe.skipIf(!built)("sitemap lastmod with time and zone", () => {
  const xml = built ? readFileSync(SITEMAP, "utf8") : "";
  const entries = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?\s*<\/url>/g)]
    .map(([, loc, lastmod]) => ({ loc, path: new URL(loc).pathname, lastmod }));
  const dated = entries.filter((e) => e.lastmod);

  it("reads every url entry", () => {
    expect(entries.length).toBe((xml.match(/<url>/g) ?? []).length);
    expect(entries.length).toBeGreaterThan(100);
  });

  it("dates every URL except the pages listed as having no honest date", () => {
    const missing = entries.filter((e) => !e.lastmod && !UNDATED.has(e.path)).map((e) => e.path);
    expect(missing).toEqual([]);
    const datedButListed = dated.filter((e) => UNDATED.has(e.path)).map((e) => e.path);
    expect(datedButListed, "now dated: take it off the UNDATED list").toEqual([]);
  });

  it("writes every lastmod as a W3C datetime with a time and a UK offset", () => {
    const bad = dated.filter((e) => !W3C_DATETIME.test(e.lastmod!) || Number.isNaN(Date.parse(e.lastmod!)));
    expect(bad.map((e) => `${e.path} ${e.lastmod}`)).toEqual([]);
    const notUk = dated.filter((e) => !/[+]0[01]:00$/.test(e.lastmod!));
    expect(notUk.map((e) => `${e.path} ${e.lastmod}`)).toEqual([]);
  });

  it("never dates a page in the future", () => {
    const now = Date.now();
    const ahead = dated.filter((e) => Date.parse(e.lastmod!) > now);
    expect(ahead.map((e) => `${e.path} ${e.lastmod}`)).toEqual([]);
  });

  it("never carries the build time", () => {
    // A build stamp is whatever minute and second the build ran. Every honest stamp here
    // sits on a known time (src/lib/page-dates.ts): 09:30 for an official statistics
    // release, the start of the day where only the day is known. Nor may one equal the
    // moment the sitemap was written.
    const offTheRule = dated.filter((e) => !/T(09:30|00:00):00/.test(e.lastmod!));
    expect(offTheRule.map((e) => `${e.path} ${e.lastmod}`)).toEqual([]);
    const builtAt = Math.floor(statSync(SITEMAP).mtimeMs / 60_000);
    const atBuild = dated.filter((e) => Math.floor(Date.parse(e.lastmod!) / 60_000) === builtAt);
    expect(atBuild.map((e) => `${e.path} ${e.lastmod}`)).toEqual([]);
    const distinct = new Set(dated.map((e) => e.lastmod));
    expect(distinct.size).toBeGreaterThan(1);
  });

  it("gives explainers and findings the same stamp in Article JSON-LD as in the sitemap", () => {
    const articles = dated.filter((e) => /^\/(explained|findings)\/[^/]+\/$/.test(e.path));
    expect(articles.length).toBeGreaterThan(10);
    const problems: string[] = [];
    for (const entry of articles) {
      const file = join(DIST, entry.path, "index.html");
      if (!existsSync(file)) {
        problems.push(`${entry.path}: not built`);
        continue;
      }
      const html = readFileSync(file, "utf8");
      const article = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
        .map(([, json]) => JSON.parse(json))
        // News pieces are NewsArticle, a subtype of Article, and carry the same stamps.
        .find((node) => node["@type"] === "Article" || node["@type"] === "NewsArticle");
      if (!article) {
        problems.push(`${entry.path}: no Article node`);
        continue;
      }
      for (const key of ["datePublished", "dateModified"]) {
        if (!W3C_DATETIME.test(String(article[key]))) problems.push(`${entry.path}: ${key} ${article[key]}`);
      }
      if (article.dateModified !== entry.lastmod) {
        problems.push(`${entry.path}: dateModified ${article.dateModified}, lastmod ${entry.lastmod}`);
      }
      if (Date.parse(article.datePublished) > Date.parse(article.dateModified)) {
        problems.push(`${entry.path}: published after it was modified`);
      }
    }
    expect(problems).toEqual([]);
  });
});
