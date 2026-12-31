#!/usr/bin/env node
/**
 * Fetch the three Home Office files the grant rate by nationality mart is built from: the
 * Asy_D02 and Asy_D04 workbooks named in data/raw/manifests/uk_routes.json (so the mart is
 * always on the edition the rest of the site uses) and the asylum summary tables of the same
 * edition, whose Asy_00b sheet the transform must reproduce.
 *
 *   npm run fetch:grantrates
 *
 * Run by hand after a quarterly release; not in refresh-data.yml, because the finding's prose
 * is written by a person. The files are gitignored; their sha256 go into the mart.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { discover, periodParts } from "../lib/govuk-discover.mjs";

const RAW = path.resolve("data/raw/uk_routes");
const manifest = JSON.parse(readFileSync("data/raw/manifests/uk_routes.json", "utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function download(url, fileName, expected) {
  const target = path.join(RAW, fileName);
  if (expected && existsSync(target) && sha256(readFileSync(target)) === expected) {
    console.log(`  held      ${fileName}`);
    return;
  }
  const response = await fetch(url, { headers: { "user-agent": "asylumstats-data-fetch" } });
  if (!response.ok) throw new Error(`${url} returned ${response.status}. Nothing was written for it.`);
  const bytes = Buffer.from(await response.arrayBuffer());
  // xlsx and ods are both ZIP files; a bot check page is not.
  if (bytes.subarray(0, 2).toString("latin1") !== "PK") throw new Error(`${url} is not a spreadsheet`);
  const hash = sha256(bytes);
  if (expected && hash !== expected) {
    throw new Error(`${fileName}: sha256 ${hash} is not the manifest's ${expected}. Run npm run ingest:routes first.`);
  }
  writeFileSync(target, bytes);
  console.log(`  fetched   ${fileName} ${bytes.length} bytes, sha256 ${hash}`);
}

mkdirSync(RAW, { recursive: true });
for (const sourceId of ["asylum_claims", "asylum_outcome_analysis"]) {
  const file = manifest.files.find((entry) => entry.sourceId === sourceId);
  if (!file) throw new Error(`uk_routes manifest has no ${sourceId}`);
  await download(file.sourceUrl, file.fileName, file.fileSha256);
}
const summary = await discover(manifest.landing, "asylum-summary");
const edition = periodParts(summary.fileName).slug;
if (edition !== manifest.periodSlug) {
  throw new Error(`Summary tables are ${edition}, the site is on ${manifest.periodSlug}. Run npm run ingest:routes first.`);
}
await download(summary.url, summary.fileName);
