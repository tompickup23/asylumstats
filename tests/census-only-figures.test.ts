import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import rawProjections from "../src/data/live/ethnic-projections.json";
import { getCensusBirthplace, getCensusReligion } from "../src/lib/ethnic-projections";

// Religion and country of birth are Census 2021 shares on this site (25 December 2026). The
// synced file also carries both to 2051, by repeating each council's 2011 to 2021 change
// three times, which contradicts the ethnic group projection in most councils. The same
// day took off place pages a pupil share for 2041 built on a multiplier with no source and
// a gap between pupils and residents that was labelled "EAL growth". No page may read them.
const areas = (rawProjections as any).areas as Record<string, any>;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : /\.(astro|ts)$/.test(entry.name) ? [full] : [];
  });
}

const LOADER = path.join("src", "lib", "ethnic-projections.ts");
const code = ["src/pages", "src/components", "src/lib"]
  .flatMap(files)
  .map((file) => ({ file, text: readFileSync(file, "utf8") }));

describe("religion and country of birth", () => {
  it("come from the loaders as the Census 2021 record and nothing later", () => {
    let withReligion = 0;
    for (const [areaCode, area] of Object.entries(areas)) {
      const religion = getCensusReligion(areaCode);
      const birthplace = getCensusBirthplace(areaCode);
      expect(religion, areaCode).toEqual(area.religion?.["2021"] ?? null);
      expect(birthplace, areaCode).toEqual(area.nativity?.["2021"] ?? null);
      if (religion) {
        withReligion++;
        const total = Object.values(religion).reduce((sum, share) => sum + share, 0);
        expect(Math.abs(total - 100), areaCode).toBeLessThan(0.1);
      }
      if (birthplace) {
        expect(Math.abs(birthplace.ukBornPct + birthplace.foreignBornPct - 100), areaCode).toBeLessThan(0.11);
      }
    }
    expect(withReligion).toBeGreaterThan(300);
  });

  it("are never read for a projected year, by any page, component or loader", () => {
    const FIELDS = /muslimPct2051|foreignBornPct2051|foreignBornGrowthPp|projectedMinorityPupils2041Pct|ealDemandGrowthPp|impactProjections/;
    const readers = code.filter(({ file, text }) => file !== LOADER && FIELDS.test(text)).map(({ file }) => file);
    expect(readers).toEqual([]);
    const loader = code.find(({ file }) => file === LOADER)!.text;
    expect(loader).not.toMatch(/(religion|nativity)\?*\.?\[["']20[3-6]1/);
  });

  it("are not worded as projections", () => {
    const WORDS = /majority by 2051<|foreign-born growth|EAL growth|EAL demand|Religion projection|schoolEthnicity\.insight/;
    expect(code.filter(({ text }) => WORDS.test(text)).map(({ file }) => file)).toEqual([]);
  });
});
