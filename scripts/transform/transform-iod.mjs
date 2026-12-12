#!/usr/bin/env node
/**
 * Extract the Index of Multiple Deprivation summaries for every English lower-tier council
 * from the English indices of deprivation 2025, File 10 (v2), into a small committed JSON
 * file the comparisons transform reads with no network and no workbook.
 *
 *   input:  data/raw/mhclg_iod/<File 10 workbook>   (npm run fetch:iod; gitignored)
 *   output: data/canonical/mhclg_iod/iod2025-lad-imd.json  (committed)
 *
 * Only the IMD worksheet is read: the overall index, not the seven domains or the two
 * supplementary indices. Every value is the number stored in the cell, carried as read.
 * Nothing is rescaled, rounded or re-ranked here. The workbook's own notes (Notes sheet,
 * text box) say a higher score is more deprived and rank 1 is the most deprived of 296.
 *
 * The run stops if the hash differs from the manifest, if a header is not the one
 * expected, if a value is not a number, or if the council count is not 296.
 *
 *   node scripts/transform/transform-iod.mjs
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "../lib/xlsx.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const manifest = JSON.parse(readFileSync(resolve(ROOT, "data/raw/manifests/mhclg_iod.json"), "utf8"));
const entry = manifest.files.find((f) => f.releaseId === "file10_v2");
const RAW = resolve(ROOT, "data/raw/mhclg_iod", entry.file);
const OUT = resolve(ROOT, "data/canonical/mhclg_iod/iod2025-lad-imd.json");
const SHEET = "IMD";
const EXPECTED_COUNCILS = 296;

let bytes;
try {
  bytes = readFileSync(RAW);
} catch {
  throw new Error(`${entry.file} is not on disk. Run npm run fetch:iod first.`);
}
const hash = createHash("sha256").update(bytes).digest("hex");
if (hash !== entry.sha256) throw new Error(`${entry.file} sha256 is ${hash}; the manifest records ${entry.sha256}.`);

/**
 * The ten measure columns of the IMD worksheet. `header` is the workbook's header with its
 * spaced hyphen written as a colon and the trailing space trimmed (the check normalises
 * the cell the same way), so the published wording is matched without copying the dash.
 * Values come in pairs: the score for the measure, then its rank (1 = most deprived).
 */
const MEASURES = [
  { key: "averageRank", column: "C", header: "IMD: Average rank", kind: "score",
    label: "Average rank",
    counts: "Population weighted average of the ranks of the council's neighbourhoods (LSOAs), where the most deprived LSOA in England is ranked 33,755. A higher value is more deprived." },
  { key: "rankOfAverageRank", column: "D", header: "IMD: Rank of average rank", kind: "rank", label: "Rank of average rank",
    counts: "The council's rank on average rank among the 296 councils: 1 is the most deprived." },
  { key: "averageScore", column: "E", header: "IMD: Average score", kind: "score",
    label: "Average score",
    counts: "Population weighted average of the IMD scores of the council's neighbourhoods (LSOAs). A higher score is more deprived." },
  { key: "rankOfAverageScore", column: "F", header: "IMD: Rank of average score", kind: "rank", label: "Rank of average score",
    counts: "The council's rank on average score among the 296 councils: 1 is the most deprived." },
  { key: "proportionMostDeprived10", column: "G", header: "IMD: Proportion of LSOAs in most deprived 10% nationally", kind: "proportion",
    label: "Proportion of LSOAs in the most deprived 10% nationally",
    counts: "The share of the council's neighbourhoods (LSOAs) that are among the most deprived 10% of LSOAs in England, as a proportion from 0 to 1. Zero where none are." },
  { key: "rankOfProportionMostDeprived10", column: "H", header: "IMD: Rank of proportion of LSOAs in most deprived 10% nationally", kind: "rank",
    label: "Rank of proportion of LSOAs in the most deprived 10%",
    counts: "The council's rank on that proportion among the 296 councils: 1 is the most deprived. Councils with none share a rank." },
  { key: "extent", column: "I", header: "IMD25: Extent", kind: "proportion",
    label: "Extent",
    counts: "The proportion of the council's population living in the most deprived 30% of LSOAs in England, weighted 1.0 in the most deprived 10% and sliding from 0.95 to 0.05 across the 11th to 30th percentiles." },
  { key: "rankOfExtent", column: "J", header: "IMD25: Rank of extent", kind: "rank", label: "Rank of extent",
    counts: "The council's rank on extent among the 296 councils: 1 is the most deprived." },
  { key: "localConcentration", column: "K", header: "IMD25: Local concentration", kind: "score",
    label: "Local concentration",
    counts: "Population weighted average of the ranks of the council's most deprived LSOAs that hold exactly 10% of its population." },
  { key: "rankOfLocalConcentration", column: "L", header: "IMD25: Rank of local concentration", kind: "rank", label: "Rank of local concentration",
    counts: "The council's rank on local concentration among the 296 councils: 1 is the most deprived." }
];

const normalise = (text) => String(text ?? "").replace(/\s+-\s+/g, ": ").trim();

const workbook = XLSX.read(bytes, { type: "buffer" });
const sheet = workbook.Sheets[SHEET];
if (!sheet) throw new Error(`No ${SHEET} worksheet in ${entry.file}.`);
const cell = (ref) => sheet[ref];

const fixed = { A: "Local Authority District code (2024)", B: "Local Authority District name (2024)" };
for (const [col, header] of Object.entries(fixed)) {
  if (normalise(cell(`${col}1`)?.v) !== header) throw new Error(`${SHEET}!${col}1 is "${cell(`${col}1`)?.v}", expected "${header}".`);
}
for (const m of MEASURES) {
  const found = normalise(cell(`${m.column}1`)?.v);
  if (found !== m.header) throw new Error(`${SHEET}!${m.column}1 reads "${found}", expected "${m.header}".`);
}

const range = XLSX.utils.decode_range(sheet["!ref"]);
const councils = [];
for (let row = 2; row <= range.e.r + 1; row += 1) {
  const code = cell(`A${row}`)?.v;
  if (code === undefined || code === null || code === "") continue;
  if (!/^E0[6-9]\d{6}$/.test(code)) throw new Error(`${SHEET}!A${row} is "${code}", not an English council code.`);
  const values = {};
  for (const m of MEASURES) {
    const c = cell(`${m.column}${row}`);
    if (!c || c.t !== "n" || !Number.isFinite(c.v)) throw new Error(`${SHEET}!${m.column}${row} is not a number.`);
    if (m.kind === "rank" && (!Number.isInteger(c.v) || c.v < 1 || c.v > EXPECTED_COUNCILS)) {
      throw new Error(`${SHEET}!${m.column}${row} is ${c.v}, not a rank from 1 to ${EXPECTED_COUNCILS}.`);
    }
    if (m.kind === "proportion" && (c.v < 0 || c.v > 1)) throw new Error(`${SHEET}!${m.column}${row} is ${c.v}, not a proportion.`);
    values[m.key] = c.v;
  }
  councils.push({ code, name: String(cell(`B${row}`)?.v ?? "").trim(), row, values });
}

if (councils.length !== EXPECTED_COUNCILS) throw new Error(`${councils.length} councils read from ${SHEET}; File 10 notes say ${EXPECTED_COUNCILS}.`);
if (new Set(councils.map((c) => c.code)).size !== councils.length) throw new Error("Duplicate council code in File 10.");

const out = {
  schemaVersion: 1,
  source: {
    publisher: manifest.publisher,
    title: manifest.release,
    file: entry.file,
    fileTitle: "File 10: Local Authority District summaries (lower tier), version 2",
    sheet: SHEET,
    published: entry.released,
    reissued: entry.reissued,
    reissueNote: entry.reissueNote,
    sourceUrl: entry.sourceUrl,
    landingPage: manifest.landing,
    licence: manifest.licenceName,
    licenceUrl: manifest.licence,
    statisticsStatus: manifest.statisticsStatus,
    sha256: entry.sha256,
    coverage: "England only: the 296 local authority districts (lower tier) in England at the time of publication. Scotland, Wales and Northern Ireland have their own separate indices, which are not carried here."
  },
  reading: "A higher score is more deprived. On every rank, 1 is the most deprived council and 296 the least (File 10, Notes sheet). Values are the numbers stored in the workbook cells.",
  measures: MEASURES.map(({ key, column, header, kind, label, counts }) => ({ key, column, header, kind, label, counts })),
  councils
};

const text = `${JSON.stringify(out, null, 2)}\n`;
const dash = text.match(/.{0,60}(?:[‒–—―]| - ).{0,60}/);
if (dash) throw new Error(`IoD extract contains a dash character; reword the text: ${dash[0]}`);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, text);
console.log(`IoD 2025 File 10: ${councils.length} English councils, ${MEASURES.length} IMD measures each.`);
