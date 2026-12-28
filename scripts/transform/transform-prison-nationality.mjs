#!/usr/bin/env node
/**
 * Build src/data/live/prison-nationality.json (scope label justice_context): people held in custody in
 * England and Wales by recorded nationality, on one day.
 *
 * Two tables of the Ministry of Justice's quarterly prison population workbook:
 *   Table 1.Q.9   nationality group by custody type, five quarter ends
 *   Table 1.Q.12  each recorded nationality by sex, latest quarter end
 *
 * Refuses to write unless the two tables agree: every nationality adds to the 1.Q.9 total, the British
 * and not recorded rows match it, the rest add to its foreign national total, and men and women add to
 * each row. A suppressed cell stays null and is never filled.
 *
 * Unit: people held on one day. Never added to, divided by or joined with conviction occasions.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import XLSX from "../lib/xlsx.mjs";

const RAW = path.resolve("data/raw/moj_omsq");
const OUT = path.resolve("src/data/live/prison-nationality.json");
const manifest = JSON.parse(readFileSync(path.join(RAW, "_manifest.json"), "utf8"));
const book = XLSX.read(readFileSync(path.join(RAW, manifest.file)));

const fail = (why) => {
  throw new Error(`Refusing to write prison-nationality.json: ${why}`);
};
const table = (sheet, title, first) => {
  const rows = XLSX.utils.sheet_to_json(book.Sheets[sheet] ?? fail(`no sheet ${sheet}`), { header: 1, raw: true, defval: null });
  if (!String(rows[0][0]).startsWith(title)) fail(`${sheet} is titled "${rows[0][0]}"`);
  const head = rows.findIndex((r) => r[0] === first);
  if (head < 0) fail(`${sheet} has no "${first}" header`);
  return { title: String(rows[0][0]), header: rows[head], rows: rows.slice(head + 1).filter((r) => r[0] !== null) };
};
const isoDate = (label) => {
  const d = new Date(`${String(label).replace("Sept ", "Sep ")} 12:00 UTC`);
  if (Number.isNaN(d.valueOf())) fail(`date "${label}"`);
  return d.toISOString().slice(0, 10);
};
const count = (v, where) => (typeof v === "number" ? v : /^\[[a-z]\]$/.test(String(v).trim()) ? null : fail(`cell "${v}" at ${where}`));

const q9 = table("Table_1_Q_9", "Table 1.Q.9: Time series: prison population by nationality group", "Nationality group");
const dateColumns = q9.header.map((h, i) => ({ h, i })).filter(({ h }) => /^\d{1,2} \w+ \d{4}$/.test(String(h)));
const GROUPS = { "All nationalities": "all", "British nationals": "british", "Foreign nationals": "foreign", "Not recorded": "notRecorded" };
const CUSTODY = { "All custody types": "all", Remand: "remand", Sentenced: "sentenced", "Non criminal prisoners": "nonCriminal" };
const quarters = dateColumns.map(({ h, i }) => {
  const out = { date: isoDate(h) };
  for (const r of q9.rows) {
    const group = GROUPS[r[0]] ?? fail(`group "${r[0]}"`);
    const custody = CUSTODY[r[1]] ?? fail(`custody type "${r[1]}"`);
    (out[group] ??= {})[custody] = count(r[i], `1.Q.9 ${r[0]} ${r[1]} ${h}`);
  }
  for (const [k, g] of Object.entries(out)) {
    if (k !== "date" && g.all !== g.remand + g.sentenced + g.nonCriminal) fail(`custody types do not add up for ${k} on ${h}`);
  }
  if (out.all.all !== out.british.all + out.foreign.all + out.notRecorded.all) fail(`groups do not add up on ${h}`);
  return out;
});
const latest = quarters.at(-1);

const q12 = table("Table_1_Q_12", "Table 1.Q.12: Prison population by nationality and sex", "Region");
if (q12.header.slice(1, 5).join("|") !== "Nationality|Male and female|Male|Female") fail(`1.Q.12 header ${q12.header}`);
const asAt = isoDate(/as at (\d{1,2} \w+ \d{4})/.exec(q12.title)?.[1]);
if (asAt !== latest.date) fail(`1.Q.12 is dated ${asAt}, 1.Q.9 ends ${latest.date}`);
const rows = q12.rows.map((r) => ({
  region: r[0],
  nationality: String(r[1]).trim(),
  all: count(r[2], `1.Q.12 ${r[1]}`),
  men: count(r[3], `1.Q.12 ${r[1]}`),
  women: count(r[4], `1.Q.12 ${r[1]}`)
}));
const suppressed = rows.filter((r) => r.all === null);
for (const r of rows) if (r.all !== null && r.men !== null && r.women !== null && r.all !== r.men + r.women) fail(`${r.nationality}: men and women`);
if (new Set(rows.map((r) => r.nationality)).size !== rows.length) fail("a nationality appears twice");
const sum = (list) => list.reduce((n, r) => n + (r.all ?? 0), 0);
const british = rows.find((r) => r.nationality === "British") ?? fail("no British row");
const notRecorded = rows.find((r) => r.nationality === "Nationality not recorded") ?? fail("no not recorded row");
const foreign = rows.filter((r) => r !== british && r !== notRecorded);
if (british.all !== latest.british.all) fail("British rows disagree");
if (notRecorded.all !== latest.notRecorded.all) fail("not recorded rows disagree");
if (suppressed.length === 0 ? sum(foreign) !== latest.foreign.all : sum(foreign) > latest.foreign.all) {
  fail(`foreign nationals ${sum(foreign)} against ${latest.foreign.all}`);
}

writeFileSync(
  OUT,
  `${JSON.stringify(
    {
      scope: "justice_context",
      basis: "published_statistic",
      unit: "people held in custody in England and Wales on one day",
      notToBeMixedWith: "conviction occasions on the Police National Computer",
      asAt,
      source: { ...manifest, tables: ["Table 1.Q.9", "Table 1.Q.12"] },
      quarters,
      suppressedRows: suppressed.length,
      nationalities: foreign.sort((a, b) => a.nationality.localeCompare(b.nationality, "en-GB"))
    },
    null,
    1
  )}\n`
);
console.log(`${asAt}: ${latest.all.all} held, ${latest.foreign.all} foreign nationals in ${foreign.length} nationalities, ${suppressed.length} suppressed. Tables agree.`);
