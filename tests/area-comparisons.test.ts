import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  COMPARISON_MEASURES,
  getAreaComparison,
  getIncomeFifths,
  loadAreaComparisons,
  rankOf,
  type ComparisonMeasure
} from "../src/lib/area-comparisons";

/**
 * The area comparisons mart, checked against its inputs. Nothing here pins a figure from
 * one release: every expectation is recomputed from local-route-latest.json and
 * income-taxpayers-la.json, so the next quarterly refresh passes or fails on agreement,
 * not on whether a number moved.
 */
const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const readJson = (path: string) => JSON.parse(readFileSync(resolve(ROOT, path), "utf8"));
const martText = readFileSync(resolve(ROOT, "data/marts/area_comparisons/area-comparisons.json"), "utf8");
const routes = readJson("data/marts/uk_routes/local-route-latest.json");
const income = readJson("src/data/live/income-taxpayers-la.json");
const aliases: Record<string, string> = readJson("src/data/area-code-aliases.json").aliases;
const mart = loadAreaComparisons();

const FIELD: Record<ComparisonMeasure, string> = {
  supported: "supportedAsylum",
  dispersal: "dispersalAccommodation",
  contingency: "contingencyAccommodation",
  ukraine: "homesForUkraineArrivals",
  afghan: "afghanProgrammePopulation"
};
const round = (value: number, dp: number) => Math.round(value * 10 ** dp) / 10 ** dp;
const rate = (count: number | null, population: number) => (count === null ? null : round((count / population) * 10000, 4));

/** Standard competition ranking, 1 = highest, recomputed independently of the transform. */
function expectedRank(values: (number | null)[], value: number | null): number | null {
  if (value === null) return null;
  return values.filter((v) => v !== null && v > value).length + 1;
}

/** Spearman's rho via average ranks, written separately from the transform's version. */
function spearman(xs: number[], ys: number[]): number {
  const avgRank = (v: number[]) => v.map((x) => v.filter((y) => y < x).length + (v.filter((y) => y === x).length + 1) / 2);
  const rx = avgRank(xs);
  const ry = avgRank(ys);
  const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  const mx = mean(rx);
  const my = mean(ry);
  const cov = rx.reduce((s, x, i) => s + (x - mx) * (ry[i] - my), 0);
  const vx = rx.reduce((s, x) => s + (x - mx) ** 2, 0);
  const vy = ry.reduce((s, y) => s + (y - my) ** 2, 0);
  return cov / Math.sqrt(vx * vy);
}

describe("area comparisons: shape", () => {
  it("covers every council in the Home Office table once, at its snapshot date", () => {
    expect(mart.snapshotDate).toBe(routes.snapshotDate);
    expect(mart.councils.map((c) => c.areaCode).sort()).toEqual(routes.areas.map((a: { areaCode: string }) => a.areaCode).sort());
    expect(mart.coverage.councils).toBe(routes.areas.length);
    expect(new Set(mart.councils.map((c) => c.countryName))).toEqual(new Set(mart.coverage.countries));
  });

  it("labels counts published and everything computed derived", () => {
    for (const c of mart.councils) {
      expect(c.population.basis).toBe("published");
      expect(c.income.basis).toBe("published");
      expect(c.income.rankBasis).toBe("derived");
      expect(c.income.fifthBasis).toBe("derived");
      for (const m of COMPARISON_MEASURES) {
        expect(c.measures[m].countBasis).toBe("published");
        expect(c.measures[m].rateBasis).toBe("derived");
        expect(c.measures[m].rankBasis).toBe("derived");
        expect(c.measures[m].rateInputs).toContain("population.value");
      }
    }
    for (const f of mart.fifths) expect(f.basis).toBe("derived");
    for (const r of mart.correlations) {
      expect(r.basis).toBe("derived");
      expect(r.inputs.length).toBe(2);
    }
  });

  it("defines every measure, with the Ukraine count marked as arrivals and the rest as stocks", () => {
    for (const m of COMPARISON_MEASURES) {
      const d = mart.definitions.measures[m];
      expect(d.counts.length).toBeGreaterThan(40);
      expect(d.inputField).toBe(FIELD[m]);
      expect(d.date).toBe(routes.snapshotDate);
      expect(d.kind).toBe(m === "ukraine" ? "arrivals" : "stock");
    }
    expect(mart.definitions.measures.ukraine.definitionSource).toMatch(/Notes sheet/);
  });
});

describe("area comparisons: every value names a complete source", () => {
  const REQUIRED = ["publisher", "title", "table", "edition", "date", "publishedAt", "sourceUrl"] as const;

  it("has complete source records", () => {
    for (const source of Object.values(mart.sources)) {
      for (const field of REQUIRED) expect(String(source[field] ?? "").length, field).toBeGreaterThan(0);
      expect(source.sourceUrl).toMatch(/^https:\/\//);
      expect(source.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("points every value block at a source that exists, with a column or cell", () => {
    for (const c of mart.councils) {
      expect(mart.sources[c.population.source]).toBeDefined();
      expect(c.population.column).toMatch(/^[A-Z]$/);
      for (const m of COMPARISON_MEASURES) {
        expect(mart.sources[c.measures[m].source]).toBeDefined();
        expect(c.measures[m].column).toMatch(/^[A-Z]$/);
      }
      expect(mart.sources[c.income.source]).toBeDefined();
      if (c.income.medianIncome !== null) {
        expect(c.income.cell).toMatch(/^N\d+$/);
        expect(c.income.sheet).toBe("Table_3_14");
        expect(c.income.edition).toBe(income.edition);
      }
    }
  });
});

describe("area comparisons: agreement with the inputs", () => {
  const suppressed = new Set(mart.suppressedCells.map((s) => `${s.areaCode}:${s.measure}`));

  it("carries every Home Office count and population exactly", () => {
    for (const area of routes.areas) {
      const c = getAreaComparison(area.areaCode)!;
      expect(c.population.value).toBe(area.population);
      expect(c.regionName).toBe(area.regionName);
      expect(c.countryName).toBe(area.countryName);
      for (const m of COMPARISON_MEASURES) {
        const expected = suppressed.has(`${area.areaCode}:${m}`) ? null : area[FIELD[m]];
        expect(c.measures[m].count, `${area.areaCode} ${m}`).toBe(expected);
      }
    }
  });

  it("lists suppressed cells exactly where the routes mart carries a null with a reason (R758)", () => {
    for (const s of mart.suppressedCells) {
      const area = routes.areas.find((a: { areaCode: string }) => a.areaCode === s.areaCode);
      expect(area, s.areaCode).toBeDefined();
      // Before R758 the routes transform read "*" as 0; a mart written then still holds 0.
      expect([0, null], `${s.areaName} now has a published count: the suppression list is stale`).toContain(area[FIELD[s.measure]]);
      if (area[FIELD[s.measure]] === null) expect(area.notPublished?.[FIELD[s.measure]], s.areaCode).toMatch(/Not a zero/);
      expect(getAreaComparison(s.areaCode)!.measures[s.measure].suppressed).toBe(true);
    }
  });

  it("carries every HMRC median income exactly, through the one code resolver", () => {
    for (const c of mart.councils) {
      const code = aliases[c.areaCode] ?? c.areaCode;
      expect(c.incomeCode).toBe(code);
      expect(c.income.medianIncome).toBe(income.areas[code].medianIncome);
      expect(c.income.cell).toBe(income.areas[code].source.cells.medianIncome);
    }
  });

  it("lists exactly the councils with no published median income as exceptions, each with a reason", () => {
    const missing = mart.councils.filter((c) => c.income.medianIncome === null).map((c) => c.areaCode).sort();
    expect(mart.incomeExceptions.map((e) => e.areaCode).sort()).toEqual(missing);
    for (const e of mart.incomeExceptions) expect(e.reason.length).toBeGreaterThan(30);
  });

  it("finds Barnsley and Sheffield under either code", () => {
    for (const [hoCode, hmrcCode] of Object.entries(aliases)) {
      expect(getAreaComparison(hmrcCode)).toBe(getAreaComparison(hoCode));
      expect(getAreaComparison(hoCode)?.areaCode).toBe(hoCode);
    }
  });
});

describe("area comparisons: derived values recompute", () => {
  it("rates are count / population * 10,000", () => {
    for (const c of mart.councils) {
      for (const m of COMPARISON_MEASURES) {
        expect(c.measures[m].ratePer10k).toBe(rate(c.measures[m].count, c.population.value));
      }
    }
  });

  it("ranks are standard competition ranks, 1 = highest, recomputed from the stored values", () => {
    for (const m of COMPARISON_MEASURES) {
      const rates = mart.councils.map((c) => c.measures[m].ratePer10k);
      const counts = mart.councils.map((c) => c.measures[m].count);
      for (const c of mart.councils) {
        expect(c.measures[m].rateRank).toBe(expectedRank(rates, c.measures[m].ratePer10k));
        expect(c.measures[m].countRank).toBe(expectedRank(counts, c.measures[m].count));
        expect(rankOf(c.areaCode, m)).toBe(c.measures[m].rateRank);
      }
    }
    const incomes = mart.councils.map((c) => c.income.medianIncome);
    for (const c of mart.councils) {
      expect(c.income.rank).toBe(expectedRank(incomes, c.income.medianIncome));
      expect(rankOf(c.areaCode, "income")).toBe(c.income.rank);
    }
  });

  it("fifths split councils with income into equal-count groups, in income order", () => {
    const fifths = getIncomeFifths();
    expect(fifths.map((f) => f.fifth)).toEqual([1, 2, 3, 4, 5]);
    const withIncome = mart.councils.filter((c) => c.income.medianIncome !== null);
    const sizes = fifths.map((f) => f.councils);
    expect(sizes.reduce((s, x) => s + x, 0)).toBe(withIncome.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
    for (let i = 0; i < fifths.length; i += 1) {
      const members = fifths[i].areaCodes.map((code) => getAreaComparison(code)!);
      expect(members.length).toBe(fifths[i].councils);
      for (const c of members) expect(c.income.fifth).toBe(i + 1);
      const incomes = members.map((c) => c.income.medianIncome!);
      expect(fifths[i].incomeMin).toBe(Math.min(...incomes));
      expect(fifths[i].incomeMax).toBe(Math.max(...incomes));
      if (i > 0) expect(fifths[i].incomeMin).toBeGreaterThanOrEqual(fifths[i - 1].incomeMax);
      expect(fifths[i].population).toBe(members.reduce((s, c) => s + c.population.value, 0));
    }
    for (const c of mart.councils.filter((c) => c.income.medianIncome === null)) expect(c.income.fifth).toBeNull();
  });

  it("fifth counts, aggregate rates and shares recompute and sum to the totals", () => {
    const fifths = getIncomeFifths();
    for (const m of COMPARISON_MEASURES) {
      let countSum = 0;
      let shareSum = 0;
      for (const f of fifths) {
        const members = f.areaCodes.map((code) => getAreaComparison(code)!);
        const withCount = members.filter((c) => c.measures[m].count !== null);
        const count = withCount.reduce((s, c) => s + c.measures[m].count!, 0);
        const population = withCount.reduce((s, c) => s + c.population.value, 0);
        expect(f.measures[m].count).toBe(count);
        expect(f.measures[m].populationCovered).toBe(population);
        // Sum of counts over sum of population, never a mean of council rates.
        expect(f.measures[m].ratePer10k).toBe(rate(count, population));
        expect(f.measures[m].sharePct).toBe(round((count / mart.totals.measures[m].count) * 100, 2));
        countSum += count;
        shareSum += f.measures[m].sharePct!;
      }
      expect(countSum).toBe(mart.totals.measures[m].count);
      expect(Math.abs(shareSum - 100)).toBeLessThanOrEqual(0.05);
      const all = mart.councils.reduce((s, c) => s + (c.measures[m].count ?? 0), 0);
      const row = mart.reconciliation.fifthsAgainstAllCouncils.find((r) => r.measure === m)!;
      expect(row.allCouncilsSum).toBe(all);
      expect(row.fifthsSum + row.excludedForNoIncome).toBe(all);
      expect(row.agrees).toBe(true);
    }
  });

  it("correlations recompute with tie handling, over the councils with both values", () => {
    for (const r of mart.correlations) {
      const [xPath, yPath] = r.inputs;
      const pick = (c: (typeof mart.councils)[number], path: string): number | null => {
        if (path === "income.medianIncome") return c.income.medianIncome;
        const [, m] = path.split(".");
        return c.measures[m as ComparisonMeasure].ratePer10k;
      };
      const pairs = mart.councils.map((c) => [pick(c, xPath), pick(c, yPath)]).filter(([x, y]) => x !== null && y !== null) as number[][];
      expect(r.n).toBe(pairs.length);
      expect(r.rho).toBeCloseTo(spearman(pairs.map((p) => p[0]), pairs.map((p) => p[1])), 4);
      expect(Math.abs(r.rho)).toBeLessThanOrEqual(1);
    }
    expect(mart.correlations.map((r) => r.id)).toContain("dispersal_ukraine");
  });
});

describe("area comparisons: reconciliation with the published England row", () => {
  it("records the council sum against Reg_01 for each measure the Home Office totals", () => {
    const totals = routes.publishedEnglandTotals;
    const published: Partial<Record<ComparisonMeasure, number>> = {
      supported: totals.supportedAsylum,
      afghan: totals.afghanProgrammePopulation,
      ukraine: totals.homesForUkraineArrivals
    };
    const england = mart.councils.filter((c) => c.countryName === "England");
    for (const row of mart.reconciliation.englandAgainstReg01) {
      const sum = england.reduce((s, c) => s + (c.measures[row.measure].count ?? 0), 0);
      expect(row.councilSum).toBe(sum);
      expect(row.publishedEnglandTotal).toBe(published[row.measure]);
      expect(row.difference).toBe(row.publishedEnglandTotal - row.councilSum);
      expect(row.reason.length).toBeGreaterThan(10);
    }
  });

  it("agrees exactly for the two stocks, and the Ukraine row is never below the councils", () => {
    const rows = Object.fromEntries(mart.reconciliation.englandAgainstReg01.map((r) => [r.measure, r]));
    expect(rows.supported.difference).toBe(0);
    expect(rows.afghan.difference).toBe(0);
    expect(rows.ukraine.difference).toBeGreaterThanOrEqual(0);
  });
});

describe("area comparisons: text", () => {
  it("has no dash characters in any string", () => {
    // Figure, en, em and horizontal-bar dashes, built from code points so this file has none.
    const chars = String.fromCodePoint(0x2012, 0x2013, 0x2014, 0x2015);
    const dashes = martText.match(new RegExp(`.{0,40}(?:[${chars}]| - |&[nm]dash;).{0,40}`, "g")) ?? [];
    expect(dashes).toEqual([]);
  });
});
