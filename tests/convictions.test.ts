import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { convictionsMart } from "../src/lib/convictions-data";
import { allFigures, APPEAL_SENTENCE, BIRTH_MEASURE_NOTE, censusText, excludedPairs, expectedText, faultFigure, fig, fmt, GRID_OFFENCES, gridSummary, headline, kitFigures, nationalityRecord, nationalityRecords, nearestOne, ratioRange, ratioText, TABLE_ORDERS, VERDICT_LABEL, VERDICT_ORDER } from "../src/lib/convictions-figures";
import { CONVICTIONS_FINDINGS, CONVICTIONS_SOURCE_FILES, NATIONALITY_PAGES, nationalityPagePath } from "../src/lib/convictions-section";
import { nationalityPages } from "../src/lib/convictions-nationality-pages";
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
    const STATES = ["above", "above on the country of birth measure only", "below", "below on the country of birth measure only", "depends on the population measure", "not distinguishable"];
    expect([...VERDICT_ORDER].sort()).toEqual([...STATES].sort());
    expect([...new Set(mart.nationalities.map((n) => n.verdict))].sort()).toEqual([...STATES].sort());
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
    expect(source).toContain(mart.nationalityExport.sha256);
    expect(mart.nationalityExport.sha256).toBe(createHash("sha256").update(readFileSync(join(ROOT, mart.nationalityExport.path))).digest("hex"));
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
    const structural = /\bsection 40\(2\)|\b(?:19|20)\d\d\b|\b20A\.2\b|\b19C\b|\b[1-6][A-G]\b|IC-[\w-]+|FT\/EA\/\d+\/\d+|\baged (?:10|16)\b|\b16 or over\b|\b10 and over\b|\bat least 50\b|\b(?:to|above|below|from|equal|straddles) 1\b(?![.,]\d)|\b22 June\b|\b18 December\b|\b28 December\b|\b29 June\b|\b30 April\b|\bCensus 2021\b/g;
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
    ...NATIONALITY_PAGES.map((p) => `${nationalityPagePath(p.slug).slice(1)}index.html`),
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
      // The prison section on a nationality page counts people, in its own words: tests/nationality-pages.test.ts holds it.
      const withoutFaults = main.replace(/<h3 id="cv-fault-violence"[\s\S]*?<h3 id="cv-fault-unknown"/, "").replace(/<section[^>]*data-prison[\s\S]*?<\/section>/, "");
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

const CARDS = "scripts/build/convictions-cards.mjs";
/** The card script's prose: its string and template literals with words in them, one per line. */
const cardProse = () =>
  [...read(CARDS).matchAll(/"((?:[^"\\\n]|\\.){12,})"|`((?:[^`\\\n]|\\.){12,})`/g)]
    .map((m) => m[1] ?? m[2])
    .filter((t) => / [a-z]+ /i.test(t))
    .join("\n\n");
/** Section text, with the card script read as its prose only. */
const proseOf = (file: string) => (file === CARDS ? cardProse() : sectionText(file));

describe("convictions rulings", () => {
  it("caveat guard can fire", () => {
    expect(caveatProblems("planted", ["Sexual assault on a female was above the benchmark.", "It is one code."]).length).toBe(1);
    expect(caveatProblems("planted", ["Sexual assault on a female was above the benchmark.", "Not tested against people not usually resident."])).toEqual([]);
  });

  it("says 'not tested against people not usually resident' wherever sexual assault on a female is above", () => {
    const problems: string[] = [];
    for (const file of CONVICTIONS_SOURCE_FILES.filter((f) => !f.endsWith(".ts"))) problems.push(...caveatProblems(file, sentences(proseOf(file))));
    // A card headline may shorten the caveat to "for usual residents"; the card's own text then carries it in full.
    problems.push(...caveatProblems(CARDS, sentences(cardProse()).filter((x) => !/for usual residents/.test(x))));
    expect(cardProse()).toMatch(/not tested against people not usually resident/);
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
      const fields = [e.seoTitle, e.question, e.seoDescription, e.figureLabel ?? "", e.answer, ...e.basis, ...e.questions.map((x) => `${x.question} ${x.answer}`)];
      for (const field of fields) {
        for (const s of sentences(field)) {
          if (s.includes(fmt(fig("share.all7.2025").value!, "percent", 1))) expect(s, `${e.slug}: ${s}`).toMatch(/seven published offence groups/i);
        }
      }
    }
    // Findings: any front matter or body sentence carrying the share says the same.
    for (const f of CONVICTIONS_FINDINGS) {
      for (const s of sentences(read(`src/content/findings/${f.slug}.md`))) {
        if (s.includes(fmt(fig("share.all7.2025").value!, "percent", 1)) && !/stat_value/.test(s)) expect(s, f.slug).toMatch(/seven published offence groups/i);
      }
    }
  });

  it("orders the full table only by name, result or the end of the range nearest 1: no rank, no order by occasions", () => {
    expect(TABLE_ORDERS.map((o) => o.key)).toEqual(["name", "result", "above", "below"]);
    for (const n of mart.nationalities) {
      const k = nearestOne(n);
      if (n.verdict.startsWith("above")) { expect(k, `${n.nationality} ${n.offenceKey}`).toBe(n.range.min); expect(k).toBeGreaterThan(1); }
      else if (n.verdict.startsWith("below")) { expect(k, `${n.nationality} ${n.offenceKey}`).toBe(n.range.max); expect(k).toBeLessThan(1); }
      else expect(k, `${n.nationality} ${n.offenceKey}`).toBe(1);
    }
    const page = read("src/pages/tables/convictions-by-nationality.astro");
    const table = read("src/components/convictions/CvNationalityTable.astro");
    const controls = read("src/components/convictions/CvTableControls.astro");
    // No sort key from the count, and no rank cell or counter anywhere on the page.
    for (const text of [page, table, controls]) expect(text).not.toMatch(/data-occ|data-count|data-rank|counter-increment/i);
    // The controls are selects fed by TABLE_ORDERS: no column header sort, no typed order of its own.
    expect(controls).toMatch(/TABLE_ORDERS\.map/);
    expect(table).not.toMatch(/aria-sort|<button/);
    // No download of the nationality results (Tom, 24 December 2026).
    for (const text of [page, table, controls]) expect(text).not.toMatch(/\.csv|download/i);
    // One short line announces a change; the table itself is not a live region.
    expect(controls.match(/aria-live=/g)).toHaveLength(1);
    expect(controls).toMatch(/data-cv-results aria-live="polite"/);
  });

  it("keeps single codes (20A.2, 19C) out of the hub grid, and its rows match the analysis's matrix", () => {
    const g = gridSummary();
    expect(g.cells.some((c) => c.offenceKey === "20A.2" || c.offenceKey === "19C")).toBe(false);
    expect(g.rows).toEqual([...g.rows].sort((a, b) => a.localeCompare(b, "en-GB")));
    const csv = join(ROOT, "data/canonical/moj_pnc_nationality/matrix_public.csv");
    if (existsSync(csv)) expect(g.rows).toEqual(readFileSync(csv, "utf8").trim().split("\n").slice(1).map((l) => l.split(",")[0]).sort((a, b) => a.localeCompare(b, "en-GB")));
  });

  it("words the Commissioner's decision as the ruling has it: only below 5, the appeal withdrawn on the Ministry's word, not answered by the release", () => {
    const crime = read("src/lib/explainers/crime.ts");
    const faults = read("src/components/convictions/CvFaults.astro");
    for (const text of [crime, faults]) expect(text).toMatch(/only to numbers below/);
    for (const text of [crime, faults]) expect(text).toMatch(/\{APPEAL_SENTENCE\}/);
    expect(APPEAL_SENTENCE).toMatch(/said on 18 December 2026 that the Lord Chancellor had decided to withdraw the appeal/);
    const bad = /\b(?:is|as) under appeal\b(?! \()|\bhas been appealed\b|appeal (?:was|has been) (?:upheld|dismissed|decided)|in response to the (?:notice|decision)|following the (?:notice|decision)|answers? the (?:notice|decision)/i;
    const problems: string[] = [];
    for (const file of [...CONVICTIONS_SOURCE_FILES, CARDS]) for (const s of sentences(proseOf(file))) if (bad.test(s) && !/\bdoes not (?:say|mention)\b|\bThis piece said\b/.test(s)) problems.push(`${file}: ${s.slice(0, 140)}`);
    expect(problems).toEqual([]);
    expect(bad.test("The decision is under appeal.")).toBe(true);
    expect(bad.test("The release was made in response to the notice.")).toBe(true);
  });

  it("never says the country of birth measure can only understate, and gives both directions where it is described", () => {
    const problems: string[] = [];
    for (const file of [...CONVICTIONS_SOURCE_FILES, CARDS, "src/lib/convictions-figures.ts", "src/data/live/convictions-nationality.json"]) {
      if (/can only understate|only understates?|can only (?:pull|push) (?:it|a ratio) down/i.test(read(file))) problems.push(file);
    }
    expect(problems).toEqual([]);
    expect(BIRTH_MEASURE_NOTE).toMatch(/pulls a ratio down/);
    expect(BIRTH_MEASURE_NOTE).toMatch(/pulls it up/);
  });

  it("describes figures calculated once where they actually appear", () => {
    const method = sectionText("src/components/convictions/CvMethod.astro");
    const g = gridSummary();
    if (g.calculatedOnce > 0) expect(method).toMatch(/calculated once appear only in the full table and the hub grid/);
    expect(method).not.toMatch(/calculated once appear only in the full table, marked/);
    expect(read(CARDS)).toMatch(/hollow/);
  });

  it.skipIf(!existsSync(join(DIST, "convictions-by-nationality/index.html")))("links every grid row to its own page or a view the full table offers, and every offence heading to a view", () => {
    const hub = readFileSync(join(DIST, "convictions-by-nationality/index.html"), "utf8");
    const table = readFileSync(join(DIST, "tables/convictions-by-nationality/index.html"), "utf8");
    const decode = (s: string) => s.replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&");
    const options = (pick: string) =>
      new Set([...(new RegExp(`<select[^>]*data-cv-pick="${pick}"[\\s\\S]*?</select>`).exec(table)?.[0] ?? "").matchAll(/<option value="([^"]*)"/g)].map((m) => decode(m[1])));
    const grid = hub.slice(hub.indexOf("cv-grid\""));
    const linked = (pick: string) =>
      [...grid.matchAll(new RegExp(`<th scope="(?:row|col)"[^>]*><a href="([^"]*\\?${pick}=[^"]*)"[^>]*>`, "g"))].map((m) => new URL(decode(m[1]), "https://asylumstats.co.uk").searchParams.get(pick)!);
    const own = NATIONALITY_PAGES.filter((p) => gridSummary().rows.includes(p.name));
    for (const p of own) expect(grid, p.name).toContain(`<a href="${nationalityPagePath(p.slug)}"`);
    expect(linked("nationality")).toEqual(gridSummary().rows.filter((n) => !own.some((p) => p.name === n)));
    expect(linked("offence")).toEqual([...GRID_OFFENCES]);
    for (const name of linked("nationality")) expect(options("nationality").has(name), name).toBe(true);
    for (const key of linked("offence")) expect(options("offence").has(key), key).toBe(true);
  });

  it("matches the grid caption's blank-cell sentence to the pairs with no usable measure", () => {
    const g = gridSummary();
    const inGrid = excludedPairs().filter((e) => g.rows.includes(e.nationality) && (GRID_OFFENCES as readonly string[]).includes(e.offenceKey));
    const grid = read("src/components/convictions/CvGrid.astro");
    expect(grid).toMatch(/noMeasureInGrid\.length === 0 \? "A blank cell had a count that could be below 50 conviction occasions\."/);
    const built = join(DIST, "convictions-by-nationality/index.html");
    if (existsSync(built)) {
      const html = readFileSync(built, "utf8");
      expect(html.includes("or no usable population measure.")).toBe(inGrid.length > 0);
    }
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
    expect(main).not.toMatch(/data-occ|data-rank|aria-sort/);
    // Built alphabetical in every drawer, whatever order a reader later picks.
    for (const drawer of main.split("<details").slice(1)) {
      const names = [...drawer.matchAll(/<tbody[^>]*data-name="([^"]+)"/g)].map((m) => m[1].replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&"));
      expect(names.length).toBeGreaterThan(0);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en-GB")));
    }
    const orders = /<select[^>]*data-cv-pick="order"[\s\S]*?<\/select>/.exec(main)?.[0] ?? "";
    expect([...orders.matchAll(/value="([^"]+)"/g)].map((m) => m[1])).toEqual(TABLE_ORDERS.map((o) => o.key));
    const problems: string[] = [];
    for (const rel of ["convictions-by-nationality/index.html", "tables/convictions-by-nationality/index.html", ...CONVICTIONS_FINDINGS.map((f) => `findings/${f.slug}/index.html`)]) {
      const html = readFileSync(join(DIST, rel), "utf8");
      const body = (/<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? html)
        // A select's options are menu labels (offence names, order names), not sentences making a claim.
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<select[\s\S]*?<\/select>/g, " ")
        .replace(/<(p|li|h[1-6]|tr|caption|figcaption|div|summary)\b/g, "\n\n<$1")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&");
      problems.push(...caveatProblems(rel, sentences(body)));
    }
    expect(problems).toEqual([]);
  });

  it("prints no nationality ratio range that includes an unusable passport basis", () => {
    const bad = nationalityRecords().filter((n) => {
      if (n.stressApplied) return false;
      const ends = [n.birth?.range, n.passport?.range].filter((r): r is [number, number] => Boolean(r)).flat();
      return !(ends.includes(n.range.min) && ends.includes(n.range.max));
    });
    expect(bad.map((n) => `${n.nationality} ${n.offenceKey}`)).toEqual([]);
    // An unusable passport basis is kept only as a side of 1: no record carries its number.
    for (const n of nationalityRecords()) if (n.passportStatus !== "usable") expect(n.passport).toBeNull();
    expect(JSON.stringify(mart)).not.toMatch(/if_unreliable_passport_counted|usedInVerdict|verdictUsableBasesOnly/);
  });

  it("carries expected occasions that agree with the counts and the ratio on every usable basis", () => {
    for (const n of nationalityRecords()) {
      for (const b of [n.birth, n.passport]) {
        if (!b) continue;
        const { central, low, high } = b.expected;
        const at = `${n.nationality} ${n.offenceKey} ${b.census}`;
        expect(low, at).toBeGreaterThan(0);
        expect(low, at).toBeLessThanOrEqual(central);
        expect(central, at).toBeLessThanOrEqual(high);
        // The source rounds expected to 3 decimal places and the ratio to 4.
        const ratio = n.observed.central / central;
        expect(Math.abs(ratio - b.ratioCentral), at).toBeLessThanOrEqual(0.5e-4 + (ratio * 0.5e-3) / central + 1e-9);
        expect(b.censusCategory, at).toBeTruthy();
        expect(Number.isInteger(b.census2021Count) && b.census2021Count > 0, at).toBe(true);
      }
    }
    expect(mart.source.census.publisher).toBe("Office for National Statistics");
    expect(mart.source.census.title).toMatch(/Census 2021/);
  });

  it("gives one Census 2021 count per nationality and measure, whatever the offence", () => {
    const seen = new Map<string, string>();
    for (const n of nationalityRecords()) {
      const text = censusText(n);
      expect(seen.get(n.nationality) ?? text, n.nationality).toBe(text);
      seen.set(n.nationality, text);
    }
  });

  it("lets an unusable passport basis contribute no expected or census number", () => {
    const unusable = nationalityRecords().filter((n) => n.passportStatus !== "usable");
    expect(unusable.length).toBeGreaterThan(0);
    for (const n of unusable) {
      const at = `${n.nationality} ${n.offenceKey}`;
      expect(n.passport, at).toBeNull();
      expect(censusText(n), at).not.toMatch(/passport/);
      expect(expectedText(n).passportOnly, at).toBe(false);
      // Census and expected numbers sit only inside a usable basis, never on the record itself.
      expect(Object.keys(n).filter((k) => /expected|census/i.test(k)), at).toEqual([]);
      expect(n.birth!.passportOverBirthCensus, at).toBeNull();
    }
  });

  it("divides no count by a population: no rate per head and no per nationality counts by period", () => {
    for (const rel of ["src/pages/tables/convictions-by-nationality.astro", "src/components/convictions/CvNationalityTable.astro", "src/components/convictions/CvTableControls.astro"]) {
      expect(read(rel), rel).not.toMatch(/per (?:10,000|100,000|1,000|head|capita)/i);
    }
    for (const n of mart.nationalities) expect(n).not.toHaveProperty("blocks");
  });

  it("applies the stress rule: a usable range clear of 1 that the strictest test takes across 1 is not distinguishable", () => {
    const nat = JSON.parse(read("data/canonical/moj_pnc_nationality/nationality_public.json"));
    const keyOf = (o: string) => ({ six_groups: "six", damage: "cda", violence: "violence_2020_2022" } as Record<string, string>)[o] ?? o;
    let moved = 0;
    for (const p of nat.pairs) {
      const n = nationalityRecords().find((r) => r.nationality === p.nationality && r.offenceKey === keyOf(p.offence))!;
      let [lo, hi] = p.range_usable as [number, number];
      for (const b of Object.values(p.bases) as Array<{ sensitivities: Record<string, { stress_min_at_high_population?: number; stress_max_at_low_population?: number } | null> }>) {
        for (const k of ["growth_as_men_18_to_39", "asylum_claimant_profile"]) {
          const sv = b.sensitivities?.[k];
          if (typeof sv?.stress_min_at_high_population === "number") lo = Math.min(lo, sv.stress_min_at_high_population);
          if (typeof sv?.stress_max_at_low_population === "number") hi = Math.max(hi, sv.stress_max_at_low_population);
        }
      }
      const [ulo, uhi] = p.range_usable;
      const clear = ulo > 1 || uhi < 1;
      const widenedCrosses = lo <= 1 && hi >= 1;
      if (clear && widenedCrosses) {
        moved += 1;
        expect(n.verdict).toBe("not distinguishable");
        expect([n.range.min, n.range.max]).toEqual([lo, hi]);
        expect(n.checked).toBe("single_run");
      } else {
        expect(n.verdict).toBe(p.public_verdict === "above" && p.flags.birth_basis_only ? "above on the country of birth measure only" : p.public_verdict);
        expect([n.range.min, n.range.max]).toEqual([ulo, uhi]);
        expect(n.checked).toBe(p.checked);
      }
    }
    expect(moved).toBe(nationalityRecords().filter((n) => n.stressApplied).length);
    // Every above or below that stands holds on the strictest test too.
    for (const n of nationalityRecords()) if (/^(above|below)/.test(n.verdict)) expect(n.strictest.min > 1 || n.strictest.max < 1).toBe(true);
  });

  it.skipIf(!existsSync(join(DIST, "convictions-by-nationality/index.html")))("marks every grid cell calculated once in the built page, and draws none of them solid", () => {
    const html = readFileSync(join(DIST, "convictions-by-nationality/index.html"), "utf8");
    const cells = [...html.matchAll(/<span class="cv-verdict" data-v="([^"]+)" data-checked="([^"]+)"[^>]*>([^<]*)<\/span>/g)];
    const once = cells.filter((c) => c[2] === "single_run");
    expect(once.length).toBe(gridSummary().calculatedOnce);
    for (const c of once) {
      expect(c[1]).toBe("not distinguishable");
      expect(c[3]).toMatch(/†$/);
    }
    for (const c of cells.filter((x) => x[2] === "reproduced_twice")) expect(c[3]).not.toMatch(/†/);
    const css = read("src/styles/convictions.css");
    expect(css).toMatch(/data-checked="single_run"\][^{]*\{[^}]*border-style: dotted/);
    expect(css).toMatch(/\.cv-swatch\[data-v="not distinguishable"\]|border: 2px solid var\(--cv-neutral\);\s*background: transparent/);
    // The card swatch: a result not reproduced twice is never filled.
    expect(read(CARDS)).toMatch(/once \? "transparent" : st\.fill/);
  });

  it("gives each above and below result in the full table the strictest-test bound nearest 1, calculated once", () => {
    const table = read("src/components/convictions/CvNationalityTable.astro");
    expect(table).toMatch(/strictest test reaches down to \$\{ratioText\(n\.strictest\.min, 2\)\} †/);
    expect(table).toMatch(/strictest test reaches up to \$\{ratioText\(n\.strictest\.max, 2\)\} †/);
    for (const n of nationalityRecords()) {
      expect(n.strictest.min).toBeLessThanOrEqual(n.range.min);
      expect(n.strictest.max).toBeGreaterThanOrEqual(n.range.max);
      if (n.verdict.startsWith("above")) expect(n.strictest.min).toBeGreaterThan(1);
      if (n.verdict.startsWith("below")) expect(n.strictest.max).toBeLessThan(1);
    }
  });

  it("makes above and below symmetric: a result on the country of birth measure alone says so either way", () => {
    for (const n of nationalityRecords()) {
      if (n.verdict === "above" || n.verdict === "below") expect(n.passportStatus, `${n.nationality} ${n.offenceKey}`).toBe("usable");
      if (n.verdict.endsWith("country of birth measure only")) expect(n.flags.birthBasisOnly).toBe(true);
    }
    const css = read("src/styles/convictions.css");
    expect(css).toMatch(/data-v="above on the country of birth measure only"\][^{]*\{[^}]*--cv-above-light/);
  });

  it("computes the grid's headline counts from the data", () => {
    const g = gridSummary();
    const counted = Object.fromEntries(VERDICT_ORDER.map((v) => [v, g.cells.filter((c) => c.verdict === v).length]));
    expect(g.byState).toEqual(counted);
    expect(Object.values(g.byState).reduce((a, b) => a + b, 0)).toBe(g.total);
    const grid = read("src/components/convictions/CvGrid.astro");
    expect(grid).toMatch(/\{byState\.above\} of \{total\} results/);
    expect(read(CARDS)).toMatch(/\$\{s1\.above\} of \$\{g\.total\} results are above what age and sex predict on every test and both measures, for usual residents/);
    expect(grid).not.toMatch(/\b\d{2,3} of \d{2,3} results/);
  });

  it("flags small above results and lists pairs with no usable measure by count only", () => {
    const table = read("src/components/convictions/CvNationalityTable.astro");
    expect(table).toContain("fewer than 100 occasions in six years");
    expect(table).toContain("No usable population measure");
    expect(mart.excludedNoBasis.length).toBe(JSON.parse(read("data/canonical/moj_pnc_nationality/nationality_public.json")).excluded_no_usable_basis.length);
    for (const e of mart.excludedNoBasis) expect(Object.keys(e).sort()).toEqual(["nationality", "observed", "offenceKey", "reason"]);
  });
});

/**
 * The pre-launch check of 18 December 2026 (one test per item it found): wording and wiring
 * faults on the five public pages that the earlier guards let through.
 */
describe("convictions pre-launch check", () => {
  const BUILT_HUB = join(DIST, "convictions-by-nationality/index.html");
  const BUILT_TABLE = join(DIST, "tables/convictions-by-nationality/index.html");
  const crime = () => getExplainers().filter((e) => e.topic === "crime");
  const text = (html: string) =>
    html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, " ");

  it("claims no rule was fixed before the results were seen, beyond the threshold the protocol fixed", () => {
    for (const rel of CONVICTIONS_SOURCE_FILES) expect(read(rel), rel).not.toMatch(/rule was fixed before|fixed before the results/i);
  });

  it("names all six states wherever an explainer lists them", () => {
    const answer = crime().flatMap((e) => e.questions).find((x) => /rank nationalities/.test(x.question))!.answer;
    for (const v of VERDICT_ORDER) expect(answer).toContain(VERDICT_LABEL[v].toLowerCase());
  });

  it("never answers that a share alone settles whether anyone offends more", () => {
    const qa = crime().flatMap((e) => e.questions).find((x) => /higher share/.test(x.question))!;
    expect(qa.answer).not.toMatch(/^No\b/);
  });

  it("carries the seven-group wording in the question of the explainer whose figure is the seven-group share", () => {
    const share = fmt(fig("share.all7.2025").value!, "percent", 1);
    for (const e of crime()) if (e.figure.includes(share)) expect(e.question, e.slug).toMatch(/seven published offence groups/);
  });

  it.skipIf(!existsSync(join(DIST, "explained/index.html")))("prints the seven-group share beside the seven-group wording on every built explainer and its Read next cards", () => {
    const share = fmt(fig("share.all7.2025").value!, "percent", 1);
    for (const e of crime()) {
      const t = text(readFileSync(join(DIST, "explained", e.slug, "index.html"), "utf8"));
      let at = t.indexOf(share);
      while (at !== -1) {
        // A pooled range can contain the same digits ("14.4% (13.2% to 21.7%)"); only a standalone figure counts.
        if (t[at - 1] !== "(") expect(t.slice(Math.max(0, at - 200), at + 260), e.slug).toMatch(/seven published offence groups/);
        at = t.indexOf(share, at + 1);
      }
    }
  });

  it("describes the full table's ratios on the usable population measures, not both bases", () => {
    for (const rel of ["src/pages/tables/convictions-by-nationality.astro", "src/lib/site-search.ts", "src/pages/llms.txt.ts"]) {
      const lines = read(rel).split("\n").filter((l) => l.includes("full table") || l.includes("tables/convictions-by-nationality") || l.startsWith("const description"));
      for (const l of lines) expect(l, rel).not.toMatch(/both population bases/);
    }
  });

  it("gives the 20A.2 benchmark answer the ruled wording", () => {
    const answer = crime().find((e) => /age and sex predict/.test(e.question))!.answer;
    expect(answer).toMatch(/above the age and sex benchmark on every basis tested for usual residents/);
  });

  it.skipIf(!existsSync(BUILT_HUB))("leads the built hub's benchmark results with the six groups without violence", () => {
    const html = readFileSync(BUILT_HUB, "utf8");
    const table = html.slice(html.indexOf('id="cv-bench"'), html.indexOf('id="cv-trends"'));
    const firstRow = text(table.match(/<h4[^>]*>[\s\S]*?<\/h4>/)![0]);
    expect(firstRow).toMatch(/Six groups without violence/i);
  });

  it.skipIf(!existsSync(BUILT_TABLE))("says fewer than 100 occasions only where the whole count range is below 100", () => {
    const rows = readFileSync(BUILT_TABLE, "utf8").split("<tr>").map(text);
    for (const r of rows) {
      const m = r.match(/^\s*[^|]*?\s(\d[\d,]*)(?: to (\d[\d,]*))?\s/);
      if (!m || !/(?<!possibly )fewer than 100 occasions/.test(r)) continue;
      const upper = Number((m[2] ?? m[1]).replace(/,/g, ""));
      expect(upper, r.slice(0, 80)).toBeLessThan(100);
    }
    expect(readFileSync(BUILT_TABLE, "utf8")).not.toMatch(/known\.;|\b1 recorded nationalities/);
  });
});

describe("convictions: the population born abroad is not described as more male", () => {
  it("never says the population born abroad is more male than the rest (Census 2021: 47.2% male against 49.0%)", () => {
    for (const rel of CONVICTIONS_SOURCE_FILES) {
      const flat = read(rel).replace(/\s+/g, " ");
      expect(flat, rel).not.toMatch(/born abroad is younger and more male/i);
      expect(flat, rel).not.toMatch(/more male than the rest/i);
    }
  });
});

/* ------------------------------------------------------------------------------------------ */
/* The nationality pages against the workbook cells themselves, which CI does hold              */
/* ------------------------------------------------------------------------------------------ */

const EXTRACT = "data/canonical/moj_pnc_nationality/workbook-extract.csv";
const EXTRACT_COLUMNS: Record<string, string> = {
  violence_2020_2022: "Violence against the person",
  sexual: "Sexual offences",
  robbery: "Robbery",
  theft: "Theft Offences",
  cda: "Criminal damage and arson",
  drugs: "Drug offences",
  weapons: "Possession of weapons"
};

describe("nationality pages against the workbook extract", () => {
  const [header, ...rows] = read(EXTRACT).trim().split("\n").map((l) => l.split(","));
  /** Low counts a suppressed cell as 0, high as 9: the site's stated assumption. */
  const pooled = (nationality: string, offence: string) => {
    const columns = offence === "six" ? Object.keys(EXTRACT_COLUMNS).filter((k) => k !== "violence_2020_2022") : [offence];
    const years = offence === "violence_2020_2022" ? [2020, 2021, 2022] : [2020, 2021, 2022, 2023, 2024, 2025];
    let lower = 0;
    let upper = 0;
    for (const year of years) {
      const row = rows.filter((r) => r[1] === String(year) && r[2] === nationality);
      expect(row, `${nationality} ${year}`).toHaveLength(1);
      for (const column of columns) {
        const cell = row[0][header.indexOf(EXTRACT_COLUMNS[column])];
        expect(cell, `${nationality} ${year} ${column}`).toMatch(/^(\d+|\[c\])$/);
        lower += cell === "[c]" ? 0 : Number(cell);
        upper += cell === "[c]" ? 9 : Number(cell);
      }
    }
    return { lower, upper };
  };

  it("records the extract's checksum in SOURCE.md, so a changed file is noticed", () => {
    const sha = createHash("sha256").update(read(EXTRACT)).digest("hex");
    expect(read("data/canonical/moj_pnc_nationality/SOURCE.md")).toContain(sha);
  });

  for (const page of nationalityPages()) {
    it(`${page.name}: recorded counts and ranges are the workbook's`, () => {
      const six = nationalityRecord(page.name, "six")!;
      for (const record of [six, ...page.records]) {
        const want = pooled(page.name, record.offenceKey);
        expect({ lower: record.observed.lower, upper: record.observed.upper }, record.offenceKey).toEqual(want);
      }
      const n = new Intl.NumberFormat("en-GB");
      const { lower, upper } = pooled(page.name, "six");
      const text = lower === upper ? n.format(lower) : `${n.format(lower)} to ${n.format(upper)}`;
      expect(page.answer).toContain(`${text} conviction occasions`);
      expect(page.description).toContain(`${text} conviction occasions`);
    });
  }
});
