#!/usr/bin/env node
/**
 * Transform the small boats time series into a mart.
 *
 * Two sheets in the source: SB_01 is daily arrivals from 1 January 2018, SB_02 is
 * weekly with preventions. Both are used: the daily series is what makes a like-for-like
 * year-to-date comparison possible, and the weekly one carries preventions, which the
 * daily sheet does not.
 *
 * The arithmetic (year to date, complete years) is in scripts/lib/small-boats-mart.mjs,
 * so the change of year can be rehearsed on synthetic days in the tests.
 *
 * Every period label is derived from the data and the code throws rather than defaults
 * if it cannot be. That is the guard PR #26 established after three hardcoded labels
 * shipped figures a quarter stale, and it matters more here than anywhere else on the
 * site, because this series moves every week.
 *
 *   node scripts/transform/transform-small-boats.mjs
 */

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import xlsx from "../lib/xlsx.mjs";
import { buildSmallBoatsMart } from "../lib/small-boats-mart.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RAW_DIR = resolve(ROOT, "data/raw/small_boats");
const MART_DIR = resolve(ROOT, "data/marts/small_boats");

// Files are named "<day>_<Month>_<year>_Small_boats_-_time_series.ods", so an alphabetical
// sort puts 28 August after 25 September. Order by the date in the name instead.
function publishedDate(name) {
  const match = /^(\d{1,2})_([A-Za-z]+)_(\d{4})_/.exec(name);
  const date = match ? new Date(`${match[1]} ${match[2]} ${match[3]} UTC`) : null;
  if (!date || Number.isNaN(date.getTime())) {
    throw new Error(`Cannot read a publication date from ${name} in data/raw/small_boats`);
  }
  return date.getTime();
}

const sourceFile = readdirSync(RAW_DIR)
  .filter((name) => name.endsWith(".ods"))
  .sort((a, b) => publishedDate(a) - publishedDate(b))
  .pop();
if (!sourceFile) {
  throw new Error("No .ods in data/raw/small_boats. Run: npm run fetch:smallboats");
}

const book = xlsx.read(readFileSync(resolve(RAW_DIR, sourceFile)), { type: "buffer" });

/** Rows as arrays, so the header row can be located rather than assumed. */
function sheetRows(name) {
  const sheet = book.Sheets[name];
  if (!sheet) throw new Error(`Sheet ${name} missing from ${sourceFile}`);
  return xlsx.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" });
}

/** dd/mm/yyyy, which is what this publication uses. Returns null on anything else. */
function parseUkDate(value) {
  const match = String(value).trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(Date.UTC(+year, +month - 1, +day));
  return Number.isNaN(date.getTime()) ? null : date;
}

const toInt = (value) => {
  const cleaned = String(value).replace(/,/g, "").trim();
  if (cleaned === "" || cleaned === "-") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
};

const iso = (date) => date.toISOString().slice(0, 10);

// Daily arrivals
const daily = [];
for (const row of sheetRows("SB_01")) {
  const date = parseUkDate(row[0]);
  if (!date) continue;
  const arrivals = toInt(row[1]);
  if (arrivals === null) continue;
  daily.push({ date: iso(date), arrivals, boats: toInt(row[2]) });
}
if (daily.length < 2000) {
  throw new Error(`Only ${daily.length} daily rows parsed; the sheet layout has changed`);
}

// Weekly, which is the only place preventions appear
const weekly = [];
for (const row of sheetRows("SB_02")) {
  const weekEnding = parseUkDate(row[0]);
  if (!weekEnding) continue;
  const arrivals = toInt(row[1]);
  if (arrivals === null) continue;
  weekly.push({
    weekEnding: iso(weekEnding),
    arrivals,
    boats: toInt(row[2]),
    migrantsPrevented: toInt(row[4]),
    eventsPrevented: toInt(row[5])
  });
}
if (!weekly.length) throw new Error("No weekly rows parsed from SB_02");

const mart = buildSmallBoatsMart({ sourceFile, daily, weekly });
const latestYear = mart.yearToDate.year;
const currentYtd = mart.yearToDate.arrivals;
const priorYtd = mart.yearToDate.priorYearArrivals;

mkdirSync(MART_DIR, { recursive: true });
writeFileSync(resolve(MART_DIR, "small-boats.json"), `${JSON.stringify(mart, null, 2)}\n`);

console.log(`Parsed ${daily.length} daily and ${weekly.length} weekly rows from ${sourceFile}`);
console.log(`Coverage: ${mart.coverageStart} to ${mart.coverageEnd}`);
console.log(
  `Year to date ${latestYear}: ${currentYtd.toLocaleString()} against ` +
    `${priorYtd.toLocaleString()} at the same point in ${latestYear - 1} ` +
    `(${mart.yearToDate.changePct > 0 ? "+" : ""}${mart.yearToDate.changePct}%)`
);
// Stamp the manifest with how current the data actually is. A weekly source has no
// "next edition" date to check against, so freshness has to come from the data itself:
// source-freshness.mjs compares coverageEnd against maxAgeDays. Without this the series
// most likely to go stale was the one classified "no-cycle" and never checked.
const manifestPath = resolve(ROOT, "data/raw/manifests/small_boats.json");
try {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.coverageEnd = mart.coverageEnd;
  // Published Fridays; 10 days allows for a bank holiday or a late release without
  // crying wolf, while still catching a series that has genuinely stopped updating.
  manifest.maxAgeDays = 10;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Stamped manifest with coverageEnd ${mart.coverageEnd}`);
} catch (cause) {
  console.warn(`Could not stamp the manifest: ${cause.message}`);
}

console.log(`Wrote data/marts/small_boats/small-boats.json`);
