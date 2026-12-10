#!/usr/bin/env node
/**
 * Release-day fetch for the housing panel's next H-CLIC edition.
 *
 * Reads `releaseDay` in data/raw/manifests/mhclg_homelessness.json: the GOV.UK page that
 * carries the detailed local authority tables, and the exact title the new attachment
 * will have. It asks that one page (GOV.UK Content API) for that one title. Found, it
 * downloads the file into data/raw/mhclg_homelessness/ and prints its hash; with --write
 * it also replaces the H-CLIC entry in the manifest, and points hclic_previous at the
 * revised edition of the quarter it replaces (published the same day). Not found, it stops.
 * It never searches, and never falls back to a file with a different title, because a
 * near match is how a previous quarter gets banked as the new one.
 *
 *   node scripts/fetch/fetch-housing-release.mjs                    # 26 Nov 2026, dry run
 *   node scripts/fetch/fetch-housing-release.mjs --write            # bank it
 *   node scripts/fetch/fetch-housing-release.mjs --title "Detailed local authority level tables: January to March 2026"
 *                                                                   # rehearsal on the held edition
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const MANIFEST = resolve(ROOT, "data/raw/manifests/mhclg_homelessness.json");
const CONTENT_API = "https://www.gov.uk/api/content";

/** The attachment with exactly this title on a GOV.UK page, or null. */
export async function findAttachment(pageUrl, title, { fetchImpl = fetch } = {}) {
  const apiUrl = pageUrl.replace("https://www.gov.uk", CONTENT_API);
  const response = await fetchImpl(apiUrl, { headers: { "user-agent": "asylumstats-data-fetch" } });
  if (!response.ok) throw new Error(`${apiUrl} returned ${response.status}.`);
  const page = await response.json();
  const attachments = page.details?.attachments ?? [];
  return {
    attachment: attachments.find((item) => item.title === title) ?? null,
    nearest: attachments.map((item) => item.title).filter((name) => /^detailed local authority level tables/i.test(name ?? "")).slice(-3)
  };
}

/** Download one GOV.UK attachment into the raw folder; returns its name, size and hash. */
async function bank(attachment) {
  // The name and URL come from a remote API: take only a plain .ods file name, and only
  // from GOV.UK's asset host, so nothing can be written outside the raw folder.
  const file = String(attachment.filename ?? "");
  if (!/^[A-Za-z0-9._-]+\.ods$/.test(file)) throw new Error(`Refusing attachment file name "${file}".`);
  const assetUrl = new URL(attachment.url);
  if (assetUrl.protocol !== "https:" || assetUrl.hostname !== "assets.publishing.service.gov.uk") {
    throw new Error(`Refusing to download from ${assetUrl.origin}.`);
  }
  const download = await fetch(assetUrl, { headers: { "user-agent": "asylumstats-data-fetch" } });
  if (!download.ok) throw new Error(`${assetUrl} returned ${download.status}.`);
  const body = Buffer.from(await download.arrayBuffer());
  writeFileSync(resolve(ROOT, "data/raw/mhclg_homelessness", file), body);
  const sha256 = createHash("sha256").update(body).digest("hex");
  console.log(`Saved data/raw/mhclg_homelessness/${file}, ${body.length} bytes, sha256 ${sha256}`);
  return { file, sizeBytes: body.length, sha256 };
}

/** The release date to bank: the announced one. Refuses to guess when none is recorded. */
function releasedOn(target) {
  if (!target.releaseTimestamp) {
    throw new Error(
      "releaseDay has no releaseTimestamp for this edition. Read the GOV.UK announcement and record it " +
        "(announcement, statedDate, state, releaseTimestamp) before banking with --write."
    );
  }
  return target.releaseTimestamp.slice(0, 10);
}

async function main() {
  const args = process.argv.slice(2);
  const titleArg = args.includes("--title") ? args[args.indexOf("--title") + 1] : null;
  const write = args.includes("--write");
  const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const target = manifest.releaseDay?.sources?.find((source) => source.releaseId === "hclic");
  if (!target) throw new Error("No releaseDay.sources entry for hclic in the housing manifest.");

  const title = titleArg ?? target.attachmentTitle;
  const { attachment, nearest } = await findAttachment(target.tablesPage, title);
  if (!attachment) {
    console.error(`"${title}" is not on ${target.tablesPage} yet. Latest there: ${nearest.join("; ") || "none"}.`);
    console.error("Not published, or retitled. Re-run after 09:30; if retitled, check the page by eye before changing the manifest.");
    process.exit(1);
  }
  console.log(`Found "${attachment.title}": ${attachment.url}`);
  if (titleArg && !write) {
    console.log("Rehearsal: title found on the page; nothing downloaded.");
    return;
  }

  const banked = await bank(attachment);
  // MHCLG revises the previous quarter on the same day: "Detailed local authority level
  // tables: <quarter> (revised)" on the same page. That revised file is the one a council's
  // previous quarter is read from, never the provisional one it replaces.
  const old = manifest.files.find((entry) => entry.releaseId === "hclic");
  const revisedTitle = `Detailed local authority level tables: ${old.periodLabel} (revised)`;
  const revised = (await findAttachment(target.tablesPage, revisedTitle)).attachment;
  const bankedRevised = revised ? await bank(revised) : null;
  if (!revised) console.warn(`"${revisedTitle}" is not on the page: the previous quarter stays the provisional file. Check by eye.`);
  if (!write) {
    console.log("Dry run: manifest unchanged. Re-run with --write to replace the H-CLIC entry and set hclic_previous.");
    return;
  }

  const previous = bankedRevised
    ? {
        ...old,
        releaseId: "hclic_previous",
        file: bankedRevised.file,
        label: `Statutory homelessness: detailed local authority-level tables, ${old.periodLabel} (revised)`,
        sourceUrl: revised.url,
        landing: target.tablesPage,
        released: releasedOn(target),
        statisticsStatus: "accredited official statistics, revised",
        retrieved: new Date().toISOString().slice(0, 10),
        sizeBytes: bankedRevised.sizeBytes,
        sha256: bankedRevised.sha256
      }
    : { ...old, releaseId: "hclic_previous" };
  const previousAt = manifest.files.findIndex((entry) => entry.releaseId === "hclic_previous");
  if (previousAt >= 0) manifest.files[previousAt] = previous;
  else manifest.files.splice(manifest.files.indexOf(old) + 1, 0, previous);
  manifest.fileCount = manifest.files.length;

  Object.assign(old, {
    file: banked.file,
    label: `Statutory homelessness: detailed local authority-level tables, ${target.periodLabel}`,
    sourceUrl: attachment.url,
    landing: target.publicationPage,
    released: releasedOn(target),
    period: target.period,
    retrieved: new Date().toISOString().slice(0, 10),
    sizeBytes: banked.sizeBytes,
    sha256: banked.sha256,
    periodLabel: target.periodLabel,
    stockDate: target.stockDate
  });
  manifest.coverageEnd = target.stockDate;
  manifest.totalBytes = manifest.files.reduce((sum, entry) => sum + entry.sizeBytes, 0);
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    `Manifest updated: hclic now ${file}, coverageEnd ${target.stockDate}. By hand: statisticsStatus, ` +
      "nextEdition (docs/release-day.md section 3), then npm run transform:housing and npm run audit:housing."
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
