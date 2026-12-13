#!/usr/bin/env node
/**
 * Build the refugee employment mart from the banked Home Office "Refugee Integration
 * Outcomes (RIO): Employment from 2015 to 2023" data tables.
 *
 * What the tables count: refugees aged 16 to 64 in England and Wales granted status (or,
 * for resettled refugees, arrived) from 2015 to 2023, and whether HMRC PAYE Real Time
 * Information holds an employment record for them in each year since. Self-employment is
 * not in PAYE, so "not employed" means no PAYE record, not "not working" (earnings note 2).
 * Counts are rounded to the nearest 5 with counts under 10 suppressed, and percentages
 * are computed from the rounded counts (note 1); the mart keeps the published values.
 *
 * Every value keeps the sheet and cell it was read from. Header rows and row labels are
 * asserted, so a moved column or a relabelled row fails here instead of being published.
 * Nothing is computed: each figure is a published cell.
 *
 *   node scripts/transform/transform-rio.mjs
 */

import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "../lib/xlsx.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RAW_DIR = resolve(ROOT, "data/raw/home_office_rio");
const MANIFEST = resolve(ROOT, "data/raw/manifests/home_office_rio.json");
const MART = resolve(ROOT, "data/marts/home_office_rio/rio-employment.json");
const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));

function workbook(id) {
  const entry = manifest.files.find((file) => file.id === id);
  if (!entry) throw new Error(`Manifest has no file "${id}"`);
  const bytes = readFileSync(resolve(RAW_DIR, entry.file));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== entry.sha256) throw new Error(`${entry.file}: sha256 ${sha256} does not match the manifest`);
  return { entry, book: XLSX.read(bytes, { type: "buffer" }) };
}

const norm = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

/**
 * One table: the header is on row 8 (index 7) of every RIO sheet. `expect` lists the
 * header text per column, checked exactly, so a moved or retitled column throws.
 */
function sheet(book, name, expect) {
  const ws = book.Sheets[name];
  if (!ws) throw new Error(`Sheet ${name} missing`);
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
  const header = rows[7].map(norm);
  expect.forEach((text, i) => {
    if (header[i] !== text) throw new Error(`${name}: column ${i + 1} header is "${header[i]}", expected "${text}"`);
  });
  const cell = (r, c) => {
    const value = rows[r]?.[c];
    if (typeof value !== "number") throw new Error(`${name}!${XLSX.utils.encode_cell({ r, c })}: not a number (${JSON.stringify(value)})`);
    return { value, cell: `${name}!${XLSX.utils.encode_cell({ r, c })}` };
  };
  return { rows, cell, name };
}

/** Rows after the header whose leading label columns equal `labels`, keyed by years since status. */
function byYears(t, labels, yearsCol, columns) {
  const out = [];
  t.rows.forEach((row, r) => {
    if (r <= 7 || !row) return;
    if (!labels.every((label, i) => norm(row[i]) === label)) return;
    const years = row[yearsCol];
    if (!Number.isInteger(years)) throw new Error(`${t.name} row ${r + 1}: years since status is ${JSON.stringify(years)}`);
    const point = { yearsSinceStatus: years };
    for (const [key, c] of Object.entries(columns)) point[key] = t.cell(r, c);
    out.push(point);
  });
  const years = out.map((point) => point.yearsSinceStatus);
  const expected = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  if (JSON.stringify(years) !== JSON.stringify(expected)) {
    throw new Error(`${t.name} ${labels.join(" / ")}: years ${years.join(",")}, expected 0 to 8`);
  }
  return out;
}

const RATE_HEADER = ["Employed (count)", "Not employed (count)", "Employed (percentage %)", "Not employed (percentage %)"];
const RATE_COLS = (offset) => ({ employed: offset, notEmployed: offset + 1, employedPct: offset + 2 });

const employment = workbook("employment");
const hours = workbook("hours");
const earnings = workbook("earnings");

const tA = sheet(employment.book, "Table_A", ["Category", "Counts"]);
const countOf = (label) => {
  const r = tA.rows.findIndex((row, i) => i > 7 && norm(row?.[0]) === label);
  if (r < 0) throw new Error(`Table_A: no row "${label}"`);
  return tA.cell(r, 1);
};

const tD = sheet(employment.book, "Table_D", ["Years since gaining refugee status", ...RATE_HEADER]);
const tE = sheet(employment.book, "Table_E", ["Arrival route", "Years since gaining refugee status", ...RATE_HEADER]);
const tG = sheet(employment.book, "Table_G", ["Sex", "Years since gaining refugee status", ...RATE_HEADER]);

const allRows = [];
tD.rows.forEach((row, r) => {
  if (r > 7 && Number.isInteger(row?.[0])) {
    allRows.push({ yearsSinceStatus: row[0], employed: tD.cell(r, 1), notEmployed: tD.cell(r, 2), employedPct: tD.cell(r, 3) });
  }
});
if (allRows.map((p) => p.yearsSinceStatus).join(",") !== "0,1,2,3,4,5,6,7,8") throw new Error("Table_D: years are not 0 to 8");

const hA = sheet(hours.book, "Table_A", [
  "Years since gaining refugee status",
  "30 hours or more per week (count)",
  "Less than 30 hours per week (count)",
  "No regular pattern (count)",
  "30 hours or more per week (percentage %)",
  "Less than 30 hours per week (percentage %)",
  "No regular pattern (percentage %)"
]);
const hoursRows = [];
hA.rows.forEach((row, r) => {
  if (r > 7 && Number.isInteger(row?.[0])) {
    hoursRows.push({ yearsSinceStatus: row[0], fullTimePct: hA.cell(r, 4), partTimePct: hA.cell(r, 5), noRegularPatternPct: hA.cell(r, 6) });
  }
});
if (hoursRows.map((p) => p.yearsSinceStatus).join(",") !== "0,1,2,3,4,5,6,7,8") throw new Error("hours Table_A: years are not 0 to 8");

const eB = sheet(earnings.book, "Table_B", ["Working hours", "Years since gaining refugee status", "Count", "Median annual earnings (£)"]);
const median = (label) => byYears(eB, [label], 1, { count: 2, medianEarnings: 3 });

const source = ({ entry }) => ({ title: entry.title, file: entry.file, url: entry.sourceUrl, sha256: entry.sha256 });
const mart = {
  dataset: "home_office_rio",
  release: manifest.release,
  publisher: manifest.publisher,
  published: manifest.releaseDate,
  landing: manifest.landing,
  statisticsStatus: manifest.statisticsStatus,
  licence: manifest.licence,
  geography: "England and Wales",
  population:
    "Refugees aged 16 to 64 granted refugee status (asylum route) or resettled to the UK (resettlement schemes) in 2015 to 2023",
  measure:
    "Employed means an HMRC PAYE Real Time Information record in that year. Self-employment is not in PAYE, so not employed means no PAYE record, not necessarily not working.",
  disclosure:
    "Counts under 10 suppressed and the rest rounded to the nearest 5; percentages and medians computed by the Home Office from the rounded counts; earnings rounded to the nearest £1,000.",
  sources: { employment: source(employment), hours: source(hours), earnings: source(earnings) },
  people: {
    all: countOf("All"),
    asylum: countOf("Asylum refugees"),
    vprsVcrs: countOf("VPRS VCRS"),
    ukrs: countOf("UKRS"),
    acrs: countOf("ACRS")
  },
  employmentRate: {
    all: allRows,
    asylum: byYears(tE, ["Asylum refugees"], 1, RATE_COLS(2)),
    resettled: byYears(tE, ["Resettled refugees"], 1, RATE_COLS(2)),
    women: byYears(tG, ["Female"], 1, RATE_COLS(2)),
    men: byYears(tG, ["Male"], 1, RATE_COLS(2))
  },
  hoursOfEmployed: hoursRows,
  medianAnnualEarnings: {
    fullTime: median("30 hours or more per week"),
    partTime: median("Less than 30 hours per week"),
    noRegularPattern: median("No regular pattern")
  }
};

mkdirSync(dirname(MART), { recursive: true });
writeFileSync(MART, `${JSON.stringify(mart, null, 2)}\n`);
console.log(`rio-employment: written to ${MART.replace(`${ROOT}/`, "")}`);
