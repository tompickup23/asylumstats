#!/usr/bin/env node
/**
 * Fetch the English indices of deprivation 2025, File 10 (local authority district
 * summaries, lower tier, v2) from GOV.UK into data/raw/mhclg_iod/.
 *
 * The workbook is not committed (data/raw/mhclg_iod/*.xlsx is gitignored). What the site
 * reads is the extract that scripts/transform/transform-iod.mjs writes to
 * data/canonical/mhclg_iod/, which is committed, so the weekly refresh and a fresh clone
 * never need this download. Run it only to re-extract or to check the extract.
 *
 * The URL and the sha256 come from data/raw/manifests/mhclg_iod.json. A file already on
 * disk with the right hash is left alone. A download whose hash differs is refused and not
 * written: MHCLG reissued File 10 once (v2, 17 November 2025), and a silent swap of the
 * workbook under the same name is exactly what the hash is there to catch.
 *
 *   node scripts/fetch/fetch-iod.mjs
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const manifest = JSON.parse(readFileSync(resolve(ROOT, "data/raw/manifests/mhclg_iod.json"), "utf8"));
const DIR = resolve(ROOT, "data/raw/mhclg_iod");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

mkdirSync(DIR, { recursive: true });
for (const entry of manifest.files) {
  if (!/^[A-Za-z0-9._-]+\.xlsx$/.test(entry.file)) throw new Error(`Refusing file name "${entry.file}".`);
  const url = new URL(entry.sourceUrl);
  if (url.protocol !== "https:" || url.hostname !== "assets.publishing.service.gov.uk") {
    throw new Error(`Refusing to download from ${url.origin}.`);
  }
  const target = resolve(DIR, entry.file);
  if (existsSync(target) && sha256(readFileSync(target)) === entry.sha256) {
    console.log(`${entry.file}: held, sha256 matches the manifest.`);
    continue;
  }
  const response = await fetch(url, { headers: { "user-agent": "asylumstats-data-fetch" } });
  if (!response.ok) throw new Error(`${url} returned ${response.status}.`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const hash = sha256(bytes);
  if (hash !== entry.sha256) {
    throw new Error(
      `${entry.file}: GOV.UK served sha256 ${hash}, the manifest records ${entry.sha256}. Not written. ` +
        "Check the release page change history before updating the manifest."
    );
  }
  writeFileSync(target, bytes);
  console.log(`${entry.file}: downloaded, ${bytes.length} bytes, sha256 matches the manifest.`);
}
