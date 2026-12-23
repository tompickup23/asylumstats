#!/usr/bin/env node
/**
 * Build the council returns mart: what councils in England told central government they
 * spent on the asylum lines of their revenue outturn, the Home Office asylum grants and
 * Homes for Ukraine grant they reported, their 2026-27 budgets on the same lines, and the
 * count of unaccompanied asylum-seeking children they looked after on 31 March.
 *
 *   node scripts/transform/transform-council-returns.mjs
 *
 * Reads data/raw/council_returns/ (npm run fetch:councilreturns) and writes:
 *   data/canonical/council_returns/   the rows and columns used, plus SOURCE.md (committed)
 *   data/marts/council_returns/council-returns.json   (committed; sync-live copies it to
 *                                                      src/data/live/council-returns.json)
 *
 * Four series, four bases. They sit side by side and are never added, subtracted or drawn
 * as one series (CLAUDE.md, "Council returns"):
 *   outturn_spending       council_outturn   RO3 lines 18, 26 and 49, £ thousand
 *   grants_reported        council_outturn   RG line 839 "Asylum Seekers" and line 541 "Homes for Ukraine", £ thousand
 *   budget                 council_budget    RA 2026-27 lines 326 and 349, £ thousand
 *   children_looked_after  published_count   unaccompanied asylum-seeking children looked after on 31 March
 *
 * The transform refuses to write if a series' council rows do not reconcile to the
 * published England row by the rule documented at reconcileOutturn(), if a wanted column
 * or grant line is missing from a year that should have it, if a file does not state
 * £ thousand, or if a code is not a site area, an English county or a council the
 * publisher's metadata records as abolished.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseCsvGrid } from "../lib/csv-parser.mjs";
import { odsRows, decodeEntities } from "../lib/ods-stream.mjs";
import { loadSiteCouncils } from "../lib/council-names.mjs";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "data/raw/council_returns");
const CANONICAL_DIR = path.join(ROOT, "data/canonical/council_returns");
const MART_DIR = path.join(ROOT, "data/marts/council_returns");
const ENGLAND = "E92000001";

/** RO3 lines wanted from the multi-year file, by column prefix. */
export const RO_LINES = [
  { line: "18", prefix: "RO3_csclkdasy", label: "Children's social care: asylum seeking children who are looked after, not recorded under residential care or fostering (RO3 line 18)" },
  { line: "26", prefix: "RO3_cscasy", label: "Children's social care: asylum seekers, services to unaccompanied children and families who are not looked after (RO3 line 26)" },
  { line: "49", prefix: "RO3_ascsclasy", label: "Adult social care, social support: asylum seeker support (RO3 line 49)" }
];
export const MEASURES = { exp: "tot_exp", inc: "tot_inc", net: "net_cur_exp" };
const HFU_COLUMN = "RG_grantinhmukr_tot_grant";

/** RG pre-filled lines wanted. Homes for Ukraine is read from the multi-year file's line 541 column. */
const RG_ASYLUM_NAME = "Asylum Seekers";
const RG_HFU_NAME = "Homes for Ukraine";
const RA_LINES = [
  { line: "326", header: /^Children's social care: Asylum seekers$/ },
  { line: "349", header: /^Social support: Asylum seeker support$/ }
];
const DFE_UASC = "Unaccompanied asylum-seeking children";

/** Words that mark an RG write-in grant name as asylum, refugee, Afghan, Ukraine or resettlement, misspellings included. */
export const WRITE_IN_PATTERN = /asylum|ayslum|refugee|reugee|afghan|afgan|ukrain|ukran|resettle|resttle|uasc|unaccompanied|dispersal/i;

/** Rounding allowances, in £ thousand. See reconcileOutturn(). */
export const TOLERANCE = { englandToClasses: 6, classToCouncils: 5, dfeRounding: 5 };

const CLASS_NAME = {
  "Shire District": "Shire District", SD: "Shire District",
  "Met District": "Met District", MD: "Met District",
  London: "London", LB: "London",
  "Unitary Authority": "Unitary Authority", UA: "Unitary Authority",
  "Shire County": "Shire County", SC: "Shire County",
  Other: "Other", O: "Other"
};
const TIER = {
  "Shire District": "district",
  "Met District": "metropolitan_district",
  London: "london_borough",
  "Unitary Authority": "unitary",
  "Shire County": "county"
};
/** Class names as MHCLG's RO3 notes spell them. */
const NOTE_CLASS = {
  "London Boroughs": "London",
  "Shire Counties": "Shire County",
  "Shire Districts": "Shire District",
  "Metropolitan Districts": "Met District",
  "Unitary Authorities": "Unitary Authority"
};

const fail = (message) => {
  console.error(`\nREFUSED: ${message}\nNothing was written.`);
  process.exit(1);
};

const yearLabel = (yearEnding) => {
  const end = Number(String(yearEnding).slice(0, 4));
  return `${end - 1}-${String(end).slice(2)}`;
};

const num = (value) => {
  const text = String(value ?? "").trim();
  if (text === "") return null;
  const n = Number(text);
  return Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 : null;
};

const fmt = (n) => (n === null || n === undefined ? "" : Number(n).toLocaleString("en-GB", { maximumFractionDigits: 2 }));

function readManifest() {
  const file = path.join(RAW_DIR, "_manifest.json");
  if (!existsSync(file)) fail(`${file} is missing: run npm run fetch:councilreturns first`);
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  for (const entry of manifest) {
    if (!existsSync(path.join(RAW_DIR, entry.file))) fail(`${entry.file} is in the manifest but not on disk: run npm run fetch:councilreturns`);
  }
  return manifest;
}

async function readSheets(file, wanted) {
  const out = {};
  for await (const { sheet, cells } of odsRows(file)) {
    if (!wanted(sheet)) continue;
    (out[sheet] ??= []).push(cells);
  }
  return out;
}

/** GOV.UK HTML body to lines of text, inline markup dropped, block markup as line breaks. */
export function htmlLines(html) {
  const text = decodeEntities(
    html
      .replace(/<\/?(abbr|a|strong|em|span|b|i|sup|sub|code)\b[^>]*>/gi, "")
      .replace(/<[^>]+>/g, "\n")
  );
  return text.split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** The block of guidance under "Line N" in one form's section, verbatim, until the next line heading. */
export function guidanceBlock(lines, sectionStart, sectionEnd, line) {
  const start = lines.findIndex((l) => l.startsWith(sectionStart));
  const end = lines.findIndex((l, i) => i > start && l.startsWith(sectionEnd));
  if (start < 0 || end < 0) return null;
  const heading = new RegExp(`^Line\\s+${line}(?!\\d)`);
  const at = lines.findIndex((l, i) => i > start && i < end && heading.test(l));
  if (at < 0) return null;
  const block = [lines[at]];
  for (let i = at + 1; i < end; i += 1) {
    const other = /^Lines?\s+(\d+)/.exec(lines[i]);
    if (other && other[1] !== line) break;
    block.push(lines[i]);
  }
  return block;
}

function main() {
  return run().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

async function run() {
  const manifest = readManifest();
  const byId = new Map(manifest.map((entry) => [entry.id, entry]));
  const need = (id) => byId.get(id) ?? fail(`manifest has no ${id}`);
  const rawPath = (id) => path.join(RAW_DIR, need(id).file);

  // ---------------------------------------------------------------- geography
  const siteCouncils = loadSiteCouncils(ROOT);
  const siteName = new Map(siteCouncils.map((c) => [c.code, c.name]));
  const aliases = JSON.parse(readFileSync(path.join(ROOT, "src/data/area-code-aliases.json"), "utf8")).aliases;
  const toSite = new Map(Object.entries(aliases).map(([site, other]) => [other, site]));
  const siteCode = (code) => toSite.get(code) ?? code;

  // Abolished councils, from the publisher's own metadata workbook.
  const meta = await readSheets(rawPath("ro-multi-year-metadata"), (s) => /local_authorities|Data_dictionary|Metadata_-_totals/.test(s));
  const laSheet = Object.entries(meta).find(([s]) => /local_authorities/.test(s))?.[1] ?? fail("metadata workbook has no local authorities sheet");
  const laHeader = laSheet.findIndex((r) => r[0] === "ONS_Code");
  const abolished = new Map();
  for (const row of laSheet.slice(laHeader + 1)) {
    const [code, , name, cls, , , startDate, endDate, note] = row;
    if (!/^E\d{8}$/.test(code ?? "") || !endDate || !TIER[CLASS_NAME[cls]]) continue;
    abolished.set(code, { code, name: name.trim(), lastYear: yearLabel(endDate), note: (note ?? "").trim() });
  }
  const knownCode = (code) => siteName.has(code) || abolished.has(code);

  const dictSheet = Object.entries(meta).find(([s]) => /Data_dictionary/.test(s))?.[1] ?? fail("metadata workbook has no data dictionary");
  const dictionary = new Map(dictSheet.map((r) => [r[0], { description: r[2], row: r[6], column: r[7] }]));
  const totalsSheet = Object.entries(meta).find(([s]) => /Metadata_-_totals/.test(s))?.[1] ?? [];
  const grossingNote = totalsSheet.map((r) => r[0] ?? "").find((t) => /grossing method/i.test(t)) ?? fail("metadata workbook does not describe how totals are grossed");

  // ---------------------------------------------------------------- units
  const roGuide = JSON.parse(readFileSync(rawPath("ro-multi-year-guidance"), "utf8"));
  const unitSentence = htmlLines(roGuide.details?.body ?? "").join(" ").match(/[^.]*presented in £ thousands[^.]*\./)?.[0];
  if (!unitSentence) fail("the multi-year data set guidance no longer says the data are presented in £ thousands");

  // ---------------------------------------------------------------- RO3 notes (adjusted class totals)
  const uplifts = []; // { year, from, to, classes, text }
  for (const entry of manifest.filter((e) => e.id.startsWith("ro3-"))) {
    const sheets = await readSheets(rawPath(entry.id), (s) => s === "Notes" || /^RO3_LA_Data/.test(s));
    const notes = (sheets.Notes ?? []).map((r) => r.join(" "));
    const unitRow = Object.entries(sheets).find(([s]) => s !== "Notes")?.[1]?.slice(0, 6).map((r) => r.join(" ")).join(" ") ?? "";
    if (!/Data are reported in £ thousand/.test(unitRow)) fail(`${entry.file} does not say "Data are reported in £ thousand"`);
    for (const text of notes) {
      const m = /lines (\d+)-(\d+) have been uplifted at the England level and at the class level for (.+?)\.?$/i.exec(text);
      if (!m) continue;
      const classes = m[3].split(/ and |, /).map((c) => NOTE_CLASS[c.trim()]);
      if (classes.some((c) => !c)) fail(`${entry.file}: cannot read the classes in the note "${text}"`);
      uplifts.push({ year: entry.year, from: Number(m[1]), to: Number(m[2]), classes, text: text.replace(/^\[note \d+\]\s*/, "") });
    }
  }

  // ---------------------------------------------------------------- Revenue Outturn multi-year CSV
  const roGrid = parseCsvGrid(readFileSync(rawPath("ro-multi-year"), "utf8").replace(/^\uFEFF/, ""));
  const roHead = roGrid[0].map((h) => h.trim());
  const col = (name) => {
    const at = roHead.indexOf(name);
    if (at < 0) fail(`the Revenue Outturn file has no column ${name}`);
    return at;
  };
  const I = { year: col("year_ending"), code: col("ONS_code"), name: col("LA_name"), status: col("status"), cls: col("LA_class"), sub: col("LA_subclass"), hfu: col(HFU_COLUMN) };
  const lineCols = RO_LINES.map((l) => ({ ...l, cols: Object.fromEntries(Object.entries(MEASURES).map(([k, suffix]) => [k, col(`${l.prefix}_${suffix}`)])) }));
  const roRows = roGrid.slice(1).filter((r) => r.length > 4 && r[I.year]);
  const years = [...new Set(roRows.map((r) => r[I.year]))].sort();
  for (const { prefix } of RO_LINES) {
    if (!dictionary.has(`${prefix}_net_cur_exp`)) fail(`the data dictionary has no ${prefix}_net_cur_exp`);
  }

  // First year each line is collected, from the data dictionary; every year from then must carry it.
  const firstYear = Object.fromEntries(RO_LINES.map((l) => [l.line, yearLabel(dictSheet.find((r) => r[0] === `${l.prefix}_net_cur_exp`)[3])]));
  const hfuFirst = yearLabel(dictSheet.find((r) => r[0] === HFU_COLUMN)?.[3] ?? fail(`data dictionary has no ${HFU_COLUMN}`));

  const outturnCouncil = [];
  const outturnEngland = [];
  const outturnClass = []; // canonical only
  const hfuCouncil = [];
  const hfuEngland = [];
  const otherAuthorities = [];
  const notSubmitted = [];
  const seen = new Set();
  const roCouncilStatus = new Map(); // `${areaCode}|${year}` -> status
  const extractRows = [["year_ending", "ONS_code", "LA_name", "status", "LA_class", "LA_subclass", ...lineCols.flatMap((l) => Object.values(l.cols).map((c) => roHead[c])), HFU_COLUMN]];

  for (const r of roRows) {
    const year = yearLabel(r[I.year]);
    const status = r[I.status].trim();
    const cls = CLASS_NAME[r[I.cls]] ?? (r[I.cls] === "Eng" ? "Eng" : null);
    if (!cls) fail(`unknown class "${r[I.cls]}" for ${r[I.code]} in ${year}`);
    if (!["submitted", "not submitted", "total"].includes(status)) fail(`unknown status "${status}" for ${r[I.code]} in ${year}`);
    const lines = {};
    for (const l of lineCols) {
      const values = Object.fromEntries(Object.entries(l.cols).map(([k, c]) => [k, num(r[c])]));
      const collected = year >= firstYear[l.line];
      if (!collected) continue;
      if (status !== "not submitted" && Object.values(values).some((v) => v === null)) {
        fail(`${r[I.name]} (${r[I.code]}) ${year} has a blank on RO3 line ${l.line}, which is collected from ${firstYear[l.line]}`);
      }
      lines[l.line] = status === "not submitted" ? null : values;
    }
    const hfu = year >= hfuFirst ? (status === "not submitted" ? null : num(r[I.hfu])) : undefined;
    if (hfu === null && status !== "not submitted") fail(`${r[I.name]} ${year} has a blank Homes for Ukraine grant (line 541), which is collected from ${hfuFirst}`);

    const usedOnWantedLine = Object.values(lines).some((v) => v && Object.values(v).some((x) => x !== 0)) || (hfu ?? 0) !== 0;
    if (cls === "Other" && status !== "total" && !usedOnWantedLine) continue;
    extractRows.push([r[I.year], r[I.code], r[I.name], status, r[I.cls], r[I.sub], ...lineCols.flatMap((l) => Object.values(l.cols).map((c) => r[c])), r[I.hfu]]);

    if (status === "total") {
      const target = cls === "Eng" ? outturnEngland : outturnClass;
      if (cls === "Eng" && r[I.code] !== ENGLAND) fail(`the England row for ${year} has code ${r[I.code]}`);
      target.push({ year, cls, lines, hfu });
      if (cls === "Eng" && hfu !== undefined) hfuEngland.push({ areaCode: ENGLAND, year, line: "541", status: "total", amount: hfu });
      continue;
    }
    if (cls === "Other") {
      otherAuthorities.push({ code: r[I.code], name: r[I.name], year, lines, hfu });
      continue;
    }
    const fileCode = r[I.code];
    const areaCode = siteCode(fileCode);
    if (!knownCode(areaCode)) fail(`${r[I.name]} (${fileCode}) ${year} is not a site area, an English county or an abolished council in the publisher's metadata`);
    const key = `${areaCode}|${year}`;
    if (seen.has(key)) fail(`${r[I.name]} appears twice in ${year}`);
    seen.add(key);
    roCouncilStatus.set(key, { status, cls, name: r[I.name], fileCode });
    if (status === "not submitted") notSubmitted.push({ areaCode, name: r[I.name], year });
    outturnCouncil.push({ areaCode, fileCode, name: r[I.name], cls, year, status, lines });
    if (hfu !== undefined) hfuCouncil.push({ areaCode, year, line: "541", status, amount: hfu });
  }
  if (otherAuthorities.length) {
    console.log("\nAuthorities outside the council classes with a figure on a wanted line (kept apart, not councils):");
    for (const o of otherAuthorities) console.log(`  ${o.year} ${o.name} (${o.code})`);
  }

  // ------------------------------------------------------------ reconcile outturn
  /**
   * The rule. MHCLG says to use its England and class total rows, not sums of councils,
   * because totals are grossed up for missing returns (metadata, "Metadata - totals").
   * The file holds one total row per class and one for England, so summing every row
   * would count each pound three times. The check is therefore in two steps, for every
   * line, measure and year:
   *   1. England = the sum of the class total rows, within one £ thousand per class row
   *      (TOLERANCE.englandToClasses): each total is rounded on its own.
   *   2. Each class total = the sum of its councils' submitted rows, within
   *      TOLERANCE.classToCouncils £ thousand (each council figure is rounded). A larger
   *      difference is accepted only when the publisher explains it in that year: a council
   *      in the class did not submit (the total is grossed up), or the year's RO3 workbook
   *      has a note that the line was uplifted at the class level for that class.
   * Anything else stops the run.
   */
  const reconciliation = { outturn_spending: [], grants_reported: [], budget: [], children_looked_after: [] };
  for (const year of years.map(yearLabel)) {
    const eng = outturnEngland.find((e) => e.year === year) ?? fail(`no England row for ${year}`);
    const classes = outturnClass.filter((c) => c.year === year);
    for (const l of RO_LINES) {
      if (year < firstYear[l.line]) continue;
      for (const measure of Object.keys(MEASURES)) {
        const england = eng.lines[l.line][measure];
        const classSum = classes.reduce((s, c) => s + (c.lines[l.line]?.[measure] ?? 0), 0);
        if (Math.abs(england - classSum) > TOLERANCE.englandToClasses) {
          fail(`RO3 line ${l.line} ${measure} ${year}: England row ${england} and class total rows ${classSum} differ by more than rounding`);
        }
        let councilSum = 0;
        const explained = [];
        for (const c of classes) {
          const members = outturnCouncil.filter((o) => o.year === year && o.cls === c.cls);
          const others = otherAuthorities.filter((o) => o.year === year && c.cls === "Other");
          const sum = [...members, ...others].reduce((s, o) => s + (o.lines[l.line]?.[measure] ?? 0), 0);
          councilSum += sum;
          const diff = (c.lines[l.line]?.[measure] ?? 0) - sum;
          if (Math.abs(diff) <= TOLERANCE.classToCouncils) continue;
          const missing = members.filter((o) => o.status === "not submitted");
          const uplift = uplifts.find((u) => u.year === year && Number(l.line) >= u.from && Number(l.line) <= u.to && u.classes.includes(c.cls));
          if (missing.length) explained.push(`${c.cls} total grossed up for ${missing.map((m) => m.name).join(", ")} (not submitted)`);
          else if (uplift) explained.push(`${c.cls} total uplifted by MHCLG (RO3 ${year} note)`);
          else fail(`RO3 line ${l.line} ${measure} ${year}: ${c.cls} total ${c.lines[l.line][measure]} and its councils ${sum} differ by ${diff}, and no publisher note explains it`);
        }
        reconciliation.outturn_spending.push({ line: l.line, measure, year, englandRow: england, councilSum: Math.round(councilSum * 1000) / 1000, explainedBy: explained });
      }
    }
  }

  // ------------------------------------------------------------ RG detailed grants
  const rgCouncil = [];
  const writeIns = [];
  const rgExtract = [["year", "E_code", "ONS_code", "local_authority", "class", "aef", "grant_name", "total_grant_gbp_thousand"]];
  const rgEntries = manifest.filter((e) => e.id.startsWith("rg-detailed-"));
  for (const entry of rgEntries) {
    const sheets = await readSheets(rawPath(entry.id), (s) => /^RG_/.test(s) || /^Pre-filled/.test(s));
    const dataSheet = Object.keys(sheets).find((s) => /^RG_/.test(s)) ?? fail(`${entry.file} has no RG data sheet`);
    const rows = sheets[dataSheet];
    const headerAt = rows.findIndex((r) => /^E[ -]Code$/i.test(r[0] ?? ""));
    if (headerAt < 0) fail(`${entry.file}: no header row`);
    const head = rows[headerAt];
    if (!/Total Grant \(£ thousands\)/.test(head[7] ?? "")) fail(`${entry.file}: the amount column is "${head[7]}", not "Total Grant (£ thousands)"`);
    if (!/Data are reported in £ thousand/.test(rows.slice(0, headerAt).map((r) => r.join(" ")).join(" "))) fail(`${entry.file} does not say "Data are reported in £ thousand"`);
    const data = rows.slice(headerAt + 1).filter((r) => /^E\d{4}$/.test(r[0] ?? ""));
    const authorities = new Set(data.map((r) => r[0]));

    // Pre-filled names: the workbook's own list where it has one; otherwise a name every authority carries.
    const prefilled = sheets["Pre-filled_Grant_Names"]
      ? new Set(sheets["Pre-filled_Grant_Names"].map((r) => (r[0] ?? "").trim()))
      : new Set([...new Set(data.map((r) => r[6]))].filter((n) => new Set(data.filter((r) => r[6] === n).map((r) => r[0])).size === authorities.size));
    if (!prefilled.has(RG_ASYLUM_NAME)) fail(`${entry.file}: "${RG_ASYLUM_NAME}" is not a pre-filled grant name this year`);

    const byCouncil = new Map();
    const hfuDetailed = new Map();
    for (const r of data) {
      const name = (r[6] ?? "").trim();
      const amount = num(r[7]);
      if (name === RG_ASYLUM_NAME || name === RG_HFU_NAME) {
        rgExtract.push([entry.year, r[0], r[1], r[2], r[3], r[5], name, r[7]]);
      }
      if (name === RG_ASYLUM_NAME) {
        if (!/^E\d{8}$/.test(r[1] ?? "")) continue; // authorities without an ONS code are not councils
        const list = byCouncil.get(r[1]) ?? [];
        list.push(amount);
        byCouncil.set(r[1], list);
      } else if (name === RG_HFU_NAME && prefilled.has(name)) {
        if (!/^E\d{8}$/.test(r[1] ?? "")) continue;
        hfuDetailed.set(r[1], [...(hfuDetailed.get(r[1]) ?? []), amount]);
      } else if (WRITE_IN_PATTERN.test(name) && amount && !prefilled.has(name)) {
        writeIns.push({ year: entry.year, code: r[1], authority: r[2], name, amount });
      }
    }
    for (const [fileCode, amounts] of hfuDetailed) {
      if (amounts.length > 1) writeIns.push({ year: entry.year, code: fileCode, authority: data.find((r) => r[1] === fileCode)[2], name: `${RG_HFU_NAME} (same name entered twice: ${amounts.join(" and ")}; line 541 read from the multi-year file)`, amount: null });
    }
    for (const [fileCode, amounts] of byCouncil) {
      if (amounts.length > 1) writeIns.push({ year: entry.year, code: fileCode, authority: data.find((r) => r[1] === fileCode)[2], name: `${RG_ASYLUM_NAME} (same name entered twice: ${amounts.join(" and ")}; line 839 left null)`, amount: null });
    }
    // Every council that submitted that year's return must have the line.
    for (const [key, info] of roCouncilStatus) {
      const [areaCode, year] = key.split("|");
      if (year !== entry.year) continue;
      const amounts = byCouncil.get(info.fileCode);
      if (info.status === "not submitted") {
        rgCouncil.push({ areaCode, year, line: "839", status: "not submitted", amount: null });
        continue;
      }
      if (!amounts) fail(`${entry.file}: ${info.name} submitted its ${year} return but has no "${RG_ASYLUM_NAME}" row`);
      if (amounts.length === 1) rgCouncil.push({ areaCode, year, line: "839", status: info.status, amount: amounts[0] });
      else rgCouncil.push({ areaCode, year, line: "839", status: info.status, amount: null, rowsAsPublished: amounts, note: "two-rows" });
    }
    for (const fileCode of byCouncil.keys()) {
      const areaCode = siteCode(fileCode);
      const roClass = data.find((r) => r[1] === fileCode)?.[3];
      if (CLASS_NAME[roClass] === "Other") continue;
      if (!roCouncilStatus.has(`${areaCode}|${entry.year}`)) fail(`${entry.file}: ${fileCode} has an "${RG_ASYLUM_NAME}" row but no ${entry.year} row in the Revenue Outturn file`);
    }

    // Homes for Ukraine, where pre-filled: the multi-year file's line 541 must be one of the rows the detailed file holds.
    if (entry.year >= hfuFirst) {
      if (!prefilled.has(RG_HFU_NAME)) fail(`${entry.file}: "${RG_HFU_NAME}" is no longer pre-filled`);
      for (const row of hfuCouncil.filter((h) => h.year === entry.year && h.status === "submitted")) {
        const info = roCouncilStatus.get(`${row.areaCode}|${row.year}`);
        const held = data.filter((r) => r[1] === info.fileCode && r[6] === RG_HFU_NAME).map((r) => num(r[7]));
        if (!held.some((v) => Math.abs((v ?? 0) - row.amount) <= 0.5)) {
          fail(`${info.name} ${row.year}: line 541 Homes for Ukraine is ${row.amount} in the multi-year file and ${held.join(", ") || "absent"} in ${entry.file}`);
        }
      }
    }
  }
  for (const year of rgEntries.map((e) => e.year)) {
    const rows = rgCouncil.filter((r) => r.year === year);
    const byClass = {};
    for (const r of rows) {
      const cls = roCouncilStatus.get(`${r.areaCode}|${year}`).cls;
      byClass[cls] ??= { councils: 0, nonZero: 0, sum: 0, twoRows: 0 };
      byClass[cls].councils += 1;
      if (r.amount) byClass[cls].nonZero += 1;
      byClass[cls].sum += r.amount ?? 0;
      if (r.note === "two-rows") byClass[cls].twoRows += 1;
    }
    reconciliation.grants_reported.push({ line: "839", year, englandRow: null, byClass, councilSum: Math.round(Object.values(byClass).reduce((s, c) => s + c.sum, 0) * 100) / 100 });
  }
  for (const year of [...new Set(hfuCouncil.map((h) => h.year))]) {
    const england = hfuEngland.find((e) => e.year === year)?.amount ?? fail(`no England Homes for Ukraine row for ${year}`);
    const sum = hfuCouncil.filter((h) => h.year === year).reduce((s, h) => s + (h.amount ?? 0), 0);
    const otherSum = otherAuthorities.filter((o) => o.year === year).reduce((s, o) => s + (o.hfu ?? 0), 0);
    const classSum = outturnClass.filter((c) => c.year === year).reduce((s, c) => s + (c.hfu ?? 0), 0);
    if (Math.abs(england - classSum) > TOLERANCE.englandToClasses) fail(`Homes for Ukraine ${year}: England ${england} and class totals ${classSum} differ`);
    const missing = notSubmitted.filter((n) => n.year === year);
    const diff = england - sum - otherSum;
    if (Math.abs(diff) > TOLERANCE.classToCouncils * 6 && !missing.length) fail(`Homes for Ukraine ${year}: England ${england} and councils ${sum} differ by ${diff} with every return in`);
    reconciliation.grants_reported.push({ line: "541", year, englandRow: england, councilSum: sum, explainedBy: Math.abs(diff) > TOLERANCE.englandToClasses ? [`England grossed up for ${missing.length} returns not submitted`] : [] });
  }

  // ------------------------------------------------------------ RA 2026-27 budget
  const raSheets = await readSheets(rawPath("ra-2026-27"), (s) => /^RA_LA_Data/.test(s));
  const raRows = Object.values(raSheets)[0] ?? fail("RA workbook has no RA_LA_Data sheet");
  if (!raRows.slice(0, 8).some((r) => /^Data are reported in £ thousand/.test(r[0] ?? ""))) fail('RA workbook does not say "Data are reported in £ thousand"');
  const lineRow = raRows.find((r) => /line number/i.test(r[0] ?? "")) ?? fail("RA workbook has no line number row");
  const raHeaderAt = raRows.findIndex((r) => r[0] === "E-code");
  const raHead = raRows[raHeaderAt];
  const raCols = RA_LINES.map((l) => {
    const at = lineRow.indexOf(l.line);
    if (at < 0 || !l.header.test(raHead[at] ?? "")) fail(`RA workbook: line ${l.line} is not "${l.header.source}" (found "${raHead[at]}")`);
    return { ...l, at, officialLabel: raHead[at] };
  });
  const budgetCouncil = [];
  const budgetOther = [];
  let budgetEngland = null;
  const budgetClass = [];
  const raExtract = [["E_code", "ONS_code", "local_authority", "class", "subclass", "notes", ...raCols.map((c) => `line_${c.line}`)]];
  let inClassTable = false;
  for (const r of raRows.slice(raHeaderAt + 1)) {
    if (r[2] === "Class Breakdown [o]") {
      inClassTable = true;
      continue;
    }
    if (!r[1]) continue;
    const values = Object.fromEntries(raCols.map((c) => [c.line, num(r[c.at])]));
    if (inClassTable) {
      raExtract.push([r[0], r[1], r[2], r[3], r[4], r[5], ...raCols.map((c) => r[c.at])]);
      budgetClass.push({ cls: r[3], name: r[2], response: r[5], lines: values });
      continue;
    }
    if (r[0] === "Eng") {
      raExtract.push([r[0], r[1], r[2], r[3], r[4], r[5], ...raCols.map((c) => r[c.at])]);
      budgetEngland = { areaCode: ENGLAND, year: "2026-27", status: "total", lines: values };
      continue;
    }
    const cls = CLASS_NAME[r[3]];
    if (!cls) fail(`RA workbook: unknown class ${r[3]} for ${r[2]}`);
    const status = (r[5] ?? "").trim() === "M" ? "not submitted" : "submitted";
    if (status === "submitted" && Object.values(values).some((v) => v === null)) fail(`RA workbook: ${r[2]} submitted but has a blank on a wanted line`);
    const used = Object.values(values).some((v) => v);
    if (cls === "Other") {
      if (used) budgetOther.push({ code: r[1], name: r[2], lines: values });
      if (!used) continue;
    }
    raExtract.push([r[0], r[1], r[2], r[3], r[4], r[5], ...raCols.map((c) => r[c.at])]);
    if (cls === "Other") continue;
    const areaCode = siteCode(r[1]);
    if (!knownCode(areaCode)) fail(`RA workbook: ${r[2]} (${r[1]}) is not a site area or county`);
    budgetCouncil.push({ areaCode, name: r[2], cls, year: "2026-27", status, lines: status === "not submitted" ? null : values });
  }
  if (!budgetEngland) fail("RA workbook has no England row");
  const RA_CLASS = { SD: "Shire District", UA: "Unitary Authority", SC: "Shire County", MD: "Met District", LB: "London" };
  for (const l of raCols) {
    const classSum = budgetClass.reduce((s, c) => s + (c.lines[l.line] ?? 0), 0);
    if (Math.abs(classSum - budgetEngland.lines[l.line]) > budgetClass.length) fail(`RA line ${l.line}: England ${budgetEngland.lines[l.line]} and class rows ${classSum} differ`);
    const explained = [];
    let councilSum = 0;
    for (const c of budgetClass) {
      const cls = RA_CLASS[c.cls];
      const members = cls ? budgetCouncil.filter((b) => b.cls === cls) : [];
      const sum = members.reduce((s, b) => s + (b.lines?.[l.line] ?? 0), 0);
      councilSum += sum;
      if (!cls) {
        if (c.lines[l.line]) fail(`RA line ${l.line}: class ${c.name} has ${c.lines[l.line]} and no council rows are kept for it`);
        continue;
      }
      const diff = c.lines[l.line] - sum;
      if (Math.abs(diff) <= TOLERANCE.classToCouncils) continue;
      const missing = members.filter((b) => b.status === "not submitted");
      if (!missing.length) fail(`RA line ${l.line}: ${c.name} ${c.lines[l.line]} and its councils ${sum} differ by ${diff} with every return in`);
      explained.push(`${c.name} grossed up for ${missing.map((m) => m.name).join(", ")} (not submitted)`);
    }
    reconciliation.budget.push({ line: l.line, year: "2026-27", englandRow: budgetEngland.lines[l.line], councilSum, explainedBy: explained });
  }

  // ------------------------------------------------------------ Department for Education
  const dfeGrid = parseCsvGrid(readFileSync(rawPath("dfe-cla"), "utf8").replace(/^\uFEFF/, ""));
  const dfeHead = dfeGrid[0];
  const D = Object.fromEntries(["time_period", "geographic_level", "region_code", "la_name", "new_la_code", "characteristic", "breakdown", "children_count"].map((k) => {
    const at = dfeHead.indexOf(k);
    if (at < 0) fail(`the Department for Education file has no column ${k}`);
    return [k, at];
  }));
  const dfeMeta = JSON.parse(readFileSync(rawPath("dfe-cla-metadata"), "utf8"));
  const markerFootnote = (dfeMeta.footnotes ?? []).map((f) => decodeEntities(f.label)).find((t) => /suppressed/i.test(t)) ?? fail("the Department for Education metadata has no footnote on suppression");
  const uasc = dfeGrid.slice(1).filter((r) => r[D.characteristic] === DFE_UASC && r[D.breakdown] === DFE_UASC);
  const dfeExtract = [["time_period", "geographic_level", "region_code", "la_name", "new_la_code", "children_count"], ...uasc.map((r) => [r[D.time_period], r[D.geographic_level], r[D.region_code], r[D.la_name], r[D.new_la_code], r[D.children_count]])];
  const claCouncil = [];
  const claEngland = [];
  const dfeYears = [...new Set(uasc.map((r) => r[D.time_period]))].sort();
  if (!dfeYears.length) fail(`no "${DFE_UASC}" rows in the Department for Education file`);
  const markers = new Set();
  for (const year of dfeYears) {
    const rows = uasc.filter((r) => r[D.time_period] === year);
    const national = rows.filter((r) => r[D.geographic_level] === "National");
    if (national.length !== 1 || num(national[0][D.children_count]) === null) fail(`Department for Education ${year}: expected one numeric national row`);
    const englandCount = num(national[0][D.children_count]);
    claEngland.push({ areaCode: ENGLAND, year, atDate: `${year}-03-31`, count: englandCount });
    const regions = rows.filter((r) => r[D.geographic_level] === "Regional" && /^E12/.test(r[D.region_code]));
    const regionSum = regions.reduce((s, r) => s + (num(r[D.children_count]) ?? 0), 0);
    if (Math.abs(regionSum - englandCount) > TOLERANCE.dfeRounding * regions.length) fail(`Department for Education ${year}: regions ${regionSum} and England ${englandCount} differ by more than rounding`);
    const byArea = new Map();
    for (const r of rows.filter((x) => x[D.geographic_level] === "Local authority")) {
      const areaCode = siteCode(r[D.new_la_code]);
      if (!knownCode(areaCode)) fail(`Department for Education ${year}: ${r[D.la_name]} (${r[D.new_la_code]}) is not a site area, county or abolished council`);
      const raw = r[D.children_count].trim();
      const count = /^\d+$/.test(raw) ? Number(raw) : null;
      if (count === null) markers.add(raw);
      const prior = byArea.get(areaCode);
      if (prior) {
        // Barnsley and Sheffield are listed under both codes each year, one of them marked z.
        if (prior.count !== null && count !== null) fail(`Department for Education ${year}: ${r[D.la_name]} has two counts`);
        if (prior.count === null && count === null) fail(`Department for Education ${year}: ${r[D.la_name]} has two rows and no count`);
        if (count === null) continue;
      }
      byArea.set(areaCode, { areaCode, year, atDate: `${year}-03-31`, count, marker: count === null ? raw : undefined, fileCode: r[D.new_la_code], name: r[D.la_name] });
    }
    const published = [...byArea.values()];
    const sum = published.reduce((s, r) => s + (r.count ?? 0), 0);
    const suppressed = published.filter((r) => r.marker === "c").length;
    if (sum > englandCount + TOLERANCE.dfeRounding) fail(`Department for Education ${year}: councils sum to ${sum}, more than England ${englandCount} plus rounding`);
    if (englandCount - sum > TOLERANCE.dfeRounding && suppressed === 0) fail(`Department for Education ${year}: councils sum to ${sum} against England ${englandCount} with nothing suppressed`);
    reconciliation.children_looked_after.push({ year, englandRow: englandCount, councilSum: sum, suppressedCells: suppressed, regionSum });
    claCouncil.push(...published);
  }
  const unknownMarkers = [...markers].filter((m) => !["c", "z", "x", "k", "low", "u"].includes(m));
  if (unknownMarkers.length) fail(`Department for Education: unknown markers ${unknownMarkers.join(", ")}`);

  // ------------------------------------------------------------ guidance definitions
  const guidance = JSON.parse(readFileSync(rawPath("ro-specific-guidance"), "utf8"));
  const glines = htmlLines(guidance.details.body);
  const guidanceEntry = need("ro-specific-guidance");
  const define = (form, line, section, next) => {
    const block = guidanceBlock(glines, section, next, line);
    if (!block) fail(`the specific guidance notes have no "Line ${line}" under "${section}"`);
    return { form, line, quote: block.join("\n"), source: "ro-specific-guidance" };
  };
  const definitions = [
    define("RO3", "18", "RO3: Social care and public health", "RO4:"),
    define("RO3", "26", "RO3: Social care and public health", "RO4:"),
    define("RO3", "49", "RO3: Social care and public health", "RO4:"),
    define("RG", "839", "RG: Specific and special revenue grants", "SAR:"),
    define("RG", "541", "RG: Specific and special revenue grants", "SAR:")
  ];
  const placementLines = ["16", "17"].map((line) => {
    const block = guidanceBlock(glines, "RO3: Social care and public health", "RO4:", line);
    const sentence = block?.find((s) => /Unaccompanied Asylum Seeking Children/i.test(s));
    if (!sentence) fail(`RO3 line ${line} guidance no longer mentions unaccompanied asylum seeking children: re-read the floor caution`);
    return { form: "RO3", line, heading: block[0], quote: sentence, source: "ro-specific-guidance" };
  });
  if (!definitions[3].quote.includes("Leaving Care")) fail("line 839 guidance no longer names the leaving care grant: re-read the grant line caution");

  // ------------------------------------------------------------ assemble the mart
  const src = (id, extra = {}) => {
    const e = need(id);
    return { publisher: e.publisher, title: e.title, edition: e.edition, page: e.page, pageUrl: e.pageUrl, url: e.dataSetUrl ?? e.url, sha256: e.sha256, ...extra };
  };
  const sources = {
    "ro-multi-year": src("ro-multi-year", { table: "Revenue Outturn time series CSV, one row per authority per year", licence: "Open Government Licence v3.0" }),
    "ro-multi-year-metadata": src("ro-multi-year-metadata", { table: "Data dictionary; Metadata - local authorities; Metadata - totals", licence: "Open Government Licence v3.0" }),
    ...Object.fromEntries(rgEntries.map((e) => [e.id, src(e.id, { table: "RG detailed grants, data sheet, Total Grant (£ thousands)", licence: "Open Government Licence v3.0" })])),
    ...Object.fromEntries(manifest.filter((e) => e.id.startsWith("ro3-")).map((e) => [e.id, src(e.id, { table: "Notes sheet", licence: "Open Government Licence v3.0" })])),
    "ra-2026-27": src("ra-2026-27", { table: "RA_LA_Data_2026-27, lines 326 and 349", licence: "Open Government Licence v3.0" }),
    "ro-specific-guidance": src("ro-specific-guidance", { url: guidanceEntry.pageUrl, table: "RO3 lines 16, 17, 18, 26 and 49; RG lines 541 and 839", licence: "Open Government Licence v3.0" }),
    "dfe-cla": src("dfe-cla", { table: `${DFE_UASC}, characteristic and breakdown both "${DFE_UASC}"`, licence: "Open Government Licence v3.0" })
  };
  for (const [id, s] of Object.entries(sources)) {
    if (!/^https:\/\/(www\.gov\.uk|assets\.publishing\.service\.gov\.uk|explore-education-statistics\.service\.gov\.uk)\//.test(s.url)) fail(`source ${id} has a URL outside GOV.UK and explore-education-statistics: ${s.url}`);
  }

  const outturnSource = "ro-multi-year";
  const outturnRows = outturnCouncil.map((o) => ({ areaCode: o.areaCode, year: o.year, status: o.status, basis: "council_outturn", source: outturnSource, lines: o.lines }));
  const grantsRows = [
    ...rgCouncil.map((r) => ({ ...r, basis: "council_outturn", source: `rg-detailed-${r.year}` })),
    ...hfuCouncil.map((r) => ({ ...r, basis: "council_outturn", source: outturnSource }))
  ].map(({ areaCode, year, line, status, basis, source, amount, rowsAsPublished, note }) => ({ areaCode, year, line, status, basis, source, amount, ...(rowsAsPublished ? { rowsAsPublished, note } : {}) }));
  const budgetRows = budgetCouncil.map((b) => ({ areaCode: b.areaCode, year: b.year, status: b.status, basis: "council_budget", source: "ra-2026-27", lines: b.lines }));
  const claRows = claCouncil.map((c) => ({ areaCode: c.areaCode, year: c.year, atDate: c.atDate, basis: "published_count", source: "dfe-cla", count: c.count, ...(c.marker ? { marker: c.marker } : {}) }));

  const councils = {};
  const addCouncil = (areaCode, name, cls, fileCode) => {
    const entry = (councils[areaCode] ??= { name: siteName.get(areaCode) ?? name, tier: TIER[cls] ?? null, fileCodes: [] });
    if (!entry.tier && TIER[cls]) entry.tier = TIER[cls];
    if (fileCode && !entry.fileCodes.includes(fileCode)) entry.fileCodes.push(fileCode);
    const gone = abolished.get(areaCode);
    if (gone) entry.abolished = { lastYear: gone.lastYear, publisherNote: gone.note };
  };
  for (const o of outturnCouncil) addCouncil(o.areaCode, o.name, o.cls, o.fileCode);
  for (const b of budgetCouncil) addCouncil(b.areaCode, b.name, b.cls);
  for (const c of claCouncil) addCouncil(c.areaCode, c.name, null, c.fileCode);
  for (const entry of Object.values(councils)) {
    if (entry.fileCodes.length <= 1) delete entry.fileCodes;
  }

  const mart = {
    dataset: "council-returns",
    description:
      "What councils in England reported to central government: spending on the asylum lines of the revenue outturn, the Home Office asylum grants and Homes for Ukraine grant they recorded, their 2026-27 budgets on the same lines, and the unaccompanied asylum-seeking children they looked after on 31 March.",
    unit: { money: "GBP thousand, as published", children: "children" },
    unitStatement: unitSentence.trim(),
    series: {
      outturn_spending: {
        basis: "council_outturn",
        unit: "GBP thousand",
        source: outturnSource,
        years: years.map(yearLabel),
        measures: { exp: "Total expenditure (C3)", inc: "Total income (C6)", net: "Net current expenditure (C7)" },
        lines: Object.fromEntries(lineCols.map((l) => [l.line, {
          label: l.label,
          firstYear: firstYear[l.line],
          columns: Object.fromEntries(Object.entries(MEASURES).map(([k, suffix]) => [k, { column: `${l.prefix}_${suffix}`, officialLabel: dictionary.get(`${l.prefix}_${suffix}`)?.description ?? null }]))
        }])),
        statusNote: "A council marked not submitted had not sent its return when the file was published. Its figures are null, never zero."
      },
      grants_reported: {
        basis: "council_outturn",
        unit: "GBP thousand",
        lines: {
          839: { label: "Asylum Seekers, Home Office (RG line 839), as the council reported it", officialLabel: RG_ASYLUM_NAME, sourceByYear: Object.fromEntries(rgEntries.map((e) => [e.year, e.id])) },
          541: { label: "Homes for Ukraine, MHCLG (RG line 541)", officialLabel: dictionary.get(HFU_COLUMN)?.description ?? RG_HFU_NAME, column: HFU_COLUMN, firstYear: hfuFirst, source: outturnSource }
        },
        twoRowsNote:
          "Where a council's detailed grants sheet holds two rows named Asylum Seekers, the file does not say which is the pre-filled line 839 and which the council typed in itself. Both are given as published in rowsAsPublished and the line figure is null.",
        writeInNote:
          "Councils also typed in their own grant names (for example asylum dispersal, Afghan resettlement, unaccompanied children). Those are not in this series: only the pre-filled lines are, so that every council is read from the same line."
      },
      budget: {
        basis: "council_budget",
        unit: "GBP thousand",
        source: "ra-2026-27",
        year: "2026-27",
        lines: Object.fromEntries(raCols.map((c) => [c.line, { officialLabel: c.officialLabel }])),
        statusNote: "A council marked not submitted had not sent its budget return when the file was published. Its figures are null, never zero."
      },
      children_looked_after: {
        basis: "published_count",
        unit: "children",
        source: "dfe-cla",
        years: dfeYears,
        definition: `Children looked after on 31 March whose characteristic and breakdown are both "${DFE_UASC}".`,
        markerFootnote,
        markerNote:
          "A count the publisher withheld or did not give keeps its marker (c suppressed, z not applicable) and a null count; it is never filled or estimated. The England figure is the published national row, which is a multiple of ten; council figures are as published. Barnsley and Sheffield are listed under both of their codes each year, one marked z; the row with a figure is kept."
      }
    },
    definitions: [...definitions, ...placementLines].map((d) => ({ ...d, updated: guidance.public_updated_at.slice(0, 10) })),
    cautions: [
      "The spending lines are a floor. Fostering and residential placements for unaccompanied children are recorded on the general children looked after lines (RO3 lines 16 and 17, quoted in definitions), and cannot be separated from other children's placements. Line 18 holds only what is not recorded there.",
      "The grant line mixes schemes. The guidance describes line 839 as the grant for unaccompanied asylum-seeking children and the leaving care grant, yet many shire districts, which run no children's services, report on it, and some councils record their asylum dispersal grant there. Read it as the Home Office asylum grants each council chose to put on that line, never as one named scheme.",
      "Budget is not outturn. The 2026-27 figures are what councils planned before the year began, on a different basis from what they reported spending after it.",
      "No figure here may be set against another to say a council spent more or less than it was paid. The spending lines, the grant lines and the budgets cover different things and different bases.",
      "England totals are the published England rows. MHCLG grosses them up for returns not received, so they are not the sum of the council rows below them."
    ],
    reconciliationRule:
      "England equals the sum of the class total rows within one £ thousand per class row. Each class total equals the sum of its councils' submitted rows within five £ thousand, unless the publisher says in that year's files that the class total was grossed up for a missing return or uplifted. Department for Education: the councils' published counts never exceed the national row plus its rounding to ten, and fall short of it only where cells are suppressed.",
    grossingNote,
    uplifts: uplifts.map((u) => ({ year: u.year, lines: `${u.from} to ${u.to}`, classes: u.classes, quote: u.text, source: `ro3-${u.year}` })),
    sources,
    england: {
      outturn_spending: outturnEngland.map((e) => ({ areaCode: ENGLAND, year: e.year, status: "total", basis: "council_outturn", source: outturnSource, lines: e.lines })),
      grants_reported: hfuEngland.map((e) => ({ ...e, basis: "council_outturn", source: outturnSource })),
      grantsReportedNote: "MHCLG publishes no England total for the Asylum Seekers line (839) in the detailed grants files; none is given here.",
      budget: [{ ...budgetEngland, basis: "council_budget", source: "ra-2026-27" }],
      children_looked_after: claEngland.map((e) => ({ ...e, basis: "published_count", source: "dfe-cla" }))
    },
    reconciliation,
    notSubmitted: notSubmitted.map(({ areaCode, name, year }) => ({ areaCode, name, year, series: "outturn_spending and grants_reported" })).concat(
      budgetCouncil.filter((b) => b.status === "not submitted").map((b) => ({ areaCode: b.areaCode, name: b.name, year: b.year, series: "budget" }))
    ),
    otherAuthorities: otherAuthorities.map((o) => ({ code: o.code, name: o.name, year: o.year })),
    councils,
    outturn_spending: outturnRows,
    grants_reported: grantsRows,
    budget: budgetRows,
    children_looked_after: claRows
  };

  // ------------------------------------------------------------ print
  console.log("\nReconciliation: Revenue Outturn RO3, net current expenditure, £ thousand (total expenditure and income checked the same way)");
  console.log("Line | Year | England row | Councils submitted | Explained by");
  for (const r of reconciliation.outturn_spending.filter((x) => x.measure === "net")) {
    console.log(`${r.line} | ${r.year} | ${fmt(r.englandRow)} | ${fmt(r.councilSum)} | ${r.explainedBy.join("; ") || "rounding"}`);
  }
  console.log("\nGrants reported: RG line 839 Asylum Seekers, £ thousand, councils by class (no England row is published)");
  for (const r of reconciliation.grants_reported.filter((x) => x.line === "839")) {
    console.log(`${r.year} | all councils ${fmt(r.councilSum)} | ` + Object.entries(r.byClass).map(([c, v]) => `${c} ${v.nonZero} non-zero ${fmt(v.sum)}${v.twoRows ? ` (${v.twoRows} with two rows, line null)` : ""}`).join("; "));
  }
  for (const r of reconciliation.grants_reported.filter((x) => x.line === "541")) {
    console.log(`Homes for Ukraine line 541 ${r.year} | England row ${fmt(r.englandRow)} | councils ${fmt(r.councilSum)} | ${r.explainedBy.join("; ") || "rounding"}`);
  }
  console.log("\nBudget 2026-27, £ thousand");
  for (const r of reconciliation.budget) console.log(`line ${r.line} | England row ${fmt(r.englandRow)} | councils submitted ${fmt(r.councilSum)} | ${r.explainedBy.join("; ") || "rounding"}`);
  console.log("\nUnaccompanied asylum-seeking children looked after on 31 March");
  for (const r of reconciliation.children_looked_after) console.log(`${r.year} | England row ${fmt(r.englandRow)} | regions ${fmt(r.regionSum)} | councils published ${fmt(r.councilSum)} | ${r.suppressedCells} suppressed`);

  console.log("\nHand checks from the brief of 23 December 2026 (printed for a person, not enforced):");
  const engNet = (line, year) => outturnEngland.find((e) => e.year === year)?.lines[line]?.net;
  const brief = {
    26: [152440, 175950, 191570, 182371, 186840, 237454, 287616, 269549, 228907],
    18: [null, null, null, null, null, 207295, 289279, 301199, 290573],
    49: [29421, 33521, 35871, 33259, 45277, 149532, 126758, 122190, 105672]
  };
  for (const [line, expected] of Object.entries(brief)) {
    const found = years.map((y) => engNet(line, yearLabel(y)) ?? null);
    console.log(`  RO3 line ${line} England net: ${expected.every((v, i) => v === found[i]) ? "agrees" : `DIFFERS (found ${found.join(", ")})`}`);
  }
  const rg2425 = reconciliation.grants_reported.find((r) => r.line === "839" && r.year === "2024-25");
  if (rg2425) {
    const expect = { "Shire District": 12446, London: 103426, "Met District": 118532, "Unitary Authority": 127547, "Shire County": 182780 };
    for (const [cls, value] of Object.entries(expect)) {
      const got = rg2425.byClass[cls];
      console.log(`  RG 2024-25 Asylum Seekers ${cls}: brief ${fmt(value)}, file ${fmt(got?.sum)} (${got?.nonZero} non-zero)${Math.abs((got?.sum ?? 0) - value) < 1 ? "  agrees to the nearest £ thousand" : "  DIFFERS"}`);
    }
    for (const [code, value] of [["E07000117", 475], ["E08000025", 15354], ["E09000008", 8563]]) {
      const got = rgCouncil.find((r) => r.areaCode === code && r.year === "2024-25");
      console.log(`  RG 2024-25 Asylum Seekers ${siteName.get(code)}: brief ${value}, file ${got?.amount}${Math.abs((got?.amount ?? NaN) - value) < 1 ? "  agrees to the nearest £ thousand" : "  DIFFERS"}`);
    }
  }
  const dfeBrief = { 2022: 5670, 2023: 7410, 2024: 7440, 2025: 6570, 2026: 6000 };
  console.log(`  DfE England: ${Object.entries(dfeBrief).every(([y, v]) => claEngland.find((e) => e.year === y)?.count === v) ? "agrees" : "DIFFERS"}; 2026 Kent ${claCouncil.find((c) => c.areaCode === "E10000016" && c.year === "2026")?.count}, Birmingham ${claCouncil.find((c) => c.areaCode === "E08000025" && c.year === "2026")?.count}, Lancashire ${claCouncil.find((c) => c.areaCode === "E10000017" && c.year === "2026")?.count} (brief 432, 140, 30)`);
  console.log(`  RA 2026-27: ${budgetCouncil.length} council rows (brief said 317)`);

  console.log(`\nNot submitted (null, never zero): ${mart.notSubmitted.map((n) => `${n.name} ${n.year} ${n.series}`).join("; ")}`);
  console.log(`\nRG write-in grant names on asylum, refugees, Afghan, Ukraine or resettlement: ${writeIns.length} rows, ${new Set(writeIns.map((w) => w.name)).size} names (in data/canonical/council_returns/rg-write-ins.csv)`);

  // ------------------------------------------------------------ house style on reader-visible strings
  const VERBATIM_KEYS = new Set(["quote", "officialLabel", "heading", "title", "page", "publisherNote", "markerFootnote", "grossingNote", "unitStatement", "edition", "name", "table"]);
  const dashes = [];
  const walk = (value, key) => {
    if (typeof value === "string") {
      if (!VERBATIM_KEYS.has(key) && /[\u2013\u2014]| - /.test(value)) dashes.push(`${key}: ${value.slice(0, 80)}`);
    } else if (Array.isArray(value)) value.forEach((v) => walk(v, key));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, k);
  };
  walk(mart, "");
  if (dashes.length) fail(`dash characters in written strings:\n  ${dashes.join("\n  ")}`);

  // ------------------------------------------------------------ write
  mkdirSync(CANONICAL_DIR, { recursive: true });
  mkdirSync(MART_DIR, { recursive: true });
  const toCsv = (rows) => `${rows.map((r) => r.map((v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n")}\n`;
  writeFileSync(path.join(CANONICAL_DIR, "outturn-lines.csv"), toCsv(extractRows));
  writeFileSync(path.join(CANONICAL_DIR, "rg-asylum-ukraine.csv"), toCsv(rgExtract));
  writeFileSync(path.join(CANONICAL_DIR, "rg-write-ins.csv"), toCsv([["year", "ONS_code", "local_authority", "grant_name", "total_grant_gbp_thousand"], ...writeIns.map((w) => [w.year, w.code, w.authority, w.name, w.amount])]));
  writeFileSync(path.join(CANONICAL_DIR, "ra-2026-27-lines.csv"), toCsv(raExtract));
  writeFileSync(path.join(CANONICAL_DIR, "dfe-uasc-looked-after.csv"), toCsv(dfeExtract));
  writeFileSync(path.join(CANONICAL_DIR, "abolished-councils.csv"), toCsv([["ONS_code", "name", "last_year", "publisher_note"], ...[...abolished.values()].map((a) => [a.code, a.name, a.lastYear, a.note])]));
  const sourceMd = [
    "# Council returns: sources",
    "",
    "Extracts of the rows and columns used by `scripts/transform/transform-council-returns.mjs`, from files fetched by",
    "`scripts/fetch/fetch-council-returns.mjs` (`npm run ingest:councilreturns`). Money is in £ thousand as published.",
    "",
    "| Id | Publisher | Title | Edition | URL | sha256 | Fetched |",
    "|---|---|---|---|---|---|---|",
    ...manifest.map((e) => `| ${e.id} | ${e.publisher} | ${e.title} | ${e.edition} | ${e.url} | \`${e.sha256}\` | ${e.fetchedAt} |`),
    "",
    "Files here:",
    "",
    "- `outturn-lines.csv`: every council, class total and England row of the multi-year file, RO3 lines 18, 26 and 49 (total expenditure, total income, net current expenditure) and RG line 541 (Homes for Ukraine). Authorities outside the council classes are kept only where they have a figure on one of these lines.",
    "- `rg-asylum-ukraine.csv`: every row named Asylum Seekers or Homes for Ukraine in each year's RG detailed grants sheet.",
    "- `rg-write-ins.csv`: non-zero rows whose grant name matches the asylum, refugee, Afghan, Ukraine or resettlement word list and is not a pre-filled line, plus councils with the pre-filled name entered twice. Not in the mart.",
    "- `ra-2026-27-lines.csv`: RA 2026-27 lines 326 and 349 for councils, England and the class total rows.",
    "- `dfe-uasc-looked-after.csv`: the Department for Education rows where characteristic and breakdown are both \"Unaccompanied asylum-seeking children\", national, regional and local authority, markers as published.",
    "- `abolished-councils.csv`: councils the Revenue Outturn metadata workbook records with an end date, and its note on each.",
    ""
  ].join("\n");
  writeFileSync(path.join(CANONICAL_DIR, "SOURCE.md"), sourceMd);

  // One row per line for the long lists, so the file stays small and diffs stay readable.
  const ROW_LISTS = new Set(["outturn_spending", "grants_reported", "budget", "children_looked_after"]);
  const parts = Object.entries(mart).map(([key, value]) => {
    if (ROW_LISTS.has(key) && Array.isArray(value)) return ` ${JSON.stringify(key)}: [\n${value.map((v) => `  ${JSON.stringify(v)}`).join(",\n")}\n ]`;
    if (key === "councils") return ` "councils": {\n${Object.entries(value).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n }`;
    return ` ${JSON.stringify(key)}: ${JSON.stringify(value, null, 1).replace(/\n/g, "\n ")}`;
  });
  const json = `{\n${parts.join(",\n")}\n}\n`;
  JSON.parse(json);
  writeFileSync(path.join(MART_DIR, "council-returns.json"), json);
  console.log(`\nWrote ${path.relative(ROOT, path.join(MART_DIR, "council-returns.json"))} (${(json.length / 1024).toFixed(0)} KB) and ${path.relative(ROOT, CANONICAL_DIR)}/.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
