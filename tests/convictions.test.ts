import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { convictionsMart } from "../src/lib/convictions-data";
import { allFigures, faultFigure, fig, fmt, headline, kitFigures, nationalityRecords, ratioRange, ratioText } from "../src/lib/convictions-figures";
import { CONVICTIONS_FINDINGS, CONVICTIONS_SOURCE_FILES } from "../src/lib/convictions-section";
import { getExplainers } from "../src/lib/explainers";

/**
 * The convictions by nationality section (CLAUDE.md, "Convictions by nationality section").
 *
 * Shape, arithmetic identities and agreement with the Ministry of Justice workbook and the
 * analysis export; the copy rules over every file of the section and, after a build, over the
 * rendered pages. Nothing here pins a figure from one release.
 */
const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const mart = convictionsMart();
const EXPORT = join(ROOT, "data/canonical/moj_pnc_nationality/convictions-nationality-export.json");
const WORKBOOK = join(ROOT, "data/raw/moj_pnc_nationality/PNC-Convictions-by-Nationality-Data-2020-2025.ods");
const DIST = join(ROOT, "dist");

const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
const q = (x: { value?: number; lower?: number; upper?: number }) => ({ lo: x.value ?? x.lower!, hi: x.value ?? x.upper! });

describe("convictions mart: shape and identities", () => {
  it("has counts, shares, benchmarks, trends and nationality records", () => {
    expect(mart.published.length).toBeGreaterThan(0);
    expect(mart.shares.length).toBeGreaterThan(0);
    expect(mart.benchmarks.length).toBeGreaterThan(0);
    expect(mart.trends.length).toBeGreaterThan(0);
    expect(mart.nationalities.length).toBeGreaterThan(0);
  });

  it("foreign recorded is total less United Kingdom less Unknown on every count row", () => {
    for (const row of mart.published) {
      const t = q(row.total), u = q(row.uk), k = q(row.unknown), f = q(row.foreignRecorded);
      // Bounded where Unknown is suppressed: the identity must hold at both ends.
      expect(f.lo, `${row.offenceKey} ${row.year}`).toBe(t.hi - u.hi - k.hi);
      expect(f.hi, `${row.offenceKey} ${row.year}`).toBe(t.lo - u.lo - k.lo);
    }
  });

  it("orders every share low, recorded, high, inside 0 and 1", () => {
    for (const s of mart.shares) {
      const lo = q(s.shareLow), rec = q(s.shareRecorded), hi = q(s.shareHigh);
      expect(lo.lo, `${s.offenceKey} ${s.period}`).toBeGreaterThanOrEqual(0);
      expect(lo.lo).toBeLessThanOrEqual(rec.hi);
      expect(rec.lo).toBeLessThanOrEqual(hi.hi);
      expect(hi.hi).toBeLessThanOrEqual(1);
    }
  });

  it("gives every figure in the record a range that contains its central value", () => {
    for (const f of allFigures()) {
      if (f.low === undefined || f.high === undefined) continue;
      expect(f.low, f.key).toBeLessThanOrEqual(f.high);
      if (f.value !== undefined) {
        expect(f.value, f.key).toBeGreaterThanOrEqual(f.low - 1e-9);
        expect(f.value, f.key).toBeLessThanOrEqual(f.high + 1e-9);
      }
    }
  });

  it("names a population basis on every ratio and per head change", () => {
    for (const f of allFigures()) {
      if (f.unit === "ratio" && f.key.startsWith("bench")) expect(f.population, f.key).toBeTruthy();
      if (f.key.includes(".perHead")) expect(f.population, f.key).toBeTruthy();
    }
  });

  it("publishes no ratio for a single detailed code other than 20A.2 and 19C", () => {
    const codes = new Set(mart.benchmarks.map((b) => b.offence_key).filter((k) => /\d/.test(k) && k !== "all7"));
    expect([...codes].sort()).toEqual(["19C", "20A.2"]);
    const natCodes = new Set(mart.nationalities.map((n) => n.offenceKey).filter((k) => /^\d/.test(k)));
    expect([...natCodes].every((k) => k === "19C" || k === "20A.2")).toBe(true);
  });

  it("gives each nationality a verdict and lists them alphabetically, never ranked", () => {
    const sexual = nationalityRecords("sexual").map((n) => n.nationality);
    expect(sexual).toEqual([...sexual].sort((a, b) => a.localeCompare(b, "en-GB")));
    for (const n of mart.nationalities) expect(["above", "below", "not distinguishable", "depends on the population measure"]).toContain(n.verdict);
  });
});

describe("convictions mart: agreement with the sources", () => {
  it("matches the analysis export it was built from", () => {
    const exp = JSON.parse(readFileSync(EXPORT, "utf8"));
    expect(mart.export.sha256).toBe(createHash("sha256").update(readFileSync(EXPORT)).digest("hex"));
    for (const row of mart.published) {
      const e = exp.published.find((x: { offence_key: string; year: number }) => x.offence_key === row.offenceKey && x.year === row.year);
      expect(e, `${row.offenceKey} ${row.year}`).toBeTruthy();
      if ("value" in row.total) expect(row.total.value).toBe(e.total.value);
      if ("value" in row.uk) expect(row.uk.value).toBe(e.uk.value);
    }
  });

  it("records the export's checksum in SOURCE.md, so a changed file is noticed", () => {
    const source = read("data/canonical/moj_pnc_nationality/SOURCE.md");
    expect(source).toContain(mart.export.sha256);
  });

  it.skipIf(!existsSync(WORKBOOK))("matches the Ministry's workbook for the two detailed codes, every year", () => {
    const book = XLSX.read(readFileSync(WORKBOOK));
    let checked = 0;
    for (const code of ["20A.2", "19C"]) {
      for (const row of mart.published.filter((r) => r.offenceKey === code)) {
        const sheet = book.Sheets[`${row.year}_C`];
        expect(sheet, `${row.year}_C`).toBeTruthy();
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null });
        const header = rows.find((r) => r.some((c) => typeof c === "string" && c.startsWith(`${code} `)))!;
        const col = header.findIndex((c) => typeof c === "string" && c.startsWith(`${code} `));
        const cell = (label: string) => rows.find((r) => typeof r[0] === "string" && r[0].trim() === label)?.[col];
        if ("value" in row.total) expect(cell("Total conviction occasions"), `${code} ${row.year} total`).toBe(row.total.value);
        if ("value" in row.uk) expect(cell("United Kingdom"), `${code} ${row.year} UK`).toBe(row.uk.value);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("convictions figure record", () => {
  it("lets only figures reproduced twice lead", () => {
    const once = allFigures().find((f) => f.checked === "single_run");
    expect(once).toBeTruthy();
    expect(() => headline(once!.key)).toThrow();
    for (const key of kitFigures().keys()) {
      const base = key.replace(/\.(low|high)$/, "");
      if (base.startsWith("series.")) continue;
      expect(fig(base).checked, key).toBe("reproduced_twice");
    }
  });

  it("keeps police computer violence after 2022 to the faults block", () => {
    const late = allFigures().filter((f) => f.violenceAfter2022 && !/^(fault\.|share\.all7\.2025$|count\.all7\.2025\.)/.test(f.key));
    for (const f of late) expect(() => headline(f.key), f.key).toThrow();
    expect(allFigures().some((f) => f.key.startsWith("trend.violence"))).toBe(false);
  });

  it("lets the all-seven total lead only as the published 2025 share and counts", () => {
    // Ruling of 18 December 2026: every all-seven benchmark, expected share, pooled share and trend
    // carries the violence break and may appear only in the faults block.
    for (const key of ["bench.all7.2020-2025", "benchAll.all7.2020-2025", "expected.all7.2020-2025.birth", "share.all7.2023-2025", "share.all7.2020-2025", "count.all7.2023-2025.foreign"]) {
      expect(() => headline(key), key).toThrow(/violence break/);
    }
    expect(() => headline("share.all7.2025")).not.toThrow();
    expect(() => headline("count.all7.2025.foreign")).not.toThrow();
    expect(() => faultFigure("bench.all7.2020-2025")).not.toThrow();
    expect(() => faultFigure("bench.six.2020-2025")).toThrow();
    expect(allFigures().some((f) => f.key.startsWith("trend.all7"))).toBe(false);
  });

  it("never rounds a ratio bound onto or across 1", () => {
    expect(ratioText(1.0046, 2)).toBe("1.005");
    expect(ratioText(0.9996, 2)).toBe("0.9996");
    expect(ratioText(0.9924, 2)).toBe("0.99");
    expect(ratioText(1, 2)).toBe("1.00");
    const crosses = (v: number, t: string) => v !== 1 && (Number(t) === 1 || Number(t) > 1 !== v > 1);
    const bad: string[] = [];
    for (const f of allFigures().filter((x) => x.unit === "ratio")) {
      for (const v of [f.value, f.low, f.high]) if (v !== undefined && crosses(v, fmt(v, f.unit, f.dp))) bad.push(`${f.key}: ${v}`);
    }
    for (const n of nationalityRecords()) {
      const [lo, hi] = ratioRange(n.range.min, n.range.max).split(" to ");
      if (n.range.min < 10 && crosses(n.range.min, lo)) bad.push(`${n.nationality} ${n.offenceKey} low`);
      if (n.range.max < 10 && crosses(n.range.max, hi)) bad.push(`${n.nationality} ${n.offenceKey} high`);
    }
    expect(bad).toEqual([]);
  });

  it("writes a fall as 'minus', never with a dash", () => {
    expect(fmt(-12.4, "change", 0)).toBe("minus 12%");
  });
});

/* ------------------------------------------------------------------------------------------ */
/* Copy rules                                                                                   */
/* ------------------------------------------------------------------------------------------ */

const FORBIDDEN: Array<[RegExp, string]> = [
  [/\boffenders?\b/i, "offenders: counts are conviction occasions"],
  [/\bcriminals\b/i, "criminals"],
  [/\bcrimes? committed\b/i, "crimes committed"],
  [/\bmigrants?\b/i, "migrants: say recorded under a foreign nationality"],
  [/\bforeigners\b/i, "foreigners"],
  [/\bmore likely to offend\b/i, "more likely to offend"],
  [/\bpropensity\b/i, "propensity"],
  [/\bcrime rates?\b/i, "crime rate: say ratio to the age and sex benchmark"],
  [/\boffending rates?\b/i, "offending rate"],
  [/\b\d[\d,.]*%? (?:of )?(?:people|persons|individuals)\b/i, "a count of people: counts are conviction occasions"],
  [/\b(?:worst|highest[- ]ranked|top (?:\d+|ten|five|three) nationalit)/i, "ranking word"],
  [/—|–|&mdash;|&ndash;| - /, "dash"]
];

/** Sentences, with markdown links, URLs and code comments reduced to their words. */
function sentences(text: string): string[] {
  return text
    .replace(/^---[\s\S]*?\n---\n/, "")
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/https?:\/\/\S+/g, "")
    .split(/(?<=[.?!])\s+|\n\s*\n/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** True where a nationality is ranked: "league" used other than to say a league table is unreliable. */
const rankedLeague = (s: string) => /\bleague\b/i.test(s) && !/unreliable|no single-number|never|not |cannot/i.test(s);

/** Years written as a range ("2020 to 2025") are periods; any other year is single. */
const singleYears = (s: string) => [...s.replace(/\b20\d\d to 20\d\d\b/g, "").matchAll(/\b(20[12]\d)\b/g)].map((m) => m[1]);
const CHANGE = /\b(rose|rise|rises|risen|fell|fall|falls|fallen|increase\w*|decrease\w*|doubled|halved|grew|up from|down from)\b/i;

function copyProblems(name: string, text: string): string[] {
  const problems: string[] = [];
  for (const s of sentences(text)) {
    for (const [re, why] of FORBIDDEN) if (re.test(s)) problems.push(`${name}: ${why}: ${s.slice(0, 140)}`);
    if (rankedLeague(s)) problems.push(`${name}: ranking: ${s.slice(0, 140)}`);
    if (/\basylum\b(?! stats)/i.test(s) && /\d/.test(s.replace(/\b(19|20)\d\d\b/g, ""))) problems.push(`${name}: asylum beside a number: ${s.slice(0, 140)}`);
    if (/\b(crime|offending)\b/i.test(s) && /\bratio\b/i.test(s) && /(?<!not a )\brate\b/i.test(s)) problems.push(`${name}: ratio called a rate: ${s.slice(0, 140)}`);
    const years = new Set(singleYears(s));
    if (years.size >= 2 && CHANGE.test(s)) problems.push(`${name}: single-year comparison: ${s.slice(0, 140)}`);
    if (/\bviolen/i.test(s.replace(/without violence( against the person)?/gi, "")) && /\b202[345]\b/.test(s) && /\d[\d,]*(?:\.\d+)?%|\b\d{1,3},\d{3}\b/.test(s)) problems.push(`${name}: violence figure after 2022: ${s.slice(0, 140)}`);
  }
  return problems;
}

/** Files allowed to show the violence break by year: the faults block only. */
const FAULT_FILES = new Set(["src/components/convictions/CvFaults.astro"]);

describe("convictions copy rules", () => {
  it("can fire: planted sentences are caught", () => {
    const planted = [
      "Foreign offenders are more likely to offend.",
      "Migrants accounted for 470 of the occasions.",
      "The crime rate for this group is the worst.",
      "People claiming asylum made up 12% of occasions.",
      "Occasions rose from 2020 to 2025 in 2025 against 2021.",
      "Sexual offences rose between 2021 and 2025."
    ];
    for (const p of planted) expect(copyProblems("planted", p).length, p).toBeGreaterThan(0);
  });

  it("holds in every source file of the section", () => {
    const problems: string[] = [];
    // TypeScript files are checked through the strings they render (the next test); here only the
    // words a reader sees in templates and markdown, without scripts, comments or frontmatter code.
    for (const file of CONVICTIONS_SOURCE_FILES.filter((f) => !f.endsWith(".ts"))) {
      const text = read(file)
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(file.endsWith(".astro") ? /^---[\s\S]*?\n---\n/ : /(?!)/, "");
      for (const p of copyProblems(file, text)) {
        if (FAULT_FILES.has(file) && p.includes("violence figure")) continue;
        problems.push(p);
      }
    }
    expect(problems).toEqual([]);
  });

  it("holds in the explainers' rendered strings", () => {
    const text = getExplainers()
      .filter((e) => e.topic === "crime")
      .map((e) => [e.question, e.seoTitle, e.seoDescription, e.answer, ...e.basis, ...e.questions.flatMap((x) => [x.question, x.answer]), ...(e.keyFigures ?? []).flatMap((k) => [k.label, k.value, k.note ?? ""]), ...(e.table?.rows.flat() ?? [])].join("\n\n"))
      .join("\n\n");
    expect(copyProblems("explainers", text)).toEqual([]);
  });

  it("gives every ratio in a finding as a range", () => {
    const problems: string[] = [];
    for (const f of CONVICTIONS_FINDINGS) {
      for (const s of sentences(read(`src/content/findings/${f.slug}.md`))) {
        if (/\bratio\b/i.test(s) && /\b\d\.\d\d\b/.test(s) && !/\b\d\.\d\d to \d\.\d\d\b/.test(s)) problems.push(`${f.slug}: ${s}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("types no number in a finding that the figure record does not display", () => {
    const shown = new Set<string>();
    const add = (s: string) => {
      shown.add(s);
      shown.add(s.replace(/^\+/, ""));
    };
    for (const f of allFigures()) {
      for (const v of [f.value, f.low, f.high]) if (v !== undefined) add(fmt(v, f.unit, f.dp));
    }
    // Structural numbers: years, offence codes and table names, the threshold of 50 occasions, the ratio of 1,
    // the age floor of 10, and identifiers of the decision notice and the tribunal appeal.
    const structural = /\bsection 40\(2\)|\b(?:19|20)\d\d\b|\b20A\.2\b|\b19C\b|\b[1-6][A-G]\b|IC-[\w-]+|FT\/EA\/\d+\/\d+|\baged (?:10|16)\b|\b16 or over\b|\b10 and over\b|\bat least 50\b|\b(?:to|above|below|from|equal|straddles) 1\b(?![.,]\d)|\b22 June\b|\b18 December\b|\b29 June\b|\b30 April\b|\bCensus 2021\b/g;
    const missing: string[] = [];
    for (const f of CONVICTIONS_FINDINGS) {
      const raw = read(`src/content/findings/${f.slug}.md`);
      const body = raw.replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, "").replace(/^date: .*$/m, "").replace(structural, "");
      for (const m of body.matchAll(/\+?\d+(?:,\d{3})*(?:\.\d+)?%?/g)) {
        if (!shown.has(m[0])) missing.push(`${f.slug}: ${m[0]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  const BUILT = [
    "convictions-by-nationality/index.html",
    "tables/convictions-by-nationality/index.html",
    ...CONVICTIONS_FINDINGS.map((f) => `findings/${f.slug}/index.html`),
    ...getExplainers()
      .filter((e) => e.topic === "crime")
      .map((e) => `explained/${e.slug}/index.html`)
  ];
  it.skipIf(!existsSync(join(DIST, BUILT[0])))("holds in the rendered pages", () => {
    const problems: string[] = [];
    for (const rel of BUILT) {
      const html = readFileSync(join(DIST, rel), "utf8");
      const main = /<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? html;
      // The faults block is the one place the violence break by year may appear.
      const withoutFaults = main.replace(/<h3 id="cv-fault-violence"[\s\S]*?<h3 id="cv-fault-unknown"/, "");
      const text = withoutFaults
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, " ")
        .replace(/<(p|li|h[1-6]|tr|caption|figcaption|div)\b/g, "\n\n<$1")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&");
      problems.push(...copyProblems(rel, text));
    }
    expect(problems).toEqual([]);
  });
});

/* ------------------------------------------------------------------------------------------ */
/* Rulings of 18 December 2026 (fact check of the first draft)                                  */
/* ------------------------------------------------------------------------------------------ */

const CAVEAT = /not tested against people not usually resident/i;
const SINGLE_CODE_ABOVE = (s: string) => /20A\.2|sexual assault on a female|sexual assault code/i.test(s) && /\babove\b/i.test(s) && !/\bnot above\b/i.test(s);

/** Sentences naming sexual assault on a female as above, with no caveat in that sentence or the next. */
function caveatProblems(name: string, list: string[]): string[] {
  const out: string[] = [];
  list.forEach((s, i) => {
    if (SINGLE_CODE_ABOVE(s) && !CAVEAT.test(s) && !CAVEAT.test(list[i + 1] ?? "")) out.push(`${name}: ${s.slice(0, 160)}`);
  });
  return out;
}

const sectionText = (file: string) =>
  read(file)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(file.endsWith(".astro") ? /^---[\s\S]*?\n---\n/ : /(?!)/, "")
    .replace(/<[^>]+>/g, " ");

describe("convictions rulings", () => {
  it("caveat guard can fire", () => {
    expect(caveatProblems("planted", ["Sexual assault on a female was above the benchmark.", "It is one code."]).length).toBe(1);
    expect(caveatProblems("planted", ["Sexual assault on a female was above the benchmark.", "Not tested against people not usually resident."])).toEqual([]);
  });

  it("says 'not tested against people not usually resident' wherever sexual assault on a female is above", () => {
    const problems: string[] = [];
    for (const file of CONVICTIONS_SOURCE_FILES.filter((f) => !f.endsWith(".ts"))) problems.push(...caveatProblems(file, sentences(sectionText(file))));
    for (const e of getExplainers().filter((x) => x.topic === "crime")) {
      const parts = [e.seoDescription, e.answer, ...e.basis, ...e.questions.map((x) => x.answer), ...(e.keyFigures ?? []).map((k) => `${k.label}: ${k.value}; ${k.note ?? ""}.`)];
      for (const part of parts) problems.push(...caveatProblems(e.slug, sentences(part)));
    }
    expect(problems).toEqual([]);
  });

  it("gives no all-seven benchmark, expected share, pooled share or trend outside the faults block", () => {
    const allSeven = /\b(?:bench|benchAll|expected|trend)\.all7\b|share\.all7\.20(?:20|23)-/;
    const files = [...CONVICTIONS_SOURCE_FILES, "scripts/build/convictions-cards.mjs"].filter((f) => !FAULT_FILES.has(f));
    const found = files.filter((f) => allSeven.test(read(f)));
    expect(found).toEqual([]);
    expect(read("src/components/convictions/CvFaults.astro")).toMatch(/bench\.all7\.2020-2025/);
  });

  it("words the published seven-group share as the seven published offence groups", () => {
    expect(fig("share.all7.2025").label).toMatch(/seven published offence groups/);
    expect(fig("share.all7.2025").source.table).toBe("Table 6A");
    for (const e of getExplainers().filter((x) => x.topic === "crime")) {
      for (const s of sentences([e.seoDescription, e.answer].join("\n\n"))) {
        if (s.includes(fmt(fig("share.all7.2025").value!, "percent", 1))) expect(s, e.slug).toMatch(/seven published offence groups/);
      }
    }
  });

  it("has no sort control on the full table: alphabetical only", () => {
    const page = read("src/pages/tables/convictions-by-nationality.astro");
    const table = read("src/components/convictions/CvNationalityTable.astro");
    for (const text of [page, table]) {
      expect(text).not.toMatch(/data-cv-order|data-cv-sortable|data-occ=|<button|\.sort\(/);
    }
  });

  it("keeps single codes (20A.2, 19C) out of the hub grid", () => {
    expect(read("src/components/convictions/CvGrid.astro")).toMatch(/GRID_OFFENCES = NATIONALITY_OFFENCES\.filter\(\(k\) => k !== "20A\.2" && k !== "19C"\)/);
  });

  it("does not call the Commissioner's finding an order, or a limit on what could be withheld", () => {
    const bad = /\bordered\b|only counts below \d+ could be withheld|could be withheld/i;
    const problems: string[] = [];
    for (const file of [...CONVICTIONS_SOURCE_FILES, "scripts/build/convictions-cards.mjs"]) {
      for (const s of sentences(sectionText(file))) if (bad.test(s) && /Commissioner|withheld/i.test(s)) problems.push(`${file}: ${s.slice(0, 140)}`);
    }
    expect(problems).toEqual([]);
  });

  it.skipIf(!existsSync(join(DIST, "convictions-by-nationality/index.html")))("renders the rulings in the built pages", () => {
    const hub = readFileSync(join(DIST, "convictions-by-nationality/index.html"), "utf8");
    const grid = /<div class="article-table-scroll cv-table cv-grid"[\s\S]*?<\/table>/.exec(hub)?.[0] ?? "";
    expect(grid.length).toBeGreaterThan(0);
    expect(grid).not.toMatch(/20A\.2|19C/);
    const table = readFileSync(join(DIST, "tables/convictions-by-nationality/index.html"), "utf8");
    const main = /<main[\s\S]*?<\/main>/.exec(table)?.[0] ?? table;
    expect(main).not.toMatch(/<button|data-cv-order/);
    const problems: string[] = [];
    for (const rel of ["convictions-by-nationality/index.html", "tables/convictions-by-nationality/index.html", ...CONVICTIONS_FINDINGS.map((f) => `findings/${f.slug}/index.html`)]) {
      const html = readFileSync(join(DIST, rel), "utf8");
      const body = (/<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? html)
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, " ")
        .replace(/<(p|li|h[1-6]|tr|caption|figcaption|div|summary)\b/g, "\n\n<$1")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&");
      problems.push(...caveatProblems(rel, sentences(body)));
    }
    expect(problems).toEqual([]);
  });

  // WAIT: the corrected nationality file (v2) replaces the nationality and grid sections. Until it
  // lands the printed overall range still counts a passport basis the analysis calls unusable (for
  // example Somalia robbery "1.24 to 274"), so this guard is written but not yet switched on.
  it.skip("prints no nationality ratio range that includes an unusable passport basis (switch on with v2)", () => {
    const bad = nationalityRecords().filter((n) => n.passport && !n.passport.usedInVerdict && (n.range.max > (n.birth?.range.max ?? 0) || n.range.min < (n.birth?.range.min ?? Infinity)));
    expect(bad.map((n) => `${n.nationality} ${n.offenceKey}`)).toEqual([]);
  });
});
