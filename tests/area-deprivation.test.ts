import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import XLSX from "xlsx";
import { deprivationOf, getAreaComparison, loadAreaComparisons } from "../src/lib/area-comparisons";
import { buildLeagueCsv, formatCell, getLeagueTables } from "../src/lib/league-tables";

/**
 * The 2025 deprivation columns (register row R757): the extract from MHCLG's File 10, the
 * mart's deprivation blocks and the two league table columns. Checked for shape, for a
 * complete join and for agreement between the three, never against a typed figure. Where
 * the workbook is on disk (npm run fetch:iod), every extracted value is re-read from it.
 */
const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const readJson = (path: string) => JSON.parse(readFileSync(resolve(ROOT, path), "utf8"));
const manifest = readJson("data/raw/manifests/mhclg_iod.json");
const extract = readJson("data/canonical/mhclg_iod/iod2025-lad-imd.json");
const aliases: Record<string, string> = readJson("src/data/area-code-aliases.json").aliases;
const routes = readJson("data/marts/uk_routes/local-route-latest.json");
const mart = loadAreaComparisons();
const KEYS: string[] = extract.measures.map((m: { key: string }) => m.key);
const PAIRS = KEYS.filter((k) => !k.startsWith("rankOf")).map((k) => [k, `rankOf${k[0].toUpperCase()}${k.slice(1)}`]);
const fileRow = new Map(extract.councils.map((c: { code: string }) => [c.code, c]));
const english = mart.councils.filter((c) => c.countryName === "England");
const elsewhere = mart.councils.filter((c) => c.countryName !== "England");

describe("IoD 2025 source record", () => {
  it("names the publisher, file, dates, licence and hash, with a GOV.UK asset URL", () => {
    const [file] = manifest.files;
    expect(manifest.publisher).toBe("Ministry of Housing, Communities and Local Government");
    expect(manifest.licenceName).toBe("Open Government Licence v3.0");
    expect(manifest.licence).toMatch(/open-government-licence\/version\/3/);
    expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(new URL(file.sourceUrl).hostname).toBe("assets.publishing.service.gov.uk");
    expect(file.released).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(file.reissued >= file.released).toBe(true);
    expect(extract.source.sha256).toBe(file.sha256);
  });

  it("keeps the workbook out of git and the extract in it", () => {
    const ignore = readFileSync(resolve(ROOT, ".gitignore"), "utf8");
    expect(ignore).toMatch(/^data\/raw\/mhclg_iod\/\*\.xlsx$/m);
  });
});

describe("IoD 2025 extract", () => {
  it("holds one row per English council code, each with every measure as a number", () => {
    expect(extract.councils.length).toBe(manifest.files[0].areas);
    expect(fileRow.size).toBe(extract.councils.length);
    for (const c of extract.councils) {
      expect(c.code).toMatch(/^E0[6-9]\d{6}$/);
      for (const key of KEYS) expect(Number.isFinite(c.values[key]), `${c.code} ${key}`).toBe(true);
    }
  });

  it("ranks run 1 to the council count, and a higher score never has a worse rank", () => {
    const total = extract.councils.length;
    const problems: string[] = [];
    for (const [score, rank] of PAIRS) {
      const sorted = [...extract.councils].sort((a, b) => b.values[score] - a.values[score]);
      // The worst rank among strictly higher scores must be better than every rank at a lower score.
      let worstAbove = 0;
      let i = 0;
      while (i < sorted.length) {
        const tie = sorted.filter((c) => c.values[score] === sorted[i].values[score]);
        for (const c of tie) {
          if (c.values[rank] < 1 || c.values[rank] > total) problems.push(`${c.code} ${rank} out of range`);
          if (c.values[rank] <= worstAbove) problems.push(`${c.code} ${rank} ${c.values[rank]} not below a higher ${score}`);
        }
        worstAbove = Math.max(worstAbove, ...tie.map((c) => c.values[rank]));
        i += tie.length;
      }
    }
    expect(problems).toEqual([]);
  });

  const raw = resolve(ROOT, "data/raw/mhclg_iod", manifest.files[0].file);
  it.skipIf(!existsSync(raw))("matches the workbook cell for cell, where the workbook is on disk", () => {
    const bytes = readFileSync(raw);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(manifest.files[0].sha256);
    const sheet = XLSX.read(bytes, { type: "buffer" }).Sheets.IMD;
    for (const c of extract.councils) {
      expect(sheet[`A${c.row}`].v).toBe(c.code);
      for (const m of extract.measures) expect(sheet[`${m.column}${c.row}`].v, `${c.code} ${m.key}`).toBe(c.values[m.key]);
    }
  });
});

describe("area comparisons: deprivation join", () => {
  it("accounts for every File 10 council and every English council in the Home Office table", () => {
    const join = mart.deprivationJoin;
    expect(join.fileCouncils).toBe(extract.councils.length);
    expect(join.englishCouncilsInHomeOffice).toBe(routes.areas.filter((a: { countryName: string }) => a.countryName === "England").length);
    expect(join.joined).toBe(join.fileCouncils);
    expect(join.joined).toBe(join.englishCouncilsInHomeOffice);
    expect(join.englishCouncilsNotJoined).toEqual([]);
    expect(join.fileCouncilsNotJoined).toEqual([]);
    expect(join.joined + join.outsideEngland).toBe(mart.councils.length);
    expect(new Set(english.map((c) => c.deprivation.code)).size).toBe(english.length);
  });

  it("joins through the one code resolver, and lists exactly the councils it re-keyed", () => {
    for (const c of english) expect(c.deprivation.code).toBe(aliases[c.areaCode] ?? c.areaCode);
    const realiased = english.filter((c) => aliases[c.areaCode]).map((c) => c.areaCode).sort();
    expect(mart.deprivationJoin.joinedThroughAlias.map((c) => c.areaCode).sort()).toEqual(realiased);
  });

  it("carries every published value exactly, with the worksheet row", () => {
    for (const c of english) {
      const row = fileRow.get(c.deprivation.code!) as { row: number; values: Record<string, number> };
      expect(c.deprivation.row).toBe(row.row);
      expect(c.deprivation.basis).toBe("published");
      expect(c.deprivation.source).toBe("iod");
      for (const key of KEYS) expect(c.deprivation[key as keyof typeof c.deprivation], `${c.areaCode} ${key}`).toBe(row.values[key]);
    }
  });

  it("leaves Scotland, Wales and Northern Ireland blank with a note, never zero", () => {
    expect(elsewhere.length).toBeGreaterThan(0);
    for (const c of elsewhere) {
      for (const key of KEYS) expect(c.deprivation[key as keyof typeof c.deprivation], `${c.areaCode} ${key}`).toBeNull();
      expect(c.deprivation.note).toMatch(/England only/);
    }
  });

  it("finds Barnsley and Sheffield's deprivation under either code", () => {
    for (const [hoCode, fileCode] of Object.entries(aliases)) {
      expect(deprivationOf(hoCode)).toBe(deprivationOf(fileCode));
      expect(getAreaComparison(fileCode)?.deprivation.code).toBe(fileCode);
    }
  });

  it("has a complete source record for the deprivation block", () => {
    const s = mart.sources.iod;
    for (const field of ["publisher", "title", "table", "edition", "date", "publishedAt", "sourceUrl", "licence", "sha256", "coverage"]) {
      expect(s[field], field).toBeTruthy();
    }
    expect(s.sourceUrl).toBe(manifest.files[0].sourceUrl);
    expect(s.coverage).toMatch(/England only/);
  });
});

describe("league tables: deprivation columns", () => {
  const withDeprivation = getLeagueTables().filter((t) => t.columnSources?.some((s) => s.id === "deprivation"));

  it("appear on the support and hotel tables, hidden in the phone layout", () => {
    expect(withDeprivation.map((t) => t.slug).sort()).toEqual(["asylum-hotels-by-council", "asylum-seekers-by-council"]);
    for (const t of withDeprivation) {
      for (const key of ["imdRank", "imdTenth"]) expect(t.columns.find((c) => c.key === key)?.secondary, `${t.slug} ${key}`).toBe(true);
    }
  });

  it("carry the mart's published rank of average score and proportion, and England only elsewhere", () => {
    for (const t of withDeprivation) {
      const [rankCol, tenthCol] = ["imdRank", "imdTenth"].map((k) => t.columns.find((c) => c.key === k)!);
      for (const row of t.rows) {
        const block = getAreaComparison(row.areaCode)!.deprivation;
        expect(row.cells.imdRank).toBe(block.rankOfAverageScore);
        expect(row.cells.imdTenth).toBe(block.proportionMostDeprived10);
        if (row.countryName !== "England") {
          expect(formatCell(rankCol, row.cells.imdRank)).toBe("England only");
          expect(formatCell(tenthCol, row.cells.imdTenth)).toBe("England only");
        }
      }
    }
  });

  it("name their source in the notes and on every CSV row", () => {
    for (const t of withDeprivation) {
      const source = t.columnSources!.find((s) => s.id === "deprivation")!;
      expect(source.url).toBe(manifest.files[0].sourceUrl);
      expect(source.line).toMatch(/Ministry of Housing, Communities and Local Government/);
      expect(t.notes.join(" ")).toMatch(/England only/);
      const [header, ...lines] = buildLeagueCsv(t).trim().split("\n");
      expect(header).toMatch(/deprivation_source,deprivation_source_url$/);
      for (const line of lines) expect(line.endsWith(source.url)).toBe(true);
    }
  });
});

describe("deprivation source line", () => {
  it("carries the reissue date wherever the publication date is shown", async () => {
    const { deprivationSource } = await import("../src/lib/league-tables/deprivation");
    const source = deprivationSource();
    expect(source.reissued, "version 2 of File 10 was reissued; the notes must say so").toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(source.reissued! >= source.published).toBe(true);
  });
});
