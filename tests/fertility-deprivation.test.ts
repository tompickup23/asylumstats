import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import iod from "../data/canonical/mhclg_iod/iod2025-lad-imd.json";
import { spearman } from "../scripts/lib/rank-stats.mjs";
import fertility from "../src/data/live/fertility-rates.json";

/**
 * A birth count is not a birth rate.
 *
 * This page was headlined "Women in the most deprived areas have 66% more births"
 * off 144,522 births against 87,216, and gave 1.66x as a fertility ratio. ONS
 * Table 8 publishes births by IMD decile and no denominator, so there is no count
 * of women aged 15-44 per decile to divide by, and deprived deciles have younger
 * age structures. An unknown share of the gradient is therefore age composition
 * rather than fertility.
 *
 * The site already enforces this rule elsewhere: the methodology forbids reading
 * an end-of-period asylum support count as throughput. This is the same error on
 * the demographic side, and it went out as a causal headline.
 *
 * So this asserts the denominator is still absent, and that no surface converts
 * the count ratio back into a rate claim while it is.
 */
const finding = readFileSync(
  join(process.cwd(), "src/content/findings/fertility-deprivation-gradient.md"),
  "utf8"
);

describe("the deprivation gradient is published as what it is", () => {
  it("still has no denominator, which is why the rate claim cannot return", () => {
    const gradient = fertility.deprivationGradient as Record<string, unknown>;
    expect(gradient.denominator).toBeNull();
    // If a women-15-44-by-decile count is ever obtained, this fails on purpose:
    // the rate becomes computable and the article should state it.
    for (const decile of Object.values(fertility.fertilityByIMD as Record<string, object>)) {
      expect(Object.keys(decile).sort()).toEqual(["births", "decile", "pctOfBirths"]);
    }
  });

  it("names the ratio a birth count ratio, not a fertility ratio", () => {
    const gradient = fertility.deprivationGradient as Record<string, unknown>;
    expect(gradient).toHaveProperty("birthCountRatio");
    expect(gradient).not.toHaveProperty("ratio");
    expect(String(gradient.insight)).toContain("not a fertility rate");
  });

  it("reproduces the published shares from the birth counts", () => {
    const byImd = fertility.fertilityByIMD as Record<string, { births: number; decile: number }>;
    const deciles = Object.values(byImd);
    const total = deciles.reduce((sum, d) => sum + d.births, 0);
    const quintile = (wanted: number[]) =>
      deciles.filter((d) => wanted.includes(d.decile)).reduce((sum, d) => sum + d.births, 0);

    const mostDeprived = quintile([1, 2]);
    const leastDeprived = quintile([9, 10]);
    expect(mostDeprived).toBe(144_522);
    expect(leastDeprived).toBe(87_216);
    expect(((mostDeprived / total) * 100).toFixed(1)).toBe("25.5");
    expect(((leastDeprived / total) * 100).toFixed(1)).toBe("15.4");
    expect(finding).toContain("25.5%");
    expect(finding).toContain("15.4%");
  });

  /**
   * Scanned with the correction notice removed. A dated retraction has to be able
   * to quote what it retracts, and a guard that banned the words everywhere would
   * delete the correction along with the claim, which is how a withdrawal quietly
   * becomes a deletion. The same exemption exists for the withdrawn model figures
   * in published-projection-figures.test.ts.
   */
  const body = finding.replace(/^> .*$/gm, "");

  it("keeps a dated correction that says what it withdrew", () => {
    expect(finding).toMatch(/> \*\*Correction, 7 September 2026\.\*\*/);
    expect(finding).toMatch(/poverty drives fertility/i);
  });

  it("makes no rate or causal claim from the gradient", () => {
    const banned: Array<[RegExp, string]> = [
      [/poverty drives fertility/i, "the causal headline"],
      [/women in the (most|poorest) deprived[^.]*(more births|66%)/i, "the rate claim"],
      [/have (66%|two-thirds) more births/i, "the rate claim, restated"],
      [/deprivation[- ]fertility ratio/i, "a fertility ratio label on a count ratio"],
    ];
    const offenders = banned.filter(([re]) => re.test(body)).map(([, label]) => label);
    expect(offenders).toEqual([]);
  });

  it("keeps the confounding argument, which the data does support", () => {
    expect(finding).toMatch(/confound/i);
  });

  it("says out loud that the denominator is missing", () => {
    expect(finding).toMatch(/no count of women aged 15-44 per decile/i);
  });
});

/**
 * Corrected on 25 December 2026. The page said the areas with the fastest ethnic change are the
 * most deprived, gave 567,412 births (the total without the 48 whose mother's age is not stated),
 * and read as if no ONS table crossed ethnic group with deprivation.
 */
describe("the claims corrected on 25 December 2026", () => {
  const body = finding.replace(/^>.*$/gm, "");
  const notice = (/> \*\*Correction, 25 December 2026\.\*\*[\s\S]*?\n\n/.exec(finding)?.[0] ?? "")
    .replace(/^> ?/gm, "")
    .replace(/\s+/g, " ");

  it("counts every birth, however ONS Table 8 is added up", () => {
    const deciles = Object.values(fertility.fertilityByIMD).reduce((sum, d) => sum + d.births, 0);
    const groups = Object.values(fertility.onsBirths2024ByEthnicity).reduce((sum, n) => sum + n, 0);
    expect(fertility.totalBirths2024).toBe(deciles);
    expect(groups).toBe(deciles);
    expect(body).toContain(`${deciles.toLocaleString("en-GB")} births in England`);
    expect(body).not.toContain("567,412");
  });

  it("states the link between ethnic change and deprivation that the data show", () => {
    const { areas } = JSON.parse(readFileSync(join(process.cwd(), "src/data/live/ethnic-projections.json"), "utf8"));
    const councils = iod.councils.map(({ code, values }) => ({
      name: areas[code].areaName as string,
      rank: values.rankOfAverageScore,
      fall: areas[code].baseline.groups.white_british - areas[code].current.census_groups.white_british
    }));
    const { rho, n } = spearman(councils.map((c) => [c.fall, -c.rank]));
    const inBoth = [...councils].sort((a, b) => b.fall - a.fall).slice(0, 20).filter((c) => c.rank <= 20);
    expect(notice).toContain(`Across the ${n} councils in England`);
    expect(notice).toContain(`rank correlation ${rho.toFixed(2)},`);
    expect(inBoth.length).toBe(2);
    expect(notice).toContain(`Only two of the 20 councils with the largest falls, ${inBoth.map((c) => c.name).join(" and ")}, are among`);
  });

  it("keeps the removed claims out", () => {
    const methodology = readFileSync(join(process.cwd(), "src/pages/methodology.astro"), "utf8");
    expect(body).not.toMatch(/fastest ethnic change|highest ethnic minority growth/i);
    expect(body).not.toMatch(/the published tables give ethnicity|ad-hoc request/i);
    expect(methodology).not.toMatch(/cross-tabulation is not available/i);
  });
});

/**
 * ONS counts births by the baby's ethnic group, "as defined by the mother" (cover sheet of the
 * linked births workbook). This site divided them by women counted by their own group and
 * published the result as a fertility rate: White British 1.31, Pakistani 2.52 and others,
 * withdrawn on 25 December 2026. A correction may quote them; nothing else may.
 */
describe("fertility rates by ethnic group stay withdrawn", () => {
  const dir = join(process.cwd(), "src/content/findings");
  const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
  const withdrawn = readFileSync(join(dir, "fertility-rate-reality-check.md"), "utf8");
  const rate = /(TFR|fertility rate)[^.\n]{0,60}\b(1\.31|2\.52|1\.28)\b|\b(1\.31|2\.52|1\.28)\b[^.\n]{0,40}(TFR|fertility rate)/i;

  it("the data file holds no rate worked out from the 2024 births", () => {
    for (const key of ["empiricalTFR", "empiricalTFRDetail", "sixGroupTFR", "nationalASFR", "nationalTFR"]) {
      expect(fertility).not.toHaveProperty(key);
    }
  });

  it("the piece is marked withdrawn and carries a dated correction", () => {
    expect(withdrawn).toMatch(/^withdrawn: true$/m);
    expect(withdrawn).toMatch(/> \*\*Correction, 25 December 2026\.\*\*/);
  });

  it("links to ONS's page for the workbook, on this piece and on the deprivation one", () => {
    for (const text of [withdrawn, finding]) {
      expect(text).toMatch(/^source_url: ".*\/datasets\/birthsinenglandandwaleslinkedbirths"$/m);
    }
  });

  it("no finding or method note states one outside a correction", () => {
    const texts = readdirSync(dir)
      .filter((f) => f.endsWith(".md") && f !== "fertility-rate-reality-check.md")
      .map((f) => [f, readFileSync(join(dir, f), "utf8").replace(/^> .*$/gm, "")]);
    texts.push(["methodology.astro", read("src/pages/methodology.astro")]);
    expect(texts.filter(([, text]) => rate.test(text)).map(([f]) => f)).toEqual([]);
  });
});
