// Proves the Estate Kit forms the illegal working section needs render from this site's
// vendored copy (src/vendor/estate-kit, see src/vendor/README.md), from small fixture
// figures, with a source line and a table twin, and with nothing the site's CSP would block.
// The fixture figures are in tests/helpers/estate-kit-fixtures.ts.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  areaMap,
  captionFor,
  defineFigures,
  defineMapIndicators,
  positionStrip,
  rankedBars,
  statTile,
  statTileParts,
  zeroBar
} from "../src/vendor/estate-kit/dist/src/index.js";
import { cspProblems, figures, square } from "./helpers/estate-kit-fixtures.js";

const set = defineFigures(figures);

function expectSourcedWithTwin(out: { svg: string; table: string; caption: string }, table: string) {
  expect(out.caption).toContain("Source: Fixture publisher, Fixture document");
  expect(out.caption).toContain(table);
  expect(out.caption).toMatch(/^Fixture, not a published figure\./);
  expect(out.svg).toContain("Fixture publisher");
  expect(out.table).toContain('<table class="ek-table">');
  expect(out.table).toContain("<tfoot>");
  expect(cspProblems(out.svg + out.table)).toEqual([]);
}

describe("estate kit forms render from the vendored copy", () => {
  it("captionFor collapses a shared source and marks fixture data", () => {
    const caption = captionFor([set.get("fx.sector.food"), set.get("fx.sector.retail")]);
    expect(caption).toBe("Fixture, not a published figure. Source: Fixture publisher, Fixture document, Table 4, December 2026.");
    expect(caption.match(/Fixture document/g)).toHaveLength(1);
    expect(set.caption(["fx.sector.food", "fx.penalties.total"])).toMatch(/^.*Sources: .*Table 4.*; .*Table 3/);
  });

  it("zeroBar draws one series from zero, with its source and table twin", () => {
    const out = zeroBar({ set, figure: "fx.visits.by_year", title: "Visits rose in each year shown", site: "asylumstats" });
    expectSourcedWithTwin(out, "Table 1");
    // Since 0.8.0 the inline chart is a pair of drawings: count each one, not the pair.
    expect(out.drawings!.desk.svg.match(/data-ek-bar=""/g)).toHaveLength(4);
    expect(out.drawings!.phone.svg.match(/data-ek-bar=""/g)).toHaveLength(4);
    expect(out.table).toContain("<th scope=\"row\">2024</th>");
  });

  it("zeroBar has no gap: a null point is refused and a left out period simply closes up", () => {
    expect(() =>
      defineFigures({
        "fx.gappy": { ...figures["fx.arrests.by_year"], points: [{ label: "2021", value: 40 }, { label: "2022", value: null }, { label: "2023", value: 95 }] }
      })
    ).toThrow(/point 1 needs a finite value/);
    const out = zeroBar({ set, figure: "fx.arrests.by_year", site: "asylumstats" });
    // Three bars in three equal slots: nothing marks where 2022 would be.
    expect(out.drawings!.desk.svg.match(/data-ek-bar=""/g)).toHaveLength(3);
    expect(out.drawings!.phone.svg.match(/data-ek-bar=""/g)).toHaveLength(3);
    expect(out.table).not.toContain("2022");
  });

  it("zeroBar has no shared scale across two panels: two calls scale independently", () => {
    const a = zeroBar({ set, figure: "fx.visits.by_year", site: "asylumstats" });
    const b = zeroBar({ set, figure: "fx.arrests.by_year", site: "asylumstats" });
    const tallest = (svg: string) =>
      Math.max(...[...svg.matchAll(/data-base="([\d.]+)" data-end="([\d.]+)"/g)].map((m) => Number(m[1]) - Number(m[2])));
    // 600 and 130 draw to the same height, so two panels side by side would not compare.
    expect(Math.abs(tallest(a.svg) - tallest(b.svg))).toBeLessThan(1);
  });

  it("statTile gives the checked strings and an SVG for cards", () => {
    const parts = statTileParts({ set, figure: "fx.penalties.total" }, set);
    expect(parts.value).toBe("2,500");
    expect(parts.caption).toContain("Table 3");
    expect(() => statTileParts({ set, figure: "fx.penalties.value" }, set)).toThrow(/perspective/);
    const money = statTileParts({ set, figure: "fx.penalties.value", perspective: "about {fx.penalties.total} penalties in all" }, set);
    expect(money.perspective).toContain("2,500");
    const out = statTile({ set, figure: "fx.penalties.total", site: "asylumstats" });
    expect(out.caption).toContain("Table 3");
    expect(cspProblems(out.svg)).toEqual([]);
  });

  it("rankedBars keeps caller order and draws a sourced null as Unknown", () => {
    const out = rankedBars({
      set, site: "asylumstats", title: "Food and drink businesses were visited ahead of retail",
      rows: [{ figure: "fx.sector.food" }, { figure: "fx.sector.retail" }, { figure: "fx.sector.carwash" }, { figure: "fx.sector.unknown" }],
      classLabel: "sectors", basis: "Visits by sector of the business visited"
    });
    expectSourcedWithTwin(out, "Table 4");
    expect(out.table.indexOf("Food and drink")).toBeLessThan(out.table.indexOf("Car washes"));
    expect(out.table).toContain("Unknown");
  });

  it("positionStrip places one area within its class", () => {
    const out = positionStrip({
      set, site: "asylumstats", figure: "fx.rate.delta", distribution: "fx.rate.class", place: "Delta",
      classLabel: "fixture areas", basis: "Visits per 100,000 residents"
    });
    expectSourcedWithTwin(out, "Table 5");
    expect(out.svg).toContain("6.5");
  });

  it("areaMap draws lon/lat areas with native links, an area with no figure kept apart and a full table", () => {
    const registry = defineMapIndicators({
      visitRate: { kind: "fixed", label: "Visits per 100,000 residents", unit: "rate", breaks: [2, 5, 10, 20] }
    });
    const out = areaMap({
      set, site: "asylumstats", id: "fixture-map", title: "Visit rates differ between areas",
      description: "Each area shaded by its fixture visit rate.",
      areas: [square("X00000001", "Area A", -2.6, 53.4), square("X00000002", "Area B", -2.1, 53.4), square("X00000003", "Area C", -2.6, 53.9)],
      links: { X00000001: "/places/a/", X00000002: "/places/b/", X00000003: "/places/c/" },
      registry, indicator: "visitRate", modeData: "fixed",
      values: { X00000001: "fx.map.a", X00000002: "fx.map.b", X00000003: "fx.map.c" },
      boundaryCredit: "Fixture boundaries.", notDrawn: "nothing outside the three fixture areas."
    });
    expectSourcedWithTwin(out, "Table 5");
    expect(out.svg).toContain('href="/places/b/"');
    expect(out.table).toContain("No figure");
    expect(out.caption).toContain("Not drawn:");
    // A count cannot be a fixed map class: the kit wants a rate, percent, index or money.
    expect(() => defineMapIndicators({ bad: { kind: "fixed", label: "Visits", unit: "count" as never, breaks: [1, 2, 3] } })).toThrow();
  });

  it("global.css carries the kit's map ramp as vendored, in light and dark: without it a map draws black", () => {
    const names = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8").match(/--map-(?:[1-7]|na): [^;]+;/g);
    const site = names("../src/styles/global.css");
    expect(site).toHaveLength(24);
    expect(site).toEqual(names("../src/vendor/estate-kit/generated/sites/asylumstats.css"));
  });
});
