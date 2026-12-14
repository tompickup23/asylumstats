#!/usr/bin/env node
/**
 * Bank the Home Office's official series on illegal working enforcement.
 *
 * Two places on GOV.UK, both read through the Content API:
 *
 *   1. Migration transparency data. Two workbooks, found by the start of their attachment
 *      title so the next quarter's edition is picked up without editing this script:
 *        "Immigration Enforcement data: <quarter>"  (table CP_02, civil penalties issued)
 *        "Sponsorship transparency data: <quarter>" (table SC_01, action against sponsors)
 *
 *   2. "Returns from the UK and enforcement activity", a publication of HTML notes. Three of
 *      them, each the newest of its kind:
 *        "Illegal working and enforcement activity to the end of <June|December> <year>"
 *            visits and arrests by half-year since 2019, and by region and sector for the
 *            latest half-year beside the same half a year earlier;
 *        "... to the end of December <year>: by region"
 *            visits and arrests by region and calendar year since 2019;
 *        "... to the end of December <year>: by illegal working sector"
 *            the same by sector.
 *      Each note is banked as its Content API JSON, so the transform reads the published
 *      HTML tables and the page's own dates.
 *
 * A missing attachment stops the fetch: a near match is how a different table gets banked
 * as this one. With --write it records each file's hash in
 * data/raw/manifests/home_office_enforcement.json, which the transform checks before
 * reading a cell.
 *
 *   node scripts/fetch/fetch-enforcement.mjs            # download and print hashes
 *   node scripts/fetch/fetch-enforcement.mjs --write    # and write the manifest
 */

import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RAW_DIR = resolve(ROOT, "data/raw/home_office_enforcement");
const MANIFEST = resolve(ROOT, "data/raw/manifests/home_office_enforcement.json");
const TRANSPARENCY = "https://www.gov.uk/government/statistical-data-sets/migration-transparency-data";
const NOTES = "https://www.gov.uk/government/publications/returns-from-the-uk-and-illegal-working-activity-since-july-2024";
const UA = { "user-agent": "asylumstats-data-fetch" };
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const WORKBOOKS = [
  { id: "enforcement", titleStart: "Immigration Enforcement data: ", table: "CP_02" },
  { id: "sponsorship", titleStart: "Sponsorship transparency data: ", table: "SC_01" }
];

/** Each pattern's first group is the month and the second the year, for picking the newest. */
const HTML_NOTES = [
  { id: "activity", pattern: /^Illegal working and enforcement activity to the end of (June|December) (\d{4})$/ },
  { id: "regionYears", pattern: /^Illegal working and enforcement (?:data|activity) to the end of (December) (\d{4}): by region$/ },
  { id: "sectorYears", pattern: /^Illegal working and enforcement activity to the end of (December) (\d{4}): by illegal working sector$/ }
];

const contentApi = (url) => url.replace("https://www.gov.uk", "https://www.gov.uk/api/content");

async function getJson(url) {
  const response = await fetch(url, { headers: UA });
  if (!response.ok) throw new Error(`${url} returned ${response.status}.`);
  return response.json();
}

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function main() {
  const write = process.argv.includes("--write");
  mkdirSync(RAW_DIR, { recursive: true });
  const files = [];
  const workbookBytes = new Map();

  const transparency = await getJson(contentApi(TRANSPARENCY));
  for (const book of WORKBOOKS) {
    const matches = (transparency.details?.attachments ?? []).filter((item) => String(item.title ?? "").startsWith(book.titleStart));
    if (matches.length !== 1) {
      throw new Error(`Expected one attachment titled "${book.titleStart}..." on ${TRANSPARENCY}, found ${matches.length}. Check the page by eye.`);
    }
    const attachment = matches[0];
    // Name and URL come from a remote API: a plain .ods or .xlsx name, from GOV.UK's asset host only.
    const file = String(attachment.filename ?? "");
    if (!/^[A-Za-z0-9._-]+\.(ods|xlsx)$/.test(file)) throw new Error(`Refusing attachment file name "${file}".`);
    const url = new URL(attachment.url);
    if (url.protocol !== "https:" || url.hostname !== "assets.publishing.service.gov.uk") {
      throw new Error(`Refusing to download from ${url.origin}.`);
    }
    const download = await fetch(url, { headers: UA });
    if (!download.ok) throw new Error(`${url} returned ${download.status}.`);
    const body = Buffer.from(await download.arrayBuffer());
    const hash = sha(body);
    workbookBytes.set(book.id, body);
    console.log(`${book.id}: ${file}, ${body.length} bytes, sha256 ${hash}`);
    files.push({
      id: book.id,
      kind: "workbook",
      title: attachment.title,
      table: book.table,
      file,
      sourceUrl: attachment.url,
      landing: TRANSPARENCY,
      published: String(transparency.public_updated_at ?? "").slice(0, 10),
      sizeBytes: body.length,
      sha256: hash
    });
  }

  const publication = await getJson(contentApi(NOTES));
  for (const note of HTML_NOTES) {
    const candidates = (publication.details?.attachments ?? [])
      .map((item) => {
        const match = String(item.title ?? "").trim().match(note.pattern);
        if (!match) return null;
        return { item, key: Number(match[2]) * 100 + MONTHS.indexOf(match[1].toLowerCase()) + 1 };
      })
      .filter(Boolean)
      .sort((a, b) => b.key - a.key);
    if (!candidates.length) throw new Error(`No note matching ${note.pattern} on ${NOTES}. Check the page by eye.`);
    const { item } = candidates[0];
    const path = String(item.url ?? "");
    if (!path.startsWith("/government/publications/returns-from-the-uk-and-illegal-working-activity-since-july-2024/")) {
      throw new Error(`Refusing note path "${path}".`);
    }
    const slug = path.split("/").pop();
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Refusing note slug "${slug}".`);
    const page = await getJson(`https://www.gov.uk/api/content${path}`);
    // Keep what the transform reads and what a citation needs; the rest of the API
    // response (links, analytics ids) changes without the content changing.
    const banked = {
      title: page.title,
      base_path: page.base_path,
      first_published_at: page.first_published_at,
      public_updated_at: page.public_updated_at,
      body: page.details?.body ?? ""
    };
    if (!banked.body.includes("<table")) throw new Error(`${path} has no tables.`);
    const file = `${note.id}-${slug}.json`;
    const bytes = Buffer.from(`${JSON.stringify(banked, null, 2)}\n`);
    // One file per note id: remove the previous edition's file before writing this one.
    for (const old of readdirSync(RAW_DIR).filter((name) => name.startsWith(`${note.id}-`) && name !== file)) {
      rmSync(resolve(RAW_DIR, old));
    }
    writeFileSync(resolve(RAW_DIR, file), bytes);
    const hash = sha(bytes);
    console.log(`${note.id}: ${page.title}, sha256 ${hash}`);
    files.push({
      id: note.id,
      kind: "html_note",
      title: page.title,
      file,
      sourceUrl: `https://www.gov.uk${path}`,
      landing: NOTES,
      published: String(page.first_published_at ?? "").slice(0, 10),
      updated: String(page.public_updated_at ?? "").slice(0, 10),
      sizeBytes: bytes.length,
      sha256: hash
    });
  }

  // Workbooks are written last, once every note has been found, so a failed run does not
  // leave a new workbook beside an old manifest. An earlier edition of the same workbook
  // (same title before the colon, another quarter) is removed.
  for (const entry of files.filter((file) => file.kind === "workbook")) {
    const stem = entry.file.replace(/-(jan|apr|jul|oct)-to-.*$/, "");
    for (const old of readdirSync(RAW_DIR).filter((name) => /\.(ods|xlsx)$/.test(name) && name.startsWith(stem) && name !== entry.file)) {
      rmSync(resolve(RAW_DIR, old));
    }
    writeFileSync(resolve(RAW_DIR, entry.file), workbookBytes.get(entry.id));
  }

  if (!write) {
    console.log("Dry run: manifest unchanged. Re-run with --write to record these hashes.");
    return;
  }
  const manifest = {
    dataset: "home_office_enforcement",
    publisher: "Home Office",
    release: "Migration transparency data (Immigration Enforcement and Sponsorship workbooks) and the illegal working enforcement activity notes",
    cadence: "quarterly (transparency data); the activity notes have no stated cycle",
    // The transparency data's next edition, from the GOV.UK statistics announcement
    // "Migration transparency data, Q4 2026", read on 14 December 2026. Update it from the
    // next announcement when this edition is replaced.
    nextEdition: "2027-02-25",
    landing: TRANSPARENCY,
    areaTier: "UK (national); regions and sectors in the activity notes",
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
