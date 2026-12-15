#!/usr/bin/env node
/**
 * Business sites by council, the denominator for named illegal working employers per
 * 10,000 business sites (src/lib/illegal-working-figures.ts).
 *
 * Source: Office for National Statistics, "UK business: activity, size and location",
 * the yearly workbook, Table 16: "Number of VAT and/or PAYE based local units in districts,
 * counties and unitary authorities within region and country by broad industry group".
 * A local unit is one site of a business (ONS note 1: "for example a factory or shop"),
 * which is closer to the premises a named list prints than an enterprise, whose location is
 * "generally the main operating site or the head office" (note 3).
 *
 * Read from the workbook on the ONS dataset page, never the Nomis API, which
 * scripts/lib/nomis-guard.mjs blocks. The IDBR snapshot date is not printed in the
 * workbook, so it is read from the release's bulletin and checked here.
 *
 * Writes:
 *   data/raw/ons_business/<file>.xlsx                       (gitignored)
 *   data/raw/manifests/ons_business.json                    (hash of the workbook)
 *   data/canonical/ons_business/local-units-by-council.json (committed extract)
 *
 *   node scripts/fetch/fetch-ons-business-sites.mjs
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "../lib/xlsx.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RAW_DIR = resolve(ROOT, "data/raw/ons_business");
const MANIFEST = resolve(ROOT, "data/raw/manifests/ons_business.json");
const EXTRACT = resolve(ROOT, "data/canonical/ons_business/local-units-by-council.json");
const DATASET =
  "https://www.ons.gov.uk/businessindustryandtrade/business/activitysizeandlocation/datasets/ukbusinessactivitysizeandlocation";
const BULLETIN = (year) =>
  `https://www.ons.gov.uk/businessindustryandtrade/business/activitysizeandlocation/bulletins/ukbusinessactivitysizeandlocation/${year}`;
const UA = { "user-agent": "Mozilla/5.0 (compatible; asylumstats-data-fetch)" };
const SHEET = "Table 16";
const TITLE_START = "Table 16 - Number of VAT and/or PAYE based local units in districts";
/** Council tiers only: unitary, district, metropolitan, London borough, Wales, Scotland, NI. */
const COUNCIL = /^(E06|E07|E08|E09|W06|S12|N09)\d{6}$/;
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";

async function text(url) {
  const response = await fetch(url, { headers: UA });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response.text();
}

const page = await text(DATASET);
const links = [...page.matchAll(/href="(\/file\?uri=[^"]*\/(\d{4})\/ukbusinessworkbook\2[a-z]*\.xlsx)"/g)].map((m) => ({
  url: `https://www.ons.gov.uk${m[1]}`,
  year: Number(m[2])
}));
if (links.length === 0) throw new Error(`No yearly workbook link on ${DATASET}`);
const latest = links.sort((a, b) => b.year - a.year)[0];
const fileName = decodeURIComponent(latest.url.split("/").pop());

const download = await fetch(latest.url, { headers: UA });
if (!download.ok) throw new Error(`${download.status} for ${latest.url}`);
const bytes = Buffer.from(await download.arrayBuffer());
if (bytes.length < 200_000) throw new Error(`${fileName} is only ${bytes.length} bytes: an error page, not the workbook`);
const sha256 = createHash("sha256").update(bytes).digest("hex");

const workbook = XLSX.read(bytes, { type: "buffer" });
const contents = XLSX.utils.sheet_to_json(workbook.Sheets.Contents, { header: 1, defval: "" });
const publishedText = contents.flat().map(String).find((cell) => /^Date published:/i.test(cell));
const publishedMatch = publishedText?.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)? (${MONTHS}) (\\d{4})`));
if (!publishedMatch) throw new Error("The Contents sheet no longer says when the workbook was published");
const published = new Date(`${publishedMatch[1]} ${publishedMatch[2]} ${publishedMatch[3]} 12:00 UTC`).toISOString().slice(0, 10);

const rows = XLSX.utils.sheet_to_json(workbook.Sheets[SHEET], { header: 1, defval: "" });
const title = String(rows[0]?.[0] ?? "").replace(/\s+/g, " ").trim();
if (!title.startsWith(TITLE_START)) throw new Error(`${SHEET} is no longer the local units table: "${title.slice(0, 120)}"`);
const header = rows.find((row) => row.includes("Total"));
const totalAt = header?.indexOf("Total") ?? -1;
if (totalAt < 1) throw new Error(`${SHEET} has no Total column`);

const units = {};
const names = {};
let ukTotal = null;
for (const row of rows) {
  const match = String(row[0]).match(/^([A-Z]\d{8}) : (.+)$/);
  if (!match) continue;
  const value = row[totalAt];
  if (match[1] === "K02000001") ukTotal = value;
  if (!COUNCIL.test(match[1])) continue;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${SHEET}: ${match[1]} has no usable total (${value})`);
  }
  units[match[1]] = value;
  names[match[1]] = match[2].trim();
}
if (typeof ukTotal !== "number") throw new Error(`${SHEET}: no United Kingdom row`);

const bulletinUrl = BULLETIN(latest.year);
const bulletin = (await text(bulletinUrl)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const snapshot = bulletin.match(new RegExp(`taken on (\\d{1,2}) (${MONTHS}) (\\d{4})`));
if (!snapshot) throw new Error(`The bulletin at ${bulletinUrl} no longer gives the IDBR snapshot date`);
const asAt = new Date(`${snapshot[1]} ${snapshot[2]} ${snapshot[3]} 12:00 UTC`).toISOString().slice(0, 10);

mkdirSync(RAW_DIR, { recursive: true });
writeFileSync(resolve(RAW_DIR, fileName), bytes);
const source = {
  publisher: "Office for National Statistics",
  title: `UK business: activity, size and location: ${latest.year}`,
  table: SHEET,
  tableTitle: title.replace(/^Table \d+ - /, "").replace(/\s*\[note[^\]]*\]/g, "").trim(),
  edition: String(latest.year),
  published,
  asAt,
  asAtSource: bulletinUrl,
  url: latest.url,
  landing: DATASET,
  licence: "Open Government Licence v3.0",
  rounding: "Counts control rounded to base 5 (workbook note 7)."
};
writeFileSync(
  MANIFEST,
  `${JSON.stringify({ dataset: "ons_business", ...source, file: fileName, sizeBytes: bytes.length, sha256, nextEdition: null }, null, 2)}\n`
);
mkdirSync(dirname(EXTRACT), { recursive: true });
writeFileSync(
  EXTRACT,
  `${JSON.stringify({ source: { ...source, workbookSha256: sha256 }, measure: "VAT and/or PAYE based local units (business sites)", ukTotal, units, names }, null, 2)}\n`
);
console.log(`${fileName}: ${Object.keys(units).length} councils, UK ${ukTotal} local units, snapshot ${asAt}, published ${published}`);
