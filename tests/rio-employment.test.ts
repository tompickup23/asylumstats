import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import XLSX from "../scripts/lib/xlsx.mjs";
import manifest from "../data/raw/manifests/home_office_rio.json";
import { loadRioEmployment, type RioCell } from "../src/lib/rio-employment";
import { getExplainer } from "../src/lib/explainers";

/**
 * R751: the refugee employment explainer reads the Home Office RIO tables through a mart.
 * Shape and provenance only, never a pinned figure: every value must be the published cell
 * it names, in the file whose hash the manifest records.
 */

const mart = loadRioEmployment();
const RAW = "data/raw/home_office_rio";

function cells(value: unknown, out: RioCell[] = []): RioCell[] {
  if (value && typeof value === "object") {
    if ("cell" in value && "value" in value) out.push(value as RioCell);
    else for (const child of Object.values(value)) cells(child, out);
  }
  return out;
}

describe("RIO employment mart", () => {
  it("banks each file with the hash in the manifest", () => {
    for (const file of manifest.files) {
      const bytes = readFileSync(join(RAW, file.file));
      expect(createHash("sha256").update(bytes).digest("hex"), file.file).toBe(file.sha256);
      expect(file.sourceUrl).toMatch(/^https:\/\/assets\.publishing\.service\.gov\.uk\//);
    }
  });

  it("holds only published cells, each equal to the cell it names", () => {
    const books = Object.fromEntries(
      Object.entries(mart.sources).map(([id, source]) => [id, XLSX.read(readFileSync(join(RAW, source.file)), { type: "buffer" })])
    );
    const groups: Array<[keyof typeof mart.sources, unknown]> = [
      ["employment", { people: mart.people, rate: mart.employmentRate }],
      ["hours", mart.hoursOfEmployed],
      ["earnings", mart.medianAnnualEarnings]
    ];
    let checked = 0;
    for (const [id, group] of groups) {
      for (const { cell, value } of cells(group)) {
        const [sheet, ref] = cell.split("!");
        expect(books[id].Sheets[sheet]?.[ref]?.v, `${id} ${cell}`).toBe(value);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it("follows each group from the year of the grant to the last year published, with rates between 0 and 100", () => {
    for (const [group, series] of Object.entries(mart.employmentRate)) {
      expect(series[0].yearsSinceStatus, group).toBe(0);
      series.forEach((point, i) => {
        expect(point.yearsSinceStatus, group).toBe(i);
        expect(point.employedPct.value).toBeGreaterThanOrEqual(0);
        expect(point.employedPct.value).toBeLessThanOrEqual(100);
      });
    }
  });
});

describe("Do refugees work in the UK?", () => {
  const explainer = getExplainer("do-refugees-work-in-the-uk")!;
  const last = mart.employmentRate.all.at(-1)!;

  it("exists and leads with the published rate for the last year", () => {
    expect(explainer).toBeDefined();
    expect(explainer.figure).toBe(`${last.employedPct.value}%`);
    expect(explainer.answer.startsWith(`${last.employedPct.value}%`)).toBe(true);
  });

  it("names the size of each group and says they are not the same people", () => {
    const people = (point: { employed: { value: number }; notEmployed: { value: number } }) =>
      (point.employed.value + point.notEmployed.value).toLocaleString("en-GB");
    const first = mart.employmentRate.all[0];
    const resettled = mart.employmentRate.resettled.at(-1)!;
    expect(explainer.answer).toContain(people(last));
    expect(explainer.answer).toContain(people(first));
    expect(explainer.answer).toContain(`${people(resettled)} people`);
    expect(explainer.answer).toMatch(/not the same people over time/);
    expect(explainer.seoDescription).toMatch(/followed for/);
    expect(explainer.basis.join(" ")).toMatch(/this site's reading of the measure, not a statement by the Home Office/);
  });

  it("says what is not counted and what it does not cover", () => {
    const text = [explainer.answer, ...explainer.basis].join(" ");
    expect(text).toMatch(/Self-employment is not/);
    expect(text).toMatch(/waiting for an asylum decision/);
    expect(text).toMatch(/England and Wales/);
  });

  it("publishes no tax or fiscal figure built on the rates", () => {
    const text = JSON.stringify(explainer);
    expect(text).not.toMatch(/tax (paid|take|contribution) of £|per refugee in tax|payback/i);
  });
});
