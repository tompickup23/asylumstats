/**
 * Asylum seeker crime register: totals only (scope label case_register).
 *
 * Reads the private case list, one row per court case, and writes counts by offence type, by
 * nationality and by kind of source. No name, case id, place or link leaves the private file.
 * Run by hand after the list is revised: `npm run transform:asylumcrime`. CI cannot see the list.
 *
 * Refuses to write if a row lacks a type, nationality or source, if an id repeats, or if a nationality
 * below MIN_LISTED would be named beside its count.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileSha256 } from "../lib/csv-parser.mjs";

const AS_OF = "2026-12-29";
const MIN_LISTED = 10;
const NOT_STATED = "Not stated";
const NOT_CLEAR = "Offence not clear";
const input = process.env.ASYLUM_CRIME_CASES ?? join(homedir(), "observatory-data/raw/asylum_crime_register", `cases_${AS_OF}d.json`);
const rows = JSON.parse(readFileSync(input, "utf8"));

/** siac: Special Immigration Appeals Commission. echr: European Court of Human Rights documents. review: official homicide reviews. remarks: judges' sentencing remarks. */
const SOURCE = { tribunal: "tribunal", appeal: "courtOfAppeal", siac: "otherCourts", echr: "otherCourts", news: "reports", register: "reports", review: "reports", remarks: "reports" };
const count = (list, key) => list.reduce((m, r) => m.set(key(r), (m.get(key(r)) ?? 0) + 1), new Map());
const sorted = (m) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en-GB"));

if (new Set(rows.map((r) => r.id)).size !== rows.length) throw new Error("A case id repeats.");
for (const r of rows) if (!r.type || !r.nat || !SOURCE[r.src]) throw new Error(`Incomplete row ${r.id}`);

const decisions = (r) => SOURCE[r.src] !== "reports";
const types = sorted(count(rows, (r) => r.type))
  .sort((a, b) => Number(a[0] === NOT_CLEAR) - Number(b[0] === NOT_CLEAR))
  .map(([name, cases]) => {
    const own = rows.filter((r) => r.type === name);
    return { name, cases, decisions: own.filter(decisions).length, reports: own.filter((r) => !decisions(r)).length };
  });
const nats = sorted(count(rows, (r) => r.nat)).filter(([n]) => n !== NOT_STATED);
const listed = nats.filter(([, n]) => n >= MIN_LISTED).map(([name, cases]) => ({ name, cases }));
const small = nats.filter(([, n]) => n < MIN_LISTED);
const stated = nats.reduce((n, [, c]) => n + c, 0);
const years = rows.map((r) => Number(r.year)).filter((y) => y > 1900);
const bands = [[1980, 1999], [2000, 2009], [2010, 2019], [2020, 2024], [2025, 2026]];
const src = count(rows, (r) => SOURCE[r.src]);

const mart = {
  $note: "Totals from a private list of court cases. Not an official statistic, not a rate, not every case. See /asylum-seeker-crime/.",
  asOf: AS_OF,
  inputSha256: fileSha256(input),
  cases: rows.length,
  years: { from: Math.min(...years), to: Math.max(...years), notKnown: rows.length - years.length,
    bands: bands.map(([from, to]) => ({ from, to, cases: years.filter((y) => y >= from && y <= to).length })) },
  sources: { tribunal: src.get("tribunal"), courtOfAppeal: src.get("courtOfAppeal"), otherCourts: src.get("otherCourts"), reports: src.get("reports") },
  types,
  nationality: { stated, notStated: rows.length - stated, minListed: MIN_LISTED, listed, smallNationalities: small.length, smallCases: small.reduce((n, [, c]) => n + c, 0) }
};
const sum = (list, k = "cases") => list.reduce((n, x) => n + x[k], 0);
if (sum(types) !== rows.length || sum(listed) + mart.nationality.smallCases !== stated || sum(mart.years.bands) !== years.length) throw new Error("Totals do not add up.");
writeFileSync(new URL("../../src/data/live/asylum-crime-register.json", import.meta.url), `${JSON.stringify(mart, null, 2)}\n`);
console.log(`${mart.cases} cases, ${types.length} types, nationality stated in ${stated}.`);
