import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadFnoCommunity, type FnoSeries } from "../src/lib/fno-community";

const mart = loadFnoCommunity();
const { enforcementAction, deportationAction } = mart;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sourceFiles(join(dir, entry.name)) : /\.(astro|ts|mjs|md)$/.test(entry.name) ? [join(dir, entry.name)] : []
  );
}

describe("foreign national offenders in the community: context mart", () => {
  it.each([["FNO_08a", enforcementAction], ["FNO_08", deportationAction]] as Array<[string, FnoSeries]>)(
    "%s: sourced, contiguous quarter ends, with the notes its title cites",
    (table, series) => {
      expect(series.source).toMatchObject({ publisher: "Home Office", table, basis: "published_statistic" });
      expect(series.source.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(series.source.sourceUrl).toMatch(/^https:\/\/assets\.publishing\.service\.gov\.uk\//);
      expect(series.source.notes.length).toBeGreaterThan(0);
      for (const note of series.source.notes) {
        expect(note.paragraphs.length).toBeGreaterThan(0);
        for (const p of note.paragraphs) expect(p.text).not.toBe("");
      }
      const at = series.quarters.map((q) => Number(q.quarter.slice(0, 4)) * 4 + Number(q.quarter.slice(6)));
      at.slice(1).forEach((n, i) => expect(n).toBe(at[i] + 1));
      for (const q of series.quarters) {
        expect(Number.isInteger(q.people) && q.people > 0).toBe(true);
        expect(q.cell.startsWith(`${table}!`)).toBe(true);
      }
    }
  );

  it("keeps the two definitions apart: no combined list and no shared quarter", () => {
    const arrays = Object.values(mart).filter(Array.isArray);
    expect(arrays).toEqual([]);
    const older = new Set(deportationAction.quarters.map((q) => q.quarter));
    expect(enforcementAction.quarters.filter((q) => older.has(q.quarter))).toEqual([]);
    expect(deportationAction.source.tableTitle).not.toBe(enforcementAction.source.tableTitle);
    expect(deportationAction.source.column).toBe("Criteria only");
    expect(mart.seriesRule).toMatch(/never joined/);
  });

  it("is enforcement context, and holds no dash used as punctuation", () => {
    expect(mart.scope).toBe("enforcement_context");
    expect(JSON.stringify(mart)).not.toMatch(/[\u2013\u2014]| - /);
  });

  it("is read by one component on /routes/, one in its own finding, and nothing else", () => {
    const readers = sourceFiles(join(process.cwd(), "src"))
      .filter((file) => !file.endsWith("src/lib/fno-community.ts") && !file.includes("/vendor/"))
      .filter((file) => /fno-community/.test(readFileSync(file, "utf8")))
      .map((file) => file.slice(process.cwd().length + 1));
    expect(readers.sort()).toEqual(["src/components/foreign-offenders/FoCommunityChart.astro", "src/components/routes/FnoCommunity.astro"]);
  });

  it("draws FNO_08a alone, and the copy keeps to the rules", () => {
    const copy = readFileSync(join(process.cwd(), "src/components/routes/FnoCommunity.astro"), "utf8");
    const body = copy.slice(copy.indexOf("<section"));
    expect(copy).not.toMatch(/deportationAction/);
    // People the Home Office cannot deport are in the count (note 1), so never "facing deportation".
    expect(body).not.toMatch(/facing deportation|awaiting deportation|due to be deported/i);
    // No per cent change (the law and the calculation changed in 2026), no dashes, no typed count.
    expect(body).not.toMatch(/per cent|%|[\u2013\u2014]| - /);
    expect(body).not.toMatch(/\d{2},\d{3}/);
    // The only mention of asylum is the sentence saying the table holds none.
    expect(body.match(/\basylum\b/gi)?.length).toBe(2);
    expect(body).toMatch(/nothing here is a figure about asylum seekers/);
    expect(body).toMatch(/not of offences/);
    expect(body).toMatch(/is trying to remove under another power/);
    expect(body).toMatch(/SUSPENDED_SENTENCE_START/);
  });
});
