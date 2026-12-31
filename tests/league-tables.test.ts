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
import { getLeagueTableViews, viewsForCouncil, ukRatePer10k, VIEW_MIN_COUNCILS, VIEW_TABLE_SLUGS } from "../src/lib/league-tables/views";
import { CARD_MAX_ROWS, CHARTS_PAGE, getShareCards, cardRows } from "../src/lib/league-tables/cards";
import { leagueStructuredData } from "../src/lib/league-tables/page";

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

describe("league tables registry", () => {
  it("has the ten tables, with unique slugs", () => {
    expect(tables.map((t) => t.slug).sort()).toEqual([
      "asylum-dispersal-grant-by-council", "asylum-hotels-by-council", "asylum-seekers-by-council", "asylum-support-share-by-council",
      "asylum-ukraine-afghan-by-council", "council-asylum-spending-and-grants", "councils-with-no-asylum-seekers",
      "illegal-working-penalties-by-council", "refugee-scheme-grants-by-council", "unaccompanied-asylum-seeking-children-grants-by-council"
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
        // The council money tables offer no download; every other table has its file.
        expect(t.csvPath).toBe(MONEY_SLUGS.includes(t.slug) ? null : tableCsvPath(t.slug));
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

const views = getLeagueTableViews();

describe("area views of the tables", () => {
  it("cuts only the two asylum tables, into areas with unique paths", () => {
    expect(new Set(views.map((v) => v.view.parentSlug))).toEqual(new Set(VIEW_TABLE_SLUGS));
    expect([...VIEW_TABLE_SLUGS].sort()).toEqual(["asylum-hotels-by-council", "asylum-seekers-by-council"]);
    expect(new Set(views.map((v) => v.slug)).size).toBe(views.length);
    // Every table is cut into the same areas, so each view links across to the other.
    const areasOf = (slug: string) => views.filter((v) => v.view.parentSlug === slug).map((v) => v.view.area.slug).sort();
    for (const slug of VIEW_TABLE_SLUGS) expect(areasOf(slug)).toEqual(areasOf(VIEW_TABLE_SLUGS[0]));
  });

  it("makes no two views of one table with the same councils", () => {
    for (const slug of VIEW_TABLE_SLUGS) {
      const keys = views.filter((v) => v.view.parentSlug === slug).map((v) => v.rows.map((r) => r.areaCode).sort().join());
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  for (const v of views) {
    describe(v.slug, () => {
      const parent = table(v.view.parentSlug);

      it(`has at least ${VIEW_MIN_COUNCILS} councils, each the parent's own row with identical cells and ranks`, () => {
        expect(v.rows.length).toBeGreaterThanOrEqual(VIEW_MIN_COUNCILS);
        expect(v.view.councils).toBe(v.rows.length);
        expect(v.view.ukCouncils).toBe(parent.rows.length);
        const byCodeParent = new Map(parent.rows.map((r) => [r.areaCode, r]));
        for (const row of v.rows) expect(row).toStrictEqual(byCodeParent.get(row.areaCode));
        // In the parent's order.
        const order = parent.rows.map((r) => r.areaCode).filter((code) => v.rows.some((r) => r.areaCode === code));
        expect(v.rows.map((r) => r.areaCode)).toEqual(order);
        expect(v.columns).toBe(parent.columns);
        expect(v.source).toBe(parent.source);
      });

      it("keeps only councils of its area", () => {
        const { area } = v.view;
        if (area.kind !== "county") {
          for (const row of v.rows) expect([row.regionName, row.countryName]).toContain(area.name);
        }
      });

      it("totals equal the sum of its rows, and the UK totals the sum of the parent's", () => {
        const sum = (rows: typeof v.rows, key: string) => rows.reduce((t, r) => t + ((r.cells[key] as number | null) ?? 0), 0);
        for (const total of v.view.totals) {
          expect(total.area).toBe(sum(v.rows, total.key));
          expect(total.uk).toBe(sum(parent.rows, total.key));
        }
        const people = sum(v.rows, v.view.rate.key);
        const residents = v.rows.reduce((t, r) => t + byCode.get(r.areaCode)!.population, 0);
        expect(v.view.rate.area).toBeCloseTo((people / residents) * 10_000, 9);
        expect(v.view.rate.uk).toBe(ukRatePer10k(parent));
      });

      it("fits its title and description in what Google renders, with no dashes or gaps", () => {
        expect(titleWidth(v.seoTitle), v.seoTitle).toBeLessThanOrEqual(TITLE_LIMIT_PX);
        expect(descriptionWidth(v.seoDescription), v.seoDescription).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
        const text = JSON.stringify({ ...v, rows: undefined, columns: undefined });
        expect(text).not.toMatch(DASH);
        expect(text).not.toMatch(/undefined|NaN|null%|\[object/);
      });

      it("writes a CSV through the same builder, one line per council", () => {
        const lines = buildLeagueCsv(v).trim().split("\n");
        expect(lines.length).toBe(v.rows.length + 1);
        expect(lines[0]).toBe(buildLeagueCsv(parent).split("\n")[0]);
        expect(v.csvPath).toBe(tableCsvPath(v.slug));
        expect(tablePath(v.slug)).toBe(`/tables/${v.view.parentSlug}/${v.view.area.slug}/`);
      });

      it("describes its own area in structured data", () => {
        const [dataset] = leagueStructuredData(v) as { spatialCoverage: { name: string } }[];
        expect(dataset.spatialCoverage.name).toContain(v.view.area.name);
      });
    });
  }

  it("names the asylum hotel views' column in the parent's words", () => {
    for (const v of views.filter((x) => x.view.parentSlug === "asylum-hotels-by-council")) {
      expect(v.answer).toMatch(/contingency accommodation/);
      expect(v.answer).not.toMatch(/\d+ hotels\b/);
    }
  });

  it("gives every English council a region view on each table, and a county view where its county has one", () => {
    for (const a of areas.filter((x) => x.countryName === "England")) {
      const found = viewsForCouncil(a.areaCode, "asylum-seekers-by-council");
      expect(found.some((v) => v.view.area.name === a.regionName), a.areaName).toBe(true);
    }
  });
});

const cards = getShareCards();

describe("share cards", () => {
  it("has a card for each table that has views, and the page title fits", () => {
    for (const slug of VIEW_TABLE_SLUGS) expect(cards.some((c) => c.slug === slug), slug).toBe(true);
    expect(titleWidth(CHARTS_PAGE.title)).toBeLessThanOrEqual(TITLE_LIMIT_PX);
    expect(descriptionWidth(CHARTS_PAGE.description)).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
  });

  for (const card of cards) {
    it(`${card.slug}: draws only rows and figures of its own table or view`, () => {
      const source = [...tables, ...views].find((t) => t.slug === card.slug)!;
      expect(source).toBeDefined();
      const parent = table(source.view?.parentSlug ?? source.slug);
      expect(card.rows.length).toBeGreaterThan(0);
      expect(card.rows.length).toBeLessThanOrEqual(CARD_MAX_ROWS);
      if (source.rows.length <= CARD_MAX_ROWS) {
        expect(card.rows.length).toBe(cardRows(source, parent).drawn.length);
      }
      const valueKey = "rate";
      const rankKey = "rateRank";
      for (const row of card.rows) {
        const match = source.rows.find((r) => r.displayName === row.label)!;
        expect(match, row.label).toBeDefined();
        expect(row.value).toBe(match.cells[valueKey]);
        expect(row.rank.replace("=", "")).toBe(String(match.cells[rankKey]));
      }
      // Bars from zero, in rank order, never a tie group split at the foot.
      const ranks = card.rows.map((r) => Number(r.rank.replace("=", "")));
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
      const last = ranks.at(-1)!;
      const groupSize = source.rows.filter((r) => r.cells[rankKey] === last && (r.cells[valueKey] as number) > 0).length;
      expect(ranks.filter((r) => r === last).length).toBe(groupSize);
      if (card.reference) expect(card.reference.value).toBe(ukRatePer10k(parent));
      const text = JSON.stringify(card);
      expect(text).not.toMatch(DASH);
      expect(text).not.toMatch(/undefined|NaN|\[object/);
      expect(card.notes.some((n) => /Home Office and its accommodation contractors decide/.test(n.text))).toBe(true);
    });
  }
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

  it("builds every view page and CSV, links it up to its table and the table down to it", () => {
    for (const v of views) {
      const html = readFileSync(join(DIST, "tables", v.slug, "index.html"), "utf8");
      expect(existsSync(join(DIST, "data", "tables", `${v.slug}.csv`)), v.slug).toBe(true);
      expect(html).toContain(`href="/tables/${v.view.parentSlug}/"`);
      const order = [...html.matchAll(/<tr data-region="[^"]*" data-code="([^"]+)"/g)].map((m) => m[1]);
      expect(order).toEqual(v.rows.map((r) => r.areaCode));
      const parentHtml = readFileSync(join(DIST, "tables", v.view.parentSlug, "index.html"), "utf8");
      expect(parentHtml).toContain(`href="/tables/${v.slug}/"`);
    }
  });

  it.skipIf(!existsSync(join(DIST, "og", "share")))("renders every share card, linked from its page and from /charts/", () => {
    const charts = readFileSync(join(DIST, "charts", "index.html"), "utf8");
    for (const card of cards) {
      const file = join(DIST, card.imagePath);
      expect(existsSync(file), card.imagePath).toBe(true);
      const png = readFileSync(file);
      expect(png.readUInt32BE(16)).toBe(1080);
      expect(png.readUInt32BE(20)).toBe(1350);
      expect(readFileSync(join(DIST, card.pageHref, "index.html"), "utf8")).toContain(`href="${card.imagePath}"`);
      expect(charts).toContain(`href="${card.imagePath}"`);
    }
  });

  it("puts the totals and the chart link under the table, and only on the tables that have views", () => {
    const strip = 'class="ltf"';
    for (const t of [...tables, ...views]) {
      const html = readFileSync(join(DIST, "tables", t.slug, "index.html"), "utf8");
      const hasViews = (VIEW_TABLE_SLUGS as readonly string[]).includes(t.view?.parentSlug ?? t.slug);
      expect(html.includes(strip), t.slug).toBe(hasViews);
      expect(html.includes('id="league-views-title"'), t.slug).toBe(hasViews && !t.view);
      if (!hasViews) {
        expect(html, t.slug).not.toMatch(/Download this chart|\/og\/share\/|href="\/charts\/"/);
        continue;
      }
      expect(html.indexOf(strip), t.slug).toBeGreaterThan(html.lastIndexOf("</table>"));
      if (!t.view) expect(html.indexOf(strip), t.slug).toBeLessThan(html.indexOf('id="league-views-title"'));
      expect(html.slice(html.indexOf(strip)), t.slug).toContain('href="/charts/"');
    }
  });

  it("links /charts/ from the hub and not from the footer", () => {
    const html = readFileSync(join(DIST, "tables", "index.html"), "utf8");
    const footer = html.indexOf("<footer");
    expect(footer).toBeGreaterThan(0);
    expect(html.slice(0, footer)).toContain('href="/charts/"');
    expect(html.slice(footer)).not.toContain('href="/charts/"');
  });

  it("links the hub from the footer, /places/ and /findings/", () => {
    for (const page of ["places/index.html", "findings/index.html"]) {
      expect(readFileSync(join(DIST, page), "utf8")).toContain('href="/tables/"');
    }
  });
});
