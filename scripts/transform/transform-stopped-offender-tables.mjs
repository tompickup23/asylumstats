#!/usr/bin/env node
/**
 * Build src/data/live/foreign-offender-stopped-tables.json (scope label enforcement_context): the five
 * foreign national offender tables in the Home Office's "Immigration Enforcement data" that are still in
 * the workbook but no longer updated, with the last quarter each covers, and two of them in full for that
 * last period: FNO_08 (time since the end of the sentence) and FNO_02 (reason for release, by calendar year).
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
const year = quarters(f2).filter((r) => text(r[0]).startsWith("2021 "));
if (year.length !== 4) fail("FNO_02 does not hold four quarters of 2021");
const [total2] = columns("FNO_02", f2, ["Total"]);
const reasons = columns("FNO_02", f2, REASONS).map((at, i) => ({ label: REASONS[i].replace(/ \d$/, ""), releases: sum(year.map((r) => count(r[at], `FNO_02 ${REASONS[i]}`))) }));
const releases = sum(year.map((r) => count(r[total2], "FNO_02 total")));
if (sum(reasons.map((r) => r.releases)) !== releases) fail("FNO_02 reasons do not add up to the total");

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
  releaseReasons: { table: "FNO_02", period: "2021", note: "This site's sum of the four quarters.", releases, reasons }
};
writeFileSync(OUT, `${JSON.stringify(mart, null, 2)}\n`);
console.log(`Wrote ${path.relative(process.cwd(), OUT)}: ${tables.length} of ${all.length} offender tables stopped; ${people} people; ${releases} releases`);
