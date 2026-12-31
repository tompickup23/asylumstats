#!/usr/bin/env node
/**
 * Build src/data/live/foreign-offender-stopped-tables.json (scope label enforcement_context): the five
 * foreign national offender tables in the Home Office's "Immigration Enforcement data" that are still in
 * the workbook but no longer updated, with the last quarter each covers, and two of them in full for that
 * last period: FNO_08 (time since the end of the sentence) and FNO_02 (reason for release, by calendar year),
 * with FNO_02's two earlier years the finding quotes. It also holds one figure from a table still published:
 * entries of foreign national offenders into immigration detention, Det_06a of the "Immigration detention
 * summary tables", so the finding's figure has a source. Det_06a counts occurrences, not people.
 *
 *   node scripts/transform/transform-stopped-offender-tables.mjs
 *
 * Run by hand after each quarterly edition; not in refresh-data.yml. Reads the newest edition from the
 * GOV.UK content API. Refuses to write if a table has started again, a header has changed or rows do not
 * add up: a table that has started again means the finding must be rewritten, not refreshed.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { curlTarget, safeFileName } from "../lib/safe-fetch.mjs";
import XLSX from "../lib/xlsx.mjs";

const PAGE = "/government/statistical-data-sets/migration-transparency-data";
const RAW = path.resolve("data/raw/home_office_enforcement");
const DETENTION_PAGE = "/government/statistical-data-sets/immigration-system-statistics-data-tables";
/** The ODS files here are gitignored; the mart carries the address and sha256. */
const DETENTION_RAW = path.resolve("data/raw/ho_fno_returns");
const OUT = path.resolve("src/data/live/foreign-offender-stopped-tables.json");
/** Table, last quarter covered, and what it told readers. */
const STOPPED = [
  ["FNO_02", "2021 Q4", "Why offenders held under immigration powers were released, for example on bail from a judge"],
  ["FNO_09", "2022 Q2", "How many left under the early removal and facilitated return schemes"],
  ["FNO_01", "2022 Q3", "How many were released from prison, or moved from prison to immigration detention"],
  ["FNO_08", "2022 Q3", "How long since the sentence ended, for those living in the community"],
  ["FNO_11", "2022 Q3", "How many finished a sentence in the quarter, and how many past the end of a sentence were in immigration detention"]
];
const BANDS = ["0 - 6 months", "6 - 12 months", "12 - 24 months", "24-60 months", "More than 60 months", "ACRO 10", "Data Quality Issues 10"];
const REASONS = ["Immigration Judge grants bail", "Home Office grants bail 8", "Immigration Judge allows FNO’s appeal against deportation", "Released at the end of the prison sentence 9", "Mental Health Discharge"];
const fail = (why) => {
  throw new Error(`Refusing to write foreign-offender-stopped-tables.json: ${why}`);
};
const curl = (url, out) =>
  execFileSync("curl", ["-sS", "-L", "-f", "--max-time", "60", "--retry", "2", "-A", "Mozilla/5.0", ...curlTarget(url, out)], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const page = JSON.parse(curl(`https://www.gov.uk/api/content${PAGE}`));
const attachment = (page.details?.attachments ?? []).find((a) => /^Immigration Enforcement data: /.test(a.title ?? "")) ?? fail("no Immigration Enforcement data on the page");
mkdirSync(RAW, { recursive: true });
const file = safeFileName(path.basename(new URL(attachment.url).pathname), RAW);
curl(attachment.url, path.join(RAW, file));
const bytes = readFileSync(path.join(RAW, file));
if (!bytes.subarray(0, 200).toString("latin1").includes("application/vnd.oasis.opendocument.spreadsheet")) fail("the download is not an ODS");

const book = XLSX.read(bytes);
const text = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const rowsOf = (sheet) => XLSX.utils.sheet_to_json(book.Sheets[sheet] ?? fail(`no sheet ${sheet}`), { header: 1, raw: true, defval: null });
const quarters = (rows) => rows.filter((r) => /^\d{4} Q[1-4]$/.test(text(r[0])));
/** Column positions of the labels, all in one header row. */
const columns = (sheet, rows, labels) => {
  const clean = (v) => text(v).replace(/^of which:- /, "");
  const head = rows.find((r) => r.some((c) => clean(c) === labels[0])) ?? fail(`${sheet} has no "${labels[0]}" column`);
  return labels.map((l) => { const at = head.findIndex((c) => clean(c) === l); return at < 0 ? fail(`${sheet} has no "${l}" column: ${head.map(clean).join(" | ")}`) : at; });
};
const count = (v, where) => (Number.isInteger(v) ? v : fail(`${where} is not a count: ${v}`));

const cover = rowsOf("Cover_Sheet").flat().map(text).find((t) => t.startsWith("Published: ")) ?? fail("no publication date");
const published = new Date(`${cover.replace("Published: ", "")} 12:00 UTC`).toISOString().slice(0, 10);
const all = book.SheetNames.filter((s) => s.startsWith("FNO_"));
if (all.sort().join() !== [...STOPPED.map((s) => s[0]), "FNO_08a"].sort().join()) fail(`the offender tables are now ${all.join(", ")}`);

const tables = STOPPED.map(([table, expected, shows]) => {
  const rows = rowsOf(table);
  const q = quarters(rows);
  const last = text(q.at(-1)[0]);
  if (last !== expected) fail(`${table} now runs to ${last}, not ${expected}: it has started again`);
  return { table, title: text(rows[0][0]).replace(/^FNO_\d+: /, "").replace(/(\D)\d+(,\d+)*$/, "$1").trim(), shows, first: text(q[0][0]), last };
});

const f8 = rowsOf("FNO_08");
const last8 = quarters(f8).at(-1);
const [total8] = columns("FNO_08", f8, ["Criteria only"]);
const bands = columns("FNO_08", f8, BANDS).map((at, i) => ({ label: BANDS[i].replace(/ 10$/, ""), people: count(last8[at], `FNO_08 ${BANDS[i]}`) }));
const people = count(last8[total8], "FNO_08 total");
if (sum(bands.map((b) => b.people)) !== people) fail("FNO_08 bands do not add up to the total");

const f2 = rowsOf("FNO_02");
const [total2] = columns("FNO_02", f2, ["Total"]);
const reasonColumns = columns("FNO_02", f2, REASONS);
const releaseYear = (period) => {
  const year = quarters(f2).filter((r) => text(r[0]).startsWith(`${period} `));
  if (year.length !== 4) fail(`FNO_02 does not hold four quarters of ${period}`);
  const reasons = reasonColumns.map((at, i) => ({ label: REASONS[i].replace(/ \d$/, ""), releases: sum(year.map((r) => count(r[at], `FNO_02 ${REASONS[i]}`))) }));
  const releases = sum(year.map((r) => count(r[total2], "FNO_02 total")));
  if (sum(reasons.map((r) => r.releases)) !== releases) fail(`FNO_02 reasons do not add up to the total in ${period}`);
  return { period, releases, reasons };
};
const latest = releaseYear("2021");
const earlier = ["2019", "2020"].map((period) => {
  const y = releaseYear(period);
  return { period, releases: y.releases, judgeBail: y.reasons[0].releases };
});

const detentionPage = JSON.parse(curl(`https://www.gov.uk/api/content${DETENTION_PAGE}`));
const detention = (detentionPage.details?.attachments ?? []).find((a) => /^Immigration detention summary tables, year ending/.test(a.title ?? "")) ?? fail("no detention summary tables on the page");
mkdirSync(DETENTION_RAW, { recursive: true });
const detentionFile = safeFileName(path.basename(new URL(detention.url).pathname), DETENTION_RAW);
curl(detention.url, path.join(DETENTION_RAW, detentionFile));
const detentionBytes = readFileSync(path.join(DETENTION_RAW, detentionFile));
if (!detentionBytes.subarray(0, 200).toString("latin1").includes("application/vnd.oasis.opendocument.spreadsheet")) fail("the detention download is not an ODS");
const detentionBook = XLSX.read(detentionBytes);
const sheet = (name) => XLSX.utils.sheet_to_json(detentionBook.Sheets[name] ?? fail(`no sheet ${name}`), { header: 1, raw: true, defval: null });
const det = sheet("Det_06a");
const period = /^Det_06a: FNOs entering and leaving immigration detention .*, (year ending \w+ \d{4})/.exec(text(det[0][0]))?.[1] ?? fail(`Det_06a title "${text(det[0][0])}"`);
const headAt = det.findIndex((r) => text(r[1]) === "Entering Immigration Detention");
const totalRow = headAt < 0 ? undefined : det.slice(headAt + 1).find((r) => text(r[0]) === "Total");
const entries = count(totalRow?.[1], "Det_06a entering total");
const unitNote = text(sheet("Notes_and_definitions").find((r) => r[0] === 6)?.[1]);
if (!unitNote.includes("counts the number of occurrences, rather than the number of individuals")) fail("note 6 no longer says Det_06a counts occurrences");

const mart = {
  scope: "enforcement_context",
  scopeNote: "UK totals. The tables hold no nationality, offence, place, asylum or immigration route.",
  source: {
    publisher: "Home Office", title: attachment.title, landing: `https://www.gov.uk${PAGE}`, sourceUrl: attachment.url, file,
    sha256: createHash("sha256").update(bytes).digest("hex"), published, licence: "Open Government Licence v3.0"
  },
  offenderTables: all.length,
  tables,
  timeSinceSentence: { table: "FNO_08", periodEnd: "2022-09-30", people, bands },
  releaseReasons: { table: "FNO_02", note: "This site's sum of the four quarters.", ...latest, earlier },
  detentionEntries: {
    table: "Det_06a", period, entries, unit: "entries into immigration detention, not people", note: unitNote,
    title: detention.title, sourceUrl: detention.url, sha256: createHash("sha256").update(detentionBytes).digest("hex")
  }
};
writeFileSync(OUT, `${JSON.stringify(mart, null, 2)}\n`);
console.log(`Wrote ${path.relative(process.cwd(), OUT)}: ${tables.length} of ${all.length} offender tables stopped; ${people} people; ${latest.releases} releases; ${entries} detention entries`);
