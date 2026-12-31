/**
 * The Estate Kit forms on the main pages (31 December 2026): the quarterly support series on
 * place pages and /compare/ (kit Line), a place's value within every UK council (kit
 * PositionStrip) and the national series on /routes/ (kit Line).
 *
 * Shape and agreement only, never a pinned figure: every strip's value is the council's own
 * value in the live data, every class holds each council once, and every chart is drawn with
 * no CSV download and with a link to its publication. The last block reads the built pages
 * and skips until a build exists.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getAreaTrendSummary } from "../src/lib/area-series";
import {
  BENCHMARKS, benchmarkClassKey, benchmarkFigures, benchmarkValueKey, hasBenchmark, reg02Source,
  supportSeriesSource, supportTrendFigures, supportTrendKey
} from "../src/lib/place-kit";
import { loadLocalRouteLatest } from "../src/lib/route-data";
import { routeLineFigures } from "../src/lib/routes-kit";

const ROOT = process.cwd();
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const areas = loadLocalRouteLatest().areas;

describe("place strips: figures", () => {
  const set = benchmarkFigures();
  const valueOf = { supported: "supportedAsylum", rate: "supportedAsylumRate", contingency: "contingencyAccommodation" } as const;

  it("gives every council its own published value, never a filled one", () => {
    for (const benchmark of BENCHMARKS) {
      for (const area of areas) {
        const published = area[valueOf[benchmark.id]];
        expect(hasBenchmark(benchmark.id, area.areaCode), `${benchmark.id} ${area.areaName}`).toBe(typeof published === "number");
        if (typeof published === "number") expect(set.value(benchmarkValueKey(benchmark.id, area.areaCode)).value).toBe(published);
      }
    }
  });

  it("holds each council once in each class, with the same source as its value", () => {
    for (const benchmark of BENCHMARKS) {
      const members = set.series(benchmarkClassKey(benchmark.id));
      const codes = members.points.map((point) => point.label);
      expect(new Set(codes).size).toBe(codes.length);
      expect(codes.length).toBe(areas.filter((area) => typeof area[valueOf[benchmark.id]] === "number").length);
      expect(members.source).toEqual(reg02Source());
    }
  });

  it("cites the held Home Office release and its table", () => {
    const source = reg02Source();
    expect(source.publisher).toBe("Home Office");
    expect(source.table).toMatch(/table Reg_02$/);
    expect(source.url).toMatch(/^https:\/\/www\.gov\.uk\//);
  });
});

describe("quarterly support series: figures", () => {
  it("draws the series the page's own summary reads, point for point", () => {
    const codes = areas.slice(0, 40).map((area) => area.areaCode);
    const set = supportTrendFigures(codes);
    for (const code of codes) {
      const trend = getAreaTrendSummary(code);
      if (!trend) {
        expect(set.keys()).not.toContain(supportTrendKey(code));
        continue;
      }
      expect(set.series(supportTrendKey(code)).points.map((point) => point.value)).toEqual(trend.points.map((point) => point.value));
    }
  });

  it("names the workbook the series is read from", () => {
    const source = supportSeriesSource();
    expect(source.title.length).toBeGreaterThan(10);
    expect(source.url).toMatch(/^https:\/\//);
    expect(source.edition).toMatch(/^published \d{1,2} [A-Z][a-z]+ \d{4}$/);
  });
});

describe("kit forms on the main pages: in the templates", () => {
  const card = read("src/components/kit/LineCard.astro");
  const place = read("src/pages/places/[slug].astro");

  it("draws no CSV download", () => {
    expect(card).toMatch(/<Line\b[^>]*csv=\{false\}/);
    for (const tag of place.match(/<PositionStrip\b[\s\S]*?\n\s*\/>/g) ?? []) expect(tag).toMatch(/csv=\{false\}/);
  });

  it("links each chart's publication from its figure record", () => {
    expect(card).toMatch(/<a href=\{source\.url\}/);
    expect(place).toMatch(/<a href=\{reg02Source\(\)\.url\}/);
  });

  it("no longer draws the site's own trend chart or strip on a place page", () => {
    expect(place).not.toMatch(/<TrendChart\b|<BenchmarkStrip\b/);
  });
});

describe("routes line charts: figures", () => {
  it("draws no series with a single point", () => {
    const set = routeLineFigures();
    for (const key of set.keys()) expect(set.series(key).points.length, key).toBeGreaterThan(1);
  });
});

const BUILT = ["dist/places/birmingham/index.html", "dist/compare/index.html", "dist/routes/index.html"];
describe.skipIf(!BUILT.every((file) => existsSync(join(ROOT, file))))("kit forms on the main pages: built", () => {
  const figures = (file: string) => read(file).match(/<figure class="ek-figure[\s\S]*?<\/figure>/g) ?? [];

  it("gives every kit chart a table and a source line, and no download", () => {
    for (const file of BUILT) {
      const found = figures(file);
      expect(found.length, file).toBeGreaterThan(0);
      for (const figure of found) {
        expect(figure, file).toMatch(/<details class="ek-twin"/);
        expect(figure, file).toMatch(/class="ek-source"/);
      }
    }
    for (const file of ["dist/places/birmingham/index.html", "dist/compare/index.html"]) {
      for (const figure of figures(file)) expect(figure, file).not.toMatch(/ek-csv|text\/csv/);
    }
  });

  it("draws no one-point line chart on /routes/", () => {
    const charts = read("dist/routes/index.html").match(/<svg class="trend-chart[\s\S]*?<\/svg>/g) ?? [];
    for (const chart of charts) expect((chart.match(/<circle/g) ?? []).length).toBeGreaterThan(1);
  });
});
