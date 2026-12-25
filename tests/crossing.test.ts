/**
 * A White British share falling below half is given as the decade between two projection
 * years, never as a single year. The model projects 2031, 2041, 2051 and 2061 only. Until
 * 25 December 2026 place pages and the national page printed a year between them, and four
 * of those had already passed ("Sandwell, below 50% by 2023").
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import rawProjections from "../src/data/live/ethnic-projections.json";
import { crossingDecade, decadePhrase } from "../src/lib/crossing";
import { getSignificantDemographicShifts } from "../src/lib/ethnic-projections";
import { PROJECTION_YEARS, plausibleThrough } from "../src/lib/projection-plausibility";

const areas = Object.values((rawProjections as unknown as { areas: Record<string, any> }).areas);
const share = (area: any, year: number): number =>
  year === 2021 ? area.current.census_groups.white_british : area.projections[String(year)].white_british;

describe("the decade a projection falls below half", () => {
  it("runs between published years, at or above half before and below half after", () => {
    let counted = 0;
    for (const area of areas) {
      const decade = crossingDecade(area);
      if (decade === "already") {
        expect(share(area, 2021), area.areaName).toBeLessThan(50);
        continue;
      }
      if (!decade) continue;
      counted += 1;
      const i = PROJECTION_YEARS.indexOf(decade.to as (typeof PROJECTION_YEARS)[number]);
      expect(i, area.areaName).toBeGreaterThanOrEqual(0);
      expect(decade.from, area.areaName).toBe(i === 0 ? 2021 : PROJECTION_YEARS[i - 1]);
      expect(share(area, decade.from), area.areaName).toBeGreaterThanOrEqual(50);
      expect(share(area, decade.to), area.areaName).toBeLessThan(50);
      expect(decade.to, area.areaName).toBeLessThanOrEqual(plausibleThrough(area)!);
    }
    expect(counted).toBeGreaterThan(0);
  });

  it("orders the areas on the national page and homepage by decade, then by 2021 share", () => {
    const shifts = getSignificantDemographicShifts(2051);
    for (let i = 1; i < shifts.length; i++) {
      const [a, b] = [shifts[i - 1], shifts[i]];
      expect(a.crossing.to < b.crossing.to || (a.crossing.to === b.crossing.to && a.wb2021Pct <= b.wb2021Pct), b.areaName).toBe(true);
    }
    expect(Math.max(...shifts.map((s) => s.crossing.to))).toBeLessThanOrEqual(2051);
    expect(shifts.every((s) => s.wb2021Pct >= 50)).toBe(true);
  });

  it("is what the pages print, with no single year read off the file's thresholds", () => {
    expect(decadePhrase({ from: 2031, to: 2041 })).toBe("between 2031 and 2041");
    for (const file of ["src/pages/places/[slug].astro", "src/pages/national.astro"]) {
      expect(readFileSync(file, "utf8"), file).toContain("decadePhrase(");
    }
    for (const file of ["src/pages/places/[slug].astro", "src/pages/national.astro", "src/pages/index.astro", "src/lib/ethnic-projections.ts"]) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/thresholds\.find|thresholdYear|minority by ~|below 50% by \{/);
    }
  });
});
