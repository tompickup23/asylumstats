import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { AREA_CODE_ALIASES, lookupArea, publisherAreaCode, resolveAreaKey, siteAreaCode } from "../src/lib/area-codes";
import { getParentUtla } from "../src/lib/area-hierarchy";
import { getSendForArea, getSendGrowthPercentile } from "../src/lib/send-data";
import { getAscForArea, getAscSpendPercentile } from "../src/lib/asc-data";
import { computePressureScore } from "../src/lib/pressure-index";
import { countyForAreaCode } from "../src/lib/county-directory";

/**
 * Every area on the site must be found in every per-council dataset, or be missing for a
 * reason written here. Barnsley and Sheffield were silently missing from the special
 * educational needs and adult social care files, which key them under another code, so
 * their place pages lost two sections and the pressure index ranked without them.
 */
const LIVE = join(process.cwd(), "src/data/live");
const read = (name: string) => JSON.parse(readFileSync(join(LIVE, `${name}.json`), "utf8"));
interface Area { areaCode: string; areaName: string; countryName: string; supportedAsylumRate: number | null }
const areas = read("local-route-latest").areas as Area[];

const keyed = (rows: Array<{ areaCode: string }>) => Object.fromEntries(rows.map((r) => [r.areaCode, r]));
type Reason = (a: Area) => string | null;
const outside = (...countries: string[]): Reason => (a) => (countries.includes(a.countryName) ? null : `covers ${countries.join(" and ")} only`);
const viaCounty: Reason = (a) => (getParentUtla(a.areaCode) ? "run by the county council, whose figure the page shows" : null);
const named = (codes: string[], why: string): Reason => (a) => (codes.includes(a.areaCode) ? why : null);
const APRIL_2023 = ["E06000063", "E06000064", "E06000065", "E06000066"];

const DATASETS: Array<{ id: string; record: (d: any) => Record<string, unknown>; reasons: Reason[] }> = [
  { id: "economic-profile", record: (d) => d.profiles, reasons: [] },
  { id: "income-taxpayers-la", record: (d) => d.areas, reasons: [] },
  { id: "area-comparisons", record: (d) => keyed(d.councils), reasons: [] },
  { id: "ethnic-projections", record: (d) => d.areas, reasons: [outside("England", "Wales")] },
  { id: "population-estimates", record: (d) => d.areas, reasons: [outside("England", "Wales")] },
  { id: "council-tax-spd", record: (d) => d.areas, reasons: [outside("England")] },
  { id: "housing-pressure", record: (d) => d.areas, reasons: [outside("England")] },
  { id: "scenario-summaries", record: (d) => d.areas, reasons: [outside("England")] },
  { id: "council-returns", record: (d) => d.councils, reasons: [outside("England")] },
  { id: "send-dashboard", record: (d) => d.areas, reasons: [outside("England"), viaCounty] },
  { id: "asc-dashboard", record: (d) => d.areas, reasons: [outside("England"), viaCounty] },
  { id: "migration-ethnicity", record: (d) => d.areas,
    reasons: [outside("England"), named([...APRIL_2023, "E06000053"], "not in the source file: created April 2023, or Isles of Scilly")] },
  { id: "school-fertility-proxy", record: (d) => d.areas,
    reasons: [outside("England"), viaCounty, named([...APRIL_2023, "E06000053"], "not in the source file: created April 2023, or Isles of Scilly")] },
  { id: "school-validation", record: (d) => keyed(d.areas),
    reasons: [outside("England"), viaCounty, named(["E06000023", "E06000010", "E06000058", "E06000019", "E09000001", "E06000053"],
      "not matched in the school census comparison file")] },
  { id: "area-series", record: (d) => keyed(d),
    reasons: [(a) => (["E06000046", "E06000053", "E07000079"].includes(a.areaCode) || a.countryName === "Scotland" ? "no row in the regional series" : null)] }
];

describe("every area resolves in every per-council dataset", () => {
  it.each(DATASETS)("$id holds each area, or the gap has a stated reason", ({ id, record, reasons }) => {
    const rows = record(read(id));
    const unexplained = areas
      .filter((a) => resolveAreaKey(rows, a.areaCode) === null && !reasons.some((why) => why(a)))
      .map((a) => `${a.areaCode} ${a.areaName}`);
    expect(unexplained, `${id}: no row and no stated reason`).toEqual([]);
  });

  it("finds the two-code councils under both codes, in the loaders as well as the files", () => {
    const rates = areas.map((a) => a.supportedAsylumRate ?? 0);
    const pairs = Object.entries(AREA_CODE_ALIASES);
    expect(pairs.length).toBeGreaterThan(0);
    for (const [site, other] of pairs) {
      expect(areas.some((a) => a.areaCode === site), site).toBe(true);
      expect(publisherAreaCode(site)).toBe(other);
      expect(siteAreaCode(other)).toBe(site);
      expect(getSendForArea(site)?.profile, site).toBeTruthy();
      expect(getSendForArea(site)?.profile).toEqual(getSendForArea(other)?.profile);
      expect(getAscForArea(site)?.profile, site).toBeTruthy();
      expect(getAscForArea(site)?.profile).toEqual(getAscForArea(other)?.profile);
      expect(getSendGrowthPercentile(site)).toEqual(getSendGrowthPercentile(other));
      expect(getAscSpendPercentile(site)).toEqual(getAscSpendPercentile(other));
      expect(countyForAreaCode(site)).toBe(countyForAreaCode(other));
      const area = areas.find((a) => a.areaCode === site)!;
      expect(computePressureScore(site, area.areaName, area.supportedAsylumRate, rates).availableModules, site).toBe(4);
    }
  });

  /** Cumberland, Westmorland and Furness, and the two Northamptonshire councils. */
  const SPLIT_FROM_A_COUNTY = ["E06000061", "E06000062", "E06000063", "E06000064"];

  it("an English area lacks a pressure index domain only where the publisher has no figure", () => {
    const rates = areas.map((a) => a.supportedAsylumRate ?? 0);
    for (const a of areas.filter((x) => x.countryName === "England")) {
      const score = computePressureScore(a.areaCode, a.areaName, a.supportedAsylumRate, rates);
      if (score.availableModules === 4) continue;
      const send = getSendForArea(a.areaCode)?.profile;
      const asc = getAscForArea(a.areaCode)?.profile;
      expect(send, `${a.areaName} has no SEND record at all`).toBeTruthy();
      expect(asc, `${a.areaName} has no social care record at all`).toBeTruthy();
      expect(send!.fiveYearGrowthPct === null || asc!.grossSpendPerCapita === null, a.areaName).toBe(true);
      // An empty SEND growth figure is only DfE's own gap for a council made by splitting a county,
      // which has no earlier row for the same area. Until 25 December 2026 five more were empty
      // because the two years were matched on the area code alone, and this test passed.
      expect(SPLIT_FROM_A_COUNTY, `${a.areaName} has no SEND growth and was not split from a county`).toContain(a.areaCode);
    }
  });

  it("fires when a dataset drops a council", () => {
    expect(lookupArea({ E08000016: 1 }, "E08000038")).toBe(1);
    expect(lookupArea({ E08000038: 1 }, "E08000016")).toBe(1);
    expect(lookupArea({ E08000025: 1 }, "E08000038")).toBeNull();
    expect(lookupArea({}, "toString")).toBeNull();
  });
});

describe("one resolver", () => {
  it("no module but area-codes.ts types the two codes into a lookup or reads the alias file", () => {
    const dir = join(process.cwd(), "src/lib");
    const offenders = readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts") && f !== "area-codes.ts")
      .filter((f) => /area-code-aliases\.json"|E080000(?:38|39)["']?\s*:\s*["']/.test(readFileSync(join(dir, f), "utf8")));
    expect(offenders).toEqual([]);
  });
});
