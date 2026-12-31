#!/usr/bin/env node
/**
 * Illegal working civil penalties, by council and list year, from every list of penalties
 * the Home Office has named (July 2008 to the latest list), placed through the ONS Postcode
 * Directory. Writes one committed mart the build reads; the inputs stay outside the repo.
 *
 *   inputs (private store, not in the repo, not seen by CI):
 *     ~/observatory-data/raw/illegal_working_penalties/penalties_all_2026-12-31.csv   (one row per printed row)
 *     ~/observatory-data/raw/illegal_working_penalties/README.md           (build date)
 *     ~/observatory-data/raw/onspd_2026-11/ONSPD_NOV_2026.zip              (ONS Postcode Directory)
 *     ~/tompickup.co.uk/docs/research/sponsor-licences/national/verification/amount_corrections_2026-12-14.csv
 *     ~/tompickup.co.uk/docs/research/sponsor-licences/national/penalty_identity_full_2026-12-31.csv
 *       (one row per distinct named penalty: kind of liable party, and for a company the
 *       Companies House number with the grade of the match)
 *   output:
 *     src/data/live/illegal-working-penalties.json   (committed)
 *
 * What is counted. A distinct named penalty: a row with no `dup_of` (repeat printings of the
 * same penalty are collapsed onto the first), less every penalty the Home Office later
 * removed from or changed on its page (`removed_later` set, and the row it repeats). These
 * are penalties on the Home Office's named lists (an employer named twice counts twice), never all penalties issued: GOV.UK names an
 * employer only if it has not paid 28 days after appeal rights end, or on a second or later
 * penalty.
 *
 * Where. The postcode is the employer's address as the list prints it. It is normalised
 * (upper case, no spaces) and looked up in the ONSPD, live or terminated, for its local
 * authority (lad26cd). Stray punctuation printed with a postcode (for example a trailing
 * bracket) is ignored and counted in `punctuationIgnored`. A postcode not in the directory is
 * not corrected or guessed; the
 * penalty is counted as not placed, with the reason. Lists before September 2009 printed a
 * location only, so no penalty in them is placed (75 could be through later reprints; one
 * rule is kept instead, as in the store's own map work).
 *
 * When. The list year is the year the list's period starts. It is the list period, not the
 * date of the work, the penalty or publication.
 *
 * Value. The final value as published, with the three readings in the amount corrections
 * file applied (two rows printing two figures, one printed with spaces). Values that
 * cannot be read are left out of the sums and counted.
 *
 * Who. Each penalty carries the kind of liable party the list prints: a company, an
 * individual or unincorporated business, another body, or no liable party at all (a business
 * name only: almost all in the 2009 and 2010 editions). Distinct companies are counted by
 * Companies House number, for penalties matched to the register with certainty only. A
 * probable match, an ambiguous name and a name not found are counted as penalties and never
 * as companies. Individuals are not counted as distinct people: that needs name matching
 * this script does not do. So there is no count of all distinct employers, only of companies.
 *
 * No name, address, postcode or company number is written to the mart: only council codes,
 * counts and sums.
 *
 *   node scripts/transform/transform-illegal-working-penalties.mjs
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { fileSha256, parseCsvGrid, readCsv } from "../lib/csv-parser.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const STORE = resolve(homedir(), "observatory-data/raw/illegal_working_penalties");
const PENALTIES = resolve(STORE, "penalties_all_2026-12-31.csv");
const README = resolve(STORE, "README.md");
const ONSPD_ZIP = resolve(homedir(), "observatory-data/raw/onspd_2026-11/ONSPD_NOV_2026.zip");
const ONSPD_MEMBER = "Data/ONSPD_NOV_2026_UK.csv";
const CORRECTIONS = resolve(
  homedir(),
  "tompickup.co.uk/docs/research/sponsor-licences/national/verification/amount_corrections_2026-12-14.csv"
);
const IDENTITY = resolve(
  homedir(),
  "tompickup.co.uk/docs/research/sponsor-licences/national/penalty_identity_full_2026-12-31.csv"
);
const IDENTITY_READ = "2026-12-13";
const ROUTES = resolve(ROOT, "src/data/live/local-route-latest.json");
const OUT = resolve(ROOT, "src/data/live/illegal-working-penalties.json");

const FIRST_PLACED_LIST = "2009-09-01";
const POSTCODE_SHAPE = /^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$/;

const missing = [PENALTIES, README, ONSPD_ZIP, CORRECTIONS, IDENTITY, ROUTES].filter((path) => !existsSync(path));
if (missing.length > 0) {
  console.error(
    "transform-illegal-working-penalties: the private penalty store is not on this machine, so the mart " +
      "cannot be rebuilt here. The committed src/data/live/illegal-working-penalties.json is unchanged and " +
      `the build reads it. Missing:\n  ${missing.join("\n  ")}`
  );
  process.exit(1);
}

const round2 = (value) => Math.round(value * 100) / 100;
const normalisePostcode = (raw) => {
  const key = String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return POSTCODE_SHAPE.test(key) ? key : "";
};

// 1. Rows, repeat printings and removals.
const rows = readCsv(PENALTIES);
const byPid = new Map(rows.map((row) => [row.pid, row]));
const removed = new Set();
for (const row of rows) {
  if (!row.removed_later) continue;
  removed.add(row.pid);
  if (row.dup_of) removed.add(row.dup_of);
}
const repeatRows = rows.filter((row) => row.dup_of).length;
const removedRows = rows.filter((row) => row.removed_later).length;
const distinct = rows.filter((row) => !row.dup_of && !removed.has(row.pid));
for (const row of rows) {
  if (row.dup_of && !byPid.has(row.dup_of)) throw new Error(`${row.pid} repeats ${row.dup_of}, which is not in the store.`);
}

// 2. Values: published value, with the corrections file's readings.
const corrections = new Map(
  readCsv(CORRECTIONS)
    .filter((row) => row.file === "penalties_all.csv" && row.correct_reading_gbp !== "")
    .map((row) => [row.pid, Number(row.correct_reading_gbp)])
);
let correctionsApplied = 0;
const valueOf = (row) => {
  if (corrections.has(row.pid)) {
    const corrected = corrections.get(row.pid);
    if (Number(row.penalty_value) !== corrected) correctionsApplied += 1;
    return corrected;
  }
  if (row.penalty_value === "") return null;
  const value = Number(row.penalty_value);
  if (!Number.isFinite(value)) throw new Error(`${row.pid}: penalty_value "${row.penalty_value}" is not a number.`);
  return value;
};
for (const row of distinct) {
  row._value = valueOf(row);
  if (row._value !== null && (row._value < 500 || row._value > 360000)) {
    throw new Error(`${row.pid}: value ${row._value} is outside the £500 to £360,000 range every checked list keeps to.`);
  }
  row._postcode = normalisePostcode(row.postcode);
  // Printed with something other than letters, digits and spaces, yet a whole postcode once that is dropped.
  row._punctuation = row._postcode !== "" && /[^A-Za-z0-9\s]/.test(String(row.postcode ?? ""));
  row._year = Number(row.period_start.slice(0, 4));
}

// 2b. Who is named: kind of liable party and, for companies, the Companies House match.
const KINDS = {
  company: "company",
  "individual or unincorporated": "individual",
  "no liable party printed": "noPartyPrinted",
  "other body": "otherBody"
};
const KIND_KEYS = Object.values(KINDS);
const GRADES = { certain: "certain", probable: "probable", ambiguous: "ambiguous", "not found": "notFound" };
const identityRows = readCsv(IDENTITY);
const identity = new Map(identityRows.map((row) => [row.pid, row]));
if (identity.size !== identityRows.length) throw new Error("The identity file names a penalty more than once.");
if (identity.size !== distinct.length) {
  throw new Error(
    `The identity file has ${identity.size} penalties and the store has ${distinct.length} distinct named penalties. ` +
      "It was built for another edition of the store: rebuild it before this mart."
  );
}
for (const row of distinct) {
  const match = identity.get(row.pid);
  if (!match) throw new Error(`${row.pid} is not in the identity file.`);
  if (match.liable_party !== row.liable_party) throw new Error(`${row.pid}: the identity file and the store print different liable parties.`);
  row._kind = KINDS[match.kind];
  if (!row._kind) throw new Error(`${row.pid}: kind "${match.kind}" is not one this script knows.`);
  if (row._kind !== "company") {
    if (match.ch_number) throw new Error(`${row.pid}: a company number on a row that is not a company.`);
    continue;
  }
  row._grade = GRADES[match.ch_grade];
  if (!row._grade) throw new Error(`${row.pid}: match grade "${match.ch_grade}" is not one this script knows.`);
  if (row._grade === "certain") {
    if (!/^[A-Z0-9]{8}$/.test(match.ch_number)) throw new Error(`${row.pid}: a certain match with no usable company number.`);
    row._company = match.ch_number;
  }
}
const byKind = (list) =>
  Object.fromEntries(
    KIND_KEYS.map((key) => {
      const ofKind = list.filter((row) => row._kind === key);
      return [key, { named: ofKind.length, value: round2(ofKind.reduce((sum, row) => sum + (row._value ?? 0), 0)) }];
    })
  );
// Distinct companies among the penalties in `list`, by Companies House number, certain matches only.
const companiesIn = (list) => {
  const perCompany = new Map();
  let penalties = 0;
  const notCounted = { probable: 0, ambiguous: 0, notFound: 0 };
  for (const row of list) {
    if (row._kind !== "company") continue;
    penalties += 1;
    if (row._grade === "certain") perCompany.set(row._company, (perCompany.get(row._company) ?? 0) + 1);
    else notCounted[row._grade] += 1;
  }
  const repeat = [...perCompany.values()].filter((count) => count > 1);
  return {
    penalties,
    matchedPenalties: [...perCompany.values()].reduce((sum, count) => sum + count, 0),
    distinctCompanies: perCompany.size,
    companiesNamedMoreThanOnce: repeat.length,
    penaltiesOnThoseCompanies: repeat.reduce((sum, count) => sum + count, 0),
    penaltiesNotMatched: notCounted
  };
};

// 3. The ONSPD: local authority for every postcode the distinct penalties print.
const wanted = new Set(distinct.map((row) => row._postcode).filter(Boolean));
const ladByPostcode = new Map();
let onspdHeader = null;
await new Promise((resolveRead, rejectRead) => {
  const unzip = spawn("unzip", ["-p", ONSPD_ZIP, ONSPD_MEMBER]);
  const lines = createInterface({ input: unzip.stdout, crlfDelay: Infinity });
  let ladIndex = -1;
  let pcdIndex = -1;
  lines.on("line", (line) => {
    if (onspdHeader === null) {
      onspdHeader = parseCsvGrid(`${line}\n`)[0];
      ladIndex = onspdHeader.indexOf("lad26cd");
      pcdIndex = onspdHeader.indexOf("pcds");
      if (ladIndex < 0 || pcdIndex < 0) rejectRead(new Error(`ONSPD header has no lad26cd or pcds: ${line.slice(0, 200)}`));
      return;
    }
    // pcd7 is the first field; skip the parse unless it is a postcode the lists print.
    const key = line.slice(1, 9).replace(/[^A-Z0-9]/g, "");
    if (!wanted.has(key)) return;
    const cells = parseCsvGrid(`${line}\n`)[0];
    ladByPostcode.set(cells[pcdIndex].replace(/\s/g, ""), cells[ladIndex]);
  });
  lines.on("close", resolveRead);
  unzip.on("error", rejectRead);
  unzip.on("close", (code) => {
    if (code !== 0) rejectRead(new Error(`unzip exited ${code} reading ${ONSPD_MEMBER}`));
  });
});

// 4. Councils: the codes of the Home Office local authority table this site uses.
const routes = JSON.parse(readFileSync(ROUTES, "utf8"));
const councils = new Map(routes.areas.map((area) => [area.areaCode, area]));
// The ONSPD and the Home Office table both key Barnsley and Sheffield E08000038 and E08000039.
// Older files use E08000016 and E08000019; map them if a future edition brings them back.
const RECODE = { E08000016: "E08000038", E08000019: "E08000039" };

const REASONS = {
  before_postcodes: "Listed before September 2009, when the lists printed a location but no postcode",
  no_usable_postcode: "No postcode, or one not shaped like a UK postcode, printed with the penalty",
  not_in_directory: "Postcode printed is not in the ONS Postcode Directory, live or terminated (not corrected by guesswork)",
  outside_councils: "Postcode is in the directory but not in a council in the Home Office local authority table"
};

const placed = [];
const unplaced = Object.fromEntries(Object.keys(REASONS).map((key) => [key, { count: 0, value: 0, valueBlank: 0 }]));
for (const row of distinct) {
  let reason = null;
  if (row.period_start < FIRST_PLACED_LIST) reason = "before_postcodes";
  else if (!row._postcode) reason = "no_usable_postcode";
  else if (!ladByPostcode.has(row._postcode)) reason = "not_in_directory";
  else {
    const lad = ladByPostcode.get(row._postcode);
    row._area = RECODE[lad] ?? lad;
    if (!councils.has(row._area)) reason = "outside_councils";
  }
  if (reason) {
    row._reason = reason;
    const bucket = unplaced[reason];
    bucket.count += 1;
    if (row._value === null) bucket.valueBlank += 1;
    else bucket.value += row._value;
  } else placed.push(row);
}
for (const bucket of Object.values(unplaced)) bucket.value = round2(bucket.value);

// 5. Lists: periods, the latest, and the window of the latest four quarters.
const periods = [...new Set(distinct.map((row) => `${row.period_start}|${row.period_end}`))].sort();
const latestEnd = distinct.map((row) => row.period_end).sort().at(-1);
const latestStart = distinct.filter((row) => row.period_end === latestEnd).map((row) => row.period_start).sort()[0];
const windowStart = (() => {
  const end = new Date(`${latestEnd}T00:00:00Z`);
  const start = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth() + 1, 1));
  return start.toISOString().slice(0, 10);
})();
const inWindow = (row) => row.period_start >= windowStart && row.period_end <= latestEnd;
const windowLists = periods.filter((p) => p.split("|")[0] >= windowStart);

// 6. Aggregate.
const sumValues = (list) => round2(list.reduce((sum, row) => sum + (row._value ?? 0), 0));
const blank = (list) => list.filter((row) => row._value === null).length;
const areaRows = new Map();
for (const row of placed) {
  const entry = areaRows.get(row._area) ?? { areaCode: row._area, years: new Map(), all: [], window: [] };
  entry.all.push(row);
  if (inWindow(row)) entry.window.push(row);
  const year = entry.years.get(row._year) ?? [];
  year.push(row);
  entry.years.set(row._year, year);
  areaRows.set(row._area, entry);
}
const areas = [...areaRows.values()]
  .sort((a, b) => a.areaCode.localeCompare(b.areaCode))
  .map((entry) => ({
    areaCode: entry.areaCode,
    named: entry.all.length,
    value: sumValues(entry.all),
    valueBlank: blank(entry.all),
    latestFourQuarters: { named: entry.window.length, value: sumValues(entry.window) },
    byKind: byKind(entry.all),
    companies: companiesIn(entry.all),
    byYear: [...entry.years.entries()]
      .sort(([a], [b]) => a - b)
      .map(([year, list]) => ({ year, named: list.length, value: sumValues(list) }))
  }));

const years = [...new Set(distinct.map((row) => row._year))].sort((a, b) => a - b);
const national = years.map((year) => {
  const all = distinct.filter((row) => row._year === year);
  const inPlace = all.filter((row) => !row._reason);
  return {
    year,
    lists: new Set(all.map((row) => row.pid.replace(/_\d+$/, ""))).size,
    named: all.length,
    value: sumValues(all),
    valueBlank: blank(all),
    byKind: byKind(all),
    placed: inPlace.length,
    placedValue: sumValues(inPlace),
    unplaced: Object.fromEntries(Object.keys(REASONS).map((key) => [key, all.filter((row) => row._reason === key).length]))
  };
});
const fromSep2009 = distinct.filter((row) => row.period_start >= FIRST_PLACED_LIST);
const windowAll = distinct.filter(inWindow);

// 7. Write.
const buildDate = (() => {
  const match = readFileSync(README, "utf8").match(/Built (\d{1,2} \w+ \d{4})/);
  if (!match) throw new Error("The store README no longer says when it was built (\"Built <date>\").");
  return new Date(`${match[1]} UTC`).toISOString().slice(0, 10);
})();
// The README's "In brief" gives the latest list's publication date: "... 30 June 2026 (published 30 November 2026)".
const latestPublished = (() => {
  const match = readFileSync(README, "utf8").match(/\(published (\d{1,2} \w+ \d{4})\)/);
  return match ? new Date(`${match[1]} UTC`).toISOString().slice(0, 10) : null;
})();
const latestTitle = rows.find((row) => row.period_end === latestEnd && row.period_as_published)?.period_as_published ?? null;

const mart = {
  generatedAt: new Date().toISOString().slice(0, 10),
  scope: "enforcement_context",
  measure:
    "Penalties on the Home Office's illegal working civil penalty lists: distinct named penalties, not all penalties issued and not distinct employers (an employer named for two penalties counts twice). " +
    "GOV.UK names an employer that has not paid, or is not making regular payments, 28 days after it has exhausted its objection and appeal rights, and any employer served with a second or later penalty once those rights are exhausted, whether or not it has paid.",
  workerStatus: "The lists do not publish the immigration status of the workers. No count here says anything about asylum seekers.",
  yearRule: "List year is the year the list's period starts: the list period, not the date of the work or of the penalty.",
  placeRule:
    "Council is the local authority of the employer's postcode as the list prints it, from the ONS Postcode Directory. " +
    "The Home Office notes penalties are issued by the region they were reported in, which may differ from the address.",
  partyKindRule:
    "Kind of liable party is read from the name the list prints: a company (the printed name carries a company suffix or a misspelling of one), an individual or unincorporated business, another body, or no liable party printed (a business name only: almost all in the editions of 2009 and 2010). " +
    "It says who the penalty was served on, not who owns or runs the business.",
  companiesRule:
    "Distinct companies are counted by Companies House number, only for penalties whose printed name was matched to one company on the register with certainty. Penalties with a probable match, an ambiguous name or a name not found are counted as penalties and not as companies, so the count is a floor. " +
    "A company penalised at premises in two councils is counted once in each council and once in the total, so council counts do not add up to the total. " +
    "Individuals are not counted as distinct people, so there is no count of all distinct employers.",
  notATrend:
    "List years are not a trend: the rule on who is named dates from a publishing policy of January 2012 and earlier lists followed different rules, one national list replaced the six regional lists from October 2024, and the maximum penalty rose on 13 February 2024.",
  source: {
    publisher: "Home Office",
    title: "Illegal working civil penalties for UK employers",
    collectionUrl: "https://www.gov.uk/government/publications/illegal-working-penalties-uk-report",
    latestList: { periodStart: latestStart, periodEnd: latestEnd, periodAsPublished: latestTitle, published: latestPublished },
    firstList: distinct.map((row) => row.period_start).sort()[0],
    licence: "Open Government Licence v3.0",
    store: {
      built: buildDate,
      description:
        "Every named list the Home Office (and before it the Border and Immigration Agency and the UK Border Agency) published, as held by GOV.UK and the UK Government Web Archive and Internet Archive, collected and checked row by row. Private research store; not in this repository.",
      sha256: fileSha256(PENALTIES),
      lists: new Set(rows.map((row) => row.pid.replace(/_\d+$/, ""))).size,
      rowsPrinted: rows.length,
      repeatRows,
      removedOrChangedRows: removedRows,
      amountCorrectionsApplied: correctionsApplied
    },
    identity: {
      description:
        "Kind of liable party for every distinct named penalty and, for companies, the Companies House number with the grade of the match (certain, probable, ambiguous, not found). Private research file; not in this repository.",
      register: "Companies House, company names and registered offices",
      registerUrl: "https://find-and-update.company-information.service.gov.uk/",
      registerRead: IDENTITY_READ,
      sha256: fileSha256(IDENTITY),
      penalties: identity.size
    },
    postcodeDirectory: {
      publisher: "Office for National Statistics",
      title: "ONS Postcode Directory",
      edition: "November 2026",
      column: "lad26cd",
      url: "https://geoportal.statistics.gov.uk/",
      licence:
        "Open Government Licence v3.0. Contains OS data © Crown copyright and database right; contains Royal Mail data © Royal Mail copyright and database right; source: Office for National Statistics licensed under the Open Government Licence v3.0.",
      postcodesLookedUp: wanted.size,
      postcodesFound: ladByPostcode.size
    }
  },
  totals: {
    named: distinct.length,
    value: sumValues(distinct),
    valueBlank: blank(distinct),
    namedFromSep2009: fromSep2009.length,
    valueFromSep2009: sumValues(fromSep2009),
    placed: placed.length,
    placedValue: sumValues(placed),
    punctuationIgnored: placed.filter((row) => row._punctuation).length,
    councilsWithAny: areas.length,
    byKind: byKind(distinct),
    companies: companiesIn(distinct)
  },
  latestFourQuarters: {
    from: windowStart,
    to: latestEnd,
    lists: windowLists.map((p) => ({ periodStart: p.split("|")[0], periodEnd: p.split("|")[1] })),
    named: windowAll.length,
    value: sumValues(windowAll),
    placed: windowAll.filter((row) => !row._reason).length,
    byKind: byKind(windowAll),
    companies: companiesIn(windowAll)
  },
  unplaced: Object.entries(unplaced).map(([reason, bucket]) => ({ reason, label: REASONS[reason], ...bucket })),
  coverageGaps: [
    { period: "August and December 2008, February to May 2009", status: "not_known", note: "Monthly editions not found; whether each was issued is not known." },
    { period: "One quarterly edition between December 2009 and July 2010", status: "not_known", note: "Not found; whether it was issued is not known." },
    { period: "1 October 2010 to 30 June 2011", status: "none_expected", note: "No lists: the index pages of 2011 link none, and the next lists follow the January 2012 publishing policy." },
    { period: "October to December 2012, April to June 2013, October to December 2013", status: "not_known", note: "No list found for any region; whether published is not known." },
    { period: "January to March 2016", status: "not_known", note: "No list found for any region; whether published is not known." },
    { period: "October to December 2016, Wales and South West", status: "published_not_found", note: "Named in the page's change history (14 June 2017); the file is in neither web archive." },
    { period: "October to December 2017, North West", status: "not_published", note: "The page's change history names this quarter for the other five regions only." },
    { period: "1 October 2019 to 31 December 2020", status: "combined_list", note: "One list for 15 months per region, published in November 2021 after a pause of about 20 months. Counted in list year 2019; no list starts in 2020." },
    { period: "July to September 2021, Wales and South West; October to December 2021, North East, Yorkshire and Humber", status: "not_published", note: "No entry in the page's change history names these quarters." },
    { period: "October to December 2022, Scotland and Northern Ireland", status: "not_published", note: "No entry in the page's change history names this quarter." },
    { period: "Lists from April to June 2024 onwards", status: "national_list", note: "One national list replaced the six regional lists, first published on 31 October 2024; \"Data for October 2024\" was published on 29 May 2026 as rows previously omitted." }
  ],
  national,
  areas
};

writeFileSync(OUT, `${JSON.stringify(mart, null, 2)}\n`);
console.log(
  JSON.stringify(
    {
      rowsPrinted: rows.length, repeatRows, removedRows, distinct: distinct.length, fromSep2009: fromSep2009.length,
      placed: placed.length, unplaced: Object.fromEntries(Object.entries(unplaced).map(([k, v]) => [k, v.count])),
      value: mart.totals.value, valueFromSep2009: mart.totals.valueFromSep2009, placedValue: mart.totals.placedValue,
      correctionsApplied, councilsWithAny: areas.length, window: mart.latestFourQuarters,
      byKind: mart.totals.byKind, companies: mart.totals.companies
    },
    null,
    1
  )
);
