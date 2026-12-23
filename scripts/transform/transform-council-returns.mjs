#!/usr/bin/env node
/**
 * Build the council returns mart: what councils report spending and receiving for asylum
 * and refugee services, what they budget, and how many unaccompanied asylum-seeking children
 * they look after.
 *
 *   node scripts/transform/transform-council-returns.mjs
 *
 * Reads the files fetched by scripts/fetch/fetch-council-returns.mjs (data/raw/council_returns/,
 * gitignored) and writes:
 *
 *   data/canonical/council_returns/*.csv          only the rows and columns used, as published
 *   data/canonical/council_returns/SOURCE.md      every file's URL and sha256
 *   data/marts/council_returns/council-returns.json
 *
 * The mart is copied to src/data/live/council-returns.json by scripts/build/sync-live.mjs.
 *
 * Four series, each on its own basis (src/lib/council-money-basis.ts). They may sit side by side
 * and are never summed, subtracted or drawn as one series:
 *
 *   outturn_spending       council_outturn   Revenue Outturn RO3 lines 18, 26 and 49
 *   grants_reported        council_outturn   RG "Asylum Seekers", and "Homes for Ukraine" once pre-filled
 *   budget                 council_budget    Revenue Account budget 2026-27 lines 326 and 349
 *   children_looked_after  published_count   Department for Education, at 31 March
 *
 * Refuses to write anything if:
 *   1. a wanted column, line or pre-filled grant name is missing from a year that should have it;
 *   2. a file does not state its values are in £ thousand;
 *   3. for a series, year and measure, the published England row does not equal the sum of the
 *      published class rows within rounding, or a class's council rows do not equal its class row
 *      within rounding, unless the class has councils that did not submit (MHCLG's estimate for
 *      them is in the class row) or the difference is listed in
 *      data/manual/council-returns-known-differences.csv;
 *   4. the Department for Education's national row is missing, doubled, or below the sum of the
 *      published council counts by more than its rounding;
 *   5. an area code is not a site area, an English county, or a listed former council.
 *
 * Run by hand after each December outturn release. It is not in refresh-data.yml.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseCsv, readCsv } from "../lib/csv-parser.mjs";
import { odsRows } from "../lib/ods-stream.mjs";
import { loadSiteCouncils } from "../lib/council-names.mjs";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "data/raw/council_returns");
const CANONICAL_DIR = path.join(ROOT, "data/canonical/council_returns");
const MART_DIR = path.join(ROOT, "data/marts/council_returns");
const MHCLG = "Ministry of Housing, Communities and Local Government";

/** RO3 lines read from the multi-year file. Labels are this site's; definitions quote the guidance. */
export const RO_LINES = {
  "18": { column: "RO3_csclkdasy", label: "Children's social care: asylum seeking children who are looked after (not in residential or foster care lines)", firstYear: "2022-23", definition: "ro_line_18" },
  "26": { column: "RO3_cscasy", label: "Children's social care: asylum seekers (not looked after)", firstYear: "2017-18", definition: "ro_line_26" },
  "49": { column: "RO3_ascsclasy", label: "Adult social care, social support: asylum seeker support", firstYear: "2017-18", definition: "ro_line_49" }
};
export const RO_MEASURES = { totalExpenditure: "tot_exp", totalIncome: "tot_inc", netCurrentExpenditure: "net_cur_exp" };

/** Pre-filled RG lines wanted, and the first year each must be pre-filled. */
export const RG_GRANTS = [
  { name: "Asylum Seekers", firstYear: "2022-23", definition: "rg_line_839" },
  { name: "Homes for Ukraine", firstYear: "2025-26", definition: "rg_line_541", csvColumn: "RG_grantinhmukr_tot_grant" }
];

/** Revenue Account budget lines, with the names the file must carry. */
export const RA_LINES = {
  "326": { name: /^Children's social care: Asylum seekers$/, label: "Children's social care: asylum seekers" },
  "349": { name: /^Social support: Asylum seeker support$/, label: "Social support: asylum seeker support" }
};

/** Guidance headings quoted verbatim, by the id of the h3 in the GOV.UK page. */
const DEFINITIONS = [
  { id: "ro_line_18", anchor: "line-18---children-looked-after--asylum-seeking-children-who-are-looked-after", appliesTo: "outturn_spending line 18" },
  { id: "ro_line_26", anchor: "line-26-childrens-social-care--asylum-seekers", appliesTo: "outturn_spending line 26" },
  { id: "ro_line_49", anchor: "line-49social-support--asylum-seeker-support", appliesTo: "outturn_spending line 49" },
  { id: "rg_line_839", anchor: "line-839-asylum-seekers---home-office", appliesTo: "grants_reported Asylum Seekers" },
  { id: "rg_line_541", anchor: "line-541-homes-for-ukraine---mhclg", appliesTo: "grants_reported Homes for Ukraine" }
];

/** Council classes as the files spell them, mapped to one name. Everything else is not a council. */
const CLASS = {
  "Unitary Authority": "Unitary Authority", UA: "Unitary Authority",
  "Shire District": "Shire District", SD: "Shire District",
  "Met District": "Met District", MD: "Met District",
  London: "London", LB: "London",
  "Shire County": "Shire County", SC: "Shire County"
};
const COUNCIL_CLASSES = ["Unitary Authority", "Shire District", "Met District", "London", "Shire County"];

const failures = [];
const fail = (message) => failures.push(message);
const say = (line = "") => console.log(line);

/**
 * How far a sum of n figures, each rounded to the nearest £ thousand, may sit from a total
 * rounded once from the unrounded figures. Each rounding error is uniform on ±0.5 (standard
 * deviation 0.289), so the sum's error has standard deviation 0.289 × √n; three of those, plus
 * one for the total's own rounding, rounded up.
 */
export function roundingTolerance(n) {
  return Math.ceil(3 * Math.sqrt(Math.max(n, 1) / 12) + 1);
}

/** "202503" -> "2024-25". */
export function financialYear(yearEnding) {
  const end = Number(String(yearEnding).slice(0, 4));
  return `${end - 1}-${String(end).slice(2)}`;
}

const num = (value) => {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const round = (n) => Math.round(n * 1000) / 1000;

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function decodeHtml(text) {
  return text
    .replace(/<\/?(?:p|li|ul|ol|h\d|br|div|table|tr|td|th)\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, "’")
    .replace(/\s+/g, " ")
    .trim();
}

/** The heading and the text under one h3 of a GOV.UK HTML publication, as published. */
export function guidanceSection(body, anchor) {
  const start = body.indexOf(`<h3 id="${anchor}"`);
  if (start < 0) return null;
  const headingEnd = body.indexOf("</h3>", start);
  const next = body.slice(headingEnd).search(/<h[23][ >]/);
  const end = next < 0 ? body.length : headingEnd + next;
  return {
    heading: decodeHtml(body.slice(start, headingEnd)),
    text: decodeHtml(body.slice(headingEnd + 5, end))
  };
}

function loadManifest() {
  const file = path.join(RAW_DIR, "_manifest.json");
  if (!existsSync(file)) throw new Error("No data/raw/council_returns/_manifest.json: run npm run fetch:councilreturns first");
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  for (const entry of manifest) {
    const held = path.join(RAW_DIR, entry.file);
    if (!existsSync(held)) throw new Error(`${entry.file} is in the manifest but not on disk: run npm run fetch:councilreturns`);
    if (sha256(held) !== entry.sha256) throw new Error(`${entry.file} does not match the sha256 in the manifest: fetch it again`);
  }
  return manifest;
}

function sourceBlock(entry, extra = {}) {
  return {
    publisher: entry.publisher,
    title: entry.title,
    page: entry.page,
    pageUrl: entry.pageUrl,
    url: entry.dataSetUrl ?? entry.url,
    ...(entry.dataSetUrl ? { downloadUrl: entry.url } : {}),
    edition: entry.edition,
    file: entry.file,
    sha256: entry.sha256,
    updated: entry.updated,
    ...extra
  };
}

// ---------------------------------------------------------------------------------------------
// Geography

function loadGeography() {
  const site = loadSiteCouncils(ROOT);
  const names = new Map(site.map((a) => [a.code, a.name]));
  const aliases = JSON.parse(readFileSync(path.join(ROOT, "src/data/area-code-aliases.json"), "utf8"));
  const toSite = new Map(Object.entries(aliases.aliases).map(([siteCode, other]) => [other, siteCode]));
  const former = new Map(readCsv(path.join(ROOT, "data/manual/council-returns-former-codes.csv")).map((r) => [r.area_code, r]));
  for (const row of former.values()) {
    for (const code of row.successor_codes.split(" ")) {
      if (!names.has(code) && !former.has(code)) fail(`council-returns-former-codes.csv: successor ${code} of ${row.area_code} is not a site area or a listed former council`);
    }
  }
  const siteCode = (code) => toSite.get(code) ?? code;
  const known = (code) => names.has(siteCode(code)) || former.has(code);
  return { names, former, siteCode, known };
}

// ---------------------------------------------------------------------------------------------
// Reconciliation

const reconciliation = [];
const knownDifferences = readCsv(path.join(ROOT, "data/manual/council-returns-known-differences.csv"));
const usedDifferences = new Set();

/**
 * Check one series, year and measure. `classes` is a list of
 * { name, total (published class row), councils: [values], missing (councils that did not submit) }.
 */
function reconcile({ series, year, line, measure, england, classes, otherClassTotal = 0 }) {
  const classTotalSum = classes.reduce((t, c) => t + (c.total ?? 0), 0) + otherClassTotal;
  const englandTolerance = Math.ceil((classes.length + 2) / 2);
  const englandDifference = round(england - classTotalSum);
  const result = { series, year, line, measure, england, classTotalSum: round(classTotalSum), englandDifference, classes: [] };
  if (Math.abs(englandDifference) > englandTolerance) {
    fail(`${series} ${year} line ${line} ${measure}: England row ${england} is not the sum of the class rows ${round(classTotalSum)} (allowed ±${englandTolerance})`);
    result.verdict = "refused";
  }
  for (const c of classes) {
    const present = c.councils.filter((v) => v !== null);
    const councilSum = round(present.reduce((t, v) => t + v, 0));
    const tolerance = roundingTolerance(present.length);
    const difference = round((c.total ?? 0) - councilSum);
    const listed = knownDifferences.find((k) => k.series === series && k.year === year && k.line === line && k.class === c.name);
    let rule;
    if (Math.abs(difference) <= tolerance) rule = "within rounding";
    else if (c.missing > 0) rule = `class row includes MHCLG's estimate for ${c.missing} council${c.missing === 1 ? "" : "s"} that did not submit`;
    else if (listed) {
      rule = "listed known difference";
      usedDifferences.add(`${series}|${year}|${line}|${c.name}`);
    } else {
      rule = "REFUSED";
      fail(`${series} ${year} line ${line} ${measure} ${c.name}: council rows sum to ${councilSum}, class row is ${c.total} (allowed ±${tolerance}, no council missing, not a listed difference)`);
    }
    result.classes.push({ class: c.name, classRow: c.total, councilSum, councils: present.length, notSubmitted: c.missing, difference, tolerance, rule });
  }
  result.verdict ??= result.classes.some((c) => c.rule === "REFUSED") ? "refused" : "agrees";
  reconciliation.push(result);
  return result;
}

// ---------------------------------------------------------------------------------------------
// 1. Revenue Outturn multi-year CSV: RO3 lines and the Homes for Ukraine RG column

function readOutturn(entry, guidanceEntry, geo) {
  const text = readFileSync(path.join(RAW_DIR, entry.file), "utf8").replace(/^\uFEFF/, "");
  const rows = parseCsv(text);
  const header = Object.keys(rows[0] ?? {});
  const wanted = ["year_ending", "ONS_code", "LA_name", "status", "LA_class", "LA_subclass"];
  for (const line of Object.values(RO_LINES)) for (const m of Object.values(RO_MEASURES)) wanted.push(`${line.column}_${m}`);
  wanted.push(RG_GRANTS.find((g) => g.csvColumn).csvColumn);
  for (const column of wanted) if (!header.includes(column)) fail(`${entry.file}: no column ${column}`);

  const guidance = JSON.parse(readFileSync(path.join(RAW_DIR, guidanceEntry.file), "utf8"));
  const guidanceText = decodeHtml(guidance.details?.body ?? "");
  const unitSentence = /The data are presented in £ thousands[^.]*\./.exec(guidanceText)?.[0];
  if (!unitSentence) fail(`${guidanceEntry.file}: the multi-year guidance no longer says the data are presented in £ thousands`);

  const years = [...new Set(rows.map((r) => r.year_ending))].sort().map(financialYear);
  const statuses = new Set(rows.map((r) => r.status));
  for (const s of statuses) if (!["submitted", "not submitted", "total"].includes(s)) fail(`${entry.file}: unknown status "${s}"`);

  const extract = rows.map((r) => Object.fromEntries(wanted.map((c) => [c, r[c] ?? ""])));
  const councils = [];
  const england = [];
  const notSubmitted = [];
  const nonCouncilValues = [];

  for (const r of rows) {
    const year = financialYear(r.year_ending);
    const cls = CLASS[r.LA_class];
    if (r.status === "total") continue;
    if (!cls) {
      for (const line of Object.values(RO_LINES)) {
        const v = num(r[`${line.column}_net_cur_exp`]);
        if (v) nonCouncilValues.push(`${year} ${r.LA_name} ${line.column} ${v}`);
      }
      continue;
    }
    if (!geo.known(r.ONS_code)) fail(`${entry.file}: ${r.ONS_code} ${r.LA_name} (${year}) is not a site area, county or listed former council`);
    if (r.status === "not submitted") notSubmitted.push({ year, code: r.ONS_code, name: r.LA_name, class: cls });
  }

  // England rows and reconciliation.
  const byYear = new Map();
  for (const r of rows) {
    const year = financialYear(r.year_ending);
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push(r);
  }
  for (const [year, yearRows] of byYear) {
    const eng = yearRows.filter((r) => r.LA_class === "Eng");
    if (eng.length !== 1 || eng[0].ONS_code !== "E92000001") fail(`${entry.file} ${year}: expected one England row E92000001, found ${eng.length}`);
    const classRows = yearRows.filter((r) => r.status === "total" && r.LA_class !== "Eng" && r.LA_class === r.LA_subclass);
    for (const [lineNo, line] of Object.entries(RO_LINES)) {
      if (year < line.firstYear) continue;
      for (const [measure, suffix] of Object.entries(RO_MEASURES)) {
        const col = `${line.column}_${suffix}`;
        const engValue = num(eng[0]?.[col]);
        if (engValue === null) {
          fail(`${entry.file} ${year}: England row has no ${col}`);
          continue;
        }
        const blank = yearRows.filter((r) => r.status === "submitted" && CLASS[r.LA_class] && num(r[col]) === null);
        if (blank.length) fail(`${entry.file} ${year}: ${blank.length} submitted councils have no ${col} (${blank.slice(0, 3).map((r) => r.LA_name).join(", ")})`);
        const classes = COUNCIL_CLASSES.map((name) => {
          const totalRow = classRows.find((r) => CLASS[r.LA_class] === name);
          if (!totalRow) fail(`${entry.file} ${year}: no class row for ${name}`);
          const members = yearRows.filter((r) => r.status !== "total" && CLASS[r.LA_class] === name);
          return {
            name,
            total: num(totalRow?.[col]),
            councils: members.filter((r) => r.status === "submitted").map((r) => num(r[col])),
            missing: members.filter((r) => r.status === "not submitted").length
          };
        });
        const otherRow = classRows.find((r) => r.LA_class === "Other");
        reconcile({ series: "outturn_spending", year, line: lineNo, measure, england: engValue, classes, otherClassTotal: num(otherRow?.[col]) ?? 0 });
      }
      england.push({
        year,
        line: lineNo,
        totalExpenditure: num(eng[0]?.[`${line.column}_tot_exp`]),
        totalIncome: num(eng[0]?.[`${line.column}_tot_inc`]),
        netCurrentExpenditure: num(eng[0]?.[`${line.column}_net_cur_exp`]),
        basis: "council_outturn",
        source: "ro_multi_year"
      });
    }
  }

  // Council figures.
  for (const r of rows) {
    const cls = CLASS[r.LA_class];
    if (!cls || r.status === "total") continue;
    const year = financialYear(r.year_ending);
    const submitted = r.status === "submitted";
    for (const [lineNo, line] of Object.entries(RO_LINES)) {
      if (year < line.firstYear) continue;
      councils.push({
        code: r.ONS_code,
        name: r.LA_name,
        class: cls,
        figure: {
          year,
          line: lineNo,
          status: submitted ? "submitted" : "not_submitted",
          totalExpenditure: submitted ? num(r[`${line.column}_tot_exp`]) : null,
          totalIncome: submitted ? num(r[`${line.column}_tot_inc`]) : null,
          netCurrentExpenditure: submitted ? num(r[`${line.column}_net_cur_exp`]) : null,
          basis: "council_outturn",
          source: "ro_multi_year"
        }
      });
    }
  }

  // Homes for Ukraine, the pre-filled RG line, as published in the multi-year file.
  const hfu = RG_GRANTS.find((g) => g.csvColumn);
  const hfuCouncils = [];
  const hfuEngland = [];
  for (const [year, yearRows] of byYear) {
    if (year < hfu.firstYear) continue;
    const col = hfu.csvColumn;
    const eng = yearRows.find((r) => r.LA_class === "Eng");
    const engValue = num(eng?.[col]);
    if (engValue === null) {
      fail(`${entry.file} ${year}: England row has no ${col}`);
      continue;
    }
    const classRows = yearRows.filter((r) => r.status === "total" && r.LA_class !== "Eng" && r.LA_class === r.LA_subclass);
    const classes = COUNCIL_CLASSES.map((name) => {
      const members = yearRows.filter((r) => r.status !== "total" && CLASS[r.LA_class] === name);
      return {
        name,
        total: num(classRows.find((r) => CLASS[r.LA_class] === name)?.[col]),
        councils: members.filter((r) => r.status === "submitted").map((r) => num(r[col])),
        missing: members.filter((r) => r.status === "not submitted").length
      };
    });
    reconcile({ series: "grants_reported", year, line: hfu.name, measure: "amount", england: engValue, classes, otherClassTotal: num(classRows.find((r) => r.LA_class === "Other")?.[col]) ?? 0 });
    hfuEngland.push({ year, grant: hfu.name, amount: engValue, basis: "council_outturn", source: "ro_multi_year" });
    for (const r of yearRows) {
      const cls = CLASS[r.LA_class];
      if (!cls || r.status === "total") continue;
      const submitted = r.status === "submitted";
      hfuCouncils.push({
        code: r.ONS_code,
        name: r.LA_name,
        class: cls,
        figure: { year, grant: hfu.name, status: submitted ? "submitted" : "not_submitted", amount: submitted ? num(r[col]) : null, basis: "council_outturn", source: "ro_multi_year" }
      });
    }
  }

  return { years, councils, england, notSubmitted, nonCouncilValues, extract, wanted, unitSentence, hfuCouncils, hfuEngland };
}

// ---------------------------------------------------------------------------------------------
// 2. RG detailed grants, one ODS a year

const WRITE_IN_KEYWORDS = /asylum|refug|afghan|ukrain|resettle|\bUASC\b|unaccompanied|syria|\bARAP\b|\bACRS\b|dispersal/i;

async function readRgDetailed(entry, geo) {
  const file = path.join(RAW_DIR, entry.file);
  const year = entry.edition;
  let header = null;
  let unitsStated = false;
  let returnsLine = null;
  const prefilledSheet = [];
  const rows = [];
  for await (const { sheet, cells } of odsRows(file)) {
    if (sheet === "Front_Page") {
      const t = cells.join(" ");
      if (/returns from \d+ of (the )?\d+ local authorities/i.test(t)) returnsLine = t;
      continue;
    }
    if (/pre-?filled/i.test(sheet)) {
      if (cells[0]) prefilledSheet.push(cells[0].trim());
      continue;
    }
    if (!/^RG/i.test(sheet)) continue;
    if (/Data are reported in £ thousand/i.test(cells.join(" "))) unitsStated = true;
    if (/^E[ -]Code$/i.test(cells[0] ?? "")) {
      header = cells;
      continue;
    }
    if (header && cells[1]) rows.push(cells);
  }
  if (!header) {
    fail(`${entry.file}: no header row starting "E-code" or "E Code"`);
    return null;
  }
  const col = (pattern) => header.findIndex((h) => pattern.test(h ?? ""));
  const c = { code: col(/^ONS Code/i), name: col(/^Local authority/i), cls: col(/^Class$/i), aef: col(/AEF/), grant: col(/^Grant Name/i), value: col(/^Total Grant \(£ thousands\)$/i) };
  for (const [k, v] of Object.entries(c)) if (v < 0) fail(`${entry.file}: no ${k} column in ${JSON.stringify(header)}`);
  if (c.value >= 0) unitsStated ||= /£ thousands/.test(header[c.value]);
  if (!unitsStated) fail(`${entry.file}: does not say its values are in £ thousand`);

  const authorities = new Set(rows.map((r) => r[c.code]));
  const returns = /returns from (\d+) of (?:the )?(\d+) local authorities/i.exec(returnsLine ?? "");
  if (!returns) fail(`${entry.file}: front page does not say how many returns it holds`);
  else if (Number(returns[1]) !== authorities.size) fail(`${entry.file}: front page says ${returns[1]} returns, the sheet holds ${authorities.size} authorities`);

  // Which names are pre-filled: the file's own list, or for a year without one, a name every authority carries.
  let prefilled;
  if (prefilledSheet.length) prefilled = new Set(prefilledSheet);
  else {
    const counts = new Map();
    for (const r of rows) {
      const name = (r[c.grant] ?? "").trim();
      if (!counts.has(name)) counts.set(name, new Set());
      counts.get(name).add(r[c.code]);
    }
    prefilled = new Set([...counts].filter(([, s]) => s.size === authorities.size).map(([n]) => n));
  }

  const figures = [];
  const writeIns = [];
  const extract = [];
  const classSums = {};
  const nonCouncil = [];
  for (const g of RG_GRANTS) {
    if (year < g.firstYear) continue;
    if (!prefilled.has(g.name)) {
      fail(`${entry.file}: "${g.name}" is not a pre-filled grant name in ${year}`);
      continue;
    }
    if (g.csvColumn) continue; // read from the multi-year file, checked against this file below
    const byCouncil = new Map();
    for (const r of rows) {
      if ((r[c.grant] ?? "").trim() !== g.name) continue;
      extract.push({ year, ons_code: r[c.code], local_authority: r[c.name], class: r[c.cls], aef: r[c.aef], grant_name: r[c.grant], total_grant_gbp_thousand: r[c.value] });
      const cls = CLASS[r[c.cls]];
      const v = num(r[c.value]);
      if (v === null) fail(`${entry.file}: ${r[c.name]} "${g.name}" value "${r[c.value]}" is not a number`);
      if (!cls) {
        if (v) nonCouncil.push(`${r[c.name]} (${r[c.cls]}) ${v}`);
        continue;
      }
      classSums[cls] = (classSums[cls] ?? 0) + (v ?? 0);
      if (!geo.known(r[c.code])) fail(`${entry.file}: ${r[c.code]} ${r[c.name]} is not a site area, county or listed former council`);
      if (!byCouncil.has(r[c.code])) byCouncil.set(r[c.code], { name: r[c.name], cls, values: [] });
      byCouncil.get(r[c.code]).values.push(v);
    }
    for (const [code, { name, cls, values }] of byCouncil) {
      const single = values.length === 1;
      figures.push({
        code,
        name,
        class: cls,
        figure: {
          year,
          grant: g.name,
          status: "submitted",
          amount: single ? values[0] : null,
          ...(single ? {} : { lines: values, note: "same_name_lines" }),
          basis: "council_outturn",
          source: `rg_detailed_${year}`
        }
      });
    }
  }

  for (const r of rows) {
    const name = (r[c.grant] ?? "").trim();
    if (prefilled.has(name) || !WRITE_IN_KEYWORDS.test(name)) continue;
    writeIns.push({ year, name: r[c.grant], council: r[c.name], cls: r[c.cls], value: num(r[c.value]) });
  }

  // Homes for Ukraine from the multi-year file must be one of this file's lines of that name.
  const hfuLines = new Map();
  for (const r of rows) {
    if ((r[c.grant] ?? "").trim() !== "Homes for Ukraine") continue;
    if (!hfuLines.has(r[c.code])) hfuLines.set(r[c.code], []);
    hfuLines.get(r[c.code]).push(num(r[c.value]));
  }

  return { year, figures, writeIns, extract, classSums, nonCouncil, authorities: authorities.size, returnsLine: returns ? `${returns[1]} of ${returns[2]}` : null, prefilledFrom: prefilledSheet.length ? "Pre-filled_Grant_Names sheet" : "names shown for every authority", hfuLines };
}

// ---------------------------------------------------------------------------------------------
// 3. Revenue Account budget, part 1

async function readBudget(entry, geo) {
  const file = path.join(RAW_DIR, entry.file);
  const year = entry.edition;
  let lineRow = null;
  let header = null;
  let unitsStated = false;
  let table = 0;
  const councilRows = [];
  const classRows = [];
  let englandRow = null;
  for await (const { sheet, cells } of odsRows(file)) {
    if (!/^RA_LA_Data/.test(sheet)) continue;
    if (/Data are reported in £ thousand/i.test(cells.join(" "))) unitsStated = true;
    if (/line number/i.test(cells[0] ?? "")) lineRow = cells;
    if (cells[0] === "E-code") {
      table += 1;
      if (table === 1) header = cells;
      continue;
    }
    if (!header) continue;
    if (table === 1) {
      if (cells[1] === "E92000001") englandRow = cells;
      else if (cells[1]) councilRows.push(cells);
    } else if (table === 2 && cells[1]) classRows.push(cells);
  }
  if (!unitsStated) fail(`${entry.file}: does not say its values are in £ thousand`);
  if (!lineRow || !header || !englandRow) {
    fail(`${entry.file}: no line number row, header row or England row`);
    return null;
  }
  const cols = {};
  for (const [lineNo, line] of Object.entries(RA_LINES)) {
    const i = lineRow.indexOf(lineNo);
    if (i < 0) fail(`${entry.file}: no line ${lineNo}`);
    else if (!line.name.test((header[i] ?? "").trim())) fail(`${entry.file}: line ${lineNo} is "${header[i]}", not ${line.name}`);
    cols[lineNo] = i;
  }

  const figures = [];
  const england = [];
  const extract = [];
  const notReceived = [];
  const cell = (v) => {
    const s = String(v ?? "").trim();
    const n = num(s);
    if (n !== null) return { amount: n };
    return { amount: null, marker: s.replace(/^\[|\]$/g, "") || "blank" };
  };
  const keep = (cells, kind) => extract.push({ kind, e_code: cells[0], ons_code: cells[1], name: cells[2], class: cells[3], subclass: cells[4], notes_or_response: cells[5], line_326: cells[cols["326"]], line_349: cells[cols["349"]] });

  keep(englandRow, "england");
  for (const lineNo of Object.keys(RA_LINES)) {
    const v = cell(englandRow[cols[lineNo]]);
    if (v.amount === null) fail(`${entry.file}: England row line ${lineNo} is not a number`);
    england.push({ year, line: lineNo, amount: v.amount, basis: "council_budget", source: `ra_budget_${year}` });
  }
  for (const cells of councilRows) {
    const cls = CLASS[cells[3]];
    if (!cls) continue;
    keep(cells, "council");
    if (!geo.known(cells[1])) fail(`${entry.file}: ${cells[1]} ${cells[2]} is not a site area, county or listed former council`);
    const values = Object.keys(RA_LINES).map((lineNo) => [lineNo, cell(cells[cols[lineNo]])]);
    if (values.some(([, v]) => v.marker === "x")) notReceived.push(`${cells[2]} (${cells[1]})`);
    for (const [lineNo, v] of values) {
      figures.push({
        code: cells[1],
        name: cells[2],
        class: cls,
        figure: { year, line: lineNo, status: v.marker === "x" ? "not_received" : "submitted", amount: v.amount, ...(v.marker ? { marker: v.marker } : {}), basis: "council_budget", source: `ra_budget_${year}` }
      });
    }
  }
  for (const cells of classRows) keep(cells, "class");

  for (const lineNo of Object.keys(RA_LINES)) {
    const classes = COUNCIL_CLASSES.map((name) => {
      const row = classRows.find((r) => CLASS[r[3]] === name);
      if (!row) fail(`${entry.file}: no class row for ${name}`);
      const rate = /(\d+) out of (\d+)/.exec(row?.[5] ?? "");
      const members = councilRows.filter((r) => CLASS[r[3]] === name);
      return {
        name,
        total: num(row?.[cols[lineNo]]),
        councils: members.map((r) => cell(r[cols[lineNo]]).amount),
        missing: rate ? Number(rate[2]) - Number(rate[1]) : 0
      };
    });
    const others = classRows.filter((r) => !CLASS[r[3]]).reduce((t, r) => t + (num(r[cols[lineNo]]) ?? 0), 0);
    reconcile({ series: "budget", year, line: lineNo, measure: "netCurrentExpenditure", england: num(englandRow[cols[lineNo]]), classes, otherClassTotal: others });
  }
  return { year, figures, england, extract, notReceived };
}

// ---------------------------------------------------------------------------------------------
// 4. Department for Education, children looked after on 31 March

const UASC = "Unaccompanied asylum-seeking children";
/** National and regional counts are rounded to the nearest 10 in this release. */
const DFE_NATIONAL_ROUNDING = 5;

function readChildren(entry, geo) {
  const rows = parseCsv(readFileSync(path.join(RAW_DIR, entry.file), "utf8").replace(/^\uFEFF/, ""));
  for (const column of ["time_period", "geographic_level", "country_code", "la_name", "new_la_code", "characteristic", "breakdown", "children_count"]) {
    if (!(column in (rows[0] ?? {}))) fail(`${entry.file}: no column ${column}`);
  }
  const wanted = rows.filter((r) => r.characteristic === UASC && r.breakdown === UASC);
  const years = [...new Set(wanted.map((r) => r.time_period))].sort();
  if (!years.length) fail(`${entry.file}: no rows where characteristic and breakdown are both "${UASC}"`);
  const figures = [];
  const england = [];
  const extract = wanted
    .filter((r) => r.geographic_level === "National" || r.geographic_level === "Local authority")
    .map((r) => ({ time_period: r.time_period, geographic_level: r.geographic_level, country_code: r.country_code, la_name: r.la_name, new_la_code: r.new_la_code, old_la_code: r.old_la_code, children_count: r.children_count }));
  const checks = [];
  const value = (s) => (/^\d+$/.test(s) ? { count: Number(s) } : { count: null, marker: s });
  for (const year of years) {
    const national = wanted.filter((r) => r.time_period === year && r.geographic_level === "National");
    if (national.length !== 1 || national[0].country_code !== "E92000001") {
      fail(`${entry.file} ${year}: expected one national row for England, found ${national.length}`);
      continue;
    }
    const nat = value(national[0].children_count);
    if (nat.count === null) fail(`${entry.file} ${year}: national count is "${national[0].children_count}"`);
    england.push({ year, date: `${year}-03-31`, count: nat.count, basis: "published_count", source: "dfe_cla_characteristics" });
    const las = wanted.filter((r) => r.time_period === year && r.geographic_level === "Local authority");
    let sum = 0;
    let suppressed = 0;
    let notApplicable = 0;
    for (const r of las) {
      if (!geo.known(r.new_la_code)) fail(`${entry.file} ${year}: ${r.new_la_code} ${r.la_name} is not a site area, county or listed former council`);
      const v = value(r.children_count);
      if (v.count !== null) sum += v.count;
      else if (v.marker === "z") notApplicable += 1;
      else suppressed += 1;
      figures.push({ code: r.new_la_code, name: r.la_name, class: null, figure: { year, date: `${year}-03-31`, count: v.count, ...(v.marker ? { marker: v.marker } : {}), basis: "published_count", source: "dfe_cla_characteristics" } });
    }
    const excess = sum - nat.count;
    // Published council counts cannot exceed the rounded national figure by more than its rounding.
    // When no council count is suppressed they must also agree within that rounding.
    if (excess > DFE_NATIONAL_ROUNDING) fail(`${entry.file} ${year}: council counts sum to ${sum}, above the national ${nat.count} by more than ${DFE_NATIONAL_ROUNDING}`);
    if (suppressed === 0 && Math.abs(excess) > DFE_NATIONAL_ROUNDING) fail(`${entry.file} ${year}: no council is suppressed, yet councils sum to ${sum} against the national ${nat.count}`);
    checks.push({ year, national: nat.count, councils: las.length, councilSum: sum, suppressed, notApplicable, difference: nat.count - sum });
  }
  return { years, figures, england, extract, checks };
}

// ---------------------------------------------------------------------------------------------

function toCsv(rows) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `${cols.join(",")}\n${rows.map((r) => cols.map((c) => esc(r[c])).join(",")).join("\n")}\n`;
}

/** One figure per line, so a diff shows which figure moved. */
function compactJson(value, indent = "") {
  const pad = `${indent} `;
  if (Array.isArray(value)) {
    if (!value.length) return "[]";
    if (value.every((v) => v === null || typeof v !== "object")) return JSON.stringify(value);
    return `[\n${value.map((v) => pad + (isLeaf(v) ? JSON.stringify(v) : compactJson(v, pad))).join(",\n")}\n${indent}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    if (!entries.length) return "{}";
    return `{\n${entries.map(([k, v]) => `${pad}${JSON.stringify(k)}: ${compactJson(v, pad)}`).join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(value);
}
/** A figure: an object whose values are all scalars or arrays of scalars. */
function isLeaf(v) {
  return v && typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => x === null || typeof x !== "object" || (Array.isArray(x) && x.every((y) => typeof y !== "object" || y === null)));
}

const fmt = (n) => (n === null || n === undefined ? "" : Number(n).toLocaleString("en-GB", { maximumFractionDigits: 2 }));

async function main() {
  const manifest = loadManifest();
  const byId = new Map(manifest.map((e) => [e.id, e]));
  const need = (id) => {
    const e = byId.get(id);
    if (!e) throw new Error(`No ${id} in the manifest: run npm run fetch:councilreturns`);
    return e;
  };
  const geo = loadGeography();

  // Definitions, quoted from the guidance as published.
  const guidanceEntry = need("ro_specific_guidance");
  const guidance = JSON.parse(readFileSync(path.join(RAW_DIR, guidanceEntry.file), "utf8"));
  const definitions = DEFINITIONS.map((d) => {
    const section = guidanceSection(guidance.details?.body ?? "", d.anchor);
    if (!section) {
      fail(`${guidanceEntry.file}: no heading with id ${d.anchor}`);
      return null;
    }
    return { id: d.id, appliesTo: d.appliesTo, heading: section.heading, text: section.text, source: "ro_specific_guidance", url: `${guidanceEntry.pageUrl}#${d.anchor}`, updated: guidance.public_updated_at };
  }).filter(Boolean);

  const outturn = readOutturn(need("ro_multi_year"), need("ro_multi_year_guidance"), geo);
  const rgEntries = manifest.filter((e) => e.id.startsWith("rg_detailed_")).sort((a, b) => a.edition.localeCompare(b.edition));
  const rg = [];
  for (const e of rgEntries) {
    const result = await readRgDetailed(e, geo);
    if (result) rg.push(result);
  }
  const budgetEntry = manifest.find((e) => e.id.startsWith("ra_budget_"));
  const budget = await readBudget(budgetEntry, geo);
  const children = readChildren(need("dfe_cla_characteristics"), geo);

  // Homes for Ukraine in the multi-year file must be one of the detailed file's lines of that name.
  for (const { code, name, figure } of outturn.hfuCouncils) {
    if (figure.status !== "submitted") continue;
    const file = rg.find((r) => r.year === figure.year);
    if (!file) {
      fail(`Homes for Ukraine ${figure.year}: no RG detailed grants file for that year`);
      continue;
    }
    const lines = file.hfuLines.get(code) ?? [];
    // The multi-year file rounds to whole £ thousand; the detailed file keeps the council's decimals.
    const matches = lines.some((v) => v !== null && Math.abs(v - figure.amount) <= 0.5 + 1e-9);
    if (!matches && !(figure.amount === 0 && lines.length === 0)) {
      fail(`Homes for Ukraine ${figure.year}: ${name} is ${figure.amount} in the multi-year file, but the detailed file's lines are [${lines.join(", ")}]`);
    }
  }

  // ---- Print the reconciliation tables.
  say("\nReconciliation: published England row against the class rows, and each class row against its councils");
  say("(£ thousand as published; tolerance is the rounding of the figures summed; see roundingTolerance)\n");
  for (const r of reconciliation) {
    if (r.measure !== "netCurrentExpenditure" && r.measure !== "amount") continue;
    const cls = r.classes.map((c) => `${c.class} ${fmt(c.classRow)} v ${fmt(c.councilSum)}${c.rule === "within rounding" ? "" : ` [${c.rule}]`}`).join("; ");
    say(`${r.series.padEnd(17)} ${r.year} line ${String(r.line).padEnd(17)} England ${fmt(r.england).padStart(9)}  class rows ${fmt(r.classTotalSum).padStart(9)}  ${r.verdict}`);
    say(`    ${cls}`);
  }
  const otherMeasures = reconciliation.filter((r) => r.measure === "totalExpenditure" || r.measure === "totalIncome");
  say(`\nTotal expenditure and total income: ${otherMeasures.length} checks, ${otherMeasures.filter((r) => r.verdict === "agrees").length} agree.`);
  for (const r of otherMeasures.filter((r) => r.classes.some((c) => c.rule !== "within rounding"))) {
    say(`    ${r.year} line ${r.line} ${r.measure}: ${r.classes.filter((c) => c.rule !== "within rounding").map((c) => `${c.class} ${fmt(c.classRow)} v ${fmt(c.councilSum)} [${c.rule}]`).join("; ")}`);
  }

  say("\nRG \"Asylum Seekers\" (pre-filled line; no England row is published for it): council rows by class, £ thousand");
  for (const file of rg) {
    const nonZero = {};
    for (const f of file.figures) if (f.figure.grant === "Asylum Seekers" && (f.figure.amount ?? 0) !== 0) nonZero[f.class] = (nonZero[f.class] ?? 0) + 1;
    const dup = file.figures.filter((f) => f.figure.note === "same_name_lines");
    say(`  ${file.year}  returns ${file.returnsLine}  pre-filled names from ${file.prefilledFrom}`);
    say(`    ${Object.entries(file.classSums).map(([k, v]) => `${k} ${fmt(v)} (${nonZero[k] ?? 0} councils not zero)`).join("; ")}`);
    if (dup.length) say(`    shown on more than one line under the same name, so no single figure: ${dup.map((f) => `${f.name} [${f.figure.lines.join(", ")}]`).join("; ")}`);
    if (file.nonCouncil.length) say(`    not a council, left out: ${file.nonCouncil.join("; ")}`);
  }

  say("\nRA budget: councils whose return was not received in time (marker x, value null):");
  say(`  ${budget?.notReceived.join("; ") || "none"}`);

  say("\nDepartment for Education, unaccompanied asylum-seeking children looked after at 31 March:");
  for (const c of children.checks) say(`  ${c.year}  England (national row) ${fmt(c.national)}  councils ${c.councils}  published council counts sum ${fmt(c.councilSum)}  suppressed ${c.suppressed}  not applicable ${c.notApplicable}`);

  say("\nOutturn rows not submitted (kept, values null):");
  for (const n of outturn.notSubmitted) say(`  ${n.year} ${n.code} ${n.name} (${n.class})`);
  if (outturn.nonCouncilValues.length) say(`\nNon-council authorities with a value on these lines (left out): ${outturn.nonCouncilValues.join("; ")}`);

  const writeIns = rg.flatMap((r) => r.writeIns);
  const writeInNames = new Map();
  for (const w of writeIns) {
    const key = `${w.year}|${w.name.trim()}`;
    const e = writeInNames.get(key) ?? { year: w.year, name: w.name.trim(), councils: 0, total: 0 };
    e.councils += 1;
    e.total += w.value ?? 0;
    writeInNames.set(key, e);
  }
  say(`\nRG write-in grant names matching asylum, refugee, Afghan, Ukraine or resettlement words (reported, not included): ${writeIns.length} lines, ${writeInNames.size} names by year.`);

  for (const k of knownDifferences) {
    if (!usedDifferences.has(`${k.series}|${k.year}|${k.line}|${k.class}`)) fail(`council-returns-known-differences.csv: ${k.series} ${k.year} line ${k.line} ${k.class} is listed but no longer needed; remove it`);
  }

  if (failures.length) {
    console.error(`\nREFUSED: ${failures.length} check${failures.length === 1 ? "" : "s"} failed. Nothing was written.`);
    for (const f of failures) console.error(`  ${f}`);
    process.exit(1);
  }

  // ---- Assemble the mart.
  const sources = {
    ro_multi_year: sourceBlock(need("ro_multi_year"), { units: "GBP thousand", unitsStatement: outturn.unitSentence, table: `RO3 lines 18, 26 and 49 (columns ${Object.values(RO_LINES).map((l) => `${l.column}_*`).join(", ")}); RG Homes for Ukraine (${RG_GRANTS[1].csvColumn})` }),
    ro_multi_year_guidance: sourceBlock(need("ro_multi_year_guidance")),
    ro_specific_guidance: sourceBlock(guidanceEntry),
    ...Object.fromEntries(rgEntries.map((e) => [e.id, sourceBlock(e, { units: "GBP thousand", table: `Grant Name "Asylum Seekers" (pre-filled line), Total Grant (£ thousands)` })])),
    [budgetEntry.id]: sourceBlock(budgetEntry, { units: "GBP thousand", table: "RA_LA_Data sheet, lines 326 and 349, net current expenditure" }),
    dfe_cla_characteristics: sourceBlock(need("dfe_cla_characteristics"), { units: "children", table: 'characteristic and breakdown both "Unaccompanied asylum-seeking children"' })
  };

  const councilMap = new Map();
  const entryFor = (code, name, cls) => {
    const areaCode = geo.siteCode(code);
    if (!councilMap.has(areaCode)) {
      const former = geo.former.get(code);
      councilMap.set(areaCode, {
        areaCode,
        areaName: geo.names.get(areaCode) ?? former?.name ?? name,
        sourceNames: new Set(),
        class: cls,
        former: former ? { ended: former.ended, successorCodes: former.successor_codes.split(" "), note: former.note } : null,
        outturn_spending: [],
        grants_reported: [],
        budget: [],
        children_looked_after: []
      });
    }
    const c = councilMap.get(areaCode);
    c.sourceNames.add(name);
    if (cls && !c.class) c.class = cls;
    return c;
  };
  for (const { code, name, class: cls, figure } of outturn.councils) entryFor(code, name, cls).outturn_spending.push(figure);
  for (const file of rg) for (const { code, name, class: cls, figure } of file.figures) entryFor(code, name, cls).grants_reported.push(figure);
  // A council whose outturn return for a year was not submitted is absent from that year's RG file:
  // it is kept as not submitted, never as zero.
  for (const file of rg) {
    const present = new Set(file.figures.map((f) => f.code));
    for (const n of outturn.notSubmitted.filter((n) => n.year === file.year && !present.has(n.code))) {
      entryFor(n.code, n.name, n.class).grants_reported.push({ year: file.year, grant: "Asylum Seekers", status: "not_submitted", amount: null, basis: "council_outturn", source: `rg_detailed_${file.year}` });
    }
  }
  for (const { code, name, class: cls, figure } of outturn.hfuCouncils) entryFor(code, name, cls).grants_reported.push(figure);
  for (const { code, name, class: cls, figure } of budget.figures) entryFor(code, name, cls).budget.push(figure);
  for (const { code, name, class: cls, figure } of children.figures) entryFor(code, name, cls).children_looked_after.push(figure);

  const order = (a, b) => (a.year === b.year ? String(a.line ?? a.grant ?? "").localeCompare(String(b.line ?? b.grant ?? "")) : a.year.localeCompare(b.year));
  const councils = [...councilMap.values()]
    .map((c) => ({
      ...c,
      sourceNames: [...c.sourceNames].sort(),
      outturn_spending: c.outturn_spending.sort(order),
      grants_reported: c.grants_reported.sort(order),
      budget: c.budget.sort(order),
      children_looked_after: c.children_looked_after.sort(order)
    }))
    .sort((a, b) => a.areaCode.localeCompare(b.areaCode));

  const mart = {
    dataset: "council-returns",
    description:
      "What English councils report about asylum and refugee money and children in their own statutory returns: spending on three Revenue Outturn lines, the Home Office asylum grant line as each council reported it, the 2026-27 budget lines, and the Department for Education's count of unaccompanied asylum-seeking children looked after. Each series keeps its own basis and source.",
    units: {
      money: "GBP thousand, as published. Figures are not converted to pounds and keep the decimals some councils report.",
      children: "Children, as published at 31 March. Council counts are not rounded; England and regional counts are rounded to the nearest 10 by the publisher."
    },
    notSubmittedNote:
      "A council that did not submit its outturn return for a year is kept with status not_submitted and null values, never zero. MHCLG's class and England rows include its own estimate for such councils; that estimate is not given for any single council.",
    duplicateLinesNote:
      "Where a council's RG return shows a pre-filled grant name on more than one line (the pre-filled line and a write-in under the same name), the lines are listed in lines and no single amount is given, because the file does not say which line is which.",
    markers: {
      c: "Suppressed by the Department for Education to protect confidentiality.",
      z: "Not applicable (the Department for Education publishes z for a council with no such children to report, including former councils).",
      x: "MHCLG: RA return not received in time for publication."
    },
    sources,
    series: {
      outturn_spending: {
        basis: "council_outturn",
        unit: "GBP thousand",
        source: "ro_multi_year",
        lines: Object.fromEntries(Object.entries(RO_LINES).map(([k, v]) => [k, { label: v.label, firstYear: v.firstYear, definition: v.definition }])),
        measures: { totalExpenditure: "Total expenditure", totalIncome: "Total income", netCurrentExpenditure: "Net current expenditure" },
        years: outturn.years
      },
      grants_reported: {
        basis: "council_outturn",
        unit: "GBP thousand",
        sources: [...rgEntries.map((e) => e.id), "ro_multi_year"],
        grants: Object.fromEntries(RG_GRANTS.map((g) => [g.name, { firstYear: g.firstYear, definition: g.definition, source: g.csvColumn ? "ro_multi_year" : "rg_detailed_<year>" }])),
        note: "The grant each council said it received on its outturn return. Only the pre-filled lines are included; write-in lines under other names are not. No England row is published for the Asylum Seekers line, so none is given here; a sum of council rows is not a published England figure.",
        years: rg.map((r) => ({ year: r.year, returns: r.returnsLine, prefilledFrom: r.prefilledFrom }))
      },
      budget: {
        basis: "council_budget",
        unit: "GBP thousand",
        source: budgetEntry.id,
        lines: Object.fromEntries(Object.entries(RA_LINES).map(([k, v]) => [k, { label: v.label }])),
        year: budget.year
      },
      children_looked_after: {
        basis: "published_count",
        unit: "children",
        source: "dfe_cla_characteristics",
        years: children.years
      }
    },
    definitions,
    cautions: [
      { id: "floor", text: "The spending lines are a floor, not the whole cost. Fostering and residential placements for unaccompanied children are recorded in the general fostering and residential care lines, which do not separate them out, so a council's real spending on these children is higher than lines 18 and 26 show." },
      { id: "grant_line_mixes_schemes", text: "The Asylum Seekers grant line is the Home Office asylum grants as each council reported them. The guidance defines it as the grants for unaccompanied children and care leavers, yet shire districts that look after no children report on it, and some councils put their asylum dispersal grant there. It is not one named scheme." },
      { id: "budget_not_outturn", text: "Budget figures are what councils planned to spend in 2026-27, on a different basis from outturn. They are never compared with or added to outturn figures as if they were the same measure." },
      { id: "no_comparison_of_spending_and_grant", text: "No figure may be produced by setting the spending lines against the grant line, in either direction. Neither line is complete and they are drawn up on different definitions, so the difference between them says nothing about whether a council is paid enough." },
      { id: "counties", text: "Children's services belong to the upper tier. A district page shows its county's figures labelled as the county's, never added to the district's own." }
    ],
    knownDifferences: knownDifferences.map((k) => ({ series: k.series, year: k.year, line: k.line, class: k.class, reason: k.reason, sourceTitle: k.source_title, sourceUrl: k.source_url })),
    reconciliation: reconciliation.map((r) => ({ series: r.series, year: r.year, line: r.line, measure: r.measure, england: r.england, classTotalSum: r.classTotalSum, verdict: r.verdict, classes: r.classes })),
    childrenChecks: children.checks,
    england: {
      outturn_spending: outturn.england,
      grants_reported: outturn.hfuEngland,
      budget: budget.england,
      children_looked_after: children.england
    },
    councils
  };

  mkdirSync(CANONICAL_DIR, { recursive: true });
  mkdirSync(MART_DIR, { recursive: true });
  writeFileSync(path.join(CANONICAL_DIR, "outturn-lines.csv"), toCsv(outturn.extract));
  writeFileSync(path.join(CANONICAL_DIR, "rg-asylum-seekers-lines.csv"), toCsv(rg.flatMap((r) => r.extract)));
  writeFileSync(path.join(CANONICAL_DIR, "ra-budget-lines.csv"), toCsv(budget.extract));
  writeFileSync(path.join(CANONICAL_DIR, "dfe-uasc-looked-after.csv"), toCsv(children.extract));
  const sourceMd = [
    "# Council returns: sources",
    "",
    "Built by `scripts/transform/transform-council-returns.mjs` from the files fetched by `scripts/fetch/fetch-council-returns.mjs`.",
    "The CSV files here hold only the rows and columns the mart uses, as published (values in £ thousand for money, children for counts).",
    "",
    "| Id | Publisher | Title | Edition | File | sha256 | URL |",
    "|---|---|---|---|---|---|---|",
    ...manifest.map((e) => `| ${e.id} | ${e.publisher} | ${e.title} | ${e.edition ?? ""} | ${e.file} | ${e.sha256} | ${e.dataSetUrl ?? e.url} |`),
    "",
    "Extracts:",
    "",
    "- `outturn-lines.csv`: every row of the multi-year Revenue Outturn file (councils, class total rows, England), the RO3 asylum line columns and the Homes for Ukraine RG column.",
    "- `rg-asylum-seekers-lines.csv`: every row of each RG detailed grants file named \"Asylum Seekers\" (the pre-filled line), including authorities that are not councils.",
    "- `ra-budget-lines.csv`: RA 2026-27 lines 326 and 349 for every council, the England row and the class rows.",
    "- `dfe-uasc-looked-after.csv`: national and council rows where characteristic and breakdown are both \"Unaccompanied asylum-seeking children\".",
    ""
  ].join("\n");
  writeFileSync(path.join(CANONICAL_DIR, "SOURCE.md"), sourceMd);
  writeFileSync(path.join(MART_DIR, "council-returns.json"), `${compactJson(mart)}\n`);
  writeFileSync(path.join(RAW_DIR, "rg-write-ins.json"), `${JSON.stringify([...writeInNames.values()].sort((a, b) => a.year.localeCompare(b.year) || b.total - a.total), null, 1)}\n`);

  say(`\nWrote ${councils.length} councils to data/marts/council_returns/council-returns.json, extracts and SOURCE.md to data/canonical/council_returns/.`);
  say("Write-in names by year: data/raw/council_returns/rg-write-ins.json (gitignored, for the person checking the run).");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
