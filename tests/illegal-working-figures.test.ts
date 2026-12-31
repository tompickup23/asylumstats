/**
 * The illegal working figure record (src/lib/illegal-working-figures.ts): shape and
 * agreement with the marts it is built from, never a pinned figure.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FINDING_VIDEOS } from "../src/lib/finding-videos";
import mart from "../src/data/live/illegal-working-penalties.json";
import sites from "../data/canonical/ons_business/local-units-by-council.json";
import { BREAKDOWN_REGIONS, BREAKDOWN_YEAR, FIGURE_BASIS, OVERLAP_QUARTERS, RATE_FLOOR, breakdownPopulation, illegalWorkingFigures, rateKey, ratePer10kSites, visitsPer100k } from "../src/lib/illegal-working-figures";
import { loadEnforcement } from "../src/lib/illegal-working";
import localLatest from "../src/data/live/local-route-latest.json";
import { PENALTY_DEBT_COLLECTED } from "../src/lib/official-figures";

const set = illegalWorkingFigures();

describe("illegal working figure record", () => {
  it("draws visits and arrests by region, sector and year from the two notes, each with its own source", () => {
    const enforcement = loadEnforcement();
    const index = enforcement.regionYears.years.indexOf(BREAKDOWN_YEAR);
    const ukRegional = enforcement.regionYears.visits.find((r) => r.level === "uk")!;
    const ukSector = enforcement.sectorYears.visits.find((r) => r.level === "uk")!;
    const sectorIndex = enforcement.sectorYears.years.indexOf(BREAKDOWN_YEAR);
    expect(set.value("visitsRegionTotalLatest").value).toBe(ukRegional.values[index]);
    expect(set.value("visitsSectorTotalLatest").value).toBe(ukSector.values[sectorIndex]);
    expect(set.get("visitsRegionTotalLatest").source.title).not.toBe(set.get("visitsSectorTotalLatest").source.title);
    // England's regions, Scotland, Wales and Northern Ireland: never England or the UK row.
    const regions = set.series("visitsByRegionLatest").points;
    expect(regions.map((p) => p.label)).not.toContain("England");
    expect(regions.map((p) => p.label)).not.toContain("United Kingdom");
    expect(regions.length).toBe(12);
    const sectors = set.series("visitsBySectorLatest").points;
    expect(sectors.map((p) => p.label)).not.toContain("All sectors");
    // Years run from zero as published values, oldest first.
    const years = set.series("visitsByYear").points.map((p) => Number(p.label));
    expect(years).toEqual([...years].sort((a, b) => a - b));
    expect(years.at(-1)).toBe(BREAKDOWN_YEAR);
  });

  it("derives visits per 100,000 residents from Reg_01 populations that equal the sum of their councils'", () => {
    const areas = localLatest.areas as Array<{ regionName: string; countryName: string; population: number }>;
    for (const region of BREAKDOWN_REGIONS) {
      const councils = areas.filter((a) => a.regionName === region.name || a.countryName === region.name);
      expect(councils.length, region.name).toBeGreaterThan(0);
      expect(breakdownPopulation(region.name), region.name).toBe(councils.reduce((sum, a) => sum + a.population, 0));
    }
    const series = set.series("visitsPer100kByRegionLatest");
    expect(FIGURE_BASIS.visitsPer100kByRegionLatest).toBe("derived");
    expect(series.note).toMatch(/^Derived: /);
    for (const point of series.points) expect(point.value).toBe(visitsPer100k(point.label));
  });

  it("validates every record and names a basis for each non-rate key", () => {
    const keys = set.keys().filter((key) => !key.startsWith("rate."));
    expect(keys.sort()).toEqual(Object.keys(FIGURE_BASIS).sort());
    for (const key of set.keys()) {
      const source = set.get(key).source;
      expect(source.publisher.length, key).toBeGreaterThan(0);
      expect(source.table ?? source.page, key).toBeTruthy();
      expect(source.edition.length, key).toBeGreaterThan(0);
    }
  });

  it("agrees with the council mart it is read from", () => {
    const years = set.series("namedByListYear").points;
    expect(years.reduce((sum, p) => sum + p.value, 0)).toBe(set.value("namedAll").value);
    expect(years.map((p) => Number(p.label))).toEqual(mart.national.map((row) => row.year));
    const placedByArea = mart.areas.reduce((sum, a) => sum + a.named, 0);
    expect(set.value("placed").value).toBe(placedByArea);
    expect(set.value("placed").value).toBeLessThanOrEqual(set.value("namedFromSep2009").value);
    expect(set.value("namedFromSep2009").value).toBeLessThanOrEqual(set.value("namedAll").value);
  });

  it("draws no list year that has no list, and fills none", () => {
    const labels = set.series("namedByListYear").points.map((p) => Number(p.label));
    const gapYears = [];
    for (let y = labels[0]; y <= labels[labels.length - 1]; y += 1) if (!labels.includes(y)) gapYears.push(y);
    for (const y of gapYears) expect(set.series("namedByListYear").points.some((p) => p.label === String(y))).toBe(false);
    for (const p of set.series("namedByListYear").points) expect(p.value).toBeGreaterThan(0);
  });

  it("puts issued and collected over the same quarters, as two series with two sources", () => {
    const issued = set.series("cp02GrossOverlap");
    const collected = set.series("collectedByQuarter");
    expect(issued.points.map((p) => p.label)).toEqual(OVERLAP_QUARTERS);
    expect(collected.points.map((p) => p.label)).toEqual(OVERLAP_QUARTERS);
    expect(FIGURE_BASIS.cp02GrossOverlap).not.toBe(FIGURE_BASIS.collectedByQuarter);
    expect(issued.source.title).not.toBe(collected.source.title);
    const sum = collected.points.reduce((s, p) => s + p.value, 0) / 1_000_000;
    expect(Math.abs(sum - PENALTY_DEBT_COLLECTED.statedTotal)).toBeLessThanOrEqual(0.05 * OVERLAP_QUARTERS.length);
  });

  it("gives a rate only at or above the floor, and only from a council in both sources", () => {
    const codes = Object.keys(sites.units);
    expect(codes.length).toBe(new Set(mart.areas.map((a) => a.areaCode).concat(codes)).size);
    let given = 0;
    for (const code of codes) {
      const area = mart.areas.find((a) => a.areaCode === code);
      const named = area?.latestFourQuarters.named ?? 0;
      const rate = ratePer10kSites(code);
      if (named < RATE_FLOOR) expect(rate).toBeNull();
      else {
        given += 1;
        expect(rate).toBeCloseTo((named / (sites.units as Record<string, number>)[code]) * 10_000, 1);
      }
      expect(set.valueRecord(rateKey(code)).value).toBe(rate);
    }
    expect(given).toBeGreaterThan(0);
  });
});

const finding = (slug: string) => readFileSync(join(process.cwd(), "src/content/findings", `${slug}.md`), "utf8");
const frontmatter = (md: string, key: string) => md.match(new RegExp(`^${key}: "([^"]*)"`, "m"))?.[1];
const SLUGS = ["illegal-working-penalties-2008-2026", "illegal-working-penalties-issued-and-collected"];

describe("illegal working findings", () => {
  it("print the headline figure the record holds", () => {
    expect(frontmatter(finding(SLUGS[0]), "stat_value")).toBe(set.show("namedAll"));
    expect(frontmatter(finding(SLUGS[1]), "stat_value")).toBe(set.show("collectedStatedTotal", "short"));
  });

  it("carry no change between years, no collection rate and no link from a count to asylum seekers", () => {
    for (const slug of SLUGS) {
      const md = finding(slug);
      expect(md, slug).not.toMatch(/%|per cent|percent/i);
      expect(md, slug).not.toMatch(/collection rate|rate of collection|\bup \d|\bdown \d/i);
      for (const sentence of md.split(/(?<=[.!?])\s+/)) {
        if (/asylum seeker/i.test(sentence)) expect(sentence, slug).toMatch(/not|no /i);
      }
    }
  });

  it("keeps every anchor a component is placed at, in order", () => {
    // The registry imports .astro files, so it is read as text here.
    const registry = readFileSync(join(process.cwd(), "src/components/finding-inserts.ts"), "utf8");
    for (const slug of SLUGS) {
      const block = registry.slice(registry.indexOf(`"${slug}": [`));
      const anchors = [...block.slice(0, block.indexOf("]")).matchAll(/anchor: "([^"]+)"/g)].map((m) => ({ anchor: m[1] }));
      expect(anchors.length, slug).toBeGreaterThan(0);
      const md = finding(slug);
      let at = -1;
      for (const insert of anchors) {
        const next = md.indexOf(`<span id="${insert.anchor}"></span>`);
        expect(next, `${slug} #${insert.anchor}`).toBeGreaterThan(at);
        at = next;
      }
    }
  });
});

describe("the penalty map film", () => {
  const film = FINDING_VIDEOS["illegal-working-penalty-map"];
  it("shows figures that agree with the council mart for the lists it covers", () => {
    if (mart.source.latestList.periodEnd === film.periodEnd) {
      const gone = film.removedSince;
      expect(film.figures.placed - gone.count).toBe(mart.totals.placed);
      expect(film.figures.namedFromSep2009 - gone.count).toBe(mart.totals.namedFromSep2009);
      expect(film.figures.valuePlacedGbp - gone.valueGbp).toBeCloseTo(mart.totals.placedValue, 2);
    } else {
      expect(film.figures.placed).toBeLessThanOrEqual(mart.totals.placed);
    }
    expect(film.figures.valueShown).toBe(`£${(film.figures.valuePlacedGbp / 1e6).toFixed(1)}m`);
  });

  it("has a transcript with every figure it shows, and no dropped finale", () => {
    const text = film.transcript.flatMap((p) => p.lines).join(" ");
    expect(text).toContain(film.figures.placed.toLocaleString("en-GB"));
    expect(text).toContain(film.figures.namedFromSep2009.toLocaleString("en-GB"));
    expect(text).toContain(film.figures.valueShown);
    expect(text).not.toMatch(/licen[cs]e|sponsor|\b159\b|\b173\b/i);
    expect(film.uploadDate).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
