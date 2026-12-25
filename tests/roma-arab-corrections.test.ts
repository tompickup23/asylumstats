import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import fertility from "../src/data/live/fertility-rates.json";
import rawProjections from "../src/data/live/ethnic-projections.json";

/**
 * A child-woman ratio is not a fertility rate.
 *
 * Two pages multiplied Census child-woman ratios by six and printed the answers as total
 * fertility rates: 2.56, 1.33, 2.02 and 1.71. A child and its mother can be recorded in
 * different ethnic groups, so they were not rates. The same pages said nobody had
 * projected these groups before, which published projections contradict. Both claims were
 * withdrawn on 25 December 2026.
 *
 * Each page is read without its correction notices, because a notice has to quote what it
 * withdraws. The same exemption exists in fertility-deprivation.test.ts.
 */
interface Area {
  areaName: string;
  current: { groups_detail: Record<string, number> };
  projections_detail: Record<string, Record<string, number>>;
  withheldYears: number[];
}
const file = rawProjections as unknown as {
  methodology: string;
  rangesMeta: { groups: string[] };
  areas: Record<string, Area>;
};
const areas = Object.values(file.areas);
const named = (name: string) => areas.find((area) => area.areaName === name)!;

const read = (slug: string) =>
  readFileSync(join(process.cwd(), `src/content/findings/${slug}.md`), "utf8");
const page = { roma: read("roma-gypsy-tracking"), arab: read("arab-population-projections") };
const text = { roma: page.roma.replace(/^>.*$/gm, ""), arab: page.arab.replace(/^>.*$/gm, "") };

describe("the Roma, Gypsy or Irish Traveller and Arab pages", () => {
  it.each(["roma", "arab"] as const)("%s: repeats no withdrawn claim outside a dated correction", (key) => {
    expect(page[key]).toMatch(/^> \*\*Correction, 25 December 2026\.\*\*/m);
    const banned: Array<[RegExp, string]> = [
      [/\bTFR\b|CWR|implied fertility/i, "a ratio labelled as a fertility rate"],
      [/\b(2\.56|1\.33|2\.02|1\.71)\b/, "a withdrawn rate"],
      [/highest[^.]{0,40} of any group/i, "the highest of any group"],
      [/\bfirst (time|project|to (project|separate))|\bnever\b|\bhas ever\b|until now|previously (hidden|invisible)/i, "a claim to be the first"],
      [/Housing Act 2004|Planning Policy for Traveller Sites/i, "law or policy no longer in force"],
      [/confidence interval/i, "a range the model does not give"],
      [/2021 introduced/i, "the Arab category dated to 2021, not 2011"],
      [/NEWETHPOP[^.]{0,40}merged both/i, "NEWETHPOP said to put both groups in White Other"],
      [/\brural\b/i, "Travellers said to be concentrated in rural councils"],
    ];
    expect(banned.filter(([claim]) => claim.test(text[key])).map(([, label]) => label)).toEqual([]);
  });

  it("print the child-woman ratios the data file holds, and say they are not fertility rates", () => {
    const ratios = fertility.censusCWR as Record<string, number>;
    const at = (group: string) => ratios[group].toFixed(2);
    expect(text.roma).toContain(`${at("WGT")} children aged 0 to 4 for every woman aged 15 to 44`);
    expect(text.roma).toContain(`${at("WRO")} in the Roma group and ${at("WBI")} in the White British group`);
    expect(text.roma).toContain("these are not fertility rates");
    expect(text.arab).toContain(`${at("ARB")} in the Arab group and ${at("WBI")} in the White British group`);
    expect(text.arab).toContain("neither ratio is a fertility rate");

    // "The highest of any White group", and the notice's five groups above it.
    expect(Math.max(...["WBI", "WIR", "WRO", "WHO"].map((group) => ratios[group]))).toBeLessThan(ratios.WGT);
    expect(Object.values(ratios).filter((ratio) => ratio > ratios.WGT)).toHaveLength(5);
  });

  it("list the councils with the highest Roma and Traveller shares, leaving out the fitted bases", () => {
    const fitted = /They are (.+?)\. Census 2011/.exec(file.methodology)![1].match(/[EW]\d{8}/g)!;
    expect(text.roma).toContain(`for ${fitted.length} councils the custom dataset suppresses`);
    const observed = Object.entries(file.areas).filter(([code]) => !fitted.includes(code)).map(([, area]) => area);

    for (const [heading, group] of [["**Roma are", "WRO"], ["**Gypsy/Irish Travellers are", "WGT"]]) {
      const list = text.roma.slice(text.roma.indexOf(heading)).split("\n\n")[0];
      const printed = [...list.matchAll(/^- (.+): ([\d.]+)%$/gm)].map(([, name, share]) => [name, Number(share)]);
      const highest = observed
        .map((area): [string, number] => [area.areaName, area.current.groups_detail[group] ?? 0])
        .sort((a, b) => b[1] - a[1])
        .slice(0, printed.length);
      expect(printed.length).toBeGreaterThan(0);
      expect(Object.fromEntries(printed)).toEqual(Object.fromEntries(highest));
    }
  });

  it("name the councils with no Roma or no Traveller projection", () => {
    const without = (group: string) =>
      Object.values(file.areas)
        .filter((area) => !(group in area.projections_detail["2051"]))
        .map((area) => area.areaName.replace(/^City of London$/, "the City of London").replace(/^Isles/, "the Isles"));
    const [ribble, city, scilly] = ["Ribble Valley", "the City of London", "the Isles of Scilly"];
    expect(without("WGT").sort()).toEqual([ribble, city, scilly].sort());
    expect(without("WRO")).toEqual([scilly]);
    expect(text.roma).toContain(
      `There is no Gypsy or Irish Traveller projection for ${ribble}, ${city} or ${scilly}, and no Roma projection for ${scilly}.`
    );
  });

  it("rest the Roma and Traveller limits on what the projection file says about itself", () => {
    expect(file.methodology).toContain("Roma split from Gypsy/Traveller using 2021 proportions");
    expect(file.rangesMeta.groups).toEqual(["white_british", "white_other", "asian", "black", "mixed", "other"]);
  });

  it("print the Arab shares, the count of councils and the exceptions in the projection file", () => {
    const oneDecimal = (share: number) => (Math.round(share * 10) / 10).toFixed(1);
    const printed = [...text.arab.matchAll(/^- (.+): ([\d.]+)% to ([\d.]+)%$/gm)].map(([, ...row]) => row);
    expect(printed).toHaveLength(8);
    for (const [name, from, to] of printed) {
      const { current, projections_detail } = named(name);
      expect([from, to], name).toEqual([current.groups_detail.ARB, projections_detail["2051"].ARB].map(oneDecimal));
    }

    // Whole hundredths, because eight councils sit exactly on three times.
    const hundredths = (share: number) => Math.round(share * 100);
    const projected = areas.filter((area) => "ARB" in area.projections_detail["2051"]);
    const shown = projected.filter((area) => !area.withheldYears.includes(2051));
    const tripled = shown.filter(
      (area) => hundredths(area.projections_detail["2051"].ARB) >= 3 * hundredths(area.current.groups_detail.ARB)
    );
    expect(text.arab).toContain(`in ${tripled.length} of ${shown.length} councils by 2051`);

    expect(text.arab).toContain("except three: the Isles of Scilly, Merthyr Tydfil and Torridge.");
    const without = areas.filter((area) => !projected.includes(area)).map((area) => area.areaName);
    expect(without.sort()).toEqual(["Isles of Scilly", "Merthyr Tydfil", "Torridge"]);
  });

  it("name only councils where the Arab group is projected to grow faster than most others", () => {
    const outpacesMost = (name: string) => {
      const { current, projections_detail } = named(name);
      const growth = (group: string) => (projections_detail["2051"][group] ?? 0) / current.groups_detail[group];
      const others = Object.keys(current.groups_detail).filter((group) => group !== "ARB");
      return others.filter((group) => growth(group) < growth("ARB")).length > others.length / 2;
    };
    const examples = /In areas like (.+?) \(.+?\) and (.+?) \(/.exec(text.arab)!.slice(1);
    expect(examples).toHaveLength(2);
    expect(examples.filter((name) => !outpacesMost(name))).toEqual([]);
    // Westminster was the example withdrawn on 25 December 2026.
    expect(outpacesMost("Westminster")).toBe(false);
  });
});
