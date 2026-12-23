#!/usr/bin/env node
/**
 * Fetch what councils in England report to central government about asylum spending and
 * asylum and refugee grants, and the count of unaccompanied children they look after.
 *
 *   node scripts/fetch/fetch-council-returns.mjs           # fetch any file not held
 *   node scripts/fetch/fetch-council-returns.mjs --force   # fetch every file again
 *
 * Sources, every attachment URL read from a publisher's API, never typed in:
 *
 *   MHCLG Revenue Outturn multi-year data set (CSV, metadata workbook, guidance page)
 *   MHCLG Revenue Outturn individual local authority data, each year from 2022-23:
 *     the RG detailed grants workbook and the RO3 social care workbook (read for its notes)
 *   MHCLG Revenue Account budget 2026-27, part 1
 *   MHCLG "General fund revenue account outturn: specific guidance notes" (content API JSON)
 *   Department for Education, "Children looked after in England including adoptions",
 *     data set "CLA on 31 March - characteristics - by local authority" (CSV and its metadata)
 *
 * The large files are gitignored. data/raw/council_returns/_manifest.json is tracked: it is
 * the provenance chain from every figure back to the file it came from.
 *
 * Run by hand; not in refresh-data.yml. See the "Council returns" section of CLAUDE.md.
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { botCheckTitle, refusalStatus } from "../lib/fetch-refusal.mjs";
import { curlTarget, safeFileName } from "../lib/safe-fetch.mjs";

const RAW_DIR = path.resolve("data/raw/council_returns");
const MANIFEST = path.join(RAW_DIR, "_manifest.json");
const GOVUK_API = "https://www.gov.uk/api/content/";
const EES_API = "https://content.explore-education-statistics.service.gov.uk/api/";
const ODS_MIME = "application/vnd.oasis.opendocument.spreadsheet";

/** The first outturn year whose RG detailed grants workbook carries the "Asylum Seekers" line wanted here. */
export const FIRST_RG_YEAR = 2022;

/** The Department for Education publication and the data set wanted from it. */
export const DFE = {
  publicationSlug: "children-looked-after-in-england-including-adoptions",
  publicationId: "3260801d-601a-48c6-93b7-cf51680323d1",
  dataSetTitle: "CLA on 31 March - characteristics - by local authority"
};

/**
 * Hashes of the files as fetched on 23 December 2026. Two were checked by hand at the raw
 * file before this script existed (`checked`); the rest are the hashes this script first
 * recorded (`recorded`). A different hash is not an error, since publishers replace files,
 * but it is printed so a person looks before the new file is used.
 */
export const EXPECTED_SHA256 = {
  "revenue-outturn-time-series.csv": { sha256: "dba48c8324fb286a0485e06eeb2c53815be63784d99304a6c019f5e6110c903b", how: "checked" },
  "rg-detailed-2024-25.ods": { sha256: "9cbc5d79a35d8a0f0e1b5b2c17153baae24452620e1a92194ca9109a7b6cab14", how: "checked" },
  "revenue-outturn-metadata.ods": { sha256: "217a507174d2dcb555f6d134009342b3f735f5aa3a95ab5dfef48c4358084ff5", how: "recorded" },
  "rg-detailed-2022-23.ods": { sha256: "d9eb6f0865e1163e2d355b45c49bc78a83b453649e65e46c72f64ed7f14729f0", how: "recorded" },
  "rg-detailed-2023-24.ods": { sha256: "98d7b538317830c329dc4e27501406f24b9627707c9f2f217d460d796b0da9b3", how: "recorded" },
  "rg-detailed-2025-26.ods": { sha256: "51bd7d623a2c843fe6ef3178099733b0b4a3cf94d72bf64fe179f17f73522e99", how: "recorded" },
  "ro3-2022-23.ods": { sha256: "3d2c81bcda503d95518321a52d6b0ec40e8762493520f4dc0b6ee38f72b364bf", how: "recorded" },
  "ro3-2023-24.ods": { sha256: "cc8875b3a86a14056ac380c31aafd16d69b58beff8f1daa2cb0d50bddcd2a8b9", how: "recorded" },
  "ro3-2024-25.ods": { sha256: "1cd1733d8fcfeb25dc4eda0ec52a94e2d2b32e0d1024a11f17b5025386c679fe", how: "recorded" },
  "ro3-2025-26.ods": { sha256: "83343cc67e293487e1ba714bc3b9ac317a5fef6c8c15d42e2d89fb66bc9fa023", how: "recorded" },
  "ra-2026-27-part-1.ods": { sha256: "3ea4d4c2218bc9f49bbf59a6fc82481acb6a3494d5b0f4e114cdb945730653db", how: "recorded" },
  "dfe-cla-31-march-characteristics-by-la.csv": { sha256: "fc07508c455fad6912b18613ff445f634e410250baf49c550f1af1aba79f3bc0", how: "recorded" }
};

const CURL_LIMITS = ["--connect-timeout", "15", "--max-time", "600", "--retry", "2", "--retry-delay", "3", "-f"];

/** URLs and file names come from API answers, so both pass the guards in scripts/lib/safe-fetch.mjs. */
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
    if (status) refuse(`${url} answered ${status}`);
    if (error.stderr) process.stderr.write(error.stderr);
    throw error;
  }
}

function refuse(reason) {
  console.error(`\nREFUSED: ${reason}. Nothing was written. Fetch from a connection the publisher accepts.`);
  process.exit(1);
}

/**
 * 404 is an answer here (a year not yet published), so it is returned as null, not thrown.
 * The status is read from curl's own report rather than from -f: with --retry, curl 8 lets a
 * 404 through as an empty answer and exit code 0, which would read as "not JSON".
 */
function getJson(url) {
  let out;
  try {
    out = execFileSync(
      "curl",
      ["-sS", "-L", "--connect-timeout", "15", "--max-time", "120", "-A", "Mozilla/5.0", "-w", "\n%{http_code}", ...curlTarget(url)],
      { encoding: "utf8", maxBuffer: 1024 * 1024 * 64, stdio: ["ignore", "pipe", "pipe"] }
    );
  } catch (error) {
    if (error.stderr) process.stderr.write(error.stderr);
    throw error;
  }
  const cut = out.lastIndexOf("\n");
  const status = Number(out.slice(cut + 1));
  const text = out.slice(0, cut);
  if (status === 404) return null;
  if (status === 403 || status === 429) refuse(`${url} answered ${status}`);
  if (status !== 200) throw new Error(`${url} answered ${status}`);
  if (sniff(Buffer.from(text.slice(0, 2048))) !== "json") {
    const title = botCheckTitle(text);
    refuse(`${url} did not answer with JSON${title ? ` (bot check page "${title}")` : ""}`);
  }
  return JSON.parse(text);
}

/**
 * What a downloaded file is, from its first bytes. An ODS is a ZIP whose first entry is an
 * uncompressed "mimetype" file naming the spreadsheet type; the CSVs are plain text whose
 * first line is a header row.
 */
export function sniff(buffer) {
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    const head = buffer.subarray(0, 200).toString("latin1");
    return head.includes(`mimetype${ODS_MIME}`) ? "ods" : "zip";
  }
  const text = buffer.subarray(0, 2048).toString("utf8").replace(/^\uFEFF/, "").trimStart();
  const lower = text.toLowerCase();
  if (lower.startsWith("<!doctype html") || lower.startsWith("<html") || lower.includes("<title")) return "html";
  if (text.startsWith("{") || text.startsWith("[")) return "json";
  const firstLine = text.split(/\r?\n/, 1)[0];
  if (/^[A-Za-z_][A-Za-z0-9_]*(,[A-Za-z_][A-Za-z0-9_ ]*){3,}$/.test(firstLine)) return "csv";
  return "unknown";
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function readManifest() {
  return existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : [];
}

function govukAttachments(basePath) {
  const page = getJson(`${GOVUK_API}${basePath}`);
  if (!page) return null;
  return { page, attachments: page.details?.attachments ?? [] };
}

function pick(attachments, test, label, pageUrl) {
  const found = attachments.filter(test);
  if (found.length !== 1) {
    throw new Error(`${pageUrl}: expected one ${label} attachment, found ${found.length}. The page has changed; look before fetching.`);
  }
  return found[0];
}

/** The list of files to fetch, each with where it came from. */
function plan() {
  const files = [];
  const multiYearPath = "government/statistics/local-authority-revenue-expenditure-and-financing-england-revenue-outturn-multi-year-data-set";
  const multi = govukAttachments(multiYearPath);
  if (!multi) throw new Error(`${multiYearPath}: not found in the GOV.UK content API`);
  const multiUrl = `https://www.gov.uk/${multiYearPath}`;
  const csv = pick(multi.attachments, (a) => a.content_type === "text/csv" && /time series data/i.test(a.title ?? ""), "time series CSV", multiUrl);
  const edition = (/_v([\d.]+)\.csv$/i.exec(csv.url) ?? [])[1];
  files.push({
    id: "ro-multi-year",
    file: "revenue-outturn-time-series.csv",
    kind: "csv",
    publisher: "Ministry of Housing, Communities and Local Government",
    title: csv.title,
    edition: edition ? `version ${edition}, page updated ${multi.page.public_updated_at.slice(0, 10)}` : `page updated ${multi.page.public_updated_at.slice(0, 10)}`,
    page: multi.page.title,
    pageUrl: multiUrl,
    url: csv.url,
    updated: multi.page.public_updated_at
  });
  const meta = pick(multi.attachments, (a) => a.content_type === ODS_MIME && /metadata/i.test(a.title ?? ""), "metadata workbook", multiUrl);
  files.push({
    id: "ro-multi-year-metadata",
    file: "revenue-outturn-metadata.ods",
    kind: "ods",
    publisher: "Ministry of Housing, Communities and Local Government",
    title: meta.title,
    edition: `page updated ${multi.page.public_updated_at.slice(0, 10)}`,
    page: multi.page.title,
    pageUrl: multiUrl,
    url: meta.url,
    updated: multi.page.public_updated_at
  });
  const guide = pick(multi.attachments, (a) => /data set guidance/i.test(a.title ?? "") && a.url?.startsWith("/"), "guidance page", multiUrl);
  files.push({
    id: "ro-multi-year-guidance",
    file: "revenue-outturn-multi-year-guidance.json",
    kind: "json",
    publisher: "Ministry of Housing, Communities and Local Government",
    title: guide.title,
    edition: `page updated ${multi.page.public_updated_at.slice(0, 10)}`,
    page: multi.page.title,
    pageUrl: `https://www.gov.uk${guide.url}`,
    url: `${GOVUK_API}${guide.url.replace(/^\//, "")}`,
    updated: multi.page.public_updated_at
  });

  for (let start = FIRST_RG_YEAR; ; start += 1) {
    const label = `${start}-${String(start + 1).slice(2)}`;
    const basePath = `government/statistics/local-authority-revenue-expenditure-and-financing-england-${start}-to-${start + 1}-individual-local-authority-data-outturn`;
    const year = govukAttachments(basePath);
    if (!year) {
      if (start === FIRST_RG_YEAR) throw new Error(`${basePath}: not found; the first year wanted must exist`);
      console.log(`${label}  no outturn page yet (content API answered 404); stopping there`);
      break;
    }
    const pageUrl = `https://www.gov.uk/${basePath}`;
    const rg = pick(year.attachments, (a) => a.content_type === ODS_MIME && /detailed grants/i.test(a.title ?? ""), "RG detailed grants", pageUrl);
    const ro3 = pick(year.attachments, (a) => a.content_type === ODS_MIME && /\(RO3\)/.test(a.title ?? ""), "RO3", pageUrl);
    for (const [attachment, id, file] of [
      [rg, `rg-detailed-${label}`, `rg-detailed-${label}.ods`],
      [ro3, `ro3-${label}`, `ro3-${label}.ods`]
    ]) {
      files.push({
        id,
        file,
        kind: "ods",
        year: label,
        publisher: "Ministry of Housing, Communities and Local Government",
        title: attachment.title,
        edition: `${label} outturn, page updated ${year.page.public_updated_at.slice(0, 10)}`,
        page: year.page.title,
        pageUrl,
        url: attachment.url,
        updated: year.page.public_updated_at
      });
    }
  }

  const raPath = "government/statistics/local-authority-revenue-expenditure-and-financing-england-2026-to-2027-budget-individual-local-authority-data";
  const ra = govukAttachments(raPath);
  if (!ra) throw new Error(`${raPath}: not found in the GOV.UK content API`);
  const raUrl = `https://www.gov.uk/${raPath}`;
  const part1 = pick(ra.attachments, (a) => a.content_type === ODS_MIME && /\(RA\)/.test(a.title ?? "") && /part 1/i.test(a.title ?? ""), "RA part 1", raUrl);
  files.push({
    id: "ra-2026-27",
    file: "ra-2026-27-part-1.ods",
    kind: "ods",
    year: "2026-27",
    publisher: "Ministry of Housing, Communities and Local Government",
    title: part1.title,
    edition: `2026-27 budget, page updated ${ra.page.public_updated_at.slice(0, 10)}`,
    page: ra.page.title,
    pageUrl: raUrl,
    url: part1.url,
    updated: ra.page.public_updated_at
  });

  const guidancePath = "government/publications/general-fund-revenue-account-outturn/general-fund-revenue-account-outturn-specific-guidance-notes";
  const guidance = getJson(`${GOVUK_API}${guidancePath}`);
  if (!guidance?.details?.body) throw new Error(`${guidancePath}: no body in the content API answer`);
  files.push({
    id: "ro-specific-guidance",
    file: "ro-specific-guidance-notes.json",
    kind: "json",
    publisher: "Ministry of Housing, Communities and Local Government",
    title: guidance.title,
    edition: `updated ${guidance.public_updated_at.slice(0, 10)}`,
    page: guidance.title,
    pageUrl: `https://www.gov.uk/${guidancePath}`,
    url: `${GOVUK_API}${guidancePath}`,
    updated: guidance.public_updated_at
  });

  const sets = getJson(`${EES_API}data-set-files?publicationId=${DFE.publicationId}&latestOnly=true&pageSize=40`);
  const set = (sets?.results ?? []).filter((r) => r.title === DFE.dataSetTitle);
  if (set.length !== 1) throw new Error(`Department for Education: expected one data set titled "${DFE.dataSetTitle}", found ${set.length}`);
  const detail = getJson(`${EES_API}data-set-files/${set[0].id}`);
  if (!detail?.release) throw new Error(`Department for Education: no release for data set ${set[0].id}`);
  const releaseUrl = `https://explore-education-statistics.service.gov.uk/find-statistics/${DFE.publicationSlug}/${detail.release.slug}`;
  files.push({
    id: "dfe-cla",
    file: "dfe-cla-31-march-characteristics-by-la.csv",
    kind: "csv",
    publisher: "Department for Education",
    title: `${detail.release.publication.title}: ${detail.title}`,
    edition: `${detail.release.title}, published ${detail.release.published.slice(0, 10)}, updated ${detail.release.lastUpdated.slice(0, 10)}`,
    page: detail.release.publication.title,
    pageUrl: releaseUrl,
    dataSetUrl: `https://explore-education-statistics.service.gov.uk/data-catalogue/data-set/${set[0].id}`,
    url: `${EES_API}data-set-files/${set[0].id}/download`,
    updated: detail.release.lastUpdated
  });
  files.push({
    id: "dfe-cla-metadata",
    file: "dfe-cla-31-march-characteristics-by-la.meta.json",
    kind: "json",
    publisher: "Department for Education",
    title: `${detail.title}: data set metadata and footnotes`,
    edition: `${detail.release.title}, updated ${detail.release.lastUpdated.slice(0, 10)}`,
    page: detail.release.publication.title,
    pageUrl: `https://explore-education-statistics.service.gov.uk/data-catalogue/data-set/${set[0].id}`,
    url: `${EES_API}data-set-files/${set[0].id}`,
    updated: detail.release.lastUpdated
  });
  return files;
}

function main() {
  const force = process.argv.includes("--force");
  mkdirSync(RAW_DIR, { recursive: true });
  const held = new Map(readManifest().map((entry) => [entry.id, entry]));
  const manifest = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const entry of plan()) {
    const target = path.join(RAW_DIR, safeFileName(entry.file, RAW_DIR));
    const previous = held.get(entry.id);
    // JSON pages are small and carry no stable file id in their URL, so they are always fetched again.
    const reuse = !force && entry.kind !== "json" && previous?.url === entry.url && existsSync(target);
    if (!reuse) {
      const part = `${target}.part`;
      rmSync(part, { force: true });
      curl(entry.url, part);
      const kind = sniff(readFileSync(part).subarray(0, 4096));
      if (kind !== entry.kind) {
        const title = kind === "html" ? botCheckTitle(readFileSync(part, "utf8")) : null;
        rmSync(part, { force: true });
        refuse(`${entry.url} should be ${entry.kind} and was read as ${kind}${title ? `, bot check page "${title}"` : ""}`);
      }
      renameSync(part, target);
    }
    const hash = sha256(target);
    const bytes = statSync(target).size;
    const expected = EXPECTED_SHA256[entry.file];
    const verdict = !expected
      ? "no hash held for this file"
      : hash === expected.sha256
        ? `matches the hash ${expected.how === "checked" ? "checked by hand" : "recorded"} on 23 Dec 2026`
        : `DOES NOT MATCH the hash ${expected.how === "checked" ? "checked by hand" : "recorded"} on 23 Dec 2026: look before using it`;
    console.log(`${entry.id.padEnd(24)} ${reuse ? "held   " : "fetched"} ${bytes.toLocaleString("en-GB").padStart(11)} bytes  sha256 ${hash}  ${verdict}`);
    manifest.push({
      ...entry,
      bytes,
      sha256: hash,
      fetchedAt: reuse && previous?.sha256 === hash ? previous.fetchedAt : today
    });
  }

  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
  console.log(`\nWrote ${path.relative(process.cwd(), MANIFEST)} (${manifest.length} files).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
