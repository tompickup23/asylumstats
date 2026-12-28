#!/usr/bin/env node
/**
 * Fetch the latest quarterly prison population tables (Ministry of Justice, Offender management
 * statistics quarterly) from GOV.UK. The attachment address is read from the GOV.UK content API,
 * never guessed.
 *
 *   node scripts/fetch/fetch-prison-nationality.mjs
 *
 * The ODS is gitignored; data/raw/moj_omsq/_manifest.json is tracked. Run by hand, four times a year
 * (last working Thursday of January, April, July and October). It is not in refresh-data.yml.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { refusalStatus } from "../lib/fetch-refusal.mjs";
import { curlTarget, safeFileName } from "../lib/safe-fetch.mjs";

const RAW = path.resolve("data/raw/moj_omsq");
const API = "https://www.gov.uk/api/content";
const COLLECTION = "/government/collections/offender-management-statistics-quarterly";
const ODS_MIME = "application/vnd.oasis.opendocument.spreadsheet";

function curl(url, outFile) {
  try {
    return execFileSync(
      "curl",
      ["-sS", "-L", "-f", "--connect-timeout", "15", "--max-time", "120", "--retry", "2", "-A", "Mozilla/5.0", ...curlTarget(url, outFile)],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }
    );
  } catch (error) {
    const status = refusalStatus(error);
    if (status) {
      console.error(`REFUSED: ${url} answered ${status}. Nothing was written.`);
      process.exit(1);
    }
    throw error;
  }
}

const isStatistics = (d) => /^\/government\/statistics\/offender-management-statistics-quarterly-/.test(d.base_path);
const collection = JSON.parse(curl(`${API}${COLLECTION}`));
const latest = (collection.links?.documents ?? [])
  .filter(isStatistics)
  .sort((a, b) => b.public_updated_at.localeCompare(a.public_updated_at))[0];
if (!latest) throw new Error("No quarterly edition in the GOV.UK collection");

const page = JSON.parse(curl(`${API}${latest.base_path}`));
const attachment = (page.details?.attachments ?? []).find(
  (a) => /^prison population: \d{1,2} \w+ \d{4}/i.test(a.title ?? "") && (a.content_type === ODS_MIME || /\.ods$/i.test(a.url ?? ""))
);
if (!attachment) throw new Error(`${latest.base_path}: no "Prison population" ODS attachment`);

mkdirSync(RAW, { recursive: true });
const file = safeFileName(path.basename(new URL(attachment.url).pathname), RAW);
const part = path.join(RAW, `${file}.part`);
curl(attachment.url, part);
const bytes = readFileSync(part);
if (!bytes.subarray(0, 200).toString("latin1").includes(`mimetype${ODS_MIME}`)) {
  rmSync(part, { force: true });
  throw new Error(`${attachment.url} is not an OpenDocument spreadsheet`);
}
renameSync(part, path.join(RAW, file));
const manifest = {
  publisher: "Ministry of Justice",
  page: page.title,
  pageUrl: `https://www.gov.uk${latest.base_path}`,
  title: attachment.title,
  url: attachment.url,
  file,
  bytes: bytes.length,
  sha256: createHash("sha256").update(bytes).digest("hex"),
  published: page.first_published_at.slice(0, 10),
  updated: page.public_updated_at.slice(0, 10),
  fetchedAt: new Date().toISOString().slice(0, 10)
};
writeFileSync(path.join(RAW, "_manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${manifest.title}: ${file}, ${manifest.bytes} bytes, sha256 ${manifest.sha256}`);
