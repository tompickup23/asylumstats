import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  getLeagueTables, buildLeagueCsv, competitionRanks, tablePath, tableCsvPath, POPULATION_FLOOR, LOW_SUPPORT_THRESHOLD, TABLES_HUB
} from "../src/lib/league-tables";
import { rankNotes } from "../src/lib/league-tables/page";
import { loadLocalRouteLatest } from "../src/lib/route-data";
import { buildPlacePath } from "../src/lib/site-identity";
import { descriptionWidth, titleWidth, DESCRIPTION_LIMIT_PX, TITLE_LIMIT_PX } from "../src/lib/serp";

/**
 * The /tables/ pages list every council in the Home Office local authority table. They
 * are checked against the loader, never against typed figures: a pinned release value
 * fails the next refresh and parks the data (two did for nine days in October 2026).
 */
const tables = getLeagueTables();
const areas = loadLocalRouteLatest().areas;
const byCode = new Map(areas.map((a) => [a.areaCode, a]));
const table = (slug: string) => tables.find((t) => t.slug === slug)!;
const DASH = /[–—]|\s-\s|&mdash;|&ndash;/;
const MONEY_SLUGS = [
  "asylum-dispersal-grant-by-council", "council-asylum-spending-and-grants", "refugee-scheme-grants-by-council",
  "unaccompanied-asylum-seeking-children-grants-by-council"
];
const HOMELESSNESS_SLUG = "homelessness-after-asylum-support-by-council";
const CHANGE_SLUG = "asylum-support-change-by-council";
/** Tables that offer no download: the money tables, and the two added on 31 December 2026 until Tom says otherwise. */
const NO_DOWNLOAD = [...MONEY_SLUGS, HOMELESSNESS_SLUG, CHANGE_SLUG];

describe("league tables registry", () => {
  it("has the twelve tables, with unique slugs", () => {
    expect(tables.map((t) => t.slug).sort()).toEqual([
      "asylum-dispersal-grant-by-council", "asylum-hotels-by-council", "asylum-seekers-by-council", "asylum-support-change-by-council",
      "asylum-support-share-by-council", "asylum-ukraine-afghan-by-council", "council-asylum-spending-and-grants",
      "councils-with-no-asylum-seekers", "homelessness-after-asylum-support-by-council", "illegal-working-penalties-by-council", "refugee-scheme-grants-by-council", "unaccompanied-asylum-seeking-children-grants-by-council"
    ]);
  });

  it("fits the hub title and description in what Google renders", () => {
    expect(titleWidth(TABLES_HUB.title)).toBeLessThanOrEqual(TITLE_LIMIT_PX);
    expect(descriptionWidth(TABLES_HUB.description)).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
  });

  for (const t of tables) {
    describe(t.slug, () => {
      it("fits its title and description in what Google renders", () => {
        expect(titleWidth(t.seoTitle), t.seoTitle).toBeLessThanOrEqual(TITLE_LIMIT_PX);
        expect(descriptionWidth(t.seoDescription), t.seoDescription).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
      });

      it("uses no dashes and no unfilled values in anything generated", () => {
        const text = JSON.stringify({ ...t, rows: undefined }) + rankNotes(t).join(" ");
        expect(text).not.toMatch(DASH);
        expect(text).not.toMatch(/undefined|NaN|null%|\[object/);
      });

      it("puts every council in the table once, each linked to a place page that exists for it, or marked as a county council", () => {
        const codes = t.rows.map((r) => r.areaCode);
        expect(new Set(codes).size).toBe(codes.length);
        for (const row of t.rows) {
          if (row.rowKind === "county") {
            // No county pages: the row is unlinked, English, and its region is one of its districts'.
            expect(row.href).toBeNull();
            expect(row.areaCode).toMatch(/^E10/);
            expect(row.countryName).toBe("England");
            expect(areas.some((a) => a.regionName === row.regionName)).toBe(true);
            continue;
          }
          const area = byCode.get(row.areaCode);
          expect(area, row.areaCode).toBeDefined();
          expect(row.href).toBe(buildPlacePath(area!));
          expect(row.regionName).toBe(area!.regionName);
          expect(row.countryName).toBe(area!.countryName);
        }
      });

      it("dates and sources the table", () => {
        expect(t.source.url).toMatch(/^https:\/\//);
        if (MONEY_SLUGS.includes(t.slug)) {
          // Read from their own publications: each names its line and Dataset, never Reg_02.
          expect(t.source.line).toBeTruthy();
          expect(t.source.datasetNode).toBeTruthy();
          expect(t.source.asAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        } else if (t.slug === HOMELESSNESS_SLUG) {
          // MHCLG's statutory homelessness tables, dated by the quarter's last day.
          expect(t.source.publisher).toBe("Ministry of Housing, Communities and Local Government");
          expect(t.source.line).toMatch(/Statutory homelessness: detailed local authority-level tables/);
          expect(t.source.datasetNode).toBeTruthy();
          expect(t.source.asAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        } else if (t.slug === "illegal-working-penalties-by-council") {
          expect(t.source.publisher).toBe("Home Office");
          // The named employer lists, not Reg_02: dated by the latest list's period.
          expect(t.source.line).toMatch(/Illegal working civil penalties for UK employers/);
          expect(t.source.asAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        } else {
          expect(t.source.publisher).toBe("Home Office");
          expect(t.source.table).toMatch(/^Reg_02/);
          expect(t.source.asAt).toBe(loadLocalRouteLatest().snapshotDate);
        }
        expect(t.answer).toMatch(/\d/);
        // The council money tables and the two newest tables offer no download; every other table has its file.
        expect(t.csvPath).toBe(NO_DOWNLOAD.includes(t.slug) ? null : tableCsvPath(t.slug));
      });

      it("is in its default order, nulls last", () => {
        const key = t.defaultSort.key;
        const values = t.rows.map((r) => r.cells[key] as number | null);
        const present = values.filter((v): v is number => v !== null);
        const sorted = [...present].sort((a, b) => (t.defaultSort.direction === "descending" ? b - a : a - b));
        expect(present).toEqual(sorted);
        expect(values.slice(present.length).every((v) => v === null)).toBe(true);
      });

      it("writes a CSV with one line per row, blank where nothing was published", () => {
        const lines = buildLeagueCsv(t).trim().split("\n");
        expect(lines.length).toBe(t.rows.length + 1);
        expect(lines.join("\n")).not.toMatch(/Not published|undefined|NaN/);
      });

      it("links related tables that exist", () => {
        for (const slug of t.related) expect(tables.some((other) => other.slug === slug), slug).toBe(true);
        expect(tablePath(t.slug)).toBe(`/tables/${t.slug}/`);
      });
    });
  }
});

describe("people on asylum support by council", () => {
  const t = table("asylum-seekers-by-council");

  it("lists every council in the Home Office table exactly once", () => {
    expect(t.rows.length).toBe(areas.length);
    expect(new Set(t.rows.map((r) => r.areaCode))).toEqual(new Set(areas.map((a) => a.areaCode)));
  });

  it("carries the loader's value in every cell", () => {
    for (const row of t.rows) {
      const a = byCode.get(row.areaCode)!;
      expect(row.cells).toMatchObject({
        supported: a.supportedAsylum, rate: a.supportedAsylumRate, dispersal: a.dispersalAccommodation,
        contingency: a.contingencyAccommodation, initial: a.initialAccommodation, other: a.otherAccommodation,
        subsistence: a.subsistenceOnly, population: a.population
      });
    }
  });

  it("ranks by number with shared ranks for ties, recomputed here", () => {
    for (const row of t.rows) {
      const value = row.cells.supported as number;
      expect(row.cells.rank).toBe(1 + areas.filter((a) => a.supportedAsylum > value).length);
    }
  });

  it("gives a per head rank only above the population floor, and counts who it leaves out", () => {
    const floored = areas.filter((a) => a.population >= POPULATION_FLOOR);
    for (const row of t.rows) {
      const a = byCode.get(row.areaCode)!;
      if (a.population < POPULATION_FLOOR) expect(row.cells.rateRank).toBeNull();
      else expect(row.cells.rateRank).toBe(1 + floored.filter((f) => (f.supportedAsylumRate ?? 0) > (a.supportedAsylumRate ?? 0)).length);
    }
    expect(t.rateRank!.excluded).toBe(areas.length - floored.length);
  });
});

describe("people in contingency accommodation by council", () => {
  const t = table("asylum-hotels-by-council");

  it("carries the loader's value, and a share of that council's own people on support", () => {
    expect(t.rows.length).toBe(areas.length);
    for (const row of t.rows) {
      const a = byCode.get(row.areaCode)!;
      expect(row.cells.contingency).toBe(a.contingencyAccommodation);
      expect(row.cells.supported).toBe(a.supportedAsylum);
      if (a.supportedAsylum === 0) expect(row.cells.share).toBeNull();
      else expect(Math.abs((row.cells.share as number) - (a.contingencyAccommodation / a.supportedAsylum) * 100)).toBeLessThanOrEqual(0.05 + 1e-9);
      expect(row.cells.rank).toBe(1 + areas.filter((o) => o.contingencyAccommodation > a.contingencyAccommodation).length);
    }
  });

  it("calls the column people, never a count of hotels", () => {
    const column = t.columns.find((c) => c.key === "contingency")!;
    expect(column.counts).toMatch(/not of hotels/);
    expect(JSON.stringify(t)).not.toMatch(/\d+ hotels\b/);
  });
});

describe("the schemes side by side", () => {
  const t = table("asylum-ukraine-afghan-by-council");

  it("labels Homes for Ukraine as a running total of arrivals, not people present", () => {
    const column = t.columns.find((c) => c.key === "ukraine")!;
    expect(column.label).toMatch(/arrivals, total to/);
    expect(column.counts).toMatch(/not people living in the council now/);
  });

  it("shows a suppressed or zero Ukraine figure as not published, never as 0", () => {
    for (const row of t.rows) {
      const a = byCode.get(row.areaCode)!;
      expect(row.cells.ukraine).toBe(a.homesForUkraineArrivals !== null && a.homesForUkraineArrivals > 0 ? a.homesForUkraineArrivals : null);
      expect(row.cells.afghan).toBe(a.afghanProgrammePopulation);
    }
  });

  it("never adds the three together", () => {
    expect(t.columns.map((c) => c.key)).not.toContain("total");
  });
});

describe("councils with nobody on asylum support", () => {
  const t = table("councils-with-no-asylum-seekers");

  it("lists exactly the councils under the threshold, fewest first", () => {
    const expected = areas.filter((a) => a.supportedAsylum < LOW_SUPPORT_THRESHOLD).map((a) => a.areaCode).sort();
    expect(t.rows.map((r) => r.areaCode).sort()).toEqual(expected);
    const none = areas.filter((a) => a.supportedAsylum === 0).length;
    expect(t.figure).toBe(String(none));
  });
});

describe("competition ranks", () => {
  it("shares a rank on a tie and skips the next", () => {
    const items = [10, 8, 8, 5, 0, 0];
    const ranks = competitionRanks(items, (v) => v);
    expect(items.map((v) => ranks.get(v))).toEqual([1, 2, 2, 4, 5, 5]);
  });
});

// Built-site checks: run after `npm run build`, like the other dist guards.
const DIST = resolve(import.meta.dirname ?? __dirname, "../dist");
describe.skipIf(!existsSync(join(DIST, "tables", "index.html")))("league tables in the built site", () => {
  it("builds every table page and CSV, and every council link on them resolves", () => {
    for (const t of tables) {
      const html = readFileSync(join(DIST, "tables", t.slug, "index.html"), "utf8");
      expect(existsSync(join(DIST, "data", "tables", `${t.slug}.csv`))).toBe(t.csvPath !== null);
      for (const row of t.rows) {
        if (!row.href) continue;
        expect(html).toContain(`href="${row.href}"`);
        expect(existsSync(join(DIST, row.href, "index.html")), row.href).toBe(true);
      }
      // Drawn in the default order without any script.
      if (html.includes('<section class="ek-lt"')) {
        // The Estate Kit league (illegal working, since 0.9.0; class ek-lt since 0.9.1): the same rows, and the same
        // rank at every position. Inside a shared rank the kit orders councils A to Z by its
        // own name rule, which can differ from the site's.
        const ids = [...html.matchAll(/<tr id="[^"]+" data-id="([^"]+)" data-place=/g)].map((m) => m[1]);
        expect([...ids].sort()).toEqual(t.rows.map((r) => r.areaCode).sort());
        const rankOf = new Map(t.rows.map((r) => [r.areaCode, r.cells.rank]));
        expect(ids.map((id) => rankOf.get(id))).toEqual(t.rows.map((r) => r.cells.rank));
        continue;
      }
      const order = [...html.matchAll(/<tr data-region="[^"]*" data-code="([^"]+)"/g)].map((m) => m[1]);
      expect(order).toEqual(t.rows.map((r) => r.areaCode));
    }
  });

  it("links the hub from the footer, /places/ and /findings/", () => {
    for (const page of ["places/index.html", "findings/index.html"]) {
      expect(readFileSync(join(DIST, page), "utf8")).toContain('href="/tables/"');
    }
  });
});
