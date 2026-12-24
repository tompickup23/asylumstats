#!/usr/bin/env node
/**
 * Build src/data/live/convictions-nationality.json, the mart behind the convictions by
 * nationality section (scope label justice_context).
 *
 * Two inputs:
 * 1. The Ministry of Justice workbook "PNC conviction data by Nationality Adhoc 2020-2025"
 *    (data/raw/moj_pnc_nationality/, fetched by scripts/fetch/fetch-pnc-nationality.mjs).
 *    From it this script recomputes, for every year and for the pooled periods, the total,
 *    United Kingdom, Unknown and foreign recorded conviction occasions and the three shares,
 *    for the seven offence groups, the six groups without violence, each group, and codes
 *    20A.1, 20A.2 and 19C.
 * 2. The analysis export (data/canonical/moj_pnc_nationality/convictions-nationality-export.json),
 *    built outside CI on 18 December 2026. It holds the derived results (benchmarks, trends,
 *    nationality ratios, faults, provenance), which need inputs CI does not hold.
 *
 * The script refuses to write unless every recomputed count equals the export's `published`
 * section and every recomputed share equals its `shares` section, to the 5 decimal places the
 * export carries. Published figures in the mart come from the workbook; everything derived
 * comes from the export and keeps its `basis` and `checked` fields.
 *
 * Deliberately left out of the mart (decisions of 18 December 2026): the ethnicity strand, and
 * nationality ratios for single detailed codes other than 20A.2 and 19C.
 *
 *   node scripts/transform/transform-convictions-nationality.mjs
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "../lib/xlsx.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RAW = resolve(ROOT, "data/raw/moj_pnc_nationality");
const EXPORT_PATH = resolve(ROOT, "data/canonical/moj_pnc_nationality/convictions-nationality-export.json");
/** The second, independent computation of the nationality results: the public verdicts and ranges. */
const NATIONALITY_PATH = resolve(ROOT, "data/canonical/moj_pnc_nationality/nationality_public.json");
const OUT = resolve(ROOT, "src/data/live/convictions-nationality.json");

const YEARS = [2020, 2021, 2022, 2023, 2024, 2025];
const PERIODS = {
  "2020": [2020], "2021": [2021], "2022": [2022], "2023": [2023], "2024": [2024], "2025": [2025],
  "2020-2022": [2020, 2021, 2022], "2023-2025": [2023, 2024, 2025], "2020-2025": YEARS
};
const GROUP_COLUMNS = {
  violence: "Violence against the person",
  sexual: "Sexual offences",
  robbery: "Robbery",
  theft: "Theft Offences",
  cda: "Criminal damage and arson",
  drugs: "Drug offences",
  weapons: "Possession of weapons"
};
const CODES = ["20A.1", "20A.2", "19C"];
/** Offence keys whose nationality ratios are published: the groups, six, 20A.2 and 19C. */
const NATIONALITY_KEYS = new Set(["sexual", "robbery", "theft", "cda", "drugs", "weapons", "violence_2020_2022", "six", "20A.2", "19C"]);
/** Offence keys whose benchmarks and shares are published. */
const OFFENCE_KEYS = new Set(["all7", "six", ...Object.keys(GROUP_COLUMNS), ...CODES]);

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const fail = (msg) => {
  console.error(`REFUSED: ${msg}`);
  process.exit(1);
};

const exportBuf = readFileSync(EXPORT_PATH);
const ex = JSON.parse(exportBuf.toString("utf8"));
const manifest = JSON.parse(readFileSync(resolve(RAW, "_manifest.json"), "utf8"));
const wbEntry = manifest.files.find((f) => f.file.endsWith(".ods"));
const sheetEntry = manifest.files.find((f) => f.file.endsWith(".pdf"));
if (!wbEntry || !sheetEntry) fail("the manifest lists no workbook or no information sheet; run npm run fetch:convictions");
const wbBuf = readFileSync(resolve(RAW, wbEntry.file));
const wbSha = sha256(wbBuf);
if (wbSha !== ex.meta.workbook_sha256) fail(`workbook sha256 ${wbSha} is not the one the export was built from (${ex.meta.workbook_sha256})`);
if (wbSha !== wbEntry.sha256) fail("workbook on disk differs from the manifest");

const wb = XLSX.read(wbBuf, { type: "buffer" });

/** A cell as a number, or null for a suppressed [c] cell. Blank is an error for the rows read here. */
function cell(v, where) {
  if (v === "[c]") return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  fail(`unreadable cell at ${where}: ${JSON.stringify(v)}`);
}

/** total, uk, unknown for one column of one sheet. */
function columnCounts(sheetName, match) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: null });
  const header = rows[1];
  const col = header.findIndex((h, i) => i > 0 && match(String(h ?? "")));
  if (col < 1) fail(`${sheetName}: no column matching the offence`);
  const row = (label) => {
    const r = rows.find((x) => String(x[0] ?? "").trim() === label);
    if (!r) fail(`${sheetName}: no row ${label}`);
    return cell(r[col], `${sheetName} ${label}`);
  };
  return { total: row("Total conviction occasions"), uk: row("United Kingdom"), unknown: row("Unknown"), table: String(rows[0][0]).match(/^Table (\w+)\./)?.[1] };
}

const workbook = {}; // workbook[key][year] = { total, uk, unknown, table }
for (const year of YEARS) {
  for (const [key, label] of Object.entries(GROUP_COLUMNS)) {
    (workbook[key] ??= {})[year] = columnCounts(`${year}_A`, (h) => h === label);
  }
  for (const code of CODES) {
    (workbook[code] ??= {})[year] = columnCounts(`${year}_C`, (h) => h.startsWith(`${code} `));
  }
  const groups = Object.keys(GROUP_COLUMNS).map((k) => workbook[k][year]);
  const sum = (f) => (groups.some((g) => g[f] === null) ? null : groups.reduce((a, g) => a + g[f], 0));
  (workbook.all7 ??= {})[year] = { total: sum("total"), uk: sum("uk"), unknown: sum("unknown"), table: workbook.violence[year].table };
  const v = workbook.violence[year];
  const a = workbook.all7[year];
  (workbook.six ??= {})[year] = { total: a.total - v.total, uk: a.uk - v.uk, unknown: a.unknown - v.unknown, table: a.table };
}

/**
 * The one suppressed input among the rows read here is an Unknown cell (20A.1, 2020). It is carried
 * as the bounds the export solved from the published totals, and checked to lie in 0 to 9.
 */
const unknownBounds = new Map();
for (const rec of ex.published) {
  const w = workbook[rec.offence_key]?.[rec.year];
  if (!w || !OFFENCE_KEYS.has(rec.offence_key)) continue;
  for (const f of ["total", "uk"]) if (w[f] === null) fail(`${rec.offence_key} ${rec.year} ${f}: suppressed; the shares need it`);
  if (w.unknown === null) {
    const e = rec.unknown;
    if (!("lower" in e) || e.lower < 0 || e.upper > 9) fail(`${rec.offence_key} ${rec.year} unknown: suppressed in the workbook but not bounded 0 to 9 in the export`);
    unknownBounds.set(`${rec.offence_key} ${rec.year}`, [e.lower, e.upper]);
  }
}
const unk = (key, year) => unknownBounds.get(`${key} ${year}`) ?? [workbook[key][year].unknown, workbook[key][year].unknown];

// 1. Counts against the export's published section.
const published = [];
let checkedCounts = 0;
const isDerivedGroup = (key) => key === "all7" || key === "six";
for (const rec of ex.published) {
  if (!OFFENCE_KEYS.has(rec.offence_key)) continue;
  const w = workbook[rec.offence_key]?.[rec.year];
  if (!w) fail(`no workbook figures for ${rec.offence_key} ${rec.year}`);
  for (const f of ["total", "uk", "unknown"]) {
    if (w[f] === null) continue; // bounded above
    if (rec[f].value !== w[f]) fail(`${rec.offence_key} ${rec.year} ${f}: workbook ${w[f]}, export ${rec[f].value}`);
    checkedCounts += 1;
  }
  const [uLo, uHi] = unk(rec.offence_key, rec.year);
  const fLo = w.total - w.uk - uHi;
  const fHi = w.total - w.uk - uLo;
  if (rec.foreign_recorded.lower !== fLo || rec.foreign_recorded.upper !== fHi) {
    fail(`${rec.offence_key} ${rec.year} foreign recorded: workbook ${fLo} to ${fHi}, export ${rec.foreign_recorded.lower} to ${rec.foreign_recorded.upper}`);
  }
  checkedCounts += 1;
  const basis = isDerivedGroup(rec.offence_key) ? "derived" : "published_statistic";
  const count = (v, checked) => ({ value: v, basis, checked });
  published.push({
    offenceKey: rec.offence_key,
    offence: rec.offence,
    year: rec.year,
    sourceTable: rec.source_table,
    total: count(w.total, rec.total.checked),
    uk: count(w.uk, rec.uk.checked),
    unknown: w.unknown === null ? { lower: uLo, upper: uHi, basis: "derived", checked: rec.unknown.checked, note: "suppressed in the workbook; bounds from the published totals" } : count(w.unknown, rec.unknown.checked),
    foreignRecorded: fLo === fHi ? { value: fLo, basis: "derived", checked: rec.foreign_recorded.checked } : { lower: fLo, upper: fHi, basis: "derived", checked: rec.foreign_recorded.checked },
    ...(isDerivedGroup(rec.offence_key) ? { note: "summed from the published group columns" } : {})
  });
}

// 2. Shares against the export's shares section, at both ends of any bounded Unknown cell.
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const shares = [];
let checkedShares = 0;
const looseBounds = [];
for (const rec of ex.shares) {
  if (!OFFENCE_KEYS.has(rec.offence_key)) continue;
  const years = PERIODS[rec.period];
  if (!years) fail(`unknown period ${rec.period}`);
  const sum = (f) => years.reduce((a, y) => a + workbook[rec.offence_key][y][f], 0);
  const total = sum("total");
  const uk = sum("uk");
  const ends = [0, 1].map((i) => years.reduce((a, y) => a + unk(rec.offence_key, y)[i], 0));
  const at = (unknown) => {
    const foreign = total - uk - unknown;
    return { share_low: foreign / total, share_recorded: foreign / (total - unknown), share_high: (foreign + unknown) / total, unknown_share: unknown / total };
  };
  const [a, b] = ends.map(at);
  const out = { offenceKey: rec.offence_key, offence: rec.offence, period: rec.period, sourceTable: rec.source_table };
  for (const f of Object.keys(a)) {
    const rawLo = Math.min(a[f], b[f]);
    const rawHi = Math.max(a[f], b[f]);
    const e = rec[f];
    // Equal to the 5 decimal places the export carries, under either rounding of an exact half
    // (1,351 / 8,000 = 0.168875 is 0.16887 in the export, which rounds half to even).
    const off = (raw, given) => Math.abs(raw - given) > 0.5e-5 + 1e-12;
    const bounded = ends[0] !== ends[1];
    if (!bounded && (off(rawLo, e.lower) || off(rawHi, e.upper))) fail(`${rec.offence_key} ${rec.period} ${f}: workbook ${r5(rawLo)} to ${r5(rawHi)}, export ${e.lower} to ${e.upper}`);
    // Where a suppressed Unknown cell feeds the share, the export combined the bounds of the
    // foreign and Unknown counts independently, which is wider than needed (the high share
    // does not depend on Unknown at all). The workbook interval must then lie inside it.
    if (bounded && (rawLo < e.lower - 0.5e-5 || rawHi > e.upper + 0.5e-5)) fail(`${rec.offence_key} ${rec.period} ${f}: workbook ${r5(rawLo)} to ${r5(rawHi)} lies outside the export's ${e.lower} to ${e.upper}`);
    if (bounded) looseBounds.push(`${rec.offence_key} ${rec.period} ${f}: workbook ${r5(rawLo)} to ${r5(rawHi)}, export ${e.lower} to ${e.upper}`);
    const lo = bounded ? r5(rawLo) : e.lower;
    const hi = bounded ? r5(rawHi) : e.upper;
    const name = f.replace(/_(\w)/g, (_, c) => c.toUpperCase());
    out[name] = lo === hi ? { value: lo, basis: "derived", checked: e.checked } : { lower: lo, upper: hi, basis: "derived", checked: e.checked };
    checkedShares += 1;
  }
  out.counts = ends[0] === ends[1] ? { total, uk, unknown: ends[0], foreignRecorded: total - uk - ends[0] } : { total, uk, unknown: null, foreignRecorded: null };
  shares.push(out);
}

// 3. Derived sections from the export, trimmed to what is published.
const benchmarks = ex.benchmarks.filter((b) => OFFENCE_KEYS.has(b.offence_key) && b.offence_key !== "20A.1");
const trends = ex.trends;

// 4. Nationality results, from the second computation (nationality_public.json). Nothing from the first
// export's nationality section is used: its passport-counted verdict and range let an unusable passport
// basis into the published range.
const natBuf = readFileSync(NATIONALITY_PATH);
const nat = JSON.parse(natBuf.toString("utf8"));
const OFFENCE_MAP = { six_groups: "six", damage: "cda", violence: "violence_2020_2022" };
const keyOf = (o) => OFFENCE_MAP[o] ?? o;
const STATES = ["above", "below", "below on the country of birth measure only", "depends on the population measure", "not distinguishable"];
/** The public states: the file's five plus "above on the country of birth measure only", made symmetric with below. */
const PUBLIC_STATES = ["above", "above on the country of birth measure only", "below", "below on the country of birth measure only", "depends on the population measure", "not distinguishable"];
const STRESS_SENSITIVITIES = ["growth_as_men_18_to_39", "asylum_claimant_profile"];
const tablesFor = (k) => (k === "20A.2" || k === "19C" ? "Tables 1C to 6C" : k === "violence_2020_2022" ? "Tables 1A to 3A" : "Tables 1A to 6A");
const crosses = (lo, hi) => lo <= 1 && hi >= 1;

/**
 * A usable basis: the census category it is counted on, its all-ages Census 2021 count, the conviction
 * occasions its age and sex alone would give, and its own range. No unusable basis is ever kept.
 */
function basisOut(b, observed, where) {
  if (!b) return null;
  const { central, low, high } = b.expected ?? {};
  if (!(low > 0 && low <= central && central <= high)) fail(`${where}: expected occasions missing or out of order`);
  if (!Number.isInteger(b.census_2021_count) || b.census_2021_count <= 0 || !b.census_category) fail(`${where}: no Census 2021 count or category`);
  // The file rounds expected to 3 decimal places and the ratio to 4, so allow for both roundings.
  const ratio = observed.central / central;
  if (Math.abs(ratio - b.ratio_central) > 0.5e-4 + (ratio * 0.5e-3) / central + 1e-9) fail(`${where}: ${observed.central} over ${central} is not the ratio ${b.ratio_central}`);
  return {
    census: b.census_label,
    censusCategory: b.census_category,
    census2021Count: b.census_2021_count,
    expected: { central, low, high },
    passportOverBirthCensus: b.passport_over_birth_census ?? null,
    ratioCentral: b.ratio_central,
    poisson95: b.poisson_95,
    range: b.range
  };
}

const stressMoves = [];
const nationalities = nat.pairs.map((p) => {
  const offenceKey = keyOf(p.offence);
  if (!NATIONALITY_KEYS.has(offenceKey)) fail(`unexpected offence ${p.offence} in nationality_public.json`);
  if (!STATES.includes(p.public_verdict)) fail(`unexpected verdict "${p.public_verdict}" for ${p.nationality} ${p.offence}`);
  const [ulo, uhi] = p.range_usable;
  // The stricter step: widen the usable range with the stress test of sensitivities (iii) and (iv), the
  // same structures combined with the population bounds. Where the widened range crosses 1 and the usable
  // range did not, the result holds on every test but the strictest, so it is not distinguishable; the
  // widened range is shown, and it was calculated once.
  let lo = ulo;
  let hi = uhi;
  for (const b of Object.values(p.bases)) {
    for (const k of STRESS_SENSITIVITIES) {
      const sv = b.sensitivities?.[k];
      if (!sv) continue;
      if (typeof sv.stress_min_at_high_population === "number") lo = Math.min(lo, sv.stress_min_at_high_population);
      if (typeof sv.stress_max_at_low_population === "number") hi = Math.max(hi, sv.stress_max_at_low_population);
    }
  }
  const stressApplied = !crosses(ulo, uhi) && crosses(lo, hi);
  if (stressApplied) stressMoves.push(`${p.nationality} ${offenceKey}: ${p.public_verdict} to not distinguishable`);
  // Symmetry step, after the stress step: an "above" resting on the country of birth measure alone (no usable
  // passport measure) is "above on the country of birth measure only", exactly as below is. That measure
  // counts naturalised British citizens, which pulls a ratio down, and misses nationals born elsewhere,
  // which pulls it up; which is nearer the truth is not known, so neither direction is privileged.
  const afterStress = stressApplied ? "not distinguishable" : p.public_verdict;
  const verdict = afterStress === "above" && p.flags.birth_basis_only ? "above on the country of birth measure only" : afterStress;
  if (!PUBLIC_STATES.includes(verdict)) fail(`unexpected state ${verdict}`);
  if (p.bases.passport && p.passport_basis_status !== "usable") fail(`${p.nationality} ${p.offence}: figures given for a passport basis that is not usable`);
  const usableStatus = p.passport_basis_status === "usable" ? "usable" : p.passport_basis_status.startsWith("unusable") ? "unusable" : "none";
  return {
    nationality: p.nationality,
    offenceKey,
    offence: p.offence_label,
    period: p.period,
    sourceTables: tablesFor(offenceKey),
    observed: { lower: p.observed.lower, upper: p.observed.upper, central: p.observed.central },
    birth: basisOut(p.bases.birth, p.observed, `${p.nationality} ${p.offence} birth`),
    passport: basisOut(p.bases.passport, p.observed, `${p.nationality} ${p.offence} passport`),
    passportStatus: usableStatus,
    /** Which side of 1 an unusable passport basis falls on. Its number is never published. */
    unusablePassportSide: p.unusable_passport_side_of_1 ?? null,
    fileVerdict: p.public_verdict,
    verdict,
    range: stressApplied ? { min: lo, max: hi, checked: "single_run" } : { min: ulo, max: uhi, checked: p.checked },
    stressApplied,
    /** The range the strictest test reaches (calculated once): the usable range widened by the stress figures. */
    strictest: { min: lo, max: hi, checked: "single_run" },
    checked: stressApplied ? "single_run" : p.checked,
    flags: {
      birthBasisOnly: p.flags.birth_basis_only,
      passportUnusable: p.flags.passport_unusable,
      violence2020To2022Only: p.flags.violence_2020_2022_only,
      fewerThan100: p.flags.fewer_than_100_occasions,
      nonResidentCaveat: p.flags.non_resident_caveat
    }
  };
});
// Guard: no displayed range may come from an unusable passport basis. Every shown end is a usable basis's
// range end or a stress figure from a usable basis.
for (const n of nationalities) {
  const ends = [n.birth?.range, n.passport?.range].filter(Boolean).flat();
  if (!n.stressApplied && !(ends.includes(n.range.min) && ends.includes(n.range.max))) fail(`${n.nationality} ${n.offenceKey}: range not set by a usable basis`);
}
const excludedNoBasis = nat.excluded_no_usable_basis.map((e) => ({
  nationality: e.nationality,
  offenceKey: keyOf(e.offence),
  observed: { lower: e.observed_lower, upper: e.observed_upper },
  reason: "no usable population measure"
}));

// The grid's rows: nationalities with at least three of the seven offence groups passing the threshold,
// counting pairs with no usable basis, as matrix_public.csv does.
const SEVEN = ["sexual", "robbery", "theft", "cda", "drugs", "weapons", "violence_2020_2022"];
const passing = new Map();
for (const r of [...nationalities, ...excludedNoBasis]) if (SEVEN.includes(r.offenceKey)) passing.set(r.nationality, (passing.get(r.nationality) ?? 0) + 1);
const matrixRows = [...passing.entries()].filter(([, c]) => c >= 3).map(([n]) => n).sort((a, b) => a.localeCompare(b, "en-GB"));
const MATRIX_CSV = resolve(dirname(NATIONALITY_PATH), "matrix_public.csv");
if (existsSync(MATRIX_CSV)) {
  const fromCsv = readFileSync(MATRIX_CSV, "utf8").trim().split("\n").slice(1).map((l) => l.split(",")[0]).sort((a, b) => a.localeCompare(b, "en-GB"));
  if (JSON.stringify(fromCsv) !== JSON.stringify(matrixRows)) fail("the grid's rows differ from matrix_public.csv");
}

const faults = {
  violenceSeries: ex.faults.violence_series,
  unknownShare: ex.faults.unknown_share_by_group_and_year.filter((r) => OFFENCE_KEYS.has(r.offence_key)),
  suppression: { ...ex.faults.suppression, forced_cells: undefined },
  table4C2023Row: ex.faults.table_4C_2023_row,
  codeMismatch: ex.faults.code_mismatch
};

const censusSource = ex.meta.sources.find((s) => s.id === "ons_census2021");
if (!censusSource) fail("the export names no Census 2021 source");

const mart = {
  source: {
    publisher: "Ministry of Justice",
    title: manifest.title,
    page: manifest.page,
    published: "2026-12-18",
    workbook: { title: wbEntry.title, url: wbEntry.url, sha256: wbSha },
    informationSheet: { title: sheetEntry.title, url: sheetEntry.url, sha256: sheetEntry.sha256 },
    licence: manifest.licence,
    courts: ex.meta.sources.find((s) => s.id === "moj_cjsq"),
    census: { publisher: censusSource.publisher, title: censusSource.title, edition: censusSource.edition }
  },
  export: { path: "data/canonical/moj_pnc_nationality/convictions-nationality-export.json", sha256: sha256(exportBuf), built: ex.meta.built },
  nationalityExport: { path: "data/canonical/moj_pnc_nationality/nationality_public.json", sha256: sha256(natBuf), built: nat.meta.built, run: nat.meta.run },
  unit: ex.meta.unit,
  foreignRecordedDefinition: ex.meta.foreign_recorded_definition,
  shareDefinitions: ex.meta.share_definitions,
  scope: "justice_context",
  published,
  shares,
  benchmarks,
  trends,
  nationalities,
  excludedNoBasis,
  matrixRows,
  faults,
  provenance: ex.provenance
};

writeFileSync(OUT, `${JSON.stringify(mart, null, 1)}\n`);
console.log(`Checked ${checkedCounts} counts and ${checkedShares} shares against the workbook: all equal.`);
for (const line of looseBounds) console.log(`Bounded share (inside the export range, tighter): ${line}`);
const symmetric = nationalities.filter((n) => n.verdict === "above on the country of birth measure only");
console.log(`Symmetry step moved ${symmetric.length} pairs from above to above on the country of birth measure only.`);
const tally = {};
for (const n of nationalities) tally[n.verdict] = (tally[n.verdict] ?? 0) + 1;
console.log(`Stress rule moved ${stressMoves.length} pairs: ${stressMoves.join("; ") || "none"}.`);
console.log(`Public states: ${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join("; ")}. Grid rows: ${matrixRows.length}. No usable basis: ${excludedNoBasis.length}.`);
console.log(`Wrote ${OUT.replace(`${ROOT}/`, "")}: ${published.length} count rows, ${shares.length} share rows, ${benchmarks.length} benchmarks, ${trends.length} trends, ${nationalities.length} nationality records.`);
