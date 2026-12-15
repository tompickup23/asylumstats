import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  computeComparisonFindings,
  render,
  templates,
  MART_PATH,
  OUTPUT_PATH,
  FINDINGS_DIR,
  TOKEN
} from "../scripts/findings/comparison-findings.mjs";
import { arrangeResearch, type ResearchItem } from "../src/lib/research-sections";

/**
 * The comparisons findings (R756). Their prose is rendered from templates in
 * scripts/findings/templates/ with every number taken from comparison-findings.json, so:
 *
 *   - the templates hold no hand-typed figure,
 *   - each committed finding is exactly its template rendered from the committed JSON,
 *   - every number in a finding is traceable to a display value in that JSON,
 *   - while the mart still holds the edition the findings describe, the JSON is exactly
 *     what the statistics give from the mart. Once a refresh moves the mart on, the
 *     findings describe their own date, and that check is skipped, as in
 *     tests/dated-findings.test.ts. No release figure is typed in this file.
 */
const mart = JSON.parse(readFileSync(MART_PATH, "utf8"));
const stored = JSON.parse(readFileSync(OUTPUT_PATH, "utf8"));
const all = templates();

// Text in a template that contains a digit but is not a figure.
const NOT_FIGURES = [
  /^date: "\d{4}-\d{2}-\d{2}"$/m,
  /per 10,000/g,
  /10,000 residents/g,
  /\b5% level/g,
  /File 10/g,
  /n minus 2 degrees/g,
  /add to 100 because of rounding/g,
  /where 1 is the most deprived/g
];
const strip = (text: string) => {
  let out = text.replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, "").replace(TOKEN, "");
  for (const re of NOT_FIGURES) out = out.replace(re, "");
  return out;
};

describe("comparisons findings: computed statistics", () => {
  it("names every source with publisher, title, table, date and link", () => {
    for (const key of ["homeOffice", "iod", "hmrc"]) {
      const s = stored.sources[key];
      for (const field of ["publisher", "title", "table", "edition", "publishedAt", "sourceUrl"]) {
        expect(s[field], `${key}.${field}`).toBeTruthy();
      }
    }
  });

  it("covers every English council and only English councils", () => {
    const english = mart.councils.filter((c: any) => c.countryName === "England").length;
    expect(stored.coverage.country).toBe("England");
    expect(stored.coverage.councils).toBe(english);
    expect(stored.fifths.reduce((s: number, f: any) => s + f.councils, 0)).toBe(english);
    expect(new Set(stored.fifths.flatMap((f: any) => f.areaCodes)).size).toBe(english);
  });

  it("reconciles fifths to the England totals and shares to 100", () => {
    for (const m of ["supported", "dispersal", "contingency", "ukraine"]) {
      const sum = stored.fifths.reduce((s: number, f: any) => s + f.measures[m].count, 0);
      expect(sum, m).toBe(stored.england.totals[m].count);
      const shares = stored.fifths.reduce((s: number, f: any) => s + f.measures[m].sharePct, 0);
      expect(shares, m).toBeCloseTo(100, 9);
    }
    expect(stored.fifths.reduce((s: number, f: any) => s + f.population, 0)).toBe(stored.england.population);
  });

  it("orders fifths by MHCLG's published rank, most deprived first, with no rank shared", () => {
    expect(stored.england.publishedRankTies).toBe(0);
    for (let i = 1; i < stored.fifths.length; i++) {
      expect(stored.fifths[i].rankFrom).toBeGreaterThan(stored.fifths[i - 1].rankTo);
    }
  });

  it("marks every derived statistic as derived and names its inputs", () => {
    for (const c of stored.correlations) {
      expect(c.basis).toBe("derived");
      expect(c.inputs.length).toBeGreaterThanOrEqual(2);
      expect(c.p).toBeGreaterThanOrEqual(0);
      expect(c.p).toBeLessThanOrEqual(1);
      expect(Math.abs(c.rho)).toBeLessThanOrEqual(1);
      expect(c.significantAt5pct).toBe(c.p < 0.05);
    }
    for (const f of stored.fifths) expect(f.basis).toBe("derived");
  });

  it("cross-tabulates every English council once", () => {
    const cells = stored.crossTab.flatMap((r: any) => r.bySupportFifth);
    expect(cells.reduce((s: number, n: number) => s + n, 0)).toBe(stored.coverage.councils);
  });

  const current =
    mart.snapshotDate === stored.snapshotDate &&
    mart.sources.iod.sha256 === stored.inputs.iod.sha256 &&
    mart.sources.hmrc.edition === stored.inputs.hmrc.edition;
  it.skipIf(!current)("is exactly what the statistics give from the mart for the same editions", () => {
    expect(JSON.parse(JSON.stringify(computeComparisonFindings(mart)))).toEqual(stored);
  });
});

describe("comparisons findings: the claims the prose makes still hold for its figures", () => {
  const corr = Object.fromEntries(stored.correlations.map((c: any) => [c.id, c]));
  const f1 = stored.fifths[0];
  const f5 = stored.fifths[4];

  it("dispersal is over-represented in the most deprived fifth, under in the least", () => {
    expect(f1.measures.dispersal.sharePct).toBeGreaterThan(f1.populationSharePct);
    expect(f5.measures.dispersal.sharePct).toBeLessThan(f5.populationSharePct);
    expect(f1.measures.dispersal.ratePer10k).toBeGreaterThan(f5.measures.dispersal.ratePer10k);
  });

  it("dispersal and support rise with deprivation and fall with income, significantly", () => {
    expect(corr.deprivation_dispersal.rho).toBeGreaterThan(0);
    expect(corr.deprivation_dispersal.significantAt5pct).toBe(true);
    expect(corr.deprivation_supported.rho).toBeGreaterThan(0);
    expect(corr.deprivation_supported.significantAt5pct).toBe(true);
    expect(corr.income_dispersal.rho).toBeLessThan(0);
  });

  it("contingency accommodation is weak on both measures, which is what 'no clear pattern' says", () => {
    expect(Math.abs(corr.deprivation_contingency.rho)).toBeLessThan(0.2);
    expect(Math.abs(corr.income_contingency.rho)).toBeLessThan(0.2);
    expect(corr.income_contingency.rho).toBeGreaterThan(0);
  });

  it("Homes for Ukraine runs the other way to dispersal and to deprivation", () => {
    expect(corr.ukraine_dispersal.rho).toBeLessThan(0);
    expect(corr.ukraine_dispersal.significantAt5pct).toBe(true);
    expect(corr.deprivation_ukraine.rho).toBeLessThan(0);
    expect(f5.measures.ukraine.ratePer10k).toBeGreaterThan(f1.measures.ukraine.ratePer10k);
  });

  it("some of the most deprived councils are below the England rate, so the pattern is not a rule", () => {
    expect(stored.mostDeprivedBelowEnglandRate.length).toBeGreaterThan(0);
    for (const c of stored.mostDeprivedBelowEnglandRate) {
      expect(c.ratePer10k).toBeLessThan(stored.england.totals.supported.ratePer10k);
      expect(c.rankOfAverageScore).toBeLessThanOrEqual(f1.rankTo);
    }
  });
});

describe("comparisons findings: prose", () => {
  it("has three templates", () => {
    expect(all.map((t) => t.slug).sort()).toEqual([
      "asylum-dispersal-most-deprived-councils",
      "deprivation-and-asylum-support-council-by-council",
      "homes-for-ukraine-and-asylum-dispersal-two-maps"
    ]);
  });

  for (const { slug, template } of all) {
    const committed = readFileSync(join(FINDINGS_DIR, `${slug}.md`), "utf8");

    it(`${slug}: the template types no figure by hand`, () => {
      const digits = strip(template).match(/\d[\d,.]*/g) ?? [];
      expect(digits).toEqual([]);
    });

    it(`${slug}: is its template rendered from the committed JSON, unedited`, () => {
      expect(committed).toBe(render(template, stored.display));
    });

    it(`${slug}: every number in it is a display value of the JSON`, () => {
      const values = Object.values(stored.display).join("\n");
      const numbers = strip(committed).match(/\d+(?:,\d{3})*(?:\.\d+)?%?/g) ?? [];
      expect(numbers.length).toBeGreaterThan(5);
      const untraced = numbers.filter((n) => !values.includes(n));
      expect(untraced).toEqual([]);
    });

    it(`${slug}: names the measure, the coverage, both dates and the basis`, () => {
      expect(committed).toContain(stored.display.iodTitle);
      expect(committed).toContain("rank of average score");
      expect(committed).toContain("England only");
      expect(committed).toContain(stored.display.hoDate);
      expect(committed).toContain(stored.display.iodPublished);
      expect(committed).toContain("**Basis:**");
      expect(committed).toMatch(/do(?:es)? not show a cause/);
    });
  }

  it("keeps drafts off /findings/ and the homepage Latest strip", () => {
    const item = (id: string, draft: boolean): ResearchItem => ({
      id,
      data: { category: "routes", date: "2099-01-01", content_type: "finding", draft }
    });
    const { latest, featured, groups } = arrangeResearch([item("draft", true), item("live", false)]);
    const shown = [...latest, ...featured, ...groups.flatMap((g) => g.items)].map((i) => i.id);
    expect(shown).toEqual(["live"]);
  });
});
