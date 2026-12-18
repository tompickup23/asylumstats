import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { iwScopePages } from "../src/lib/league-tables/kit-illegal-working";
import { scoreEntry } from "../src/scripts/site-search";
import { SITE_URL } from "../src/lib/site";

/**
 * The illegal working table's scope pages where readers and crawlers find them (Tom, 18
 * December 2026): all 373 (12 regions and nations, 361 "either side" pages) in the sitemap and
 * llms.txt; only the 12 region pages in the search index, so a search for a council lands on
 * its place page and not on the page of the councils either side of it.
 */
const DIST = resolve(__dirname, "../dist");
const built = existsSync(join(DIST, "sitemap.xml")) && existsSync(join(DIST, "search-index.json"));

const regions = iwScopePages("group");
const near = iwScopePages("near");

describe("the scope pages", () => {
  it("are 12 regions and nations and 361 either side pages", () => {
    expect(regions).toHaveLength(12);
    expect(near).toHaveLength(361);
    expect(iwScopePages()).toHaveLength(373);
  });
});

describe.skipIf(!built)("the scope pages in the built sitemap, llms.txt and search index", () => {
  const sitemap = built ? readFileSync(join(DIST, "sitemap.xml"), "utf8") : "";
  const llms = built ? readFileSync(join(DIST, "llms.txt"), "utf8") : "";
  type Entry = { href: string; title: string; kind: "page" | "region" | "place"; kicker: string; description: string; priority: number; searchText: string };
  const index: Entry[] = built ? JSON.parse(readFileSync(join(DIST, "search-index.json"), "utf8")) : [];
  const locs = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => new URL(loc).pathname));

  it("lists all 373 in the sitemap, each a page the build produced, with the table's lastmod", () => {
    const missing = iwScopePages().filter((p) => !locs.has(p.path)).map((p) => p.path);
    expect(missing).toEqual([]);
    for (const p of iwScopePages()) expect(existsSync(join(DIST, p.path, "index.html")), p.path).toBe(true);
    const lastmods = new Set(
      [...sitemap.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)]
        .filter(([, loc]) => new URL(loc).pathname.startsWith("/tables/illegal-working-penalties-by-council/"))
        .map(([, , lastmod]) => lastmod)
    );
    expect(lastmods.size, "the table and its scope pages share one change date").toBe(1);
  });

  it("lists all 373 in llms.txt", () => {
    const links = new Set([...llms.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map(([, url]) => url));
    const missing = iwScopePages().filter((p) => !links.has(`${SITE_URL}${p.path}`)).map((p) => p.path);
    expect(missing).toEqual([]);
  });

  it("puts only the 12 region pages in the search index", () => {
    const scoped = index.filter((e) => /^\/tables\/illegal-working-penalties-by-council\/.+/.test(e.href)).map((e) => e.href).sort();
    expect(scoped).toEqual(regions.map((p) => p.path).sort());
    expect(index.some((e) => e.href.includes("/near/"))).toBe(false);
  });

  it("never ranks a league scope page above the council's or region's own page", () => {
    // A search for a place lands on its place page: no scope page of this table may score
    // above it. (Other results, such as a finding named for the place, are not this test's.)
    const scopes = index.filter((e) => /^\/tables\/illegal-working-penalties-by-council\/.+/.test(e.href));
    const beaten: string[] = [];
    const places = [
      ...near.map((p) => ({ name: p.name, href: index.find((e) => e.kind === "place" && e.title === p.name)?.href })),
      ...regions.map((p) => ({ name: p.name, href: index.find((e) => e.kind === "region" && e.title === p.name)?.href }))
    ].filter((p): p is { name: string; href: string } => !!p.href);
    expect(places.length).toBeGreaterThan(300);
    for (const { name, href } of places) {
      const own = scoreEntry(index.find((e) => e.href === href)!, name);
      for (const e of scopes) if (scoreEntry(e, name) >= own) beaten.push(`${name}: ${e.href}`);
    }
    expect(beaten).toEqual([]);
    const top = (query: string) =>
      [...index].map((e) => ({ e, s: scoreEntry(e, query) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s)[0]?.e.href;
    expect(top("Burnley")).toBe("/places/burnley/");
    expect(top("North West")).toBe("/places/regions/north-west/");
  });

  it("finds a region's league page by its subject", () => {
    const hits = index.filter((e) => scoreEntry(e, "illegal working north west") >= 0).map((e) => e.href);
    expect(hits).toContain("/tables/illegal-working-penalties-by-council/region/north-west/");
  });
});
