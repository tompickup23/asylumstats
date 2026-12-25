import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import rawProjections from "../src/data/live/ethnic-projections.json";
import { census2021Shares, distinctAreaCodes, getEthnicCompositionTimeline } from "../src/lib/ethnic-projections";

/**
 * The Census 2021 share a page prints is the published table's, rounded once.
 *
 * The projection file holds counts and also shares already rounded to two places, some of
 * them the model's own base rather than ONS table TS021. Place pages rounded those a second
 * time, so 41 of them printed a White British share 0.1 points away from the published
 * table until 25 December 2026.
 */
const areas = (rawProjections as any).areas as Record<string, any>;
const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"] as const;

describe("the Census 2021 share", () => {
  it("is worked from the TS021 counts for every council", () => {
    for (const code of distinctAreaCodes()) {
      const { groups_absolute, total_population, census_groups } = areas[code].current;
      const shares = census2021Shares(areas[code])!;
      expect(GROUPS.reduce((sum, group) => sum + shares[group], 0), code).toBeCloseTo(100, 8);
      for (const group of GROUPS) {
        expect(shares[group], `${code} ${group}`).toBeCloseTo((100 * groups_absolute[group]) / total_population, 8);
        expect(Math.abs(shares[group] - census_groups[group]), `${code} ${group}`).toBeLessThan(0.0051);
      }
      const point = getEthnicCompositionTimeline(code)!.find(({ year }) => year === "2021")!;
      expect(point.groups, code).toEqual(shares);
    }
  });

  it("is not read from the stored, already rounded share by any page or component", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? files(full) : /\.(astro|ts)$/.test(entry.name) ? [full] : [];
      });
    const readers = [...files("src/pages"), ...files("src/components"), "src/lib/site-search.ts"].filter((file) =>
      /current\??\.(census_)?groups\??\.white_british/.test(readFileSync(file, "utf8"))
    );
    expect(readers).toEqual([]);
  });
});
