#!/usr/bin/env node
/**
 * Nationality coverage audit: how many labels each series of the nationality mart holds, and
 * whether the mart is on the edition the routes manifest says was fetched.
 *
 * The area coverage audit measures datasets against the 361 council spine. Nationalities have
 * no spine: each Home Office sheet lists only the nationalities with a row. So this records the
 * number of labels per series and fails when one falls by more than a tenth, which is what a
 * dropped sheet, a renamed column or a half-read workbook looks like. It also compares the
 * mart's edition with the one in data/raw/manifests/uk_routes.json: a mart left behind by a
 * refresh (older than the manifest) is a warning, because the refresh job has already ended red
 * for it and the deploy of everything else must go on; any other difference fails.
 *
 *   node scripts/audit/nationality-coverage.mjs           # report and write the manifest
 *   node scripts/audit/nationality-coverage.mjs --check   # fail on a regression, write nothing
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = resolve(ROOT, "data/marts/_coverage/nationality-coverage.json");
const checkOnly = process.argv.includes("--check");
const read = (file) => JSON.parse(readFileSync(resolve(ROOT, file), "utf8"));

const mart = read("data/marts/nationalities/asylum-nationalities.json");
const routes = read("data/raw/manifests/uk_routes.json");
const problems = [];

const fetched = String(routes.release ?? "").replace(/^Immigration system statistics, /, "").toLowerCase();
if (mart.release.edition.toLowerCase() !== fetched) {
  const message = `The mart is "${mart.release.edition}" and the routes manifest is "${routes.release}". Run "npm run transform:nationalities".`;
  // A mart on an OLDER edition is what a refresh leaves when the transform refused a new
  // workbook: the refresh job ends red for it, and the pages name the edition they hold. It
  // must not also fail the deploy of everything else, so here it is a warning. Any other
  // disagreement (a mart newer than the manifest, or one release date under two names) fails.
  if (String(mart.release.releaseDate) < String(routes.releaseDate)) console.log(`::warning::${message}`);
  else problems.push(message);
}

const series = Object.entries(mart.series).map(([id, s]) => ({
  id,
  table: s.table,
  keyedBy: s.keyedBy,
  labels: Object.keys(s.rows).length,
  firstPeriod: String(s.periods[0]),
  lastPeriod: String(s.recentPeriods.at(-1)),
  measures: s.measures.length
}));
const manifest = {
  // No generatedAt and no edition: either would churn the file on every refresh.
  note: "Labels per series in data/marts/nationalities/asylum-nationalities.json. Regenerate with: node scripts/audit/nationality-coverage.mjs",
  labels: mart.nationalities.length,
  labelsNamingACountry: mart.nationalities.filter((n) => n.namesCountry).length,
  series: series.map(({ lastPeriod, ...rest }) => rest)
};

console.log(`Nationality mart: ${mart.release.edition}, ${manifest.labels} labels (${manifest.labelsNamingACountry} name a country).`);
for (const s of series) console.log(`  ${s.table.padEnd(9)} ${s.id.padEnd(24)} ${String(s.labels).padStart(4)} labels  ${s.firstPeriod} to ${s.lastPeriod}`);

if (existsSync(OUT)) {
  const previous = read("data/marts/_coverage/nationality-coverage.json");
  for (const before of previous.series) {
    const now = series.find((s) => s.id === before.id);
    if (!now) problems.push(`Series "${before.id}" (${before.table}) is no longer in the mart.`);
    else if (now.labels < before.labels * 0.9) problems.push(`${before.table}: ${now.labels} labels, down from ${before.labels}.`);
    else if (now.firstPeriod !== before.firstPeriod) problems.push(`${before.table}: now starts ${now.firstPeriod}, was ${before.firstPeriod}.`);
  }
} else if (checkOnly) {
  problems.push("No recorded coverage to check against. Run without --check first.");
}

if (problems.length) {
  console.error(`\n${problems.join("\n")}`);
  process.exit(1);
}
if (!checkOnly) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Wrote ${OUT.replace(`${ROOT}/`, "")}`);
}
