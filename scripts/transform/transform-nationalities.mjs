/**
 * The asylum system by nationality: one mart from the Home Office detailed datasets that
 * fetch-routes.mjs already downloads. Runs after transform-routes.mjs in `npm run ingest:routes`.
 *
 * Its own directory (data/marts/nationalities/), because transform-routes empties
 * data/marts/uk_routes/ on every run.
 *
 * What it refuses to do:
 *  - write anything if the nationality rows of any series do not add up, exactly, to the totals
 *    on that table's own pivot sheet for each of the eight quarters it shows. Both are whole
 *    counts from one workbook, so the tolerance is nothing: a difference of one is a misread.
 *  - write anything if two labels differ only in spelling and no checked alias joins them.
 *  - fill a gap. Where a sheet does not split a period by nationality the count is null and the
 *    publisher's marker is kept (see scripts/lib/nationality-series.mjs).
 *
 * Not built, on purpose: returns of foreign national offenders by nationality (Ret_D03, Ret_D04).
 * The site's rule is that those returns carry no nationality.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import xlsx from "../lib/xlsx.mjs";
import { readRoutesManifest, releasePageUrl, releaseSectionUrl, resolveSource } from "../lib/route-release.mjs";
import { assertNoUnaliasedVariants, nationalityDisplayName, nationalitySlug, readNameAliases } from "../lib/nationality-names.mjs";
import { buildNationalitySeries, isoDate, nationalityIndex, readTableNotes, stringifyMart } from "../lib/nationality-series.mjs";
import { SERIES, WORKBOOKS } from "../lib/nationality-series-specs.mjs";
import { buildDetentionSummary } from "../lib/detention-summary.mjs";

const rawDir = path.resolve("data/raw/uk_routes");
const martPath = path.resolve("data/marts/nationalities/asylum-nationalities.json");
const livePath = path.resolve("src/data/live/asylum-nationalities.json");
const detentionPath = path.resolve("src/data/live/detention.json");
const LICENCE = "Crown copyright, Open Government Licence v3.0";

const manifest = readRoutesManifest(path.resolve("data/raw/manifests/uk_routes.json"));
const aliases = readNameAliases(path.resolve("data/manual/nationality-name-aliases.csv"));

const books = {};
for (const [key, spec] of Object.entries(WORKBOOKS)) {
  const resolved = resolveSource(manifest, spec.sourceId);
  const filePath = path.join(rawDir, resolved.fileName);
  const bytes = readFileSync(filePath);
  const workbook = xlsx.read(bytes, { raw: true });
  const sheet = (name) => {
    if (!workbook.Sheets[name]) throw new Error(`${resolved.fileName} has no "${name}" sheet; it has ${workbook.SheetNames.join(", ")}`);
    return xlsx.utils.sheet_to_json(workbook.Sheets[name], { header: 1, raw: true, defval: "" });
  };
  const cover = sheet("Cover_sheet").map((row) => String(row[0] ?? "").trim()).filter(Boolean);
  books[key] = {
    sheet,
    notes: sheet("Notes"),
    source: {
      publisher: "Home Office",
      collection: "Immigration system statistics",
      dataset: cover[2] ?? spec.sourceId,
      edition: resolved.period.label,
      releaseDate: resolved.releaseDate,
      sourceUrl: releaseSectionUrl(resolved.period.slug, spec.section) ?? manifest.landing,
      releasePage: releasePageUrl(resolved.period.slug),
      attachmentUrl: resolved.sourceUrl,
      fileName: resolved.fileName,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      licence: LICENCE
    }
  };
}

const series = {};
const regionMaps = [];
const printed = new Map();
console.log("Reconciliation: nationality rows against each table's own pivot sheet (difference must be 0).");
for (const spec of SERIES) {
  const book = books[spec.workbook];
  const built = buildNationalitySeries(spec, book.sheet(spec.sheet), book.sheet(spec.table), aliases);
  const { notes, notices } = readTableNotes(book.notes, spec.table);
  series[spec.id] = {
    ...built.series,
    source: { ...book.source, table: spec.table, sheet: spec.sheet },
    ...(spec.status ? { status: spec.status } : {}),
    notes,
    ...(notices.length ? { notices } : {})
  };
  if ((spec.keyedBy ?? "nationality") === "nationality") regionMaps.push(built.regions);
  for (const [from, to] of built.printedAs) printed.set(from, { use: to, sheet: spec.sheet });
  for (const check of built.series.reconciliation) {
    console.log(`  ${spec.table.padEnd(9)} ${`"${check.against.split('row "')[1]}`.padEnd(52)} ${check.periods[0]} to ${check.periods.at(-1)}  sheet ${check.sheetTotals.join(" ")}  rows equal`);
  }
}

// One index of labels for every series: the name, its slug and whether it names a country.
const index = nationalityIndex(regionMaps);
assertNoUnaliasedVariants([...index.keys()]);
const slugs = new Map();
const nationalities = [...index]
  .sort(([a], [b]) => a.localeCompare(b, "en-GB"))
  .map(([name, info]) => {
    const slug = nationalitySlug(name);
    if (slugs.has(slug)) throw new Error(`"${name}" and "${slugs.get(slug)}" both make the slug "${slug}"`);
    slugs.set(slug, name);
    return {
      name,
      displayName: nationalityDisplayName(name),
      slug,
      region: info.region,
      ...(info.regions.length > 1 ? { regionsPrinted: info.regions } : {}),
      namesCountry: info.namesCountry,
      inSeries: Object.entries(series).filter(([, s]) => s.keyedBy === "nationality" && s.rows[name]).map(([id]) => id)
    };
  });

// Tables with no nationality column, kept whole so a page can say what is and is not split.
const national = {};
for (const table of ["Age_D02", "Age_D03"]) {
  const rows = books.ageAssessments.sheet(`Data_${table}`).filter((row) => row.some((cell) => String(cell).trim() !== ""));
  const { notes } = readTableNotes(books.ageAssessments.notes, table);
  national[table] = {
    title: String(rows[0][0]).replace(/ - dataset$/, ""),
    status: "Official statistics in development",
    nationalityPublished: false,
    source: { ...books.ageAssessments.source, table, sheet: `Data_${table}` },
    columns: rows[1].filter((cell) => String(cell).trim() !== ""),
    rows: rows.slice(2).map((row) => row.slice(0, rows[1].filter((cell) => String(cell).trim() !== "").length)),
    notes
  };
}

const first = Object.values(books)[0].source;
const editions = new Set(Object.values(books).map((b) => b.source.edition));
if (editions.size !== 1) throw new Error(`The workbooks are from different editions: ${[...editions].join(", ")}. Re-run "npm run fetch:routes".`);

const mart = {
  $note: "Built by scripts/transform/transform-nationalities.mjs. Never edit by hand.",
  title: "The asylum system by nationality",
  scope: "route_specific",
  basis: "published_statistic",
  release: { label: `Immigration system statistics, ${first.edition.replace(/^Year/, "year")}`, edition: first.edition, releaseDate: first.releaseDate, releasePage: first.releasePage },
  rules: {
    zero: "A nationality with no row in a period a sheet covers has 0: the sheets print no zeros.",
    nullValue: "null means the sheet does not split that period by nationality. The publisher's marker is in the measure's notByNationality.",
    names: "Labels are the Home Office's own. Aliases join two printings of one label and are listed in aliasesApplied.",
    reconciliation: "Each series adds up exactly to its table's own pivot sheet for the eight periods that sheet shows. Tolerance 0: both are whole counts from one workbook."
  },
  notBuilt: [{ tables: ["Ret_D03", "Ret_D04"], reason: "Returns of foreign national offenders carry no nationality on this site." }],
  aliasesApplied: [...printed].map(([asPublished, v]) => ({ asPublished, use: v.use, sheet: v.sheet })),
  nationalities,
  series,
  national
};

// The national detention summary no page reads yet, moved from a typed March 2026 filename to
// whichever workbook was fetched.
const detention = buildDetentionSummary({
  entering: books.detention.sheet("Data_Det_D01"),
  inDetention: books.detention.sheet("Data_Det_D02"),
  leaving: books.detention.sheet("Data_Det_D03"),
  source: books.detention.source,
  isoDate
});
const totalOf = (id, measure) => series[id].totals[measure];
const lastDate = series.inDetention.periods.at(-1);
if (detention.headline.in_detention_latest_date !== totalOf("inDetention", "people").all.at(-1) || detention.headline.in_detention_snapshot_date !== lastDate) {
  throw new Error("The detention summary and the nationality series disagree on people in detention at the latest date.");
}
// Nothing is written until every check above has passed: a refusal leaves the held mart, its
// live copy and the detention summary as they were.
mkdirSync(path.dirname(martPath), { recursive: true });
const body = stringifyMart(mart);
writeFileSync(martPath, body);
writeFileSync(livePath, body);
writeFileSync(detentionPath, `${JSON.stringify(detention, null, 2)}\n`);

console.log(`Aliases applied: ${mart.aliasesApplied.map((a) => `"${a.asPublished}" as "${a.use}" (${a.sheet})`).join("; ") || "none"}.`);
console.log(`Built ${path.relative(process.cwd(), martPath)}: ${nationalities.length} labels, ${Object.keys(series).length} series, ${(body.length / 1e6).toFixed(2)} MB, ${first.edition}.`);
