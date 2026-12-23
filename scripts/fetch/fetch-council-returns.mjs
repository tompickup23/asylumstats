#!/usr/bin/env node
/**
 * Fetch the council returns that report asylum and refugee money, by council.
 *
 *   node scripts/fetch/fetch-council-returns.mjs           # fetch any file not held at its current URL
 *   node scripts/fetch/fetch-council-returns.mjs --force   # fetch every file again
 *
 * Five sources, every URL read from a publisher's API, never guessed (GOV.UK media paths
 * carry an id that changes when a file is replaced):
 *
 *   1. MHCLG Revenue Outturn multi-year data set (one CSV, every council, 2017-18 on).
 *   2. MHCLG Revenue Outturn "RG detailed grants" ODS, one per outturn year from 2022-23,
 *      found from the collection page so a new year is picked up when it is published.
 *   3. MHCLG Revenue Account budget 2026-27, part 1 (ODS).
 *   4. MHCLG "General fund revenue account outturn: specific guidance notes" and the
 *      multi-year data set guidance, each as the content API's JSON for the page, so the line
 *      definitions and the statement of units can be quoted from the raw text.
 *   5. Department for Education "Children looked after in England including adoptions",
 *      data set "CLA on 31 March - characteristics - by local authority" (CSV), latest release.
 *
 * Every file is sniffed by its first bytes and a bot check or HTML page is refused before
 * anything is written. Data files are gitignored; data/raw/council_returns/_manifest.json is
 * tracked: it is the provenance chain from every published figure back to its file.
 *
 * Run by hand, once a year after the December outturn release. It is not in refresh-data.yml.
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { botCheckTitle, refusalStatus } from "../lib/fetch-refusal.mjs";

const RAW_DIR = path.resolve("data/raw/council_returns");
const MANIFEST = path.join(RAW_DIR, "_manifest.json");
const GOVUK_API = "https://www.gov.uk/api/content";
const COLLECTION = "/government/collections/local-authority-revenue-expenditure-and-financing";
const EES_API = "https://content.explore-education-statistics.service.gov.uk/api";
const EES_SITE = "https://explore-education-statistics.service.gov.uk";
const DFE_PUBLICATION = "children-looked-after-in-england-including-adoptions";
const DFE_DATA_SET = "CLA on 31 March - characteristics - by local authority";
const ODS_MIME = "application/vnd.oasis.opendocument.spreadsheet";

/**
 * Hashes of files as first fetched and checked by hand on 23 December 2026. A different hash
 * is not an error (publishers replace files), but it is printed so a person looks first.
 */
export const CHECKED_SHA256 = {
  "Revenue_Outturn_time_series_data_v4.1.csv": "dba48c8324fb286a0485e06eeb2c53815be63784d99304a6c019f5e6110c903b",
  "RG_Other_LA_Data_2024-25_data_by_LA.ods": "9cbc5d79a35d8a0f0e1b5b2c17153baae24452620e1a92194ca9109a7b6cab14"
};

/** The first outturn year whose RG detailed grants file this layer reads. */
export const FIRST_RG_YEAR = 2022;
/** The budget year read from the Revenue Account (RA) part 1 file. */
export const BUDGET_YEAR = "2026-27";

const CURL_LIMITS = ["--connect-timeout", "15", "--max-time", "600", "--retry", "2", "--retry-delay", "3", "-f"];

/** Hosts a URL read from an API may point at. Anything else is refused before curl sees it. */
export const ALLOWED_HOSTS = new Set(["www.gov.uk", "assets.publishing.service.gov.uk", "content.explore-education-statistics.service.gov.uk"]);

/** The URL, normalised, if it is https on an allowed host; otherwise throws. */
export function safeUrl(raw) {
  let url;
  try {
    url = new URL(String(raw));
  } catch {
    throw new Error(`Not a URL: ${JSON.stringify(raw)}`);
  }
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname) || url.username || url.password || url.port) {
    throw new Error(`Refusing URL outside the allowed publisher hosts: ${url.href}`);
  }
  return url.href;
}

/** A plain file name that stays inside the raw folder; otherwise throws. */
export function safeFileName(name) {
  if (!/^[A-Za-z0-9][\w.-]*\.(csv|ods|json)$/.test(String(name ?? "")) || name.includes("..")) {
    throw new Error(`Refusing file name ${JSON.stringify(name)}`);
  }
  const target = path.resolve(RAW_DIR, name);
  if (path.dirname(target) !== RAW_DIR) throw new Error(`Refusing file name ${JSON.stringify(name)}`);
  return name;
}

function curl(url, outFile) {
  const args = ["--proto", "=https", "--proto-redir", "=https", "--globoff", ...(outFile ? ["-o", outFile] : []), "--url", safeUrl(url)];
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

const json = (url) => {
  const text = curl(url);
  if (sniff(Buffer.from(text.slice(0, 4096))) !== "json") {
    refuse(`${url} did not answer with JSON${botCheckTitle(text) ? ` (bot check page "${botCheckTitle(text)}")` : ""}`);
  }
  return JSON.parse(text);
};

/**
 * What a downloaded file is, from its first bytes: "ods", "zip", "json", "html", "csv" or
 * "unknown". An ODS is a ZIP whose first entry is an uncompressed "mimetype" file. A CSV here
 * is text whose first line holds commas and no angle bracket.
 */
export function sniff(buffer) {
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    return buffer.subarray(0, 200).toString("latin1").includes(`mimetype${ODS_MIME}`) ? "ods" : "zip";
  }
  const text = buffer.subarray(0, 4096).toString("utf8").replace(/^\uFEFF/, "").trimStart();
  const lower = text.toLowerCase();
  if (lower.startsWith("<!doctype html") || lower.startsWith("<html") || lower.includes("<title")) return "html";
  if (text.startsWith("{") || text.startsWith("[")) return "json";
  const firstLine = text.split(/\r?\n/, 1)[0];
  if (firstLine.includes(",") && !firstLine.includes("<")) return "csv";
  return "unknown";
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function readManifest() {
  return existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : [];
}

/** Every file this layer reads, with where it was found. Reads APIs only; writes nothing. */
export function discover() {
  const files = [];
  const collection = json(`${GOVUK_API}${COLLECTION}`);
  const docs = collection.links?.documents ?? [];
  const page = (basePath) => ({ basePath, content: json(`${GOVUK_API}${basePath}`) });
  const pick = (content, test, what) => {
    const found = (content.details?.attachments ?? []).filter(test);
    if (found.length !== 1) {
      throw new Error(`${content.base_path}: expected one ${what} attachment, found ${found.length}`);
    }
    return found[0];
  };

  // 1. The multi-year outturn CSV.
  const multi = docs.find((d) => /revenue-outturn-multi-year-data-set$/.test(d.base_path));
  if (!multi) throw new Error(`${COLLECTION}: no multi-year Revenue Outturn data set page`);
  {
    const { content } = page(multi.base_path);
    const a = pick(content, (x) => x.content_type === "text/csv" && /time series data/i.test(x.title ?? ""), "Revenue Outturn time series CSV");
    files.push({ id: "ro_multi_year", kind: "csv", publisher: "Ministry of Housing, Communities and Local Government", content, attachment: a, edition: /_v(\d+(?:\.\d+)*)\.csv$/.exec(a.url)?.[1] ? `version ${/_v(\d+(?:\.\d+)*)\.csv$/.exec(a.url)[1]}` : content.public_updated_at?.slice(0, 10) });
    const g = pick(content, (x) => /multi-year data set guidance/i.test(x.title ?? ""), "multi-year data set guidance");
    const guidancePath = g.url.startsWith("/") ? g.url : new URL(g.url).pathname;
    files.push({
      id: "ro_multi_year_guidance",
      kind: "json",
      file: "ro-multi-year-guidance.json",
      publisher: "Ministry of Housing, Communities and Local Government",
      content,
      attachment: { title: g.title, url: `${GOVUK_API}${guidancePath}`, pageUrl: `https://www.gov.uk${guidancePath}` },
      edition: content.public_updated_at?.slice(0, 10)
    });
  }

  // 2. RG detailed grants, every outturn year from FIRST_RG_YEAR.
  const outturnPages = docs
    .map((d) => ({ d, m: /(\d{4})-to-(\d{4})-individual-local-authority-data-outturn$/.exec(d.base_path) }))
    .filter(({ m }) => m && Number(m[1]) >= FIRST_RG_YEAR)
    .sort((a, b) => Number(a.m[1]) - Number(b.m[1]));
  if (!outturnPages.length) throw new Error(`${COLLECTION}: no individual authority outturn pages from ${FIRST_RG_YEAR}`);
  for (const { d, m } of outturnPages) {
    const { content } = page(d.base_path);
    const year = `${m[1]}-${m[2].slice(2)}`;
    const a = pick(content, (x) => x.content_type === ODS_MIME && /\(RG\).*detailed grants/i.test(x.title ?? ""), `RG detailed grants ${year}`);
    files.push({ id: `rg_detailed_${year}`, kind: "ods", publisher: "Ministry of Housing, Communities and Local Government", content, attachment: a, edition: year });
  }

  // 3. Revenue Account budget, part 1.
  const [b1, b2] = BUDGET_YEAR.split("-");
  const budgetSlug = `${b1}-to-20${b2}-budget-individual-local-authority-data`;
  const budget = docs.find((d) => d.base_path.endsWith(budgetSlug));
  if (!budget) throw new Error(`${COLLECTION}: no ${BUDGET_YEAR} budget individual authority page`);
  {
    const { content } = page(budget.base_path);
    const a = pick(content, (x) => x.content_type === ODS_MIME && /\(RA\).*part 1/i.test(x.title ?? ""), `RA ${BUDGET_YEAR} part 1`);
    files.push({ id: `ra_budget_${BUDGET_YEAR}`, kind: "ods", publisher: "Ministry of Housing, Communities and Local Government", content, attachment: a, edition: BUDGET_YEAR });
  }

  // 4. The outturn specific guidance notes (an HTML publication; the content API JSON is kept).
  {
    const parentPath = "/government/publications/general-fund-revenue-account-outturn";
    const parent = json(`${GOVUK_API}${parentPath}`);
    const a = pick(parent, (x) => /specific guidance notes/i.test(x.title ?? ""), "specific guidance notes");
    const guidancePath = a.url.startsWith("/") ? a.url : new URL(a.url).pathname;
    files.push({
      id: "ro_specific_guidance",
      kind: "json",
      file: "ro-specific-guidance-notes.json",
      publisher: "Ministry of Housing, Communities and Local Government",
      content: parent,
      attachment: { title: a.title, url: `${GOVUK_API}${guidancePath}`, pageUrl: `https://www.gov.uk${guidancePath}` },
      edition: parent.public_updated_at?.slice(0, 10)
    });
  }

  // 5. Department for Education, children looked after on 31 March by characteristics.
  {
    const releases = json(`${EES_API}/publications/${DFE_PUBLICATION}/releases`);
    const latest = releases.find((r) => r.latestRelease) ?? releases[0];
    if (!latest) throw new Error(`${DFE_PUBLICATION}: no releases listed`);
    const sets = json(`${EES_API}/data-set-files?releaseId=${latest.id}&pageSize=40`);
    const set = (sets.results ?? []).find((s) => s.title === DFE_DATA_SET);
    if (!set) throw new Error(`${DFE_PUBLICATION} ${latest.title}: no data set titled "${DFE_DATA_SET}"`);
    const detail = json(`${EES_API}/data-set-files/${set.id}`);
    const fileName = detail.file?.name;
    if (!/^[\w.-]+\.csv$/.test(fileName ?? "")) throw new Error(`${DFE_DATA_SET}: no CSV file name in the data set's details`);
    files.push({
      id: "dfe_cla_characteristics",
      kind: "csv",
      publisher: "Department for Education",
      content: {
        title: "Children looked after in England including adoptions",
        base_path: null,
        pageUrl: `${EES_SITE}/find-statistics/${DFE_PUBLICATION}/${latest.slug}`,
        release: latest.title,
        public_updated_at: latest.published
      },
      attachment: {
        title: set.title,
        url: `${EES_API}/data-set-files/${set.id}/download`,
        pageUrl: `${EES_SITE}/data-catalogue/data-set/${set.id}`,
        fileName
      },
      edition: latest.title
    });
  }
  return files;
}

function fileNameFor(item) {
  if (item.file) return safeFileName(item.file);
  if (item.attachment.fileName) return safeFileName(item.attachment.fileName);
  return safeFileName(decodeURIComponent(new URL(safeUrl(item.attachment.url)).pathname.split("/").pop()));
}

function main() {
  const force = process.argv.includes("--force");
  mkdirSync(RAW_DIR, { recursive: true });
  const held = new Map(readManifest().map((entry) => [entry.id, entry]));
  const manifest = [];

  for (const item of discover()) {
    const file = fileNameFor(item);
    const target = path.join(RAW_DIR, file);
    const previous = held.get(item.id);
    const reuse = !force && previous?.url === item.attachment.url && previous?.file === file && existsSync(target);

    if (!reuse) {
      const part = `${target}.part`;
      rmSync(part, { force: true });
      curl(item.attachment.url, part);
      const kind = sniff(readFileSync(part).subarray(0, 4096));
      if (kind !== item.kind) {
        const title = kind === "html" ? botCheckTitle(readFileSync(part, "utf8")) : null;
        rmSync(part, { force: true });
        refuse(`${item.attachment.url} read as ${kind}, expected ${item.kind}${title ? `; bot check page "${title}"` : ""}`);
      }
      if (item.kind === "json") {
        const body = JSON.parse(readFileSync(part, "utf8"));
        if (body.document_type !== "html_publication" || !body.details?.body) {
          rmSync(part, { force: true });
          refuse(`${item.attachment.url} is not the guidance page's content (document type ${body.document_type})`);
        }
      }
      renameSync(part, target);
    }

    const hash = sha256(target);
    const bytes = statSync(target).size;
    const checked = CHECKED_SHA256[file];
    const verdict = !checked
      ? "no hash checked by hand for this file"
      : hash === checked
        ? "matches the hash checked on 23 Dec 2026"
        : "DOES NOT MATCH the hash checked on 23 Dec 2026: look before using it";
    console.log(`${item.id.padEnd(26)} ${reuse ? "held   " : "fetched"}  ${bytes.toLocaleString("en-GB").padStart(11)} bytes  sha256 ${hash}  ${verdict}`);

    const pageUrl = item.attachment.pageUrl && item.kind === "json"
      ? item.attachment.pageUrl
      : item.content.pageUrl ?? `https://www.gov.uk${item.content.base_path}`;
    manifest.push({
      id: item.id,
      edition: item.edition,
      publisher: item.publisher,
      page: item.content.title,
      pageUrl,
      title: item.attachment.title,
      url: item.attachment.url,
      ...(item.attachment.pageUrl && item.kind !== "json" ? { dataSetUrl: item.attachment.pageUrl } : {}),
      file,
      bytes,
      sha256: hash,
      updated: item.content.public_updated_at,
      fetchedAt: reuse && previous?.sha256 === hash ? previous.fetchedAt : new Date().toISOString().slice(0, 10)
    });
  }

  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
  console.log(`\nWrote ${path.relative(process.cwd(), MANIFEST)} (${manifest.length} files).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
