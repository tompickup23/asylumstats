import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildLeagueCsv, getLeagueTable } from "../src/lib/league-tables";
import { FAIR_SHARE_SLUG, fairShareDenominators } from "../src/lib/league-tables/fair-share";
import { latestRegionalEdition } from "../src/lib/regional-history";
import { heldReleases } from "../src/lib/release-change";
import { loadLocalRouteLatest } from "../src/lib/route-data";
import { buildPlacePath } from "../src/lib/site-identity";

/**
 * The fair share table (register row R745): each council's share of the UK's people on
 * asylum support beside its share of the UK population. Every check recomputes from the
 * loader and the Reg_01 UK row; no figure from one release is typed here.
 */
const t = getLeagueTable(FAIR_SHARE_SLUG)!;
const { areas, snapshotDate } = loadLocalRouteLatest();
const byCode = new Map(areas.map((a) => [a.areaCode, a]));
const uk = latestRegionalEdition().areas["United Kingdom"];
const held = heldReleases()[0];
const d = fairShareDenominators();
const num = (v: unknown) => v as number;

describe("fair share table", () => {
  it("is registered and dated to the same edition as its UK row and held raw column", () => {
    expect(t).toBeDefined();
    expect(t.source.asAt).toBe(snapshotDate);
    expect(latestRegionalEdition().snapshotDate).toBe(snapshotDate);
    expect(held.snapshotDate).toBe(snapshotDate);
  });

  it("lists every area in the Home Office table exactly once, each linked to its place page", () => {
    expect(t.rows.length).toBe(areas.length);
    expect(new Set(t.rows.map((r) => r.areaCode))).toEqual(new Set(areas.map((a) => a.areaCode)));
    for (const row of t.rows) expect(row.href).toBe(buildPlacePath(byCode.get(row.areaCode)!));
  });

  it("uses the published UK row as the denominator and carries it on every row", () => {
    expect(d.ukSupported).toBe(uk.supportedAsylum);
    expect(d.ukPopulation).toBe(uk.population);
    for (const row of t.rows) {
      expect(row.cells.ukSupported).toBe(uk.supportedAsylum);
      expect(row.cells.ukPopulation).toBe(uk.population);
    }
  });

  it("reconciles the UK row with the sum of the councils, and says so whatever the gap", () => {
    const withheld = new Set(d.withheld);
    expect(d.sumSupported).toBe(areas.filter((a) => !withheld.has(a.areaCode)).reduce((s, a) => s + a.supportedAsylum, 0));
    expect(d.sumPopulation).toBe(areas.reduce((s, a) => s + a.population, 0));
    const text = t.counts.join(" ");
    for (const [published, summed] of [[d.ukSupported, d.sumSupported], [d.ukPopulation, d.sumPopulation]]) {
      if (published === summed) expect(text).toContain(`${published.toLocaleString("en-GB")}, is exactly the sum of the councils`);
      else expect(text).toContain(`the councils sum to ${summed.toLocaleString("en-GB")}`);
    }
    // Withheld cells are the only reason the UK row can exceed the councils' sum of support.
    if (withheld.size === 0) expect(d.sumSupported).toBeLessThanOrEqual(d.ukSupported);
  });

  it("shows a zero only where the raw Reg_02 cell is a published zero, and a withheld cell as null", () => {
    for (const row of t.rows) {
      const raw = held.areas[row.areaCode];
      expect(raw, row.areaCode).toBeDefined();
      if (raw.supportedAsylum === null) {
        expect(row.cells.supported).toBeNull();
        expect(row.cells.supportShare).toBeNull();
        expect(row.cells.ratio).toBeNull();
      } else {
        expect(row.cells.supported).toBe(raw.supportedAsylum);
        expect(row.cells.supported).toBe(byCode.get(row.areaCode)!.supportedAsylum);
      }
      expect(row.cells.population).toBe(byCode.get(row.areaCode)!.population);
    }
  });

  it("gives both shares to two decimal places of a percent, from the count over the UK row", () => {
    for (const row of t.rows) {
      const a = byCode.get(row.areaCode)!;
      expect(num(row.cells.populationShare)).toBe(Math.round((a.population / uk.population!) * 10000) / 100);
      if (row.cells.supported !== null) {
        expect(num(row.cells.supportShare)).toBe(Math.round((a.supportedAsylum / uk.supportedAsylum) * 10000) / 100);
      }
    }
  });

  it("has shares that sum to 100% within rounding against the denominator used", () => {
    const tolerance = 0.005 * t.rows.length + 1e-9;
    const support = t.rows.reduce((s, r) => s + (num(r.cells.supportShare) ?? 0), 0);
    const population = t.rows.reduce((s, r) => s + num(r.cells.populationShare), 0);
    expect(Math.abs(support - (d.sumSupported / d.ukSupported) * 100)).toBeLessThanOrEqual(tolerance);
    expect(Math.abs(population - (d.sumPopulation / d.ukPopulation) * 100)).toBeLessThanOrEqual(tolerance);
    if (d.sumSupported === d.ukSupported) expect(Math.abs(support - 100)).toBeLessThanOrEqual(tolerance);
    if (d.sumPopulation === d.ukPopulation) expect(Math.abs(population - 100)).toBeLessThanOrEqual(tolerance);
  });

  it("gives a ratio equal to the share of supported people divided by the share of population", () => {
    for (const row of t.rows) {
      if (row.cells.supported === null) continue;
      const a = byCode.get(row.areaCode)!;
      const ratio = (a.supportedAsylum / uk.supportedAsylum) / (a.population / uk.population!);
      expect(num(row.cells.ratio)).toBe(Math.round(ratio * 100) / 100);
    }
  });

  it("is in order of the ratio, largest first, with no rank column", () => {
    const ratios = t.rows.map((r) => r.cells.ratio).filter((v): v is number => v !== null);
    expect(ratios).toEqual([...ratios].sort((a, b) => b - a));
    expect(t.columns.some((c) => c.kind === "rank")).toBe(false);
    expect(t.rateRank).toBeUndefined();
  });

  it("names the basis of every column: counts published, shares and the ratio derived from named inputs", () => {
    for (const column of t.columns) {
      expect(column.basis, column.key).toBeDefined();
      if (column.kind === "count") expect(column.basis!.basis).toBe("published");
      else {
        expect(column.basis!.basis).toBe("derived");
        expect(column.basis!.basis === "derived" && column.basis!.from.length).toBeGreaterThan(10);
      }
    }
  });

  it("says what each number counts and which population estimates", () => {
    const text = t.counts.join(" ");
    expect(text).toMatch(/last day of the quarter/);
    expect(text).toMatch(/Reg_02/);
    expect(text).toMatch(/Reg_01/);
    expect(text).toMatch(/mid-year estimates/);
    expect(text).toMatch(/1\.00|ratio/);
  });

  it("uses no blaming or league language in anything a reader sees", () => {
    const text = [t.title, t.seoTitle, t.seoDescription, t.answer, t.summary, t.figureLabel, ...t.counts, ...t.notes, ...t.columns.map((c) => c.label + c.counts)].join(" ");
    expect(text).not.toMatch(/\b(worst|best|failing|burden|overrun|swamped|too many|shirk\w*|dodg\w*|ranked|league)\b/i);
  });

  it("writes a CSV with every row and the four inputs beside the shares and ratio", () => {
    const lines = buildLeagueCsv(t).trim().split("\n");
    expect(lines.length).toBe(areas.length + 1);
    for (const label of t.columns.map((c) => c.label)) expect(lines[0]).toContain(label);
  });
});

const DIST = resolve(import.meta.dirname ?? __dirname, "../dist");
describe.skipIf(!existsSync(join(DIST, "tables", FAIR_SHARE_SLUG, "index.html")))("fair share table in the built site", () => {
  it("prints the reconciliation and the worked example on the page", () => {
    const html = readFileSync(join(DIST, "tables", FAIR_SHARE_SLUG, "index.html"), "utf8");
    expect(html).toContain(d.ukSupported.toLocaleString("en-GB"));
    expect(html).toContain(d.ukPopulation.toLocaleString("en-GB"));
    expect(html).toMatch(/The working, for every row/);
    expect(html).toMatch(/Derived by this site from/);
  });
});
