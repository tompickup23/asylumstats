#!/usr/bin/env node
/**
 * Fetch the Ministry of Justice release "PNC conviction data by Nationality Adhoc 2020-2025"
 * (published 18 December 2026) from GOV.UK: the ODS data tables and the information sheet.
 *
 * Attachments are read from the GOV.UK Content API, not scraped off the page. Files go to
 * data/raw/moj_pnc_nationality/ (gitignored); _manifest.json beside them is tracked and records,
 * for each file, the attachment title as published, its URL, byte size and sha256, and the
 * page's last public update. The transform refuses a workbook whose sha256 differs from the one
 * the analysis export was built from, so a silent republication cannot slip through.
 *
 *   node scripts/fetch/fetch-pnc-nationality.mjs           # fetch anything missing
 *   node scripts/fetch/fetch-pnc-nationality.mjs --force   # fetch again
 *
 * Licence, as the sources state it: the information sheet carries "© Crown copyright"; the
 * GOV.UK page states its content is available under the Open Government Licence v3.0, except
 * where otherwise stated. The workbook carries no licence statement.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = resolve(ROOT, "data/raw/moj_pnc_nationality");
const PATH = "/government/publications/pnc-conviction-data-by-nationality-adhoc-2020-2025";
const API = `https://www.gov.uk/api/content${PATH}`;
const UA = "asylumstats.co.uk data harvester (+https://asylumstats.co.uk)";
const KEEP = /\.(ods|pdf)$/i;
const force = process.argv.includes("--force");

async function get(url, asJson = false) {
  const res = await fetch(url, { headers: { "user-agent": UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return asJson ? res.json() : Buffer.from(await res.arrayBuffer());
}

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

async function main() {
  mkdirSync(OUT, { recursive: true });
  const page = await get(API, true);
  const attachments = (page.details?.attachments ?? []).filter((a) => KEEP.test(a.url ?? ""));
  if (attachments.length === 0) throw new Error("No ODS or PDF attachment on the GOV.UK page");

  const files = [];
  for (const a of attachments) {
    const name = a.url.split("/").pop();
    const dest = resolve(OUT, name);
    let buf;
    if (!force && existsSync(dest)) {
      buf = readFileSync(dest);
    } else {
      buf = await get(a.url);
      writeFileSync(dest, buf);
    }
    files.push({ file: name, title: a.title, url: a.url, contentType: a.content_type, bytes: buf.length, sha256: sha256(buf) });
    console.log(`${name}  ${buf.length} bytes  ${sha256(buf)}`);
  }

  const manifest = {
    publisher: "Ministry of Justice",
    title: page.title,
    page: `https://www.gov.uk${PATH}`,
    publicUpdatedAt: page.public_updated_at ?? null,
    licence:
      "Information sheet: © Crown copyright. GOV.UK page: all content is available under the Open Government Licence v3.0, except where otherwise stated. Workbook: no licence statement.",
    files
  };
  writeFileSync(resolve(OUT, "_manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Wrote ${files.length} files and _manifest.json to data/raw/moj_pnc_nationality/`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
