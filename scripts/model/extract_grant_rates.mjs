/**
 * Asylum grant rates by nationality, from Home Office Asy_D02 (and Asy_D04 for latest outcomes).
 *
 *   npm run ingest:grantrates     (fetch, then this; by hand after each quarterly release)
 *
 * One basis for every reader: main applicants, grants / (grants + refusals), withdrawals and
 * administrative outcomes left out. That is the Home Office's own grant rate and the one
 * initialGrantRate() in src/lib/headline-figures.ts computes. Two windows: the latest four
 * quarters (the rate that leads) and January 2020 to the same quarter (shown beside it).
 *
 * Refuses to write unless the latest year reproduces summary table Asy_00b of the same edition:
 * the total and every nationality it names, on people granted and refused and on the grant rate.
 *
 * Output: src/data/live/grant-rates-nationality.json (committed). After running it, bring the
 * finding's prose into line: tests/grant-rates.test.ts names each sentence that no longer agrees.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import xlsx from "../lib/xlsx.mjs";

const RAW = path.resolve("data/raw/uk_routes");
const OUTPUT = path.resolve("src/data/live/grant-rates-nationality.json");
const POOLED_FROM = 2020;
const MIN_DECISIONS = 50;
const HIGH_PCT = 75;
const LOW_PCT = 25;
/** Percentage points between the two windows before a nationality is named as sharply different. */
const SHARP_POINTS = 20;
const COHORT = { from: 2015, to: 2023 };
/** Rows of the nationality column that are not a nationality. They stay in every total. */
const NOT_A_NATIONALITY = new Set(["Refugee", "Stateless", "Stateless person", "Other and unknown", "Other"]);

const manifest = JSON.parse(readFileSync("data/raw/manifests/uk_routes.json", "utf8"));
const source = (sourceId) => {
  const file = manifest.files.find((entry) => entry.sourceId === sourceId);
  if (!file) throw new Error(`uk_routes manifest has no ${sourceId}`);
  return file;
};
const claims = source("asylum_claims");
const outcome = source("asylum_outcome_analysis");
const summaryFile = claims.fileName.replace("asylum-claims-datasets", "asylum-summary").replace(/\.xlsx$/, "-tables.ods");

function open(fileName, expectedSha) {
  const file = path.join(RAW, fileName);
  if (!existsSync(file)) throw new Error(`${file} is missing: npm run fetch:grantrates`);
  const bytes = readFileSync(file);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (expectedSha && sha256 !== expectedSha) throw new Error(`${fileName}: sha256 is not the manifest's`);
  return { book: xlsx.read(bytes), sha256 };
}
const grid = (book, sheet) => {
  if (!book.Sheets[sheet]) throw new Error(`No sheet ${sheet}`);
  return xlsx.utils.sheet_to_json(book.Sheets[sheet], { header: 1, raw: true, defval: "" });
};
function count(value, where) {
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim() || NaN);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${where}: "${value}" is not a count`);
  return n;
}
const round1 = (n) => Math.round(n * 10) / 10;
const exactPct = (d) => (d.grants / (d.grants + d.refusals)) * 100;
const withRate = (d) => ({ grants: d.grants, refusals: d.refusals, decisions: d.grants + d.refusals, grantRatePct: round1(exactPct(d)) });

// ── Asy_D02 ──
const d02 = open(claims.fileName, claims.fileSha256);
const d02Rows = grid(d02.book, "Data_Asy_D02");
const HEAD = ["Year", "Quarter", "Nationality", "Region", "Case outcome group", "Case outcome", "Age", "Sex", "Applicant type", "UASC", "Decisions"];
if (JSON.stringify(d02Rows[1].slice(0, HEAD.length)) !== JSON.stringify(HEAD)) throw new Error(`Asy_D02 header changed: ${d02Rows[1]}`);

const rows = d02Rows.slice(2).flatMap((r, i) => {
  if (!/^\d{4} Q[1-4]$/.test(String(r[1]))) return [];
  return [{
    year: Number(r[0]), quarter: String(r[1]), nationality: String(r[2]).trim(), region: String(r[3]).trim(),
    group: r[4], age: r[6], sex: r[7], main: r[8] === "Main Applicant", decisions: count(r[10], `Asy_D02 row ${i + 3}`)
  }];
});
const GROUPS = new Set(["Grant of Protection", "Grant of Other Leave", "Refused", "Withdrawn", "Administrative Outcome"]);
const quarters = [...new Set(rows.map((r) => r.quarter))].sort();
const window = quarters.slice(-4);
const lastQuarter = window.at(-1);
const MONTH_END = { 1: "March", 2: "June", 3: "September", 4: "December" };
const MONTH_START = { 1: "January", 2: "April", 3: "July", 4: "October" };
const monthOf = (quarter, names) => `${names[quarter.at(-1)]} ${quarter.slice(0, 4)}`;

function tally(keep) {
  const out = new Map();
  const total = { grants: 0, refusals: 0 };
  for (const r of rows) {
    if (!keep(r)) continue;
    if (!GROUPS.has(r.group)) throw new Error(`Asy_D02: unknown case outcome group "${r.group}"`);
    const side = r.group.startsWith("Grant") ? "grants" : r.group === "Refused" ? "refusals" : null;
    if (!side) continue;
    if (!out.has(r.nationality)) out.set(r.nationality, { region: r.region, grants: 0, refusals: 0 });
    out.get(r.nationality)[side] += r.decisions;
    total[side] += r.decisions;
  }
  return { byNationality: out, total };
}
const inWindow = (r) => window.includes(r.quarter);
const latest = tally((r) => r.main && inWindow(r));
const pooled = tally((r) => r.main && r.year >= POOLED_FROM);
const latestPeople = tally(inWindow);

// ── Reconcile to Asy_00b ──
const summary = open(summaryFile);
const s00b = grid(summary.book, "Asy_00b");
const headAt = s00b.findIndex((r) => r[0] === "Nationality");
const want = ["Grants of protection or other leave", "Refusals", "Grant rate at initial decision (cases)"];
const cols = want.map((label) => s00b[headAt]?.indexOf(label) ?? -1);
if (headAt < 0 || cols.includes(-1)) throw new Error("Asy_00b: header changed");
const edition = `year ending ${monthOf(lastQuarter, MONTH_END)}`;
if (!String(s00b[0][0]).includes(`the ${edition}`)) throw new Error(`Asy_00b is not for the ${edition}: ${s00b[0][0]}`);
let named = 0;
let published = null;
for (const r of s00b.slice(headAt + 1)) {
  const name = String(r[0]).trim();
  if (!name || name === "Other") continue;
  const people = name === "Total" ? latestPeople.total : latestPeople.byNationality.get(name);
  const cases = name === "Total" ? latest.total : latest.byNationality.get(name);
  if (!people || !cases) throw new Error(`Asy_00b: ${name} is not in Asy_D02`);
  const [grants, refusals, rate] = cols.map((c) => r[c]);
  if (people.grants !== grants || people.refusals !== refusals || Math.abs(exactPct(cases) - rate * 100) > 1e-6) {
    throw new Error(`Asy_00b ${name}: ${grants}, ${refusals}, ${rate} against ${people.grants}, ${people.refusals}, ${exactPct(cases) / 100}`);
  }
  if (name === "Total") published = { grants, refusals, grantRatePct: round1(rate * 100) };
  else named += 1;
}
if (!published || named < 10) throw new Error("Asy_00b: too few rows to reconcile");

// ── The table: every nationality with enough decisions in the latest year ──
const isNationality = ([name]) => !NOT_A_NATIONALITY.has(name);
const enough = ([, d]) => d.grants + d.refusals >= MIN_DECISIONS;
const byRate = (a, b) => b.exact - a.exact || a.nationality.localeCompare(b.nationality);
const strip = ({ exact, ...row }) => row;
const table = [...latest.byNationality].filter(isNationality).filter(enough).map(([nationality, d]) => {
  const p = pooled.byNationality.get(nationality);
  return {
    exact: exactPct(d), nationality, region: d.region, ...withRate(d), pooled: withRate(p),
    sharplyDifferent: Math.abs(exactPct(d) - exactPct(p)) >= SHARP_POINTS
  };
}).sort(byRate);
const tooFew = [...pooled.byNationality].filter(isNationality).filter(enough)
  .filter(([name]) => !table.some((row) => row.nationality === name))
  .map(([nationality, p]) => {
    const d = latest.byNationality.get(nationality) ?? { grants: 0, refusals: 0 };
    return { nationality, grants: d.grants, refusals: d.refusals, decisions: d.grants + d.refusals, pooled: withRate(p) };
  }).sort((a, b) => a.nationality.localeCompare(b.nationality));
const notNationalities = [...latest.byNationality].filter((entry) => !isNationality(entry))
  .map(([label, d]) => ({ label, grants: d.grants, refusals: d.refusals }));

// ── Asy_D04: the same claims at initial decision and at latest outcome ──
const d04 = open(outcome.fileName, outcome.fileSha256);
const d04Rows = grid(d04.book, "Data_Asy_D04");
const at = (label) => {
  const i = d04Rows[1].indexOf(label);
  if (i < 0) throw new Error(`Asy_D04: no column "${label}"`);
  return i;
};
const C = {
  year: at("Year of Claim"), nationality: at("Nationality"),
  initial: [at("Initial: Grants of Protection"), at("Initial: Grants of Other Leave"), at("Initial: Refusals")],
  latest: [at("Latest: Grants of Protection"), at("Latest: Grants of Other Leave"), at("Latest: Refusals")]
};
const notes = grid(d04.book, "Notes").map((r) => r.join(" ").trim());
const asAt = notes.map((n) => /latest case outcomes on asylum claims as at (\w+ \d{4})/.exec(n)?.[1]).find(Boolean);
if (!asAt) throw new Error("Asy_D04: no 'as at' note");
const emptyCohort = () => ({ initial: { grants: 0, refusals: 0 }, latest: { grants: 0, refusals: 0 } });
const cohort = new Map();
const cohortTotal = emptyCohort();
d04Rows.slice(2).forEach((r, i) => {
  const year = Number(r[C.year]);
  if (!(year >= COHORT.from && year <= COHORT.to)) return;
  const name = String(r[C.nationality]).trim();
  if (/^Total/.test(name)) throw new Error("Asy_D04: a total row would be counted twice");
  if (!cohort.has(name)) cohort.set(name, emptyCohort());
  for (const target of [cohort.get(name), cohortTotal]) {
    for (const stage of ["initial", "latest"]) {
      const [prot, other, refused] = C[stage].map((c) => count(r[c], `Asy_D04 row ${i + 3}`));
      target[stage].grants += prot + other;
      target[stage].refusals += refused;
    }
  }
});
const outcomeRow = (d) => {
  const initial = withRate(d.initial);
  const end = withRate(d.latest);
  return { initial, latest: end, changePoints: round1(exactPct(d.latest) - exactPct(d.initial)) };
};
const outcomeRows = [...cohort].filter(isNationality)
  .filter(([, d]) => [d.initial, d.latest].every((s) => s.grants + s.refusals >= MIN_DECISIONS))
  .map(([nationality, d]) => ({ nationality, ...outcomeRow(d) }))
  .sort((a, b) => b.latest.grantRatePct - a.latest.grantRatePct || a.nationality.localeCompare(b.nationality));
const rises = [...cohort].filter(([name]) => outcomeRows.some((row) => row.nationality === name))
  .map(([, d]) => exactPct(d.latest) - exactPct(d.initial)).filter((change) => change > 0);

// ── Every initial decision since 2001, dependants and withdrawals included. No page reads this:
// it is the weighting scripts/model/integrate_asylum_ethnicity.mjs expects. ──
const all = new Map();
for (const r of rows) {
  if (!isNationality([r.nationality]) || /^Total/.test(r.nationality)) continue;
  // Rows before 2009 carry age and sex totals only; later rows are fully split.
  if (r.year < 2009 && (r.age !== "Total (pre-2009)" || r.sex !== "Total (pre-2009)")) continue;
  if (!all.has(r.nationality)) all.set(r.nationality, { region: r.region, total: 0, grants: 0, refusals: 0 });
  const d = all.get(r.nationality);
  d.total += r.decisions;
  if (r.group.startsWith("Grant")) d.grants += r.decisions;
  if (r.group === "Refused") d.refusals += r.decisions;
}
const volumeRanking = [...all].map(([nationality, d]) => ({
  nationality, region: d.region, totalDecisions: d.total, grants: d.grants, refusals: d.refusals,
  grantRatePct: d.grants + d.refusals > 0 ? round1(exactPct(d)) : null
})).sort((a, b) => b.totalDecisions - a.totalDecisions).slice(0, 50);

const output = {
  $note: "Built by scripts/model/extract_grant_rates.mjs. Never edit by hand.",
  source: {
    publisher: "Home Office", title: "Immigration system statistics", edition, published: manifest.releaseDate,
    releasePage: manifest.releasePage, dataTables: manifest.landing,
    table: "Asy_D02", tableTitle: "Asylum initial decisions", url: claims.sourceUrl, sha256: d02.sha256
  },
  basis: "Main applicants. Grants of protection or other leave, divided by those grants plus refusals. Withdrawn claims and administrative outcomes are left out.",
  minDecisions: MIN_DECISIONS,
  thresholds: { highPct: HIGH_PCT, lowPct: LOW_PCT, sharpPoints: SHARP_POINTS },
  latestYear: { label: edition, from: monthOf(window[0], MONTH_START), to: monthOf(lastQuarter, MONTH_END), quarters: window, ...withRate(latest.total) },
  pooledPeriod: { label: `January ${POOLED_FROM} to ${monthOf(lastQuarter, MONTH_END)}`, ...withRate(pooled.total) },
  reconciliation: { table: "Asy_00b", file: summaryFile, sha256: summary.sha256, nationalitiesChecked: named, peopleGranted: published.grants, peopleRefused: published.refusals, grantRatePct: published.grantRatePct },
  summary: {
    nationalities: table.length,
    highGrantRateNationalities: table.filter((row) => row.exact >= HIGH_PCT).length,
    lowGrantRateNationalities: table.filter((row) => row.exact < LOW_PCT).length,
    noGrantNationalities: table.filter((row) => row.grants === 0).length
  },
  table: table.map(strip),
  tooFewInLatestYear: tooFew,
  notNationalities,
  outcomeAnalysis: {
    table: "Asy_D04", tableTitle: "Outcome analysis of asylum claims", edition, url: outcome.sourceUrl, sha256: d04.sha256,
    claimYears: `${COHORT.from} to ${COHORT.to}`, asAt, minDecisions: MIN_DECISIONS,
    total: outcomeRow(cohortTotal), nationalitiesThatRise: rises.length,
    averageRisePoints: round1(rises.reduce((sum, change) => sum + change, 0) / rises.length),
    rows: outcomeRows
  },
  volumeRanking
};
writeFileSync(OUTPUT, `${JSON.stringify(output, null, 2)}\n`, "utf8");

const line = (row) => `  ${row.nationality}: ${row.grantRatePct}% (${row.grants} of ${row.decisions}); pooled ${row.pooled.grantRatePct}%`;
console.log(`Asy_00b reproduced: total ${published.grantRatePct}% and ${named} nationalities.`);
console.log(`${edition}: ${latest.total.grants} grants, ${latest.total.refusals} refusals of main applicants.`);
console.log(`${table.length} nationalities with ${MIN_DECISIONS} or more decisions.`);
console.log(`\n${HIGH_PCT}% or more granted: ${output.summary.highGrantRateNationalities}`);
table.filter((row) => row.exact >= HIGH_PCT).forEach((row) => console.log(line(row)));
console.log(`\nUnder ${LOW_PCT}% granted: ${output.summary.lowGrantRateNationalities}`);
table.filter((row) => row.exact < LOW_PCT).forEach((row) => console.log(line(row)));
console.log(`\n${SHARP_POINTS} points or more from the pooled rate:`);
table.filter((row) => row.sharplyDifferent).forEach((row) => console.log(line(row)));
console.log(`\nOutput: ${OUTPUT}`);
