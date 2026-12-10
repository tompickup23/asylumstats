#!/usr/bin/env node
/**
 * Bank the Home Office "Refugee Integration Outcomes (RIO): Employment from 2015 to 2023"
 * data tables.
 *
 * Reads the publication page through the GOV.UK Content API and downloads the three
 * attachments whose titles are listed below, exactly. A missing or retitled attachment
 * stops the fetch: a near match is how a different table gets banked as this one.
 * With --write it records each file's hash in data/raw/manifests/home_office_rio.json,
 * which scripts/transform/transform-rio.mjs checks before reading a cell.
 *
 *   node scripts/fetch/fetch-rio.mjs            # download and print hashes
 *   node scripts/fetch/fetch-rio.mjs --write    # and write the manifest
 *
 * The release is Official Statistics in Development, published once (27 November 2025),
 * with no stated next edition, so the manifest declares no cycle and the freshness audit does not age it.
 */

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RAW_DIR = resolve(ROOT, "data/raw/home_office_rio");
const MANIFEST = resolve(ROOT, "data/raw/manifests/home_office_rio.json");
const PAGE = "https://www.gov.uk/government/publications/refugee-integration-outcomes-rio-employment-from-2015-to-2023";
const TABLES = [
  { id: "employment", title: "How many refugees are in employment: data tables" },
  { id: "hours", title: "How many hours do refugees work: data tables" },
  { id: "earnings", title: "How much do refugees earn from employment: data tables" }
];
const UA = { "user-agent": "asylumstats-data-fetch" };

async function main() {
  const write = process.argv.includes("--write");
  const apiUrl = PAGE.replace("https://www.gov.uk", "https://www.gov.uk/api/content");
  const response = await fetch(apiUrl, { headers: UA });
  if (!response.ok) throw new Error(`${apiUrl} returned ${response.status}.`);
  const page = await response.json();
  const attachments = page.details?.attachments ?? [];
  mkdirSync(RAW_DIR, { recursive: true });

  const files = [];
  for (const table of TABLES) {
    const attachment = attachments.find((item) => item.title === table.title);
    if (!attachment) {
      throw new Error(`"${table.title}" is not on ${PAGE}. Check the page by eye before changing this script.`);
    }
    // Name and URL come from a remote API: a plain .ods name, from GOV.UK's asset host only.
    const file = String(attachment.filename ?? "");
    if (!/^[A-Za-z0-9._-]+\.ods$/.test(file)) throw new Error(`Refusing attachment file name "${file}".`);
    const url = new URL(attachment.url);
    if (url.protocol !== "https:" || url.hostname !== "assets.publishing.service.gov.uk") {
      throw new Error(`Refusing to download from ${url.origin}.`);
    }
    const download = await fetch(url, { headers: UA });
    if (!download.ok) throw new Error(`${url} returned ${download.status}.`);
    const body = Buffer.from(await download.arrayBuffer());
    writeFileSync(resolve(RAW_DIR, file), body);
    const sha256 = createHash("sha256").update(body).digest("hex");
    console.log(`${table.id}: ${file}, ${body.length} bytes, sha256 ${sha256}`);
    files.push({ id: table.id, title: table.title, file, sourceUrl: attachment.url, sizeBytes: body.length, sha256 });
  }

  if (!write) {
    console.log("Dry run: manifest unchanged. Re-run with --write to record these hashes.");
    return;
  }
  const manifest = {
    dataset: "home_office_rio",
    publisher: "Home Office",
    release: page.title,
    releaseDate: String(page.public_updated_at ?? "").slice(0, 10),
    documentType: page.document_type,
    statisticsStatus:
      "Official Statistics in Development (formerly Experimental Statistics), per the release's About this release page, read 10 December 2026. Published on GOV.UK as research and analysis.",
    nextEdition: null,
    landing: PAGE,
    bank: "gov.uk",
    areaTier: "England and Wales (national only)",
    licence: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    retrieved: new Date().toISOString().slice(0, 10),
    fileCount: files.length,
    totalBytes: files.reduce((sum, entry) => sum + entry.sizeBytes, 0),
    files
  };
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Manifest written: ${MANIFEST.replace(`${ROOT}/`, "")}`);
}

await main();
