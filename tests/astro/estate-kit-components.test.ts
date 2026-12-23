// Renders the vendored Estate Kit's Astro wrappers through this site's Astro (the container
// API, in the "astro" vitest project), so the import paths and props a page will use are
// proved without putting a chart on a public page. Fixture figures only, from
// tests/helpers/estate-kit-fixtures.ts. Each chart must arrive with its source line and its
// table twin, and with no client script: the kit's wrappers ship none unless `actions` is set,
// except AreaMap, which since kit 0.10.0 loads one module, the map enhancer.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import AreaMap from "../../src/vendor/estate-kit/src/components/AreaMap.astro";
import PositionStrip from "../../src/vendor/estate-kit/src/components/PositionStrip.astro";
import RankedBars from "../../src/vendor/estate-kit/src/components/RankedBars.astro";
import StatTile from "../../src/vendor/estate-kit/src/components/StatTile.astro";
import ZeroBar from "../../src/vendor/estate-kit/src/components/ZeroBar.astro";
import { defineFigures, defineMapIndicators, useFigures } from "../../src/vendor/estate-kit/dist/src/index.js";
import { cspProblems, figures, square } from "../helpers/estate-kit-fixtures.js";

let container: Awaited<ReturnType<typeof AstroContainer.create>>;

beforeAll(async () => {
  useFigures(defineFigures(figures));
  container = await AstroContainer.create();
});

function expectChart(html: string, table: string) {
  expect(html).toContain('<figure class="ek-figure');
  expect(html).toContain("Fixture, not a published figure. Source: Fixture publisher, Fixture document, " + table);
  expect(html).toContain('<details class="ek-twin"');
  expect(html).toContain('<table class="ek-table">');
  expect(cspProblems(html)).toEqual([]);
}

describe("estate kit components render in this site's Astro", () => {
  it("ZeroBar", async () => {
    const html = await container.renderToString(ZeroBar, {
      props: { figure: "fx.visits.by_year", title: "Visits rose in each year shown", site: "asylumstats" }
    });
    expectChart(html, "Table 1");
  });

  it("StatTile", async () => {
    const html = await container.renderToString(StatTile, { props: { figure: "fx.penalties.total" } });
    expect(html).toContain('class="ek-stat');
    expect(html).toContain("2,500");
    expect(html).toContain("Table 3");
    expect(cspProblems(html)).toEqual([]);
  });

  it("RankedBars", async () => {
    const html = await container.renderToString(RankedBars, {
      props: {
        site: "asylumstats",
        rows: [{ figure: "fx.sector.food" }, { figure: "fx.sector.retail" }, { figure: "fx.sector.unknown" }],
        classLabel: "sectors",
        basis: "Visits by sector of the business visited"
      }
    });
    expectChart(html, "Table 4");
  });

  it("PositionStrip", async () => {
    const html = await container.renderToString(PositionStrip, {
      props: {
        site: "asylumstats", figure: "fx.rate.delta", distribution: "fx.rate.class", place: "Delta",
        classLabel: "fixture areas", basis: "Visits per 100,000 residents"
      }
    });
    expectChart(html, "Table 5");
  });

  it("AreaMap", async () => {
    const html = await container.renderToString(AreaMap, {
      props: {
        site: "asylumstats", id: "fixture-map", title: "Visit rates differ between areas",
        description: "Each area shaded by its fixture visit rate.",
        areas: [square("X00000001", "Area A", -2.6, 53.4), square("X00000002", "Area B", -2.1, 53.4)],
        links: { X00000001: "/places/a/", X00000002: "/places/b/" },
        registry: defineMapIndicators({
          visitRate: { kind: "fixed", label: "Visits per 100,000 residents", unit: "rate", breaks: [2, 5, 10, 20] }
        }),
        indicator: "visitRate", modeData: "fixed",
        values: { X00000001: "fx.map.a", X00000002: "fx.map.b" },
        boundaryCredit: "Fixture boundaries.", notDrawn: "nothing outside the two fixture areas."
      }
    });
    const script = /<script type="module" src="[^"]*AreaMap\.astro[^"]*"><\/script>/g;
    expect(html.match(script)).toHaveLength(1);
    expectChart(html.replace(script, ""), "Table 5");
    // AreaMap opens its table by default.
    expect(html).toMatch(/<details class="ek-twin"[^>]* open/);
  });
});
