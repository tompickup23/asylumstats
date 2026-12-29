#!/usr/bin/env node
/**
 * Build src/data/live/foreign-offender-returns.json (scope label enforcement_context): returns of
 * foreign national offenders from the UK by offence group and sentence length, table Ret_02d of the
 * Home Office's "Returns summary tables". The workbook's address comes from the GOV.UK content API.
 *
 *   node scripts/transform/transform-foreign-offender-returns.mjs
 *
 * Run by hand each August: the Home Office updates the offence and sentence tables once a year. Not in
 * refresh-data.yml. The ODS is gitignored; data/raw/ho_fno_returns/_manifest.json is tracked.
 *
 * Refuses to write unless rows add across, columns add down, and every offence total equals the one in
 * Ret_02c (offence by nationality). Ret_02c is read for that check only: no nationality is written, because
 * the Home Office warns that differences between nationalities are not differences in offending rates.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { curlTarget, safeFileName } from "../lib/safe-fetch.mjs";
import XLSX from "../lib/xlsx.mjs";

const PAGE = "/government/statistical-data-sets/immigration-system-statistics-data-tables";
const RAW = path.resolve("data/raw/ho_fno_returns");
const OUT = path.resolve("src/data/live/foreign-offender-returns.json");
const NOTES = [4, 17, 20, 21, 22, 23, 27];
const BANDS = ["<6 months", "6 to <12 months", "1 to <2 years", "2 to <4 years", "4 to <8 years", "8 years to <Life", "Life / Indeterminate", "Unknown"];
/** The Home Office's group, and the plain label the site prints. A new group stops the run. */
const LABELS = {
  "Homicide - murder or manslaughter": "Murder or manslaughter",
  "Violence against person offences outside of homicide": "Violence, not including homicide",
  "Rape": "Rape",
  "Sexual offences outside of rape": "Sexual offences other than rape",
  "Robbery": "Robbery",
  "Theft offences": "Theft",
  "Criminal damage and arson": "Criminal damage and arson",
  "Drug offences": "Drugs",
  "Possession of weapons": "Possession of weapons",
  "Public order offences": "Public order",
  "Assisting criminal activity": "Assisting criminal activity",
  "Fraud offences": "Fraud",
  "Court Offences": "Court offences",
  "Motor Offences (Not involving death)": "Motor offences not involving death",
  "Immigration offences": "Immigration offences",
  "Other": "Other, or not recorded"
};
const fail = (why) => {
  throw new Error(`Refusing to write foreign-offender-returns.json: ${why}`);
};
const curl = (url, out) =>
  execFileSync("curl", ["-sS", "-L", "-f", "--max-time", "120", "--retry", "2", "-A", "Mozilla/5.0", ...curlTarget(url, out)], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const page = JSON.parse(curl(`https://www.gov.uk/api/content${PAGE}`));
const attachment = (page.details?.attachments ?? []).find((a) => /^Returns summary tables, year ending/.test(a.title ?? "")) ?? fail("no returns summary tables on the page");
mkdirSync(RAW, { recursive: true });
const file = safeFileName(path.basename(new URL(attachment.url).pathname), RAW);
curl(attachment.url, path.join(RAW, file));
const bytes = readFileSync(path.join(RAW, file));
if (!bytes.subarray(0, 200).toString("latin1").includes("application/vnd.oasis.opendocument.spreadsheet")) fail("the download is not an ODS");
const manifest = {
  publisher: "Home Office", title: attachment.title, landing: `https://www.gov.uk${PAGE}`, sourceUrl: attachment.url, file,
  sha256: createHash("sha256").update(bytes).digest("hex"), published: page.public_updated_at.slice(0, 10)
};

const book = XLSX.read(bytes);
const rowsOf = (sheet) => XLSX.utils.sheet_to_json(book.Sheets[sheet] ?? fail(`no sheet ${sheet}`), { header: 1, raw: true, defval: null });
const text = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const table = (sheet, first) => {
  const rows = rowsOf(sheet);
  const head = rows.findIndex((r) => text(r[0]) === first);
  if (head < 0) fail(`${sheet} has no "${first}" header`);
  return { title: text(rows[0][0]), header: rows[head].map(text), rows: rows.slice(head + 1).filter((r) => r[0] !== null) };
};
const d = table("Ret_02d", "Offence group");
const period = /by offence group and sentence length group, (year ending \w+ \d{4})/.exec(d.title)?.[1] ?? fail(`title "${d.title}"`);
if (d.header.slice(1, 10).join("|") !== [...BANDS, "Total"].join("|")) fail(`Ret_02d header ${d.header}`);
const lines = d.rows.map((r) => {
  const cells = r.slice(1, 10);
  if (!cells.every((n) => Number.isInteger(n) && n >= 0)) fail(`cells of ${r[0]}: ${cells}`);
  if (cells.slice(0, 8).reduce((a, b) => a + b, 0) !== cells[8]) fail(`${r[0]} does not add across`);
  return { name: text(r[0]), bySentence: cells.slice(0, 8), returns: cells[8] };
});
const total = lines.find((l) => l.name === "Total") ?? fail("no total row");
const offences = lines.filter((l) => l !== total);
total.bySentence.forEach((n, i) => offences.reduce((a, l) => a + l.bySentence[i], 0) === n || fail(`${BANDS[i]} does not add down`));

const c = table("Ret_02c", "Nationality");
if (!c.title.includes(period)) fail(`Ret_02c is for another period: ${c.title}`);
const totals = c.rows.find((r) => text(r[0]) === "Total") ?? fail("Ret_02c has no total row");
for (const l of lines) {
  const at = c.header.findIndex((h) => h.toLowerCase() === l.name.toLowerCase());
  if (at < 0 || totals[at] !== l.returns) fail(`${l.name}: ${l.returns} in Ret_02d, ${totals[at]} in Ret_02c`);
}

// Ret_02a: all returns in the latest year and the year before, for the finding that sets them beside FNO_08a.
const a = table("Ret_02a", "Date of return");
if (a.header[1] !== "Foreign national offenders, total") fail(`Ret_02a header ${a.header}`);
const annual = a.rows.map((r) => ({ period: /^(year ending \w+ \d{4})/.exec(text(r[0]))?.[1], provisional: text(r[0]).includes("[p]"), returns: r[1] })).filter((r) => r.period);
const change = a.rows.find((r) => text(r[0]) === "Change in the latest year")?.[1];
if (annual.length !== 2 || annual[1].returns - annual[0].returns !== change) fail("Ret_02a's two latest years do not match its own change row");

const notes = rowsOf("Notes").filter((r) => NOTES.includes(r[0])).map((r) => ({ number: r[0], text: text(r[1]) }));
if (notes.length !== NOTES.length) fail("a note is missing");
writeFileSync(path.join(RAW, "_manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(OUT, `${JSON.stringify({
  scope: "enforcement_context", basis: "published_statistic",
  unit: "returns of foreign national offenders from the UK, enforced, voluntary and at port",
  period, source: { ...manifest, table: "Ret_02d", tableTitle: d.title }, notes, sentenceBands: BANDS,
  annual: { table: "Ret_02a", years: annual },
  total: { returns: total.returns, bySentence: total.bySentence },
  offences: offences.sort((a, b) => b.returns - a.returns).map((l) => ({ ...l, name: LABELS[l.name] ?? fail(`new offence group "${l.name}"`) }))
}, null, 1)}\n`);
console.log(`${period}: ${total.returns} returns in ${offences.length} offence groups. Ret_02c and Ret_02d agree.`);
