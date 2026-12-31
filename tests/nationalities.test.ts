import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import dashboard from "../src/data/live/route-dashboard.json";
import detention from "../src/data/live/detention.json";
import grantRates from "../src/data/live/grant-rates-nationality.json";
import boats from "../src/data/live/small-boat-nationalities.json";
import { assertNoUnaliasedVariants, nationalityDisplayName, nationalitySlug } from "../scripts/lib/nationality-names.mjs";
import { buildNationalitySeries, isoDate, readTableNotes } from "../scripts/lib/nationality-series.mjs";
import { SERIES } from "../scripts/lib/nationality-series-specs.mjs";
import { NATIONALITY_PAGES } from "../src/lib/convictions-section";
import { nationalityName } from "../src/lib/grant-rates";
import { grantRatePct, initialGrantRate } from "../src/lib/headline-figures";
import {
  completeYears, gapMarker, latestSnapshot, latestYearWindows, loadNationalityMart, nationalityByName, nationalityBySlug,
  nationalityEntries, nationalityGrantRate, nationalitySeries, seriesNote, seriesSourceLine, totalsFor, valuesFor, yearEnding,
  type Count, type NationalitySeries, type SeriesId
} from "../src/lib/nationalities";

const mart = loadNationalityMart();
const ids = Object.keys(mart.series) as SeriesId[];
const MARKER = /^(N\/A\b|Total \(|Not available$)/;
const add = (values: Count[]) => values.reduce<number>((a, v) => a + (v ?? 0), 0);
/**
 * The refresh job builds this mart in its own step. When the transform refuses a new workbook,
 * the mart already committed stays while the other route marts move on, and the job ends red.
 * A mart on an older edition than the routes manifest is therefore allowed here, and the checks
 * that set it beside a file of the newer edition are skipped: there is nothing to compare. A
 * mart that is newer than the manifest, or that disagrees on one edition, still fails.
 */
const manifest = JSON.parse(readFileSync("data/raw/manifests/uk_routes.json", "utf8")) as { release: string; releaseDate: string };
const heldBack = mart.release.releaseDate < manifest.releaseDate;

describe("nationality mart: shape", () => {
  it("has the thirteen series the specs describe, each with its table, sheet, unit and what it counts", () => {
    expect(ids).toEqual(SERIES.map((s) => s.id));
    for (const id of ids) {
      const s = mart.series[id];
      expect(s.source.sheet, id).toBe(`Data_${s.table}`);
      expect(s.source.sha256, id).toMatch(/^[0-9a-f]{64}$/);
      expect(s.source.sourceUrl, id).toMatch(/^https:\/\/www\.gov\.uk\//);
      expect(s.source.attachmentUrl, id).toMatch(/^https:\/\/assets\.publishing\.service\.gov\.uk\/.+\.xlsx$/);
      expect(s.counts.length, id).toBeGreaterThan(40);
      expect(s.unit, id).toBeTruthy();
      expect(s.notes.length, id).toBeGreaterThan(0);
    }
    expect(mart.scope).toBe("route_specific");
  });

  it("is one edition throughout: the one the routes manifest fetched, or an older one that was held", () => {
    expect(new Set(ids.map((id) => mart.series[id].source.edition))).toEqual(new Set([mart.release.edition]));
    if (heldBack) {
      console.warn(`The nationality mart is ${mart.release.edition}; the routes manifest is "${manifest.release}". Run "npm run transform:nationalities" and read what it refuses.`);
      return;
    }
    expect(`Immigration system statistics, ${mart.release.edition.replace(/^Year/, "year")}`).toBe(manifest.release);
    expect(mart.release.releaseDate).toBe(manifest.releaseDate);
  });

  it("has one value a period for every measure a label holds", () => {
    for (const id of ids) {
      const s = mart.series[id];
      const snapshot = s.periodType === "quarter_end";
      expect(s.recentPeriods, id).toHaveLength(8);
      for (const [name, row] of Object.entries(s.rows)) {
        for (const [measureId, held] of Object.entries(row)) {
          const measure = s.measures.find((m) => m.id === measureId)!;
          if (!measure.recentOnly) expect(held.all, `${id} ${name} ${measureId}`).toHaveLength(s.periods.length);
          if (!snapshot || measure.recentOnly) expect(held.recent, `${id} ${name} ${measureId}`).toHaveLength(8);
        }
      }
    }
  });

  it("ends each flow series on the same quarter and each snapshot on that quarter's last day", () => {
    const quarter = mart.series.claims.recentPeriods.at(-1)!;
    const end = new Date(Date.UTC(Number(quarter.slice(0, 4)), Number(quarter.slice(-1)) * 3, 0)).toISOString().slice(0, 10);
    for (const id of ids) expect(mart.series[id].recentPeriods.at(-1), id).toBe(mart.series[id].periodType === "quarter_end" ? end : quarter);
  });
});

describe("nationality mart: reconciliation", () => {
  it("records a check against every table's own pivot sheet, with no difference", () => {
    for (const id of ids) {
      const checks = mart.series[id].reconciliation;
      expect(checks.length, id).toBeGreaterThan(0);
      for (const check of checks) {
        expect(check.difference, `${id} ${check.against}`).toBe(0);
        expect(check.nationalitySums, `${id} ${check.against}`).toEqual(check.sheetTotals);
        expect(check.periods, id).toEqual(mart.series[id].recentPeriods);
      }
    }
  });

  it("adds up again here: the labels in the file sum to its totals and to the pivot sheet's", () => {
    for (const id of ids) {
      const s = mart.series[id];
      for (const check of s.reconciliation) {
        const sums = s.recentPeriods.map((_, i) =>
          add(Object.values(s.rows).flatMap((row) => check.measures.map((m) => {
            const held = row[m];
            if (!held) return 0;
            return held.recent ? held.recent[i] : held.all!.at(i - 8)!;
          })))
        );
        // Where a period is not split by nationality the named rows are null in the file, so
        // only the transform, which still holds the cells, can add that period up.
        const split = s.recentPeriods.map((period) => !check.measures.some((m) => s.measures.find((x) => x.id === m)!.notByNationality[period]));
        expect(sums.filter((_, i) => split[i]), `${id} ${check.against}`).toEqual(check.sheetTotals.filter((_, i) => split[i]));
      }
      for (const measure of s.measures.filter((m) => !m.recentOnly)) {
        const totals = s.totals[measure.id].all!;
        s.periods.forEach((period, i) => {
          if (totals[i] === null || gapMarker(id, measure.id, period)) return;
          expect(add(Object.values(s.rows).map((row) => row[measure.id]?.all?.[i] ?? 0)), `${id} ${measure.id} ${period}`).toBe(totals[i]);
        });
      }
    }
  });

  it("holds the same total in tables that count the same thing", () => {
    // Asy_D01 and Asy_D01a are both people claiming asylum; Ret_D01 and Ret_D02 are both returns.
    const claims = mart.series.claims.reconciliation.find((c) => c.against.includes("Grand Total"))!;
    const routes = mart.series.entryRoutes.reconciliation.find((c) => c.against.includes("Grand Total"))!;
    expect(routes.sheetTotals).toEqual(claims.sheetTotals);
    const byNationality = mart.series.returns.reconciliation.find((c) => c.against.includes("Grand Total"))!;
    const byDestination = mart.series.returnsToCountry.reconciliation.find((c) => c.against.includes("Grand Total"))!;
    expect(byDestination.sheetTotals).toEqual(byNationality.sheetTotals);
    for (const m of ["enforced", "voluntary", "refusedAtPort"]) expect(totalsFor("returnsToCountry", m).all, m).toEqual(totalsFor("returns", m).all);
    // Enforced and voluntary returns by first destination are the same returns, split another way.
    const split = ["toHomeCountry", "toEuMemberState", "toOtherCountry"].map((m) => totalsFor("returns", m).all);
    totalsFor("returns", "enforced").all.forEach((enforced, i) => {
      expect(add(split.map((list) => list[i]))).toBe((enforced ?? 0) + (totalsFor("returns", "voluntary").all[i] ?? 0));
    });
  });
});

describe("nationality mart: gaps are null with the publisher's marker, never zero", () => {
  it("has null for every named nationality wherever a measure is not split by nationality", () => {
    let gaps = 0;
    for (const id of ids) {
      const s = mart.series[id];
      for (const measure of s.measures) {
        const periods = measure.recentOnly || s.periodType === "calendar_year" ? s.recentPeriods : (s.periods as string[]);
        for (const [name, row] of Object.entries(s.rows)) {
          if (MARKER.test(name) || !row[measure.id]) continue;
          const held = measure.recentOnly || s.periodType === "calendar_year" ? row[measure.id].recent! : row[measure.id].all!;
          periods.forEach((period, i) => {
            const marker = measure.notByNationality[period];
            if (marker) gaps += 1;
            expect(held[i] === null, `${id} ${measure.id} ${name} ${period}`).toBe(Boolean(marker));
          });
        }
      }
    }
    expect(gaps).toBeGreaterThan(0);
  });

  it("carries the sheets' own markers", () => {
    expect(gapMarker("claims", "unaccompaniedChildren", 2005)).toBe("Total (pre-2006)");
    expect(gapMarker("claims", "unaccompaniedChildren", 2006)).toBeNull();
    expect(gapMarker("entryRoutes", "smallBoat", 2019)).toBe("Total (pre-2020)");
    expect(gapMarker("entryRoutes", "workSkilled", 2019)).toBe("Work Visa Total (pre-2020)");
    expect(gapMarker("onSupport", "section4", "2017-12-31")).toBe("N/A - Section 4 (pre-2018)");
    expect(gapMarker("onSupport", "section98", "2022-09-30")).toBe("N/A - Section 98 (pre-Dec 2022)");
    expect(gapMarker("onSupport", "total", "2024-12-31")).toBe("N/A - Subsistence Only (Dec 2023 - Dec 2024)");
    expect(gapMarker("inDetention", "people", "2023-09-30")).toBe("Not available");
    expect(gapMarker("claims", "dependants", 2001)).toMatch(/2002/);
  });

  it("gives a label the sheet never names 0 where the sheet covers the period and null where it does not", () => {
    const { all } = valuesFor("entryRoutes", "No such label", "smallBoat");
    const years = mart.series.entryRoutes.periods;
    expect(all[years.indexOf(2019)]).toBeNull();
    expect(all[years.indexOf(2021)]).toBe(0);
  });
});

describe.skipIf(heldBack)("nationality mart: agreement with what the site already publishes", () => {
  const flow = dashboard.nationalSystemDynamics.flowSeries;
  const stock = dashboard.nationalSystemDynamics.stockSeries;
  const sameEdition = dashboard.sources.find((s) => s.source_id === "asylum_claims")!.release_date === mart.release.releaseDate;
  const recentOf = (series: { periodLabel: string; value: number }[], periods: string[]) => periods.map((p) => series.find((x) => x.periodLabel === p)?.value);
  const recentTotal = (id: SeriesId, measures: string[]) => mart.series[id].recentPeriods.map((_, i) => add(measures.map((m) => totalsFor(id, m).recent[i])));

  it("is on the dashboard's edition", () => expect(sameEdition).toBe(true));

  it("matches the route dashboard's national quarterly series", () => {
    const quarters = mart.series.claims.recentPeriods;
    expect(recentTotal("claims", ["mainApplicants", "dependants"])).toEqual(recentOf(flow.claims, quarters));
    expect(recentTotal("initialDecisions", ["mainGrantsOfProtection", "mainGrantsOfOtherLeave"])).toEqual(recentOf(flow.mainApplicantGrants, quarters));
    expect(recentTotal("initialDecisions", ["mainRefusals"])).toEqual(recentOf(flow.mainApplicantRefusals, quarters));
    expect(recentTotal("initialDecisions", ["mainRefusals", "dependantRefusals"])).toEqual(recentOf(flow.initialRefusals, quarters));
  });

  it("matches the dashboard's people waiting and people on support at the latest quarter end", () => {
    const waiting = latestSnapshot("awaitingInitialDecision", null, "mainApplicants").value! + latestSnapshot("awaitingInitialDecision", null, "dependants").value!;
    expect(waiting).toBe(stock.awaitingInitialDecision.at(-1)!.value);
    expect(latestSnapshot("onSupport", null, "total").value).toBe(stock.supportedAsylum.at(-1)!.value);
    expect(latestSnapshot("onSupport", null, "hotel").value).toBe(stock.hotelAccommodation.at(-1)!.value);
    expect(latestSnapshot("onSupport", null, "total").date).toBe(stock.supportedAsylum.at(-1)!.periodEnd);
  });

  it("gives the national grant rate initialGrantRate() gives, from the same sum", () => {
    const national = initialGrantRate()!;
    const here = nationalityGrantRate(null);
    expect([here.grants, here.refusals, here.pct]).toEqual([national.grants, national.refusals, national.pct]);
    expect(nationalityGrantRate(null, "previous").pct).toBe(national.previousPct);
    expect(grantRatePct(0, 0)).toBeNull();
  });

  it("agrees with the grant rate file, nationality by nationality, when both are on one workbook", () => {
    // grant-rates-nationality.json is rebuilt by hand each quarter and wins if they differ: it is
    // the file the published finding reads, checked against table Asy_00b. On different
    // workbooks there is nothing to compare, and that is said, not failed.
    if (grantRates.source.sha256 !== mart.series.initialDecisions.source.sha256) {
      console.warn(`grant-rates-nationality.json is ${grantRates.source.edition}; the nationality mart is ${mart.release.edition}. Run "npm run ingest:grantrates".`);
      return;
    }
    expect(grantRates.latestYear.quarters).toEqual(latestYearWindows("initialDecisions").latest.quarters);
    for (const row of [...grantRates.table, ...grantRates.tooFewInLatestYear]) {
      const here = nationalityGrantRate(row.nationality);
      expect([here.grants, here.refusals], row.nationality).toEqual([row.grants, row.refusals]);
      if ("grantRatePct" in row) expect(here.pct, row.nationality).toBe(row.grantRatePct);
    }
    const all = nationalityGrantRate(null);
    expect([all.grants, all.refusals, all.pct]).toEqual([grantRates.latestYear.grants, grantRates.latestYear.refusals, grantRates.latestYear.grantRatePct]);
  });

  it("is on the small boats mart's edition, and never claims to be the same count", () => {
    expect(boats.source.releaseDate).toBe(mart.release.releaseDate);
    // Asy_D01a counts people by the date of the claim, IER_D01 arrivals by the date of arrival:
    // the sheet's own note says the two differ, so the mart must carry that note with the series.
    expect(seriesNote("entryRoutes", /Illegal Entry Routes detailed datasets/).text).toMatch(/date of arrival/);
    expect(mart.series.entryRoutes.status).toBe("Official statistics in development");
  });

  it("writes a detention summary that agrees with the nationality series", () => {
    expect(detention.edition).toBe(mart.release.edition);
    expect(detention.headline.in_detention_latest_date).toBe(latestSnapshot("inDetention", null, "people").value);
    expect(detention.headline.in_detention_snapshot_date).toBe(latestSnapshot("inDetention", null, "people").date);
    const years = mart.series.enteringDetention.periods;
    for (const row of detention.annual_series) expect(row.entering, String(row.year)).toBe(totalsFor("enteringDetention", "entering").all[years.indexOf(row.year)]);
  });
});

describe("nationality names: one list", () => {
  const names = new Set(nationalityEntries().map((n) => n.name));

  it("gives every label one slug, and finds it again", () => {
    const entries = nationalityEntries();
    expect(new Set(entries.map((n) => n.slug)).size).toBe(entries.length);
    for (const n of entries) {
      expect(n.slug, n.name).toBe(nationalitySlug(n.name));
      expect(n.slug, n.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(nationalityBySlug(n.slug)).toBe(n);
      expect(n.displayName).toBe(nationalityDisplayName(n.name));
    }
    expect(() => assertNoUnaliasedVariants([...names])).not.toThrow();
    expect(() => assertNoUnaliasedVariants(["South Korea", "Korea (South)"])).toThrow(/aliases/);
  });

  it("keeps labels that name no country out of the countries", () => {
    for (const label of ["Stateless", "Refugee", "Other and unknown", "Total (pre-2020)", "Not available", "N/A - Section 4 (pre-2018)"]) {
      expect(nationalityByName(label)?.namesCountry, label).toBe(false);
    }
    expect(nationalityByName("Afghanistan")?.namesCountry).toBe(true);
  });

  it.skipIf(heldBack)("uses the names the small boats chart uses", () => {
    const missing = boats.nationalities.filter((n) => n.namesCountry && !names.has(n.name)).map((n) => n.name);
    expect(missing).toEqual([]);
  });

  it("uses the names and slugs the convictions pages use", () => {
    for (const page of NATIONALITY_PAGES) {
      expect(names.has(page.name), page.name).toBe(true);
      expect(page.slug).toBe(nationalitySlug(page.name));
    }
  });

  it("uses the names the grant rate file uses, shown the same way", () => {
    for (const row of [...grantRates.table, ...grantRates.tooFewInLatestYear]) expect(names.has(row.nationality), row.nationality).toBe(true);
    expect(nationalityName("Gambia, The")).toBe("The Gambia");
    expect(nationalitySlug("Gambia, The")).toBe("gambia");
    expect(nationalitySlug("Congo (Democratic Republic)")).toBe("congo-democratic-republic");
  });
});

describe("the loader", () => {
  it("names the latest twelve months and the twelve before", () => {
    const { latest, previous } = latestYearWindows("claims");
    expect(latest.quarters).toEqual(mart.series.claims.recentPeriods.slice(4));
    expect(latest.label).toMatch(/^year ending (March|June|September|December) \d{4}$/);
    expect(previous.quarters.at(-1)! < latest.quarters[0]).toBe(true);
    expect(latest.range).toMatch(/^[A-Z][a-z]+ \d{4} to [A-Z][a-z]+ \d{4}$/);
  });

  it("keeps a part year out of the complete years", () => {
    const part = new Set((nationalitySeries("claims").partYears ?? []).map((p) => p.year));
    for (const { year } of completeYears("claims")) expect(part.has(year)).toBe(false);
    expect(completeYears("claims").length + part.size).toBe(nationalitySeries("claims").periods.length);
    expect(() => completeYears("onSupport")).toThrow();
  });

  it("adds the latest four quarters, and says nothing where one of them is not split", () => {
    const s = nationalitySeries("claims");
    const name = Object.keys(s.rows).find((n) => s.rows[n].mainApplicants)!;
    expect(yearEnding("claims", name, "mainApplicants").latest).toBe(add(s.rows[name].mainApplicants.recent!.slice(4)));
  });

  it("writes a source line with publisher, edition, table and date", () => {
    for (const id of ids) expect(seriesSourceLine(id), id).toMatch(new RegExp(`^Home Office, Immigration system statistics, year ending [A-Z][a-z]+ \\d{4}, table ${mart.series[id].table} \\(.+\\), published \\d{1,2} [A-Z][a-z]+ \\d{4}$`));
  });
});

describe("the transform's checks", () => {
  const spec = {
    id: "t", table: "T_01", sheet: "Data_T_01", period: "quarter", keyColumn: "Nationality", regionColumn: "Region", valueColumn: "Count",
    columns: ["Kind"],
    measures: [
      { id: "a", label: "A", where: (get: (c: string) => string) => get("Kind") === "A", marker: "Kind" },
      { id: "b", label: "B", where: (get: (c: string) => string) => get("Kind") === "B" }
    ],
    checks: [{ pivotRow: "Grand Total", measures: ["a", "b"] }]
  };
  const data = (rows: unknown[][]) => [["T_01: test - dataset"], ["Year", "Quarter", "Nationality", "Region", "Kind", "Count"], ...rows];
  const pivot = (total: number) => [["T_01: test - pivot"], ["Row Labels", "2024 Q1"], ["Grand Total", total]];
  const build = (rows: unknown[][], total: number, aliases = new Map<string, string>()) => buildNationalitySeries(spec as never, data(rows), pivot(total), aliases) as unknown as { series: NationalitySeries; printedAs: Map<string, string> };

  it("refuses rows that do not add up to the pivot sheet's total, even by one", () => {
    const rows = [[2024, "2024 Q1", "Here", "Somewhere", "A", 5], [2024, "2024 Q1", "There", "Somewhere", "B", 2]];
    expect(build(rows, 7).series.totals.a.recent).toEqual([5]);
    expect(() => build(rows, 8)).toThrow(/do not add up/);
  });

  it("refuses a cell that is not a whole count, a title that is another table's and a missing column", () => {
    expect(() => build([[2024, "2024 Q1", "Here", "Somewhere", "A", "*"]], 0)).toThrow(/cannot be read/);
    expect(() => build([[2023, "2024 Q1", "Here", "Somewhere", "A", 1]], 1)).toThrow(/year/);
    expect(() => buildNationalitySeries(spec as never, [["T_02: other"], ...data([]).slice(1)], pivot(0))).toThrow(/title/);
    expect(() => buildNationalitySeries({ ...spec, valueColumn: "People" } as never, data([]), pivot(0))).toThrow(/no "People" column/);
  });

  it("joins an aliased label, and keeps a marker as null for named nationalities", () => {
    const rows = [
      [2024, "2024 Q1", "Korea (South)", "Asia East", "B", 3],
      [2024, "2024 Q1", "South Korea", "Asia East", "B", 4],
      [2024, "2024 Q1", "South Korea", "Asia East", "Total (pre-2025)", 9]
    ];
    const built = build(rows, 7, new Map([["Korea (South)", "South Korea"]]));
    expect(built.series.rows["South Korea"].b.recent).toEqual([7]);
    expect(built.series.measures[0].notByNationality).toEqual({ "2024 Q1": "Total (pre-2025)" });
    expect(built.series.totals.a.recent).toEqual([null]);
    expect([...built.printedAs]).toEqual([["Korea (South)", "South Korea"]]);
  });

  it("reads dates and notes as the workbooks print them", () => {
    expect(isoDate("30 Sep 2026")).toBe("2026-09-30");
    expect(isoDate(46295)).toBe("2026-09-30");
    expect(() => isoDate("Q3")).toThrow();
    const notes = readTableNotes([["Notice number", "Notice text"], [1, "A notice"], ["Note number", "Note text", "Table"], [1, "For one", "T_01, T_01a"], [2, "For the other", "T_01a"], ["Note number", "Instruction"], [1, "Click"]], "T_01");
    expect(notes).toEqual({ notes: [{ number: 1, text: "For one" }], notices: [{ number: 1, text: "A notice" }] });
  });
});
