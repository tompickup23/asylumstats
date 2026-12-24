#!/usr/bin/env node
/**
 * Build the illegal working enforcement mart from the files banked by
 * scripts/fetch/fetch-enforcement.mjs.
 *
 * Three Home Office sources, each kept apart and each carrying its own citation:
 *
 *   CP_02  Immigration Enforcement data (migration transparency data): illegal working
 *          civil penalties issued, number and gross value, by quarter from 2016 Q1.
 *   SC_01  Sponsorship transparency data: sponsor licences suspended and revoked, by route
 *          and quarter from 2012 Q1.
 *   Notes  "Illegal working and enforcement activity" HTML notes: visits and arrests by
 *          half-year from 2019, by region and sector for the latest half-year, and by region
 *          and sector for each calendar year in the December notes.
 *
 * A second mart, fno-community.json, is written from two more tables of the same workbook as
 * CP_02: FNO_08a (foreign national offenders subject to enforcement action living in the
 * community, from 2022 Q4) and FNO_08 (the older series on deportation action, criteria cases
 * only, 2012 Q1 to 2022 Q3). The definitions differ, so they are held as two series and never
 * joined. Context only: no page reads it.
 *
 * Nothing is estimated or filled in. "<5" in a note is held as null with the cell listed
 * under `suppressed`; a blank cell (a sector not used in that year) is held as null with no
 * flag. Every table is checked as it is read: headers, row labels, and that regions add to
 * their country and countries to the UK line wherever the note prints both. A failed check
 * throws, so a changed table stops the refresh instead of reaching the site.
 *
 * Every record carries `basis: "published_statistic"`. Cash collected, from a written
 * answer, lives in src/lib/official-figures.ts with `basis: "written_answer"`; the two are
 * never summed or divided (tests/illegal-working.test.ts).
 *
 *   node scripts/transform/transform-enforcement.mjs
 */

import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "../lib/xlsx.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RAW_DIR = resolve(ROOT, "data/raw/home_office_enforcement");
const MANIFEST = resolve(ROOT, "data/raw/manifests/home_office_enforcement.json");
const MART = resolve(ROOT, "data/marts/home_office_enforcement/illegal-working-enforcement.json");
const FNO_MART = resolve(ROOT, "data/marts/home_office_enforcement/fno-community.json");
const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
const BASIS = "published_statistic";

function banked(id) {
  const entry = manifest.files.find((file) => file.id === id);
  if (!entry) throw new Error(`Manifest has no file "${id}"`);
  const bytes = readFileSync(resolve(RAW_DIR, entry.file));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== entry.sha256) throw new Error(`${entry.file}: sha256 ${sha256} does not match the manifest`);
  return { entry, bytes };
}

const norm = (value) =>
  String(value ?? "")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** "July to September 2026" from "Immigration Enforcement data: July to September 2026". */
const editionOf = (title) => {
  const edition = norm(title).split(": ")[1];
  if (!edition) throw new Error(`No edition in title "${title}"`);
  return edition;
};

// ---------------------------------------------------------------------------------------
// Workbooks
// ---------------------------------------------------------------------------------------

function sheetRows(bytes, name) {
  const book = XLSX.read(bytes, { type: "buffer" });
  const ws = book.Sheets[name];
  if (!ws) throw new Error(`Sheet ${name} missing`);
  return { book, rows: XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }) };
}

/** The numbered notes for one table from the workbook's Notes sheet, verbatim. */
function notesFor(book, heading) {
  const rows = XLSX.utils.sheet_to_json(book.Sheets.Notes, { header: 1, raw: true, defval: null });
  const start = rows.findIndex((row) => norm(row?.[1]).startsWith(heading));
  if (start < 0) throw new Error(`Notes sheet has no heading starting "${heading}"`);
  const notes = [];
  for (let r = start + 1; r < rows.length; r += 1) {
    const row = rows[r] ?? [];
    if (typeof row[0] === "number") notes.push({ number: row[0], text: norm(row[1]) });
    else if (norm(row[1])) notes.push({ number: null, text: norm(row[1]) });
    else if (notes.length) break;
  }
  if (!notes.length) throw new Error(`No notes under "${heading}"`);
  return notes;
}

const QUARTER = /^(\d{4}) Q([1-4])$/;
const QUARTER_END = ["03-31", "06-30", "09-30", "12-31"];
const QUARTER_START = ["01-01", "04-01", "07-01", "10-01"];

function quarterParts(label) {
  const match = norm(label).match(QUARTER);
  if (!match) throw new Error(`Not a quarter label: ${JSON.stringify(label)}`);
  const [, year, q] = match;
  return {
    quarter: `${year} Q${q}`,
    periodStart: `${year}-${QUARTER_START[q - 1]}`,
    periodEnd: `${year}-${QUARTER_END[q - 1]}`
  };
}

function assertContiguous(quarters, what) {
  for (let i = 1; i < quarters.length; i += 1) {
    const [py, pq] = quarters[i - 1].quarter.split(" Q").map(Number);
    const [y, q] = quarters[i].quarter.split(" Q").map(Number);
    const expected = pq === 4 ? [py + 1, 1] : [py, pq + 1];
    if (y !== expected[0] || q !== expected[1]) throw new Error(`${what}: ${quarters[i].quarter} follows ${quarters[i - 1].quarter}`);
  }
}

function readCp02() {
  const { entry, bytes } = banked("enforcement");
  const { book, rows } = sheetRows(bytes, "CP_02");
  // The title ends with the numbers of the notes that apply to it ("...penalties1,2,4,5,6");
  // the notes sheet shares one block with CP_03 (right to rent), so only those are kept.
  const title = norm(rows[0]?.[0]).match(/^CP_02: Volume and value of illegal working civil penalties([\d,]+)$/);
  if (!title) throw new Error(`CP_02 title is "${norm(rows[0]?.[0])}"`);
  const citedNotes = new Set(title[1].split(",").map(Number));
  const header = rows[2].map(norm);
  const expected = ["Quarter", "Number of Penalties Issued", "Value of penalties issued (Millions)"];
  expected.forEach((text, i) => {
    if (header[i] !== text) throw new Error(`CP_02 column ${i + 1} is "${header[i]}", expected "${text}"`);
  });
  const quarters = [];
  for (let r = 3; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row || row[0] === null) continue;
    const [issued, value] = [row[1], row[2]];
    if (!Number.isInteger(issued) || typeof value !== "number") throw new Error(`CP_02 row ${r + 1}: ${JSON.stringify(row)}`);
    quarters.push({
      ...quarterParts(row[0]),
      penaltiesIssued: issued,
      grossValueGbpMillion: value,
      cells: { penaltiesIssued: `CP_02!B${r + 1}`, grossValueGbpMillion: `CP_02!C${r + 1}` }
    });
  }
  if (quarters[0]?.quarter !== "2016 Q1") throw new Error(`CP_02 starts at ${quarters[0]?.quarter}, expected 2016 Q1`);
  assertContiguous(quarters, "CP_02");
  return {
    source: {
      publisher: "Home Office",
      title: entry.title,
      table: "CP_02",
      tableTitle: "Volume and value of illegal working civil penalties",
      edition: editionOf(entry.title),
      published: entry.published,
      url: entry.sourceUrl,
      landing: entry.landing,
      file: entry.file,
      sha256: entry.sha256,
      basis: BASIS,
      notes: notesFor(book, "CP_02-03").filter((note) => citedNotes.has(note.number))
    },
    quarters
  };
}

// ---------------------------------------------------------------------------------------
// Foreign national offenders living in the community (context only)
// ---------------------------------------------------------------------------------------

/**
 * The notes a table's title cites, word for word, each with the unnumbered paragraphs printed
 * under it. A bulleted paragraph keeps its bullets as `items`, so no bullet mark is stored.
 */
function citedNotes(book, heading, numbers) {
  const rows = XLSX.utils.sheet_to_json(book.Sheets.Notes, { header: 1, raw: true, defval: null });
  const start = rows.findIndex((row) => norm(row?.[1]).startsWith(heading));
  if (start < 0) throw new Error(`Notes sheet has no heading starting "${heading}"`);
  const notes = [];
  for (const row of rows.slice(start + 1)) {
    const text = norm(row?.[1]);
    if (!text) break;
    if (typeof row[0] === "number") notes.push({ number: row[0], paragraphs: [] });
    if (!notes.length) throw new Error(`Notes under "${heading}" do not start with a number`);
    const [lead, ...items] = String(row[1]).split(/\n\s*- /).map(norm);
    notes.at(-1).paragraphs.push(items.length ? { text: lead, items } : { text: lead });
  }
  return numbers.map((number) => {
    const note = notes.find((candidate) => candidate.number === number);
    if (!note) throw new Error(`Notes under "${heading}" have no note ${number}`);
    return note;
  });
}

const FNO_TABLES = {
  FNO_08: {
    title: "FNOs subject to deportation action living in the community and the length of time since the end of their custodial sentence",
    header: ["Quarter", "Criteria only", "Criteria and Non-Criteria"],
    first: "2012 Q1",
    last: "2022 Q3"
  },
  FNO_08a: {
    title: "FNOs subject to enforcement action living in the community: criteria and non-criteria",
    header: ["Quarter", "Total"],
    first: "2022 Q4",
    last: null
  }
};

function readFnoCommunity(table) {
  const spec = FNO_TABLES[table];
  const { entry, bytes } = banked("enforcement");
  const { book, rows } = sheetRows(bytes, table);
  // The title ends with the numbers of the notes that apply to it.
  const heading = norm(rows[0]?.[0]).match(/^(\w+): (.*?)\s*(\d+(?:, ?\d+)*)$/);
  if (!heading || heading[1] !== table || heading[2] !== spec.title) throw new Error(`${table} title is "${norm(rows[0]?.[0])}"`);
  const headerRow = rows.findIndex((row) => (row ?? []).some((cell) => norm(cell) === "Quarter"));
  if (headerRow < 0) throw new Error(`${table} has no Quarter header`);
  const at = rows[headerRow].findIndex((cell) => norm(cell) === "Quarter");
  spec.header.forEach((text, i) => {
    if (norm(rows[headerRow][at + i]) !== text) throw new Error(`${table} column ${i + 1} is "${norm(rows[headerRow][at + i])}", expected "${text}"`);
  });
  const column = XLSX.utils.encode_col(at + 1);
  const quarters = [];
  for (let r = headerRow + 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row || !norm(row[at])) continue;
    const people = row[at + 1];
    if (!Number.isInteger(people)) throw new Error(`${table} row ${r + 1}: ${JSON.stringify(row)}`);
    // FNO_08 has an empty column for criteria and non-criteria cases together. A figure there
    // would be a third definition: stop and read the workbook.
    if (table === "FNO_08" && row[at + 2] !== null) throw new Error(`FNO_08 row ${r + 1}: "Criteria and Non-Criteria" is no longer empty`);
    const { quarter, periodEnd } = quarterParts(row[at]);
    quarters.push({ quarter, periodEnd, people, cell: `${table}!${column}${r + 1}` });
  }
  if (quarters[0]?.quarter !== spec.first) throw new Error(`${table} starts at ${quarters[0]?.quarter}, expected ${spec.first}`);
  if (spec.last && quarters.at(-1).quarter !== spec.last) throw new Error(`${table} ends at ${quarters.at(-1).quarter}, expected ${spec.last}`);
  assertContiguous(quarters, table);
  return {
    source: {
      publisher: "Home Office",
      title: entry.title,
      table,
      tableTitle: spec.title,
      column: spec.header[1],
      edition: editionOf(entry.title),
      published: entry.published,
      sourceUrl: entry.sourceUrl,
      landing: entry.landing,
      file: entry.file,
      sha256: entry.sha256,
      basis: BASIS,
      notes: citedNotes(book, "FNO_01-11", heading[3].split(",").map(Number))
    },
    quarters
  };
}

const SC01_COLUMNS = [
  ["Quarter", null],
  ["Skilled Worker Suspended", "skilledWorkerSuspended"],
  ["Skilled Worker Revoked", "skilledWorkerRevoked"],
  ["Student Intention to Revoke", "studentIntentionToRevoke"],
  ["Student Revoked", "studentRevoked"],
  ["Temporary Worker Suspended", "temporaryWorkerSuspended"],
  ["Temporary Worker Revoked", "temporaryWorkerRevoked"]
];

function readSc01() {
  const { entry, bytes } = banked("sponsorship");
  const { book, rows } = sheetRows(bytes, "SC_01");
  if (!norm(rows[0]?.[0]).startsWith("SC_01: Action taken against Sponsors")) throw new Error(`SC_01 title is "${norm(rows[0]?.[0])}"`);
  const headerRow = rows.findIndex((row) => norm(row?.[0]) === "Quarter");
  if (headerRow < 0) throw new Error("SC_01 has no Quarter header");
  SC01_COLUMNS.forEach(([text], i) => {
    if (norm(rows[headerRow][i]) !== text) throw new Error(`SC_01 column ${i + 1} is "${norm(rows[headerRow][i])}", expected "${text}"`);
  });
  const quarters = [];
  for (let r = headerRow + 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row || row[0] === null) continue;
    const record = quarterParts(row[0]);
    SC01_COLUMNS.slice(1).forEach(([, key], i) => {
      const value = row[i + 1];
      if (!Number.isInteger(value)) throw new Error(`SC_01 row ${r + 1} column ${i + 2}: ${JSON.stringify(value)}`);
      record[key] = value;
    });
    quarters.push(record);
  }
  if (quarters[0]?.quarter !== "2012 Q1") throw new Error(`SC_01 starts at ${quarters[0]?.quarter}, expected 2012 Q1`);
  assertContiguous(quarters, "SC_01");
  const rawNotes = XLSX.utils.sheet_to_json(book.Sheets.Notes, { header: 1, raw: true, defval: null });
  const start = rawNotes.findIndex((row) => norm(row?.[1]) === "Sponsor Compliance");
  if (start < 0) throw new Error("SC_01 notes heading missing");
  const notes = rawNotes
    .slice(start + 1)
    .filter((row) => norm(row?.[1]))
    .map((row) => ({ number: typeof row[0] === "number" ? row[0] : null, text: norm(row[1]) }));
  if (!notes.some((note) => /not directly comparable/.test(note.text))) throw new Error("SC_01 comparability note missing");
  return {
    source: {
      publisher: "Home Office",
      title: entry.title,
      table: "SC_01",
      tableTitle: "Action taken against Sponsors",
      edition: editionOf(entry.title),
      published: entry.published,
      url: entry.sourceUrl,
      landing: entry.landing,
      file: entry.file,
      sha256: entry.sha256,
      basis: BASIS,
      notes
    },
    // Note 2: figures from 2016 Q2 include administrative revocations and suspensions
    // completed with an immediate revocation, and are not directly comparable with earlier ones.
    comparableFrom: "2016 Q2",
    quarters
  };
}

// ---------------------------------------------------------------------------------------
// HTML notes
// ---------------------------------------------------------------------------------------

const decode = (html) =>
  norm(
    html
      .replace(/<[^>]+>/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/&#39;|&rsquo;/g, "'")
      .replace(/&amp;/g, "&")
  );

/** Every table in the note, with the nearest heading above it. */
function tablesOf(body) {
  const tables = [];
  const pattern = /<h([2-4])[^>]*>([\s\S]*?)<\/h\1>|<table>([\s\S]*?)<\/table>/g;
  let heading = "";
  for (const match of body.matchAll(pattern)) {
    if (match[2] !== undefined) {
      heading = decode(match[2]);
      continue;
    }
    const rows = [...match[3].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((tr) =>
      [...tr[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((cell) => decode(cell[1]))
    );
    tables.push({ heading, header: rows[0], rows: rows.slice(1) });
  }
  return tables;
}

/** A published count: "1,234" to 1234, "<5" and blank to null. */
function count(text, where, suppressed) {
  if (text === "") return null;
  if (text === "<5") {
    suppressed.push(where);
    return null;
  }
  if (!/^\d{1,3}(,\d{3})*$|^\d+$/.test(text)) throw new Error(`${where}: not a count, "${text}"`);
  return Number(text.replace(/,/g, ""));
}

/**
 * The Home Office's region labels mix en dashes and hyphens ("England – total",
 * "England - London"). The mart holds plain names with a level, so no dash reaches a page.
 */
const AREAS = {
  "England – total": ["England", "country"],
  "England - total": ["England", "country"],
  "England - East Midlands": ["East Midlands", "region"],
  "England - East of England": ["East of England", "region"],
  "England - London": ["London", "region"],
  "England - North East": ["North East", "region"],
  "England - North West": ["North West", "region"],
  "England - South East": ["South East", "region"],
  "England - South West": ["South West", "region"],
  "England - West Midlands": ["West Midlands", "region"],
  "England - Yorkshire and The Humber": ["Yorkshire and The Humber", "region"],
  "Northern Ireland - total": ["Northern Ireland", "country"],
  "Scotland - total": ["Scotland", "country"],
  "Wales – total": ["Wales", "country"],
  "Wales - total": ["Wales", "country"],
  "Grand total": ["United Kingdom", "uk"],
  "Grand Total": ["United Kingdom", "uk"]
};

const SECTORS = new Set([
  "Restaurants, takeaways and cafes",
  "Food, drink and tobacco retail",
  "Beauty industry (nail bars, tanning salons, barbers)",
  "Residential",
  "Car washes",
  "Warehousing, distribution and delivery services",
  "Retail (non-food)",
  "Construction",
  "All others"
]);

function findTable(tables, firstHeader, file) {
  const matches = tables.filter((table) => table.header?.[0] === firstHeader);
  if (matches.length !== 1) throw new Error(`${file}: expected one table headed "${firstHeader}", found ${matches.length}`);
  return matches[0];
}

/** Rows keyed by area or sector, with one value per period column. */
function breakdown(table, periods, kind, file, suppressed) {
  return table.rows.map((row) => {
    const label = row[0];
    let name;
    let level;
    if (kind === "area") {
      if (!AREAS[label]) throw new Error(`${file}: unknown area "${label}" in "${table.header[0]}"`);
      [name, level] = AREAS[label];
    } else if (label === "Grand total" || label === "Grand Total") {
      [name, level] = ["All sectors", "uk"];
    } else {
      if (!SECTORS.has(label)) throw new Error(`${file}: unknown sector "${label}" in "${table.header[0]}"`);
      [name, level] = [label, "sector"];
    }
    if (row.length < periods.length + 1) throw new Error(`${file}: row "${label}" has ${row.length - 1} values`);
    const values = periods.map((period, i) => count(row[i + 1], `${file}: ${table.header[0]}, ${label}, ${period}`, suppressed));
    return { name, level, values };
  });
}

/** Regions add to England, and the four countries to the UK, in every column. */
function checkAreaSums(rows, periods, what) {
  periods.forEach((period, i) => {
    const sum = (filter) => rows.filter(filter).reduce((total, row) => total + (row.values[i] ?? 0), 0);
    const england = rows.find((row) => row.name === "England").values[i];
    const uk = rows.find((row) => row.level === "uk").values[i];
    const regions = sum((row) => row.level === "region");
    const countries = sum((row) => row.level === "country");
    if (regions !== england) throw new Error(`${what} ${period}: regions sum to ${regions}, England is ${england}`);
    if (countries !== uk) throw new Error(`${what} ${period}: countries sum to ${countries}, UK is ${uk}`);
  });
}

function checkSectorSums(rows, periods, what) {
  periods.forEach((period, i) => {
    const total = rows.find((row) => row.level === "uk").values[i];
    const sum = rows.filter((row) => row.level === "sector").reduce((acc, row) => acc + (row.values[i] ?? 0), 0);
    const anySuppressed = rows.some((row) => row.level === "sector" && row.values[i] === null);
    // A suppressed or blank cell makes the sum a lower bound; otherwise it must match.
    if (anySuppressed ? sum > total : sum !== total) throw new Error(`${what} ${period}: sectors sum to ${sum}, total is ${total}`);
  });
}

const HALF = /^(Jan-Jun|Jul-Dec) (\d{4})$/;
function halfYear(label) {
  const match = label.match(HALF);
  if (!match) throw new Error(`Not a half-year label: "${label}"`);
  const [, half, year] = match;
  return half === "Jan-Jun"
    ? { period: `January to June ${year}`, periodStart: `${year}-01-01`, periodEnd: `${year}-06-30` }
    : { period: `July to December ${year}`, periodStart: `${year}-07-01`, periodEnd: `${year}-12-31` };
}

/** "Jan-25 to Jun-25" to the half-year it names. */
function latestHalf(label) {
  const match = label.match(/^Jan-(\d{2}) to Jun-(\d{2})$/);
  if (!match || match[1] !== match[2]) throw new Error(`Not a January to June label: "${label}"`);
  return halfYear(`Jan-Jun 20${match[1]}`);
}

function noteSource(entry) {
  return {
    publisher: "Home Office",
    title: entry.title,
    table: null,
    edition: entry.title.replace(/^Illegal working and enforcement (?:activity|data) /, ""),
    published: entry.published,
    updated: entry.updated,
    url: entry.sourceUrl,
    landing: entry.landing,
    file: entry.file,
    sha256: entry.sha256,
    basis: BASIS
  };
}

/** The note's own Notes paragraphs, verbatim. */
function noteParagraphs(body) {
  const at = body.search(/<h2 id="notes">/);
  if (at < 0) throw new Error("Note has no Notes section");
  // The paragraph that only says where CP_02 is published is left out: the mart cites CP_02
  // itself, and the paragraph's link text carries a dash the house style does not print.
  return [...body.slice(at).matchAll(/<p>([\s\S]*?)<\/p>/g)]
    .map((p) => decode(p[1]))
    .filter((text) => text && !text.startsWith("The volume and value of illegal working civil penalties data for"));
}

function readActivity() {
  const { entry, bytes } = banked("activity");
  const page = JSON.parse(bytes.toString("utf8"));
  const tables = tablesOf(page.body);
  const file = entry.file;
  const suppressed = [];

  // Half-year national series.
  const seriesTable = tables.find((table) => table.header?.[0] === "Visits and arrests" && HALF.test(table.header[1] ?? ""));
  if (!seriesTable) throw new Error(`${file}: no half-year series table`);
  const halves = seriesTable.header.slice(1).map(halfYear);
  const seriesRow = (label, index) => {
    const matches = seriesTable.rows.filter((row) => row[0] === label);
    const row = matches[index];
    if (!row) throw new Error(`${file}: half-year series has no row "${label}" (${index + 1})`);
    return halves.map((half, i) => count(row[i + 1], `${file}: ${label} ${half.period}`, suppressed));
  };
  // The "of which" rows follow visits, then arrests, in that order.
  const ofWhich = "of which, warehousing, distribution and delivery services";
  const visits = seriesRow("Illegal working visits", 0);
  const warehousingVisits = seriesRow(ofWhich, 0);
  const arrests = seriesRow("Illegal working arrests", 0);
  const warehousingArrests = seriesRow(ofWhich, 1);
  const outcomes = tables.find((table) => table.header?.[0] === "Illegal working detentions and returns");
  if (!outcomes) throw new Error(`${file}: no detentions and returns table`);
  if (JSON.stringify(outcomes.header.slice(1).map(halfYear)) !== JSON.stringify(halves)) throw new Error(`${file}: detentions periods differ`);
  const outcomeRow = (label) => {
    const row = outcomes.rows.find((r) => r[0] === label);
    if (!row) throw new Error(`${file}: no row "${label}"`);
    return halves.map((half, i) => count(row[i + 1], `${file}: ${label} ${half.period}`, suppressed));
  };
  const detained = outcomeRow("Detained");
  const returned = outcomeRow("Total returned (Enforced and Voluntary) following IW visit");
  const halfYears = halves.map((half, i) => ({
    ...half,
    visits: visits[i],
    arrests: arrests[i],
    warehousingVisits: warehousingVisits[i],
    warehousingArrests: warehousingArrests[i],
    detained: detained[i],
    returnedAfterVisit: returned[i]
  }));
  if (halfYears[0].periodStart !== "2019-01-01") throw new Error(`${file}: half-year series starts ${halfYears[0].period}`);
  for (let i = 1; i < halfYears.length; i += 1) {
    const prev = new Date(`${halfYears[i - 1].periodEnd}T00:00:00Z`);
    prev.setUTCDate(prev.getUTCDate() + 1);
    if (prev.toISOString().slice(0, 10) !== halfYears[i].periodStart) throw new Error(`${file}: half-years not contiguous at ${halfYears[i].period}`);
  }

  // Latest half-year beside the same half a year earlier, by region and by sector.
  const regionVisits = findTable(tables, "Illegal working visits by region", file);
  const regionArrests = findTable(tables, "Illegal working arrests by region", file);
  const latestPeriods = regionVisits.header.slice(1, 3).map(latestHalf);
  if (regionVisits.header[3] !== "Difference") throw new Error(`${file}: region table has no Difference column`);
  const labels = latestPeriods.map((p) => p.period);
  const regions = {
    periods: latestPeriods,
    visits: breakdown(regionVisits, labels, "area", file, suppressed),
    arrests: breakdown(regionArrests, labels, "area", file, suppressed)
  };
  checkAreaSums(regions.visits, labels, `${file} visits by region`);
  checkAreaSums(regions.arrests, labels, `${file} arrests by region`);
  const sectorVisits = findTable(tables, "Illegal working visits by visit category", file);
  const sectorArrests = findTable(tables, "Illegal working arrests by visit category", file);
  const sectors = {
    periods: latestPeriods,
    visits: breakdown(sectorVisits, labels, "sector", file, suppressed),
    arrests: breakdown(sectorArrests, labels, "sector", file, suppressed)
  };
  checkSectorSums(sectors.visits, labels, `${file} visits by sector`);
  checkSectorSums(sectors.arrests, labels, `${file} arrests by sector`);

  // The breakdowns and the half-year series are the same counts in one note: they must agree.
  latestPeriods.forEach((period, i) => {
    const half = halfYears.find((h) => h.periodStart === period.periodStart);
    if (!half) throw new Error(`${file}: ${period.period} is not in the half-year series`);
    const ukVisits = regions.visits.find((r) => r.level === "uk").values[i];
    const ukArrests = regions.arrests.find((r) => r.level === "uk").values[i];
    if (ukVisits !== half.visits || ukArrests !== half.arrests) {
      throw new Error(`${file}: ${period.period} regional totals ${ukVisits}/${ukArrests} differ from the series ${half.visits}/${half.arrests}`);
    }
  });

  // Penalties as the note prints them, kept to check against CP_02, not to publish.
  const penaltyTable = findTable(tables, "Period", file);
  const penaltiesInNote = penaltyTable.rows.map((row) => {
    const value = row[2].match(/^£(\d+(?:\.\d+)?)$/);
    if (!value) throw new Error(`${file}: penalty value "${row[2]}"`);
    return { ...quarterParts(row[0]), penaltiesIssued: count(row[1], `${file}: penalties ${row[0]}`, suppressed), grossValueGbpMillion: Number(value[1]) };
  });

  return {
    source: { ...noteSource(entry), notes: noteParagraphs(page.body) },
    halfYears,
    regions,
    sectors,
    penaltiesInNote,
    suppressed
  };
}

function readYears(id, kind) {
  const { entry, bytes } = banked(id);
  const page = JSON.parse(bytes.toString("utf8"));
  const tables = tablesOf(page.body);
  const file = entry.file;
  const suppressed = [];
  // The region note heads each table with its measure; the sector note puts the measure in
  // the heading above two tables that both start "Visit category".
  const byHeading = (heading) => {
    const matches = tables.filter((t) => t.heading === heading && t.header?.[0] === "Visit category");
    if (matches.length !== 1) throw new Error(`${file}: expected one table under "${heading}", found ${matches.length}`);
    return matches[0];
  };
  const visitsTable =
    kind === "area" ? findTable(tables, "Illegal working visits by region", file) : byHeading("Illegal working visits by visit category");
  const arrestsTable =
    kind === "area" ? findTable(tables, "Illegal working arrests by region", file) : byHeading("Illegal working arrests by visit category");
  const years = visitsTable.header.slice(1);
  if (years.some((year) => !/^\d{4}$/.test(year)) || years[0] !== "2019") throw new Error(`${file}: year columns ${years.join(",")}`);
  if (JSON.stringify(arrestsTable.header.slice(1)) !== JSON.stringify(years)) throw new Error(`${file}: arrests years differ from visits`);
  const result = {
    source: { ...noteSource(entry), notes: noteParagraphs(page.body) },
    years: years.map(Number),
    visits: breakdown(visitsTable, years, kind, file, suppressed),
    arrests: breakdown(arrestsTable, years, kind, file, suppressed),
    suppressed
  };
  if (kind === "area") {
    checkAreaSums(result.visits, years, `${file} visits`);
    checkAreaSums(result.arrests, years, `${file} arrests`);
  } else {
    checkSectorSums(result.visits, years, `${file} visits`);
    checkSectorSums(result.arrests, years, `${file} arrests`);
  }
  return result;
}

// ---------------------------------------------------------------------------------------

const cp02 = readCp02();
const sc01 = readSc01();
const activity = readActivity();
const regionYears = readYears("regionYears", "area");
const sectorYears = readYears("sectorYears", "sector");

// The note's own penalty table and CP_02 are the same Home Office count: they must agree
// where they overlap. A difference stops the build rather than publishing two versions.
for (const row of activity.penaltiesInNote) {
  const match = cp02.quarters.find((q) => q.quarter === row.quarter);
  if (match && (match.penaltiesIssued !== row.penaltiesIssued || match.grossValueGbpMillion !== row.grossValueGbpMillion)) {
    throw new Error(`${row.quarter}: CP_02 has ${match.penaltiesIssued} and £${match.grossValueGbpMillion}m, the note ${row.penaltiesIssued} and £${row.grossValueGbpMillion}m`);
  }
}

/**
 * Calendar-year totals the Home Office has published twice with different values. Not
 * reconciled here: both are kept, each with its document, and the page names both.
 */
const disagreements = [];
for (const year of regionYears.years) {
  const halves = activity.halfYears.filter((h) => h.periodStart.startsWith(String(year)));
  if (halves.length !== 2) continue;
  const index = regionYears.years.indexOf(year);
  for (const measure of ["visits", "arrests"]) {
    const regional = regionYears[measure].find((r) => r.level === "uk").values[index];
    const sector = sectorYears[measure].find((r) => r.level === "uk").values[sectorYears.years.indexOf(year)];
    const fromHalves = halves[0][measure] + halves[1][measure];
    const values = [
      { value: regional, source: "regionYears" },
      { value: sector, source: "sectorYears" },
      { value: fromHalves, source: "activity", basis: "derived", note: "the two half-years in the latest note, added together" }
    ];
    if (new Set(values.map((v) => v.value)).size > 1) disagreements.push({ year, measure, values });
  }
}

const mart = {
  dataset: "home_office_enforcement",
  title: "Illegal working enforcement: official series",
  publisher: "Home Office",
  retrieved: manifest.retrieved,
  licence: manifest.licence,
  nextEdition: manifest.nextEdition,
  basisRule:
    "Every series here is a published statistic. Cash collected (a written answer) and the audited accounts are other bases: they may be compared beside these figures with both named, and never summed with them, subtracted from them or divided into a rate unless the result is labelled derived and names its inputs.",
  scope:
    "National counts of enforcement activity and civil penalties. The worker's immigration status is not published, so none of these figures can be linked to asylum seekers.",
  penalties: { ...cp02 },
  sponsorActions: { ...sc01 },
  activity: {
    source: activity.source,
    halfYears: activity.halfYears,
    regions: activity.regions,
    sectors: activity.sectors,
    penaltiesInNote: activity.penaltiesInNote,
    suppressed: activity.suppressed
  },
  regionYears,
  sectorYears,
  disagreements
};

mkdirSync(dirname(MART), { recursive: true });
writeFileSync(MART, `${JSON.stringify(mart, null, 2)}\n`);
const last = cp02.quarters.at(-1);
console.log(
  `Wrote ${MART.replace(`${ROOT}/`, "")}: CP_02 ${cp02.quarters.length} quarters to ${last.quarter}, SC_01 ${sc01.quarters.length} quarters, ` +
    `${activity.halfYears.length} half-years, ${regionYears.years.length} calendar years by region and sector, ${disagreements.length} published disagreements.`
);

// Written last, so a change to these two tables cannot hold back the illegal working mart above.
const fnoMart = {
  dataset: "home_office_enforcement",
  title: "Foreign national offenders living in the community: two official series",
  publisher: "Home Office",
  retrieved: manifest.retrieved,
  licence: manifest.licence,
  scope: "enforcement_context",
  scopeNote:
    "Published on /routes/ as one UK series (owner's decision, 24 December 2026). UK totals of people at each quarter end, not releases and not offences. The tables give no place, nationality or offence, and no asylum or immigration route, so no count is tied to asylum seekers.",
  seriesRule:
    "Two series with different definitions. They are never joined, drawn as one line, or subtracted from one another.",
  enforcementAction: readFnoCommunity("FNO_08a"),
  deportationAction: readFnoCommunity("FNO_08")
};
if (fnoMart.deportationAction.quarters.at(-1).periodEnd >= fnoMart.enforcementAction.quarters[0].periodEnd) {
  throw new Error("FNO_08 and FNO_08a overlap");
}
writeFileSync(FNO_MART, `${JSON.stringify(fnoMart, null, 2)}\n`);
console.log(
  `Wrote ${FNO_MART.replace(`${ROOT}/`, "")}: ` +
    ["enforcementAction", "deportationAction"]
      .map((key) => `${fnoMart[key].source.table} ${fnoMart[key].quarters[0].quarter} to ${fnoMart[key].quarters.at(-1).quarter}`)
      .join(", ") +
    "."
);
