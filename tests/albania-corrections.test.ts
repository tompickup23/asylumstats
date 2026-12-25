import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import map from "../src/data/live/nationality-ethnicity-map.json";

/**
 * The Albanian finding read a Census 2021 share of residents as the identity of asylum
 * seekers, put Albania second for asylum claims when it is sixth, and printed a Somali
 * count that added Somalilanders twice. Corrected on 25 December 2026. These tie its
 * Census figures to the data file and stop the removed claims coming back.
 *
 * Albania's rank is not tested: it is dated in the text and can change with a release.
 */
interface Row {
  nationality: string;
  censusPopulation: number | null;
  ethnicDistribution: Record<string, number>;
  columnsUsed: string[];
}
const rows = map.mapping as unknown as Row[];
const row = (nationality: string) => rows.find((r) => r.nationality === nationality)!;

const finding = readFileSync(
  join(process.cwd(), "src/content/findings/albanian-white-other-finding.md"),
  "utf8"
);
/** The text without its correction notices, which have to quote what they withdraw. */
const live = finding.replace(/^>.*$/gm, "");
const toNumber = (text: string) => Number(text.replace(/,/g, ""));

describe("the nationality to ethnic group map", () => {
  it("counts each Census column once", () => {
    const repeated = rows.filter((r) => new Set(r.columnsUsed).size !== r.columnsUsed.length);
    expect(repeated.map((r) => r.nationality)).toEqual([]);
  });

  it("gives a share only to a broad group that one of its Census columns belongs to", () => {
    // "Mixed: Chinese and White" was filed under White Other until 25 December 2026.
    const headings: Record<string, string> = {
      white_other: "White", asian: "Asian", black: "Black", mixed: "Mixed", other: "Other ethnic group"
    };
    const misfiled = rows
      .filter((r) => r.censusPopulation !== null)
      .flatMap((r) =>
        Object.keys(r.ethnicDistribution)
          .filter((group) => !r.columnsUsed.some((column) => column.startsWith(`Ethnic group (detailed): ${headings[group]}`)))
          .map((group) => `${r.nationality}, ${group}`)
      );
    expect(misfiled).toEqual([]);
  });

  it("says how many detailed groups it reads, and for where", () => {
    expect(map.methodology).toContain("287 detailed groups, summed over the councils in England");
  });
});

describe("the Albanian finding", () => {
  it("prints each group's count and shares as the data file holds them", () => {
    const names: Record<string, string> = {
      Afghan: "Afghanistan", Somali: "Somalia", Iranian: "Iran", Polish: "Poland", Pakistani: "Pakistan"
    };
    const groups: Record<string, string> = { "White Other": "white_other", Asian: "asian", Black: "black", Other: "other" };
    const lines = [...live.matchAll(/^- \*\*(\w+)\*\* \(([\d,]+)[^)]*\): (.+)$/gm)];
    expect(lines.map(([, name]) => name).sort()).toEqual(Object.keys(names).sort());
    for (const [, name, count, shares] of lines) {
      const { censusPopulation, ethnicDistribution } = row(names[name]);
      expect(toNumber(count), name).toBe(censusPopulation);
      for (const [, share, group] of shares.matchAll(/([\d.]+)% (White Other|Asian|Black|Other)/g)) {
        expect(Number(share), `${name}, ${group}`).toBe(ethnicDistribution[groups[group]]);
      }
    }
  });

  it("leads with the Albanian share in the data file, and the counts behind it", () => {
    const { censusPopulation, ethnicDistribution } = row("Albania");
    expect(live).toContain(`stat_value: "${ethnicDistribution.white_other}%"`);
    const [, white, total] = live.match(/([\d,]+) of the ([\d,]+) people in England who gave Albanian/)!;
    expect(toNumber(total)).toBe(censusPopulation);
    expect(((toNumber(white) / toNumber(total)) * 100).toFixed(1)).toBe(String(ethnicDistribution.white_other));
  });

  it("counts only the nationalities the Census table has a category for", () => {
    const [, printed] = live.match(/We mapped (\d+) asylum-relevant nationalities/)!;
    expect(Number(printed)).toBe(rows.filter((r) => r.censusPopulation !== null).length);
  });

  it("splits the 57,360 outcomes into parts that add up to it", () => {
    const parts = live.match(
      /([\d,]+) grants and refusals at initial decision for Albanians, another ([\d,]+) withdrawals and ([\d,]+) administrative outcomes/
    )!;
    expect(parts.slice(1).reduce((sum, part) => sum + toNumber(part), 0)).toBe(57_360);
  });

  it("keeps a dated correction that names what it withdrew", () => {
    expect(finding).toMatch(/^> \*\*Correction, 25 December 2026\.\*\*/m);
    for (const withdrawn of ["second-largest", "57,360", "218,029", "294"]) expect(finding).toContain(withdrawn);
  });

  it("makes none of the removed claims outside the correction", () => {
    const banned: Array<[RegExp, string]> = [
      [/second[- ]largest/i, "Albania as the second-largest nationality"],
      [/57,360|decisions to date/i, "withdrawals counted as decisions"],
      [/asylum seekers/i, "a Census share applied to asylum seekers"],
      [/(not|n't)\b[^.]{0,40}\bethnic minorit/i, "White Other treated as outside the ethnic minorities"],
      [/interpret|\bEAL\b|language support/i, "the unsourced claim on demand for services"],
      [/218,029/, "the Somali count that added Somalilanders twice"],
      [/55% Other|40% Asian|manual estimate/i, "an estimate for Iraqis and Syrians, who have no category in the table"],
      [/\b294\b/, "the column count given as a number of groups"]
    ];
    expect(banned.filter(([re]) => re.test(live)).map(([, label]) => label)).toEqual([]);
  });
});
