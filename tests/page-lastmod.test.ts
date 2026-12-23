import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildPlacePath, getPublicPlaceAreas } from "../src/lib/site";
import { getLeagueTables, tablePath } from "../src/lib/league-tables";
import { placeLastmod, placeSourceDates, tableLastmod, tableSourceDates } from "../src/lib/page-lastmod";

/** Rule and shape only: no date from any one release is pinned here. */
const day = (stamp: string) => stamp.slice(0, 10);
const newest = (dates: string[]) => [...dates].sort().at(-1);
const today = new Date().toISOString().slice(0, 10);

describe("sitemap lastmod from a page's own sources", () => {
  it("dates each league table on the newest of its sources, never a later day", () => {
    for (const table of getLeagueTables()) {
      const dates = tableSourceDates(table);
      expect(dates.length, table.slug).toBeGreaterThan(0);
      expect(day(tableLastmod(table)!), table.slug).toBe(newest(dates));
      expect(day(tableLastmod(table)!) <= today, table.slug).toBe(true);
    }
  });

  it("does not take the payment lines' month as a publication date", () => {
    for (const table of getLeagueTables()) {
      const lines = (table.columnSources ?? []).filter((s) => s.id === "home-office-lines");
      const others = [table.source.published, ...(table.columnSources ?? []).filter((s) => !lines.includes(s)).map((s) => s.published)];
      for (const line of lines) {
        if (!others.includes(line.published)) expect(tableSourceDates(table), table.slug).not.toContain(line.published);
      }
    }
  });

  it("dates each place page on the newest of its sources", () => {
    const areas = getPublicPlaceAreas();
    expect(areas.length).toBeGreaterThan(100);
    const wrong = areas.filter((area) => day(placeLastmod(area)!) !== newest(placeSourceDates(area)) || day(placeLastmod(area)!) > today);
    expect(wrong.map((area) => area.areaName)).toEqual([]);
  }, 60_000);
});

const SITEMAP = join(__dirname, "../dist/sitemap.xml");

describe.skipIf(!existsSync(SITEMAP))("built sitemap lastmod", () => {
  it("carries each table's and each place page's own source date", () => {
    const xml = readFileSync(SITEMAP, "utf8");
    const built = new Map(
      [...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map(([, loc, changed]) => [new URL(loc).pathname, changed])
    );
    const expected: Array<[string, string]> = [
      ...getLeagueTables().map((t): [string, string] => [tablePath(t.slug), tableLastmod(t)!]),
      ...getPublicPlaceAreas().map((a): [string, string] => [buildPlacePath(a), placeLastmod(a)!])
    ];
    expect(expected.filter(([path, changed]) => built.get(path) !== changed).map(([path]) => path)).toEqual([]);
  }, 60_000);
});
