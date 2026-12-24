import { describe, expect, it } from "vitest";
import { line } from "../src/vendor/estate-kit/dist/src/index.js";
import { buildSmallBoatNationalities } from "../scripts/lib/small-boat-nationalities.mjs";
import dashboard from "../src/data/live/route-dashboard.json";
import {
  barKeys,
  boatNationalityFigures,
  boatNationalitySummary,
  boatNationalityTable,
  leaderSentence,
  lineKeys,
  loadBoatNationalities,
  MAX_LINES,
  summariseBoatNationalities,
  type BoatNationalityMart
} from "../src/lib/small-boat-nationalities";

const mart = loadBoatNationalities();
const summary = boatNationalitySummary();
const add = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe("small boat nationalities mart", () => {
  it("has one value a quarter for every nationality, adding up to the totals", () => {
    expect(new Set(mart.nationalities.map((n) => n.name)).size).toBe(mart.nationalities.length);
    for (const n of mart.nationalities) expect(n.values, n.name).toHaveLength(mart.quarters.length);
    mart.quarters.forEach((quarter, i) => expect(add(mart.nationalities.map((n) => n.values[i])), quarter).toBe(mart.totals[i]));
  });

  it("agrees with the small boat series the route dashboard already publishes, year by year", () => {
    const family = dashboard.routeFamilies.find((f) => f.id === "small_boats")!;
    expect(family.series.length).toBe(summary.years.length);
    for (const y of summary.years) {
      expect(family.series.find((p) => p.periodEnd?.startsWith(y.year))?.value, y.year).toBe(y.total);
    }
  });

  it("carries the edition the dashboard's illegal entry figures carry, with its hash and sheet", () => {
    const entry = dashboard.sources.find((s) => s.source_id === "illegal_entry_routes")!;
    expect(mart.source.sourceUrl).toBe(entry.source_url);
    expect(mart.source.attachmentUrl).toBe(entry.attachment_url);
    expect(mart.source.releaseDate).toBe(entry.release_date);
    expect(mart.source.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(mart.source.sheet).toBe("Data_IER_D01");
    expect(mart.scope).toBe("route_specific");
  });

  it("keeps the labels that name no country, and never as the largest", () => {
    const unnamed = mart.nationalities.filter((n) => !n.namesCountry).map((n) => n.name);
    expect(unnamed).toContain("Not currently recorded");
    for (const y of summary.years) for (const row of y.ranked) expect(unnamed).not.toContain(row.name);
  });
});

describe("the transform's checks", () => {
  const row = (Nationality: string, detections: unknown, Quarter = "2024 Q1") => ({
    Quarter, "Method of entry": "Small boat arrivals", Nationality, Region: "Somewhere", "Number of detections": detections
  });
  const build = (rows: unknown[], total: number, quarters = ["2024 Q1"]) =>
    buildSmallBoatNationalities({ rows, quarters, totalForQuarter: () => total, source: {} } as never);

  it("accepts rows that add up, and refuses a total that differs", () => {
    expect(build([row("A", "1,200"), row("B", 3)], 1203).totals).toEqual([1203]);
    expect(() => build([row("A", 2)], 3)).toThrow(/add up to 2, the small boat total is 3/);
  });

  it("refuses a blank nationality, a count it cannot read and a missing quarter", () => {
    expect(() => build([row("", 2)], 2)).toThrow(/cannot be read/);
    expect(() => build([row("A", "")], 0)).toThrow(/cannot be read/);
    expect(() => build([row("A", 1)], 1, ["2024 Q1", "2024 Q3"])).toThrow(/not continuous/);
  });
});

describe("the charts' rules", () => {
  it("draws complete years only, and only nationalities that led one", () => {
    const set = boatNationalityFigures();
    const leaders = new Set(summary.completeYears.map((y) => y.ranked[0].name));
    expect(lineKeys(summary).length).toBeLessThanOrEqual(MAX_LINES);
    for (const key of lineKeys(summary)) {
      const figure = set.series(key);
      expect(leaders.has(figure.name!)).toBe(true);
      expect(figure.points.map((p) => p.label)).toEqual(summary.completeYears.map((y) => y.year));
    }
  });

  it("prints every line's name and latest figure whole", () => {
    const out = line({ set: boatNationalityFigures(), series: lineKeys(summary), site: "asylumstats", titlePlacement: "html", sourcePlacement: "html" });
    expect(out.svg).not.toContain("…");
  });

  it("bars add up to the latest four quarters", () => {
    const set = boatNationalityFigures();
    expect(add(barKeys(summary).map((key) => set.value(key).value))).toBe(add(mart.totals.slice(-4)));
  });

  it("each year's table column adds up to its total", () => {
    const { rows, columns } = boatNationalityTable(summary);
    columns.forEach((_, i) => expect(add(rows.slice(0, -1).map((r) => r.values[i]))).toBe(rows.at(-1)!.values[i]));
  });

  // Invented data: five leaders in six years, and a seventh year cut short.
  const names = ["A", "B", "C", "D", "E"];
  const years = [2001, 2002, 2003, 2004, 2005, 2006];
  const fake = (leaderOf: (year: number) => string): BoatNationalityMart => {
    const quarters = [...years.flatMap((y) => [1, 2, 3, 4].map((q) => `${y} Q${q}`)), "2007 Q1"];
    const nationalities = names.map((name, n) => ({
      name, region: "Somewhere", namesCountry: true,
      values: quarters.map((q) => (leaderOf(Number(q.slice(0, 4))) === name ? 100 + n : 1))
    }));
    return { ...mart, quarters, nationalities, totals: quarters.map((_, i) => add(nationalities.map((x) => x.values[i]))) };
  };

  it("falls back to the largest by total when more have led than the kit can draw", () => {
    const s = summariseBoatNationalities(fake((y) => names[(y - 2001) % 5]));
    expect(s.linesCut).toBe(true);
    expect(s.lines).toHaveLength(MAX_LINES);
    expect(s.lines).toContain("A"); // led twice
    expect(s.lines).not.toContain("B"); // the smallest total of the five
    expect(s.partYear?.year).toBe("2007");
    expect(leaderSentence(s)).toContain("changed five times since 2001, and in 2006 it was A");
  });

  it("words no change and one change", () => {
    expect(leaderSentence(summariseBoatNationalities(fake(() => "C")))).toContain("has been C in every year from 2001 to 2006");
    expect(leaderSentence(summariseBoatNationalities(fake((y) => (y < 2004 ? "C" : "D"))))).toContain("changed once since 2001");
  });
});
