import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  HOUSING_ENGLAND, HOUSING_SOURCES, getHousingPressure, leavingAsylumSupport, leavingAsylumSupportPrevious, type SourceCell
} from "../src/lib/housing-pressure";
import { HOMELESSNESS_REASON, HOMELESSNESS_TABLE_SLUG, SHARE_FLOOR, homelessnessAfterAsylumSupportByCouncil } from "../src/lib/league-tables/homelessness";
import { PERCENT_BASE, RELEASE_CHANGE_SLUG, asylumSupportChangeByCouncil } from "../src/lib/league-tables/release-change-table";
import { formatCell } from "../src/lib/league-tables/shared";
import { heldReleases, releaseChange, type HeldRelease } from "../src/lib/release-change";
import { loadLocalRouteLatest } from "../src/lib/route-data";
import { descriptionWidth, titleWidth, DESCRIPTION_LIMIT_PX, TITLE_LIMIT_PX } from "../src/lib/serp";

/**
 * The homelessness table and the change since the last release table. Everything is
 * checked against the loaders or against made-up editions, never against a typed figure
 * from one release: a pinned value fails the next refresh and parks the data.
 */
const fmt = (value: number) => value.toLocaleString("en-GB");
const pct = (part: number, whole: number) => Math.round((part / whole) * 1000) / 10;
const text = (table: object) => JSON.stringify({ ...table, rows: undefined });

describe("homelessness duties after asylum support ended, by council", () => {
  const t = homelessnessAfterAsylumSupportByCouncil();
  const mart = JSON.parse(readFileSync(join(process.cwd(), "src/data/live/housing-pressure.json"), "utf8")) as { areas: Record<string, unknown> };
  const column = (key: string) => t.columns.find((c) => c.key === key)!;

  it("has one row for every English council in MHCLG's tables and none from elsewhere", () => {
    expect(t.rows.map((r) => r.areaCode).sort()).toEqual(Object.keys(mart.areas).sort());
    expect(t.rows.every((r) => r.countryName === "England")).toBe(true);
    expect(t.spatialCoverage).toBe("England");
  });

  it("carries the published cell in every count, and its marker's reason where there is no number", () => {
    const check = (row: (typeof t.rows)[number], key: string, cell: SourceCell | undefined) => {
      if (!cell) return expect(row.cells[key], `${row.areaName} ${key}`).toBeNull();
      expect(row.cells[key], `${row.areaName} ${key}`).toBe(cell.value);
      if (cell.status !== "published") {
        expect(cell.value).toBeNull();
        expect(row.reasons?.[key], `${row.areaName} ${key}`).toBe(HOMELESSNESS_REASON[cell.status]);
        // Drawn as the reason, never as a number.
        expect(formatCell(column(key), row.cells[key], row.reasons?.[key])).not.toMatch(/\d/);
      }
    };
    for (const row of t.rows) {
      const f = getHousingPressure(row.areaCode)!;
      check(row, "prevention", f.duties.preventionLeavingAsylumSupport);
      check(row, "relief", f.duties.reliefLeavingAsylumSupport);
      if (column("previousPrevention")) {
        check(row, "previousPrevention", f.previousQuarterDuties?.preventionLeavingAsylumSupport);
        check(row, "previousRelief", f.previousQuarterDuties?.reliefLeavingAsylumSupport);
      }
    }
  });

  it("derives the sum and every share inside one quarter of one table, or leaves them empty with a reason", () => {
    for (const row of t.rows) {
      const f = getHousingPressure(row.areaCode)!;
      const now = leavingAsylumSupport(f);
      if (now) {
        expect(row.cells.leaving).toBe(now.prevention + now.relief);
        expect(row.cells.owed).toBe(now.owed);
        expect(row.cells.share).toBe(now.owed > 0 ? pct(now.leaving, now.owed) : null);
        const d = f.duties;
        expect(row.cells.preventionShare).toBe(d.prevention.value ? pct(now.prevention, d.prevention.value) : null);
        expect(row.cells.reliefShare).toBe(d.relief.value ? pct(now.relief, d.relief.value) : null);
      } else {
        for (const key of ["leaving", "share"]) {
          expect(row.cells[key], `${row.areaName} ${key}`).toBeNull();
          expect(row.reasons?.[key], `${row.areaName} ${key}`).toBeTruthy();
        }
      }
      const before = leavingAsylumSupportPrevious(f);
      if (column("previousLeaving")) {
        expect(row.cells.previousLeaving).toBe(before ? before.leaving : null);
        if (!before) expect(row.reasons?.previousLeaving, row.areaName).toBeTruthy();
      }
      // A share is never above 100% and never worked from a missing cell.
      for (const key of ["share", "preventionShare", "reliefShare", "previousShare"]) {
        const value = row.cells[key];
        if (typeof value === "number") expect(value).toBeLessThanOrEqual(100);
      }
    }
  });

  it("states England from MHCLG's own England row, never from a sum of councils", () => {
    const england = leavingAsylumSupport(HOUSING_ENGLAND)!;
    expect(t.figure).toBe(fmt(england.leaving));
    expect(t.answer).toContain(`${fmt(england.leaving)} households`);
    expect(t.answer).toContain(`${pct(england.leaving, england.owed).toFixed(1)}% of the ${fmt(england.owed)} households`);
    expect(t.counts.join(" ")).toMatch(/MHCLG's own England row/);
    expect(t.counts.join(" ")).toMatch(/not the sum of the rows here/);
    expect(t.rows.some((r) => /^E92/.test(r.areaCode))).toBe(false);
  });

  it("names the quarter, the tables and the columns it was read from, and moves with them", () => {
    expect(t.title).toContain(HOUSING_SOURCES.hclic.periodLabel);
    expect(t.answer.startsWith(`In ${HOUSING_SOURCES.hclic.periodLabel}`)).toBe(true);
    const sheet = HOUSING_ENGLAND.duties.preventionLeavingAsylumSupport.cell.split("!")[0];
    expect(t.source.line).toContain(sheet);
    expect(t.source.published).toBe(HOUSING_SOURCES.hclic.released);
    expect(t.source.asAt).toBe(HOUSING_SOURCES.hclic.stockDate);
    if (HOUSING_SOURCES.hclicPrevious) {
      expect(t.columnSources!.find((s) => s.id === "hclic-previous")!.title).toBe(HOUSING_SOURCES.hclicPrevious.title);
      expect(column("previousLeaving").label).toContain(HOUSING_SOURCES.hclicPrevious.periodLabel);
    }
  });

  it("names the highest share only among councils that owed at least the floor", () => {
    const eligible = t.rows.filter((r) => typeof r.cells.owed === "number" && (r.cells.owed as number) >= SHARE_FLOOR && typeof r.cells.share === "number");
    const top = Math.max(...eligible.map((r) => r.cells.share as number));
    const named = eligible.filter((r) => r.cells.share === top).map((r) => r.displayName);
    expect(named.some((name) => t.answer.includes(`highest in ${name}:`))).toBe(true);
    expect(t.answer).toContain(`at least ${SHARE_FLOOR} households`);
  });

  it("says what it is not: duties owed, households, England only", () => {
    const limits = t.limits!.join(" ");
    expect(limits).toMatch(/Not social housing lettings, not the housing register and not people housed/);
    expect(limits).toMatch(/Households, not people/);
    expect(limits).toMatch(/England only/);
    expect(t.answer).toMatch(/duties owed in England, not lettings and not people housed/);
  });

  it("never calls the households people or asylum seekers, and divides nothing by the support count", () => {
    // The related list names another table by its slug, which is not copy on this page.
    const all = text({ ...t, related: undefined });
    expect(all).not.toMatch(/asylum[ -]seekers?/i);
    expect(all).not.toMatch(/\brefugees\b/i);
    expect(all).not.toMatch(/per (person|1,000 people|10,000 people) on (asylum )?support/i);
    const support = column("supported");
    expect(support.counts).toMatch(/Another source, another unit \(people, not households\) and another date/);
    expect(support.secondary).toBe(true);
    // No derived column names the support count as an input.
    for (const c of t.columns) if (c.basis?.basis === "derived") expect(c.basis.from).not.toMatch(/support(ed)? count|Reg_02/);
    expect(t.columnSources!.find((s) => s.columns.includes("supported"))!.publisher).toBe("Home Office");
  });

  it("gives every column its own heading on a phone card, so two quarters cannot be confused", () => {
    const shorts = t.columns.map((c) => c.short ?? c.label);
    expect(new Set(shorts).size).toBe(shorts.length);
  });

  it("works out no change between the two quarters and offers no download", () => {
    expect(t.columns.some((c) => /change/i.test(c.key) || /change/i.test(c.label))).toBe(false);
    expect(t.csvPath).toBeNull();
  });
});

describe("change since the last release, by council", () => {
  const releases = heldReleases();
  const t = asylumSupportChangeByCouncil();
  const areas = loadLocalRouteLatest().areas;

  it("lists every council in the latest release with the change the place pages print", () => {
    expect(t.rows.length).toBe(Object.keys(releases[0].areas).filter((code) => areas.some((a) => a.areaCode === code)).length);
    for (const row of t.rows) {
      const change = releaseChange(row.areaCode);
      expect(row.cells.current).toBe(change.current);
      if (change.comparable) {
        expect(row.cells.previous).toBe(change.previous);
        expect(row.cells.change).toBe(change.current - change.previous);
        if (change.previous >= PERCENT_BASE) {
          expect(row.cells.percent).toBe(Math.round((change.delta / change.previous) * 1000) / 10);
        } else {
          expect(row.cells.percent, row.areaName).toBeNull();
          expect(row.reasons?.percent).toBe(`Base under ${PERCENT_BASE}`);
        }
      } else {
        expect(row.cells.change, row.areaName).toBeNull();
        expect(row.cells.percent, row.areaName).toBeNull();
        expect(row.reasons?.change).toMatch(/^Not comparable/);
      }
    }
  });

  it("names both release dates in the title, the answer and the description", () => {
    const long = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    for (const release of releases.slice(0, 2)) {
      expect(t.title).toContain(long(release.snapshotDate));
      expect(t.answer).toContain(long(release.snapshotDate));
      expect(t.seoDescription).toContain(long(release.snapshotDate));
    }
    expect(t.csvPath).toBeNull();
  });

  /**
   * Two made-up editions, on six real council codes with made-up counts. Nothing below is
   * a published figure: the point is that every date and number on the page comes from
   * the editions handed in, so the page rewrites itself when the Home Office publishes.
   */
  const [a, b, c, d, e, f] = areas.slice(0, 6);
  const edition = (snapshotDate: string, release: string, releaseDate: string, counts: Record<string, number | null>): HeldRelease => ({
    snapshotDate, release: `Immigration system statistics, ${release}`, releaseDate,
    releasePage: `https://www.gov.uk/government/statistics/made-up-${snapshotDate}`, table: "Reg_02",
    fileName: `made-up-${snapshotDate}.ods`, sourceUrl: `https://assets.publishing.service.gov.uk/made-up-${snapshotDate}.ods`, fileSha256: "0".repeat(64),
    areas: Object.fromEntries(Object.entries(counts).map(([code, supportedAsylum]) => [code, { areaName: areas.find((x) => x.areaCode === code)!.areaName, supportedAsylum, ...(supportedAsylum === null ? { withheld: "*" } : {}) }]))
  });
  const later = edition("2032-03-31", "year ending March 2032", "2032-05-27", {
    [a.areaCode]: 450, [b.areaCode]: 90, [c.areaCode]: 18, [d.areaCode]: 700, [e.areaCode]: null, [f.areaCode]: 40
  });
  const earlier = edition("2031-12-31", "year ending December 2031", "2032-02-26", {
    [a.areaCode]: 400, [b.areaCode]: 120, [c.areaCode]: 12, [d.areaCode]: 700, [e.areaCode]: 30
  });
  const made = asylumSupportChangeByCouncil([later, earlier]);
  const row = (code: string) => made.rows.find((r) => r.areaCode === code)!;
  const drawn = (code: string, key: string) => formatCell(made.columns.find((col) => col.key === key)!, row(code).cells[key], row(code).reasons?.[key]);

  it("rewrites its title, answer, description and source for a new pair of editions", () => {
    expect(made.title).toBe("Change in people on asylum support by council, 31 December 2031 to 31 March 2032");
    expect(made.seoTitle).toBe("Asylum support change by council, Dec 2031 to Mar 2032");
    expect(made.seoDescription).toContain("31 March 2032 against 31 December 2031");
    expect(made.answer).toContain("On 31 March 2032, 2 of the 6 councils");
    expect(made.answer).toContain("than on 31 December 2031, 1 had fewer and 1 had the same number");
    expect(made.answer).toContain(`${row(a.areaCode).displayName} (up 50, from 400 to 450)`);
    expect(made.answer).toContain(`${row(b.areaCode).displayName} (down 30, from 120 to 90)`);
    expect(made.answer).toContain("2 councils are not comparable");
    expect(made.source.asAt).toBe("2032-03-31");
    expect(made.source.published).toBe("2032-05-27");
    expect(made.source.edition).toBe("year ending March 2032");
    expect(made.columnSources![0].published).toBe("2032-02-26");
    // Nothing of the editions actually held leaks into a page built from other ones.
    const all = text(made);
    for (const release of releases) {
      expect(all).not.toContain(release.snapshotDate.slice(0, 4));
      expect(all).not.toContain(release.sourceUrl);
    }
    expect(titleWidth(made.seoTitle)).toBeLessThanOrEqual(TITLE_LIMIT_PX);
    expect(descriptionWidth(made.seoDescription)).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
  });

  it("prints a per cent change only on a base of at least the floor", () => {
    expect(row(a.areaCode).cells).toMatchObject({ current: 450, previous: 400, change: 50, percent: 12.5 });
    expect(drawn(a.areaCode, "change")).toBe("+50");
    expect(drawn(a.areaCode, "percent")).toBe("+12.5%");
    expect(row(b.areaCode).cells).toMatchObject({ change: -30, percent: -25 });
    expect(drawn(b.areaCode, "change")).toBe("-30");
    // 12 to 18 is "50%" on one household: the change is given in people only.
    expect(row(c.areaCode).cells).toMatchObject({ change: 6, percent: null });
    expect(drawn(c.areaCode, "percent")).toBe(`Base under ${PERCENT_BASE}`);
    expect(row(d.areaCode).cells).toMatchObject({ change: 0, percent: 0 });
    expect(drawn(d.areaCode, "change")).toBe("0");
  });

  it("keeps not comparable as a reason, for a withheld count and for a code missing from one edition", () => {
    expect(row(e.areaCode).cells).toMatchObject({ current: null, previous: 30, change: null, percent: null });
    expect(drawn(e.areaCode, "current")).toBe("Withheld by the Home Office");
    expect(drawn(e.areaCode, "change")).toBe("Not comparable: a count was withheld");
    expect(row(f.areaCode).cells).toMatchObject({ current: 40, previous: null, change: null, percent: null });
    expect(drawn(f.areaCode, "previous")).toBe("Not in this release");
    expect(drawn(f.areaCode, "change")).toBe("Not comparable: code not in both releases");
    // Not comparable rows sit last, after every row with a change.
    expect(made.rows.slice(-2).map((r) => r.areaCode).sort()).toEqual([e.areaCode, f.areaCode].sort());
  });

  it("gives no change at all when only one edition is held", () => {
    const one = asylumSupportChangeByCouncil([later]);
    expect(one.rows.every((r) => r.cells.change === null && r.cells.percent === null && r.cells.previous === null)).toBe(true);
    expect(one.title).toContain("31 March 2032");
    expect(one.answer).toMatch(/Only that release is held, so no change is given yet/);
    expect(text(one)).not.toMatch(/undefined|NaN|null%/);
  });
});

const DIST = resolve(import.meta.dirname ?? __dirname, "../dist");
const page = (slug: string) => join(DIST, "tables", slug, "index.html");
describe.skipIf(!existsSync(page(HOMELESSNESS_TABLE_SLUG)) || !existsSync(page(RELEASE_CHANGE_SLUG)))("the two tables in the built site", () => {
  const strip = (html: string) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  for (const slug of [HOMELESSNESS_TABLE_SLUG, RELEASE_CHANGE_SLUG]) {
    it(`${slug}: offers no download and draws no empty cell as a number`, () => {
      const html = readFileSync(page(slug), "utf8");
      expect(existsSync(join(DIST, "data", "tables", `${slug}.csv`))).toBe(false);
      expect(html).not.toMatch(/<button[^>]*data-lt-csv|\/data\/tables\/|DataDownload/);
      for (const [cell] of html.matchAll(/<td class="[^"]*lt-null[^"]*"[\s\S]*?<\/td>/g)) expect(strip(cell).trim()).not.toMatch(/^[-+£]?\d/);
    });
  }

  it("the homelessness page says England, and what the figures are not, above the table", () => {
    const html = readFileSync(page(HOMELESSNESS_TABLE_SLUG), "utf8");
    const above = strip(html.slice(0, html.indexOf("data-league-table")));
    expect(above).toMatch(/Not social housing lettings, not the housing register and not people housed/);
    expect(above).toMatch(/England only/);
    expect(html).toContain('"spatialCoverage":{"@type":"Country","name":"England"}');
  });
});
