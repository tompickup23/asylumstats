#!/usr/bin/env node
/**
 * Fetch the Cabinet Office government grants registers (scheme and award data) from GOV.UK.
 *
 *   node scripts/fetch/fetch-grants-register.mjs           # fetch any edition not held
 *   node scripts/fetch/fetch-grants-register.mjs --force   # fetch every edition again
 *
 * One register per financial year, each a 26 to 33 MB OpenDocument spreadsheet. The
 * attachment URL is read from the GOV.UK content API for each statistics page, never
 * guessed: GOV.UK media paths carry an id that changes when a file is replaced.
 *
 * The ODS files are gitignored. data/raw/grants_register/_manifest.json is tracked: it is
 * the provenance chain from every published figure back to the file it came from.
 *
 * A yearly release, run by hand. It is not in refresh-data.yml.
 *
 * To add an edition: add a line to EDITIONS, run this, then npm run transform:grantsregister.
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { botCheckTitle, refusalStatus } from "../lib/fetch-refusal.mjs";
import { curlTarget, safeFileName } from "../lib/safe-fetch.mjs";

const RAW_DIR = path.resolve("data/raw/grants_register");
const MANIFEST = path.join(RAW_DIR, "_manifest.json");
const CONTENT_API = "https://www.gov.uk/api/content/government/statistics/";

/**
 * edition -> GOV.UK statistics page slug. `expectedSha256` is the hash of the file as first
 * fetched and checked by hand on 23 December 2026. A different hash is not an error (GOV.UK
 * does replace files), but it is printed so a person looks before the new file is used.
 */
export const EDITIONS = [
  {
    edition: "2021-22",
    slug: "government-grants-statistics-2021-to-2022",
    expectedSha256: "55da8985a9876d0b699d6ef1b0a2ae852fa2bca11b96f91e14c9eb1521e57339"
  },
  {
    edition: "2022-23",
    slug: "government-grants-statistics-2022-to-2023",
    expectedSha256: "0857d0e1c733aae4d5a684a725e77eb24d5e17479c709e756d81b099732db409"
  },
  {
    edition: "2023-24",
    slug: "government-grants-statistics-2023-to-2024",
    expectedSha256: "0ecbe788ec4627add48937c72e6193d0c998e7f97514a4350a9e8a803a23fd58"
  },
  {
    edition: "2024-25",
    slug: "government-grants-statistics-2024-to-2025",
    expectedSha256: "5ce9644ea38fc6ebeb12066c326a4d1aeff7006fa4af89e56da4070c73ed738c"
  }
];

const CURL_LIMITS = ["--connect-timeout", "15", "--max-time", "600", "--retry", "2", "--retry-delay", "3", "-f"];
const ODS_MIME = "application/vnd.oasis.opendocument.spreadsheet";

/** The attachment URL comes from an API answer, so it passes the guards in scripts/lib/safe-fetch.mjs. */
function curl(url, outFile) {
  const args = curlTarget(url, outFile);
  try {
    return execFileSync("curl", ["-sS", "-L", ...CURL_LIMITS, "-A", "Mozilla/5.0", ...args], {
      encoding: "utf8",
      maxBuffer: 1024 * 1024 * 64,
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch (error) {
    const status = refusalStatus(error);
    if (status) {
      refuse(`${url} answered ${status}`);
    }
    if (error.stderr) process.stderr.write(error.stderr);
    throw error;
  }
}

function refuse(reason) {
  console.error(`\nREFUSED: ${reason}. Nothing was written. Fetch from a connection GOV.UK accepts.`);
  process.exit(1);
}

/**
 * What a downloaded file is, from its first bytes. An ODS is a ZIP whose first entry is an
 * uncompressed "mimetype" file naming the spreadsheet type.
 */
export function sniff(buffer) {
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    const head = buffer.subarray(0, 200).toString("latin1");
    return head.includes(`mimetype${ODS_MIME}`) ? "ods" : "zip";
  }
  const text = buffer.subarray(0, 2048).toString("utf8").trimStart().toLowerCase();
  if (text.startsWith("<!doctype html") || text.startsWith("<html") || text.includes("<title")) return "html";
  return "unknown";
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function readManifest() {
  return existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : [];
}

function main() {
  const force = process.argv.includes("--force");
  mkdirSync(RAW_DIR, { recursive: true });
  const held = new Map(readManifest().map((entry) => [entry.edition, entry]));
  const manifest = [];

  for (const { edition, slug, expectedSha256 } of EDITIONS) {
    const pageUrl = `https://www.gov.uk/government/statistics/${slug}`;
    const page = JSON.parse(curl(`${CONTENT_API}${slug}`));
    const attachment = (page.details?.attachments ?? []).find(
      (item) => /grants register/i.test(item.title ?? "") && item.content_type === ODS_MIME
    );
    if (!attachment) {
      throw new Error(`${pageUrl}: no "Government grants register" ODS attachment in the content API answer`);
    }
    const file = safeFileName(`grants-register-${edition}.ods`, RAW_DIR);
    const target = path.join(RAW_DIR, file);
    const previous = held.get(edition);
    const reuse = !force && previous?.url === attachment.url && existsSync(target);

    if (!reuse) {
      const part = `${target}.part`;
      rmSync(part, { force: true });
      curl(attachment.url, part);
      const kind = sniff(readFileSync(part).subarray(0, 4096));
      if (kind !== "ods") {
        const title = kind === "html" ? botCheckTitle(readFileSync(part, "utf8")) : null;
        rmSync(part, { force: true });
        refuse(
          `${attachment.url} is not an OpenDocument spreadsheet (read as ${kind}` +
            `${title ? `, bot check page "${title}"` : ""})`
        );
      }
      renameSync(part, target);
    }

    const hash = sha256(target);
    const bytes = statSync(target).size;
    const matches = hash === expectedSha256;
    console.log(
      `${edition}  ${reuse ? "held   " : "fetched"}  ${bytes.toLocaleString("en-GB")} bytes  sha256 ${hash}  ` +
        (matches ? "matches the hash checked on 23 Dec 2026" : "DOES NOT MATCH the hash checked on 23 Dec 2026: look before using it")
    );

    manifest.push({
      edition,
      publisher: "Cabinet Office",
      page: page.title,
      pageUrl,
      title: attachment.title,
      url: attachment.url,
      file,
      bytes,
      sha256: hash,
      firstPublished: page.first_published_at,
      updated: page.public_updated_at,
      fetchedAt: reuse && previous?.sha256 === hash ? previous.fetchedAt : new Date().toISOString().slice(0, 10)
    });
  }

  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
  console.log(`\nWrote ${path.relative(process.cwd(), MANIFEST)} (${manifest.length} editions).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
