#!/usr/bin/env node
/**
 * Cut the cells the six nationality pages use out of the Ministry of Justice workbook, so that CI,
 * which does not hold the workbook (gitignored), can still hold the pages to it. Tables 1A to 6A
 * (sheets 2020_A to 2025_A): the rows for the six recorded nationalities, United Kingdom, Unknown and
 * the total, every offence group, with suppressed cells kept as [c]. Crown copyright, Open Government
 * Licence v3.0. Run by hand: node scripts/build/convictions-workbook-extract.mjs, then record the
 * printed sha256 in data/canonical/moj_pnc_nationality/SOURCE.md.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "../lib/xlsx.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WORKBOOK = resolve(ROOT, "data/raw/moj_pnc_nationality/PNC-Convictions-by-Nationality-Data-2020-2025.ods");
const OUT = resolve(ROOT, "data/canonical/moj_pnc_nationality/workbook-extract.csv");
/** The sha256 the site's export was built from, as SOURCE.md records it. */
const WORKBOOK_SHA256 = "6ee6a41a0d9c2e43cb5a30b1b90187422e6a81dae63d224014d70f8c6f6bab41";
const ROWS = ["Albania", "Algeria", "India", "Nigeria", "Poland", "Romania", "United Kingdom", "Unknown", "Total conviction occasions"];
const HEADER = ["Nationality", "Violence against the person", "Sexual offences", "Robbery", "Theft Offences", "Criminal damage and arson", "Drug offences", "Possession of weapons"];

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const fail = (msg) => {
  console.error(`REFUSED: ${msg}`);
  process.exit(1);
};

const buf = readFileSync(WORKBOOK);
if (sha256(buf) !== WORKBOOK_SHA256) fail(`workbook sha256 is ${sha256(buf)}, not ${WORKBOOK_SHA256}`);
const wb = XLSX.read(buf, { type: "buffer" });
const lines = [["table", "year", ...HEADER].join(",")];
for (const [i, year] of [2020, 2021, 2022, 2023, 2024, 2025].entries()) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[`${year}_A`], { header: 1, defval: null });
  const table = `${i + 1}A`;
  if (!String(rows[0][0]).startsWith(`Table ${table}.`)) fail(`${year}_A is not Table ${table}`);
  if (HEADER.some((h, c) => String(rows[1][c]).trim() !== h)) fail(`${year}_A: the column headings have changed`);
  for (const name of ROWS) {
    const row = rows.find((r) => String(r[0] ?? "").trim() === name);
    if (!row) fail(`${year}_A: no row ${name}`);
    const cells = HEADER.slice(1).map((_, c) => row[c + 1]);
    if (!cells.every((v) => v === "[c]" || Number.isInteger(v))) fail(`${year}_A ${name}: unreadable cell`);
    lines.push([table, year, name, ...cells].join(","));
  }
}
const out = `${lines.join("\n")}\n`;
writeFileSync(OUT, out);
console.log(`${lines.length - 1} rows written, sha256 ${sha256(out)}`);
