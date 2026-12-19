/**
 * The Census 2011 and 2021 group fields in ethnic-projections.json must agree
 * with themselves and with the Census.
 *
 * Until October 2026 the transform counted the two Mixed White and Black
 * categories as Black, so the counts disagreed with the shares beside them
 * (Birmingham 2021: Black 10.98% in groups, 13.59% implied by the counts) and
 * every 2011 baseline total was 0. Nothing here pins a figure from one
 * release: each check compares one field with another, or the file with the
 * Census extracts it was rebased on. The same checks run on UK Demographics,
 * where the file is produced, with two more against other Census tables.
 */
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import rawProjections from "../src/data/live/ethnic-projections.json";
import { distinctAreaCodes } from "../src/lib/ethnic-projections";
import {
  GROUP_KEYS,
  classifyCensusEthnicLabel,
  mapEthnicGroup
} from "../scripts/lib/census-ethnic-groups.mjs";

type Groups = Record<string, number>;
interface CensusPoint {
  year: number;
  total_population: number;
  groups: Groups;
  groups_absolute?: Groups;
  /** TS021 shares as published, beside the model base in `groups` (model v8.1 on). */
  census_groups?: Groups;
}
interface Area {
  areaName: string;
  baseline: CensusPoint;
  current: CensusPoint;
  projections_detail?: unknown;
}

const areas = (rawProjections as unknown as { areas: Record<string, Area> }).areas;

/** Share agreement allowed between counts and the rounded shares beside them, in points. */
const SHARE_TOLERANCE_PP = 0.05;

/**
 * Modelled areas carry 2021 shares written by the forward model from its own
 * base, the ONS custom dataset, whose cell perturbation differs slightly from
 * TS021, while their counts are TS021. One area sits just past 0.05pp: Gedling
 * White British, 85.54% in the model base against 85.59% in TS021 (0.051pp).
 * The defect this guards against moved shares by 0.26pp or more.
 */
const MODEL_BASE_TOLERANCE_PP = 0.06;

/**
 * From model v8.1 some model bases are not observations: the custom dataset
 * suppresses them, so their cells are fitted to RM032 and TS009, and their 2021
 * shares in `groups` are the fitted base, not TS021. The file's own methodology
 * names them with their codes, so they are read from it rather than typed here.
 * The Isles of Scilly, about 2,000 people, is the one past 0.06pp under v8.1: two
 * people either way.
 */
const methodology = (rawProjections as unknown as { methodology?: string }).methodology ?? "";
const fittedSentence = methodology.match(/bases of \d+ authorities are estimates[^]*?They are ([^]*?)\. Census 2011/);
const FITTED_BASES = new Set(fittedSentence ? [...fittedSentence[1].matchAll(/\(([EW]\d{8})\)/g)].map((m) => m[1]) : []);
const FITTED_BASE_TOLERANCE_PP = 0.15;

const MANIFEST_PATH = path.resolve("data/raw/manifests/census_ethnic_groups.json");

function points(): Array<[string, string, CensusPoint]> {
  const out: Array<[string, string, CensusPoint]> = [];
  for (const [code, area] of Object.entries(areas)) {
    out.push([code, "baseline", area.baseline]);
    out.push([code, "current", area.current]);
  }
  return out;
}

function nationalShares(field: "baseline" | "current", year: number) {
  const sums: Record<string, number> = { total: 0 };
  for (const g of GROUP_KEYS) sums[g] = 0;
  // Each authority once: Barnsley and Sheffield are filed under two codes here.
  for (const code of distinctAreaCodes()) {
    const p = areas[code][field];
    if (p.year !== year || !p.groups_absolute) continue;
    sums.total += p.total_population;
    for (const g of GROUP_KEYS) sums[g] += p.groups_absolute[g] ?? 0;
  }
  return sums;
}

function readManifest(): any | null {
  if (!existsSync(MANIFEST_PATH)) return null;
  return JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
}

describe("Census label mapping", () => {
  it("files the Mixed White and Black categories under Mixed in both Censuses", () => {
    for (const label of [
      "Mixed or Multiple ethnic groups: White and Black Caribbean",
      "Mixed or Multiple ethnic groups: White and Black African",
      "Mixed/multiple ethnic groups: White and Black Caribbean",
      "Mixed/multiple ethnic groups: White and Black African"
    ]) {
      expect(mapEthnicGroup(label), label).toBe("mixed");
    }
  });

  it("files the Black categories under Black", () => {
    for (const label of [
      "Black, Black British, Black Welsh, Caribbean or African: African",
      "Black, Black British, Black Welsh, Caribbean or African: Caribbean",
      "Black/African/Caribbean/Black British: African",
      "Black/African/Caribbean/Black British: Other Black"
    ]) {
      expect(mapEthnicGroup(label), label).toBe("black");
    }
  });

  it("recognises the all-persons row in both Censuses", () => {
    expect(mapEthnicGroup("Total: All usual residents")).toBe("total");
    expect(mapEthnicGroup("All usual residents")).toBe("total");
  });

  it("skips the 2021 subtotal rows rather than counting them twice", () => {
    expect(classifyCensusEthnicLabel("Mixed or Multiple ethnic groups").kind).toBe("parent");
    expect(classifyCensusEthnicLabel("White").kind).toBe("parent");
  });

  it("separates White British from the other White categories", () => {
    expect(mapEthnicGroup("White: English, Welsh, Scottish, Northern Irish or British")).toBe("white_british");
    expect(mapEthnicGroup("White: English/Welsh/Scottish/Northern Irish/British")).toBe("white_british");
    expect(mapEthnicGroup("White: Irish")).toBe("white_other");
    expect(mapEthnicGroup("White: Roma")).toBe("white_other");
  });
});

describe("Census fields agree with themselves", () => {
  it("counts over the total agree with the shares for every area and year", () => {
    const failures: string[] = [];
    for (const [code, field, p] of points()) {
      if (!p.groups_absolute || !(p.total_population > 0)) continue;
      const modelled = field === "current" && areas[code].projections_detail;
      const tolerance = !modelled ? SHARE_TOLERANCE_PP : FITTED_BASES.has(code) ? FITTED_BASE_TOLERANCE_PP : MODEL_BASE_TOLERANCE_PP;
      for (const g of GROUP_KEYS) {
        const fromCounts = ((p.groups_absolute[g] ?? 0) / p.total_population) * 100;
        const diff = fromCounts - (p.groups[g] ?? 0);
        if (Math.abs(diff) > tolerance) {
          failures.push(
            `${code} ${areas[code].areaName} ${field} ${p.year} ${g}: shares ${p.groups[g]}, counts ${fromCounts.toFixed(2)} (${diff > 0 ? "+" : ""}${diff.toFixed(2)}pp)`
          );
        }
      }
    }
    expect(failures.length, `${failures.length} disagreements, first: ${failures.slice(0, 8).join("; ")}`).toBe(0);
  });

  it("reads the fitted bases from the file's methodology when it names any", () => {
    if (!/estimates, not observations/.test(methodology)) return;
    expect(FITTED_BASES.size, "fitted bases named in the methodology").toBeGreaterThan(0);
    for (const code of FITTED_BASES) expect(areas[code], code).toBeDefined();
  });

  it("publishes TS021 shares that agree with the counts beside them", () => {
    const failures: string[] = [];
    for (const [code, a] of Object.entries(areas)) {
      const p = a.current;
      if (!p.census_groups || !p.groups_absolute || !(p.total_population > 0)) continue;
      for (const g of GROUP_KEYS) {
        const fromCounts = ((p.groups_absolute[g] ?? 0) / p.total_population) * 100;
        if (Math.abs(fromCounts - (p.census_groups[g] ?? 0)) > SHARE_TOLERANCE_PP) {
          failures.push(`${code} ${a.areaName} ${g}: census_groups ${p.census_groups[g]}, counts ${fromCounts.toFixed(2)}`);
        }
      }
    }
    expect(failures.length, failures.slice(0, 8).join("; ")).toBe(0);
  });

  it("holds a positive total for every 2011 baseline", () => {
    const zero = Object.entries(areas)
      .filter(([, a]) => a.baseline.year === 2011 && !(a.baseline.total_population > 0))
      .map(([code, a]) => `${code} ${a.areaName}`);
    expect(zero.length, `${zero.length} 2011 baselines with no total, first: ${zero.slice(0, 5).join("; ")}`).toBe(0);
  });

  it("has the six groups summing to the total", () => {
    const failures: string[] = [];
    for (const [code, field, p] of points()) {
      if (!p.groups_absolute) continue;
      const sum = GROUP_KEYS.reduce((s, g) => s + (p.groups_absolute![g] ?? 0), 0);
      if (sum !== p.total_population) failures.push(`${code} ${field} ${p.year}: groups ${sum}, total ${p.total_population}`);
    }
    expect(failures.length, `${failures.length} mismatches, first: ${failures.slice(0, 8).join("; ")}`).toBe(0);
  });
});

describe("Census fields agree with the Census extracts", () => {
  it("national 2021 and 2011 counts match the TS021 and KS201EW totals for the same codes", () => {
    const manifest = readManifest();
    expect(manifest, `missing ${path.relative(process.cwd(), MANIFEST_PATH)}`).not.toBeNull();
    for (const [field, year] of [["current", 2021], ["baseline", 2011]] as const) {
      const file = nationalShares(field, year);
      // The manifest holds two 2011 totals: the 307 areas with unchanged codes, and
      // England and Wales as a whole. From model v8.1 every authority carries a 2011
      // baseline (the eleven formed since 2011 as the sum of their districts), so the
      // file covers England and Wales; before, only the 307 did.
      const withBaseline = distinctAreaCodes().filter((c) => areas[c][field].year === year).length;
      const census =
        year === 2011 && withBaseline === distinctAreaCodes().length
          ? manifest.englandAndWales[String(year)]
          : manifest.national[String(year)];
      expect(file.total, `${year} total`).toBe(census.total);
      for (const g of GROUP_KEYS) expect(file[g], `${year} ${g}`).toBe(census.groups[g]);
    }
  });

  it("the manifest matches the raw Census files when they are on disk", () => {
    const manifest = readManifest();
    if (!manifest) return;
    for (const f of manifest.files as Array<{ fileName: string; sha256: string }>) {
      const local = path.resolve("data/raw/census_ethnicity", f.fileName);
      if (!existsSync(local)) continue;
      const sha = createHash("sha256").update(readFileSync(local)).digest("hex");
      expect(sha, f.fileName).toBe(f.sha256);
    }
  });
});
