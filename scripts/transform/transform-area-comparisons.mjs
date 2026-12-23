#!/usr/bin/env node
/**
 * Build the area comparisons mart: each council's asylum support and refugee scheme
 * figures beside HMRC median taxpayer income, and councils grouped into income fifths.
 *
 * Inputs, all already held (no network):
 *   data/marts/uk_routes/local-route-latest.json      Home Office Reg_02, via transform-routes
 *   data/marts/uk_routes/national-route-dashboard.json the Home Office source record
 *   src/data/live/income-taxpayers-la.json             HMRC SPI table 3.14, synced from UKD
 *   src/data/area-code-aliases.json                    the one code resolver
 *   data/canonical/mhclg_iod/iod2025-lad-imd.json       MHCLG English indices of deprivation
 *                                                      2025, File 10 v2, IMD worksheet, via
 *                                                      transform-iod (England only)
 *
 * Runs after transform-routes. The mart lives in data/marts/area_comparisons/, which no
 * other transform wipes: transform-routes empties data/marts/uk_routes/ on every run.
 *
 * Counts and HMRC income are carried exactly as read (basis "published"). Rates, ranks,
 * fifths, shares and correlations are computed here (basis "derived") and name their
 * inputs. A council in the Home Office table with no HMRC median income stops the build
 * unless it is listed in INCOME_EXCEPTIONS with the reason. An English council that does not
 * join the deprivation file (or a council in the file that joins no Home Office row) stops
 * the build by name. Councils outside England carry a deprivation block of nulls and a
 * note: the English indices do not cover them, and that is not a zero.
 *
 *   node scripts/transform/transform-area-comparisons.mjs
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { regNoteCitation } from "../lib/reg-notes.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path) => JSON.parse(readFileSync(resolve(ROOT, path), "utf8"));

const routes = read("data/marts/uk_routes/local-route-latest.json");
const dashboard = read("data/marts/uk_routes/national-route-dashboard.json");
// The workbook's Notes sheet, for citations: note numbers move between editions, so they
// are read by subject (REG_NOTE_SUBJECTS in scripts/lib/reg-notes.mjs), never typed.
const regNotes = read("data/marts/uk_routes/regional-la-notes.json");
const cite = (...subjects) => regNoteCitation(regNotes, ...subjects);
const regEdition = `${regNotes.edition.charAt(0).toLowerCase()}${regNotes.edition.slice(1)} edition`;
const POPULATION_NOTES = cite("populationEnglandWales", "populationScotland", "populationNorthernIreland");
const income = read("src/data/live/income-taxpayers-la.json");
const aliasFile = read("src/data/area-code-aliases.json");
const iod = read("data/canonical/mhclg_iod/iod2025-lad-imd.json");
const OUT = resolve(ROOT, "data/marts/area_comparisons/area-comparisons.json");

/** The one code resolver: a Home Office code to the code HMRC keys the same council under. */
const incomeCode = (areaCode) => aliasFile.aliases[areaCode] ?? areaCode;

/**
 * Councils in the Home Office table that HMRC gives no median income for. Each must be
 * listed here with the reason, or the build stops naming them. Isles of Scilly: HMRC
 * marks the row [Not available] in table 3.14 (income-taxpayers-la.json carries the note).
 */
const INCOME_EXCEPTIONS = [
  {
    areaCode: "E06000053",
    areaName: "Isles of Scilly",
    reason:
      "HMRC marks median income [Not available] for this authority in Survey of Personal Incomes table 3.14 (2023 to 2024). No estimate or neighbouring area is substituted, so the council has rates but no income rank and sits in no income fifth."
  }
];

/**
 * Cells the Home Office suppresses in Reg_02 (shown as *: fewer than 5 people, or secondary
 * suppression, the Homes for Ukraine note on disclosure control). Since R758 transform-routes carries them as null
 * with the reason in the area's notPublished record, so they are read from there rather
 * than listed here. In the year ending September 2026 edition they are City of London and
 * the Isles of Scilly, Homes for Ukraine column, as in March and June 2026.
 */
const SUPPRESSION_REASON =
  "Suppressed by the Home Office in Reg_02 (shown as *): fewer than 5 people, or secondary suppression, for disclosure control. Not a zero.";

const hoSource = dashboard.sources.find((s) => s.source_id === "local_immigration_groups");
if (!hoSource) throw new Error("national-route-dashboard.json has no local_immigration_groups source record.");
const hmrc = income.sources.hmrc_spi;

/** IoD 2025 File 10 rows by the code the workbook keys them under. */
const iodByCode = new Map(iod.councils.map((c) => [c.code, c]));
const IOD_KEYS = iod.measures.map((m) => m.key);
const DEPRIVATION_NOT_ENGLAND =
  "The English indices of deprivation cover England only. Scotland, Wales and Northern Ireland have their own separate indices, which are not carried here, so this council has no value. Not a zero.";

const SOURCES = {
  homeOffice: {
    publisher: "Home Office",
    title: "Immigration system statistics: regional and local authority data (Immigration groups)",
    table: "Reg_02: Immigration groups, by Local Authority",
    edition: hoSource.period_label,
    date: routes.snapshotDate,
    dateMeaning: "Snapshot date the counts are as at (last day of the quarter).",
    publishedAt: hoSource.release_date,
    sourceUrl: hoSource.source_url,
    attachmentUrl: hoSource.attachment_url,
    rowNote: "Read by scripts/transform/transform-routes.mjs from the column positions given on each measure. The worksheet row of each council is not held."
  },
  homeOfficeEngland: {
    publisher: "Home Office",
    title: "Immigration system statistics: regional and local authority data (Immigration groups)",
    table: "Reg_01: Immigration groups, by Region and Devolved Administration",
    cell: "The England total row (first data row)",
    edition: hoSource.period_label,
    date: routes.publishedEnglandTotals.snapshotDate,
    publishedAt: hoSource.release_date,
    sourceUrl: hoSource.source_url,
    attachmentUrl: hoSource.attachment_url
  },
  hmrc: {
    publisher: hmrc.publisher,
    title: hmrc.title,
    table: "3.14: Income and tax, by borough and district or unitary authority (median total income of taxpayers)",
    sheet: "Table_3_14",
    edition: income.edition,
    date: hmrc.publishedAt,
    dateMeaning: "Publication date. The figures are for the tax year named in the edition.",
    publishedAt: hmrc.publishedAt,
    sourceUrl: hmrc.url,
    landingPage: hmrc.landingPage,
    rowNote: "Each council's worksheet row and cell are carried on its income block."
  },
  iod: {
    publisher: iod.source.publisher,
    title: iod.source.title,
    table: `${iod.source.fileTitle}, worksheet ${iod.source.sheet}`,
    sheet: iod.source.sheet,
    file: iod.source.file,
    edition: "2025, File 10 version 2",
    date: iod.source.published,
    dateMeaning: "First publication date of the 2025 indices. The time points of the indicators behind them are set out in Annex A of the Technical Report (File 10, Notes sheet).",
    publishedAt: iod.source.published,
    reissuedAt: iod.source.reissued,
    reissueNote: iod.source.reissueNote,
    sourceUrl: iod.source.sourceUrl,
    landingPage: iod.source.landingPage,
    licence: iod.source.licence,
    licenceUrl: iod.source.licenceUrl,
    sha256: iod.source.sha256,
    coverage: iod.source.coverage,
    rowNote: "Each English council's worksheet row is carried on its deprivation block; the column of each value is in definitions.deprivation."
  }
};

/**
 * What each count is. Column letters are the Reg_02 positions transform-routes reads;
 * the note text was read from the year ending September 2026 edition of the workbook, and is word for word the same in the June 2026 edition. Column headers are not copied: several contain a spaced hyphen.
 */
const MEASURES = {
  supported: {
    field: "supportedAsylum",
    label: "People on asylum support",
    column: "I",
    counts:
      "People (including dependants) in receipt of Home Office asylum support under section 95, section 98 or section 4 of the Immigration and Asylum Act 1999, located in the council on the snapshot date. A stock. Excludes unaccompanied asylum seeking children and care leavers.",
    kind: "stock"
  },
  dispersal: {
    field: "dispersalAccommodation",
    label: "People in dispersal accommodation",
    column: "K",
    counts:
      "People on asylum support housed in dispersal accommodation, the longer term housing provided once a claim for asylum support is agreed. A stock on the snapshot date.",
    kind: "stock"
  },
  contingency: {
    field: "contingencyAccommodation",
    label: "People in contingency accommodation (hotels and other)",
    column: "L",
    counts:
      "People on asylum support in contingency accommodation: temporary accommodation, including hotels, used when there is not enough initial or dispersal accommodation. Not hotels alone. A stock on the snapshot date.",
    kind: "stock"
  },
  ukraine: {
    field: "homesForUkraineArrivals",
    label: "Homes for Ukraine arrivals",
    column: "D",
    counts:
      "Arrivals into the UK under the Homes for Ukraine sponsorship scheme, assigned to the council by the postcode of the sponsor's address (or the accommodation address if the applicant is not staying with the sponsor). A count of arrivals, not of people living in the council now: the Home Office says it is not necessarily where the person is and is not wholly comparable with the asylum and Afghan figures, which are stocks. Excludes the Scottish and Welsh government super sponsor routes and the Ukraine Family Scheme. May include some duplicate records. The workbook does not state the start date of the count in its notes.",
    kind: "arrivals",
    definitionSource:
      `Home Office, Immigration system statistics: regional and local authority data, workbook Notes sheet, notes relating to Homes for Ukraine (${cite("ukrainePostcode", "ukraineDuplicates", "ukraineFamilyScheme", "ukraineSuperSponsor", "ukraineSuperSponsorReg02")}), and the Reg_02 column D header; read from the ${regEdition} (published ${new Date(`${regNotes.releaseDate}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}). The Homes for Ukraine notes are word for word the same in the year ending June 2026 edition.`
  },
  afghan: {
    field: "afghanProgrammePopulation",
    label: "Afghan Resettlement Programme population",
    column: "E",
    counts:
      "People relocated under the Afghan Relocations and Assistance Policy, resettled under the Afghan Citizens Resettlement Scheme or on the Afghanistan Response Route, in transitional or settled accommodation in the council on the snapshot date. A stock.",
    kind: "stock"
  }
};
const MEASURE_KEYS = Object.keys(MEASURES);

// See SUPPRESSION_REASON above.
const SUPPRESSED = routes.areas.flatMap((area) =>
  Object.entries(MEASURES)
    .filter(([, m]) => area.notPublished?.[m.field] !== undefined)
    .map(([measure]) => ({ areaCode: area.areaCode, areaName: area.areaName, measure }))
);

const POPULATION = {
  column: "P",
  header: "Population",
  counts:
    `Residents, as published in Reg_02 beside the counts: ONS mid-2025 estimates for England and Wales (table MYE4), NRS mid-2025 estimates for Scotland, and NISRA mid-2025 estimates for Northern Ireland, per the workbook table ${POPULATION_NOTES} (${regEdition}). The denominator for every rate.`
};

const RATE_DP = 4;
const round = (value, dp) => Math.round(value * 10 ** dp) / 10 ** dp;
const rate = (count, population) => (count === null || !population ? null : round((count / population) * 10000, RATE_DP));

/**
 * Standard competition ranking, 1 = highest: equal values share the best rank and the
 * next rank skips (1, 2, 2, 4). Null values are not ranked.
 */
function competitionRanks(entries) {
  const valued = entries.filter((e) => e.value !== null).sort((a, b) => b.value - a.value);
  const ranks = new Map();
  valued.forEach((e, i) => {
    const prev = valued[i - 1];
    ranks.set(e.key, prev && prev.value === e.value ? ranks.get(prev.key) : i + 1);
  });
  return ranks;
}

/** Fractional (average) ranks, ascending, for Spearman's correlation. */
function averageRanks(values) {
  const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const ranks = new Array(values.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j += 1;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k += 1) ranks[order[k][1]] = avg;
    i = j + 1;
  }
  return ranks;
}

/** Spearman's rho as Pearson's correlation of average ranks, which handles ties exactly. */
function spearman(xs, ys) {
  const rx = averageRanks(xs);
  const ry = averageRanks(ys);
  const n = xs.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n;
  const my = ry.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i += 1) {
    sxy += (rx[i] - mx) * (ry[i] - my);
    sxx += (rx[i] - mx) ** 2;
    syy += (ry[i] - my) ** 2;
  }
  return round(sxy / Math.sqrt(sxx * syy), 4);
}

// One join, checked.
const suppressedKey = new Set(SUPPRESSED.map((s) => `${s.areaCode}:${s.measure}`));
const exceptionCodes = new Set(INCOME_EXCEPTIONS.map((e) => e.areaCode));
const missingIncome = [];
const seenIncomeCodes = new Set();
const missingDeprivation = [];
const joinedIod = new Map();

const councils = routes.areas.map((area) => {
  const code = incomeCode(area.areaCode);
  if (seenIncomeCodes.has(code)) throw new Error(`Two Home Office rows resolve to HMRC code ${code}.`);
  seenIncomeCodes.add(code);
  if (area.snapshotDate !== routes.snapshotDate) throw new Error(`Mixed snapshot dates at ${area.areaCode}.`);
  if (!Number.isFinite(area.population) || area.population <= 0) throw new Error(`No population for ${area.areaCode}.`);
  const hmrcRow = income.areas[code] ?? null;
  const median = hmrcRow?.medianIncome ?? null;
  if (median === null && !exceptionCodes.has(area.areaCode)) missingIncome.push(`${area.areaName} (${area.areaCode})`);
  if (median !== null && exceptionCodes.has(area.areaCode)) {
    throw new Error(`${area.areaName} (${area.areaCode}) is listed in INCOME_EXCEPTIONS but HMRC now publishes its median income. Remove the exception.`);
  }

  const iodRow = iodByCode.get(code) ?? null;
  if (area.countryName === "England" && !iodRow) missingDeprivation.push(`${area.areaName} (${area.areaCode}, looked up as ${code})`);
  if (area.countryName !== "England" && iodRow) throw new Error(`${area.areaName} (${area.areaCode}) is not in England but matches File 10 row ${iodRow.row}.`);
  if (iodRow) joinedIod.set(iodRow.code, area);
  const deprivation = {
    ...Object.fromEntries(IOD_KEYS.map((key) => [key, iodRow ? iodRow.values[key] : null])),
    basis: "published",
    source: "iod",
    code: iodRow?.code ?? null,
    sheet: iodRow ? iod.source.sheet : null,
    row: iodRow?.row ?? null,
    ...(area.countryName === "England" ? {} : { note: DEPRIVATION_NOT_ENGLAND })
  };

  const measures = {};
  for (const key of MEASURE_KEYS) {
    const raw = area[MEASURES[key].field];
    const suppressed = suppressedKey.has(`${area.areaCode}:${key}`);
    if (suppressed !== (raw === null)) {
      throw new Error(`${area.areaName} ${key} is ${raw}; a null count needs a notPublished reason and a reason needs a null count.`);
    }
    if (!suppressed && (!Number.isFinite(raw) || raw < 0)) throw new Error(`Invalid ${key} count for ${area.areaCode}.`);
    const count = suppressed ? null : raw;
    measures[key] = {
      count,
      countBasis: "published",
      source: "homeOffice",
      column: MEASURES[key].column,
      ...(suppressed ? { suppressed: true, note: SUPPRESSION_REASON } : {}),
      ratePer10k: rate(count, area.population),
      rateBasis: "derived",
      rateInputs: `${key}.count / population.value * 10000`,
      countRank: null,
      rateRank: null,
      rankBasis: "derived"
    };
  }

  return {
    areaCode: area.areaCode,
    incomeCode: code,
    areaName: area.areaName,
    regionName: area.regionName,
    countryName: area.countryName,
    snapshotDate: area.snapshotDate,
    population: { value: area.population, basis: "published", source: "homeOffice", column: POPULATION.column },
    measures,
    income: {
      medianIncome: median,
      basis: "published",
      source: "hmrc",
      sheet: hmrcRow?.source?.sheet ?? null,
      row: hmrcRow?.source?.row ?? null,
      cell: hmrcRow?.source?.cells?.medianIncome ?? null,
      edition: hmrcRow?.edition ?? income.edition,
      rank: null,
      fifth: null,
      rankBasis: "derived",
      fifthBasis: "derived",
      ...(median === null ? { note: INCOME_EXCEPTIONS.find((e) => e.areaCode === area.areaCode)?.reason ?? null } : {})
    },
    deprivation
  };
});

if (missingIncome.length) {
  throw new Error(
    `These councils in the Home Office table have no HMRC median income and are not in INCOME_EXCEPTIONS:\n  ${missingIncome.join("\n  ")}\n` +
      "Check the code resolver (src/data/area-code-aliases.json) before adding an exception."
  );
}
const iodUnjoined = iod.councils.filter((c) => !joinedIod.has(c.code)).map((c) => `${c.name} (${c.code}, File 10 row ${c.row})`);
if (missingDeprivation.length || iodUnjoined.length) {
  throw new Error(
    "The deprivation join is incomplete.\n" +
      (missingDeprivation.length ? `English councils in the Home Office table with no File 10 row:\n  ${missingDeprivation.join("\n  ")}\n` : "") +
      (iodUnjoined.length ? `File 10 councils that match no Home Office row:\n  ${iodUnjoined.join("\n  ")}\n` : "") +
      "Check the code resolver (src/data/area-code-aliases.json)."
  );
}
const englandCouncils = councils.filter((c) => c.countryName === "England");
const deprivationJoin = {
  fileCouncils: iod.councils.length,
  englishCouncilsInHomeOffice: englandCouncils.length,
  joined: joinedIod.size,
  joinedThroughAlias: englandCouncils
    .filter((c) => c.deprivation.code !== c.areaCode)
    .map((c) => ({ areaCode: c.areaCode, areaName: c.areaName, fileCode: c.deprivation.code })),
  englishCouncilsNotJoined: missingDeprivation,
  fileCouncilsNotJoined: iodUnjoined,
  nameDifferences: englandCouncils
    .map((c) => ({ areaCode: c.areaCode, homeOfficeName: c.areaName, fileName: iodByCode.get(c.deprivation.code).name }))
    .filter((d) => d.homeOfficeName !== d.fileName),
  outsideEngland: councils.length - englandCouncils.length,
  rule: "Every English council in the Home Office table must match exactly one File 10 row through the code resolver, and every File 10 row one council; the build stops otherwise. Councils outside England carry nulls with a note. Name differences are listed for a reader to check, and are not used to join."
};

for (const e of INCOME_EXCEPTIONS) {
  if (!councils.some((c) => c.areaCode === e.areaCode)) throw new Error(`INCOME_EXCEPTIONS lists ${e.areaCode}, which is not in the Home Office table.`);
}
for (const s of SUPPRESSED) {
  if (!councils.some((c) => c.areaCode === s.areaCode)) throw new Error(`SUPPRESSED lists ${s.areaCode}, which is not in the Home Office table.`);
}

// Ranks.
for (const key of MEASURE_KEYS) {
  const countRanks = competitionRanks(councils.map((c) => ({ key: c.areaCode, value: c.measures[key].count })));
  const rateRanks = competitionRanks(councils.map((c) => ({ key: c.areaCode, value: c.measures[key].ratePer10k })));
  for (const c of councils) {
    c.measures[key].countRank = countRanks.get(c.areaCode) ?? null;
    c.measures[key].rateRank = rateRanks.get(c.areaCode) ?? null;
  }
}
const incomeRanks = competitionRanks(councils.map((c) => ({ key: c.areaCode, value: c.income.medianIncome })));
for (const c of councils) c.income.rank = incomeRanks.get(c.areaCode) ?? null;

// Fifths: ascending median income, ties broken by area code so the split is reproducible.
const withIncome = councils
  .filter((c) => c.income.medianIncome !== null)
  .sort((a, b) => a.income.medianIncome - b.income.medianIncome || a.areaCode.localeCompare(b.areaCode));
const n = withIncome.length;
const base = Math.floor(n / 5);
const remainder = n % 5;
const sizes = [0, 1, 2, 3, 4].map((i) => base + (i < remainder ? 1 : 0));
let cursor = 0;
const groups = sizes.map((size, i) => {
  const members = withIncome.slice(cursor, cursor + size);
  cursor += size;
  for (const c of members) c.income.fifth = i + 1;
  return members;
});

const sumCount = (list, key) => list.reduce((s, c) => s + (c.measures[key].count ?? 0), 0);
const sumPopulation = (list, key) =>
  list.reduce((s, c) => s + (key === null || c.measures[key].count !== null ? c.population.value : 0), 0);

const included = withIncome;
const totals = {
  councils: included.length,
  population: sumPopulation(included, null),
  measures: Object.fromEntries(
    MEASURE_KEYS.map((key) => {
      const count = sumCount(included, key);
      const populationCovered = sumPopulation(included, key);
      return [key, { count, populationCovered, ratePer10k: rate(count, populationCovered), councilsWithCount: included.filter((c) => c.measures[key].count !== null).length }];
    })
  )
};

const fifths = groups.map((members, i) => ({
  fifth: i + 1,
  label: ["Lowest income fifth", "Second fifth", "Middle fifth", "Fourth fifth", "Highest income fifth"][i],
  councils: members.length,
  incomeMin: members[0].income.medianIncome,
  incomeMax: members[members.length - 1].income.medianIncome,
  population: sumPopulation(members, null),
  basis: "derived",
  measures: Object.fromEntries(
    MEASURE_KEYS.map((key) => {
      const count = sumCount(members, key);
      const populationCovered = sumPopulation(members, key);
      const total = totals.measures[key].count;
      return [
        key,
        {
          count,
          sharePct: total > 0 ? round((count / total) * 100, 2) : null,
          ratePer10k: rate(count, populationCovered),
          populationCovered,
          councilsWithCount: members.filter((c) => c.measures[key].count !== null).length
        }
      ];
    })
  ),
  areaCodes: members.map((c) => c.areaCode)
}));

// Correlations.
const correlation = (label, xOf, yOf, inputs) => {
  const pairs = councils.map((c) => [xOf(c), yOf(c)]).filter(([x, y]) => x !== null && y !== null);
  return {
    label,
    rho: spearman(pairs.map((p) => p[0]), pairs.map((p) => p[1])),
    n: pairs.length,
    method: "Spearman's rank correlation: Pearson's correlation of average (fractional) ranks, so tied values share the mean of the ranks they span. Councils with a null on either side are left out.",
    basis: "derived",
    inputs
  };
};
const correlations = [
  ...MEASURE_KEYS.map((key) =>
    correlation(
      `Median income and ${MEASURES[key].label.toLowerCase()} per 10,000 residents`,
      (c) => c.income.medianIncome,
      (c) => c.measures[key].ratePer10k,
      ["income.medianIncome", `measures.${key}.ratePer10k`]
    )
  ),
  correlation(
    "Dispersal accommodation rate and Homes for Ukraine arrivals rate",
    (c) => c.measures.dispersal.ratePer10k,
    (c) => c.measures.ukraine.ratePer10k,
    ["measures.dispersal.ratePer10k", "measures.ukraine.ratePer10k"]
  )
].map((c, i) => ({ id: [...MEASURE_KEYS.map((k) => `income_${k}`), "dispersal_ukraine"][i], ...c }));

// Reconciliation.
const england = councils.filter((c) => c.countryName === "England");
const published = routes.publishedEnglandTotals;
const englandSum = (key) => england.reduce((s, c) => s + (c.measures[key].count ?? 0), 0);
const reconcileEngland = (key, publishedValue, reason) => {
  const summed = englandSum(key);
  return { measure: key, councilSum: summed, publishedEnglandTotal: publishedValue, difference: publishedValue - summed, reason: publishedValue === summed ? "Agrees exactly." : reason };
};
const UNEXPLAINED = "Unexplained. The council rows should sum to the Reg_01 England row for this measure; check the transform before publishing.";
const allCouncilTotals = Object.fromEntries(MEASURE_KEYS.map((key) => [key, sumCount(councils, key)]));
const fifthSums = Object.fromEntries(MEASURE_KEYS.map((key) => [key, fifths.reduce((s, f) => s + f.measures[key].count, 0)]));
const excludedSums = Object.fromEntries(
  MEASURE_KEYS.map((key) => [key, sumCount(councils.filter((c) => c.income.medianIncome === null), key)])
);

const reconciliation = {
  englandAgainstReg01: [
    reconcileEngland("supported", published.supportedAsylum, UNEXPLAINED),
    reconcileEngland("afghan", published.afghanProgrammePopulation, UNEXPLAINED),
    reconcileEngland(
      "ukraine",
      published.homesForUkraineArrivals,
      "The Reg_01 England row is higher than the sum of English councils in Reg_02. In the September 2026 edition, as in June 2026, the nine English region rows of Reg_01 sum exactly to the council rows, so the difference sits between the England row and its regions. The workbook notes say that not all visa records have a postcode that maps to a local authority, and that suppressed council cells (City of London and Isles of Scilly here, carried as null) are counted in Reg_01 totals. The table does not say how much of the difference each accounts for, so none is attributed to any council."
    )
  ],
  fifthsAgainstAllCouncils: MEASURE_KEYS.map((key) => ({
    measure: key,
    fifthsSum: fifthSums[key],
    allCouncilsSum: allCouncilTotals[key],
    excludedForNoIncome: excludedSums[key],
    agrees: fifthSums[key] + excludedSums[key] === allCouncilTotals[key]
  })),
  sharesSumPct: Object.fromEntries(MEASURE_KEYS.map((key) => [key, round(fifths.reduce((s, f) => s + (f.measures[key].sharePct ?? 0), 0), 2)])),
  note: "Fifth totals cover councils with a published median income; councils in incomeExceptions are excluded from the fifths and counted in excludedForNoIncome. Shares are rounded to 2 decimal places, so their sum can differ from 100 by a few hundredths."
};
for (const row of reconciliation.fifthsAgainstAllCouncils) {
  if (!row.agrees) throw new Error(`Fifths do not reconcile for ${row.measure}.`);
}

const countries = [...new Set(councils.map((c) => c.countryName))];
const mart = {
  schemaVersion: 1,
  snapshotDate: routes.snapshotDate,
  incomeEdition: income.edition,
  coverage: {
    countries,
    councils: councils.length,
    rule:
      "Every council in the Home Office Reg_02 table, across the UK. HMRC publishes median income for England, Scotland, Wales and Northern Ireland councils in the same table 3.14, so no nation is dropped; countryName is carried on each council so a consumer can narrow to one nation. Fifths and correlations are UK-wide.",
    cautions: [
      `Population is the mid-2025 estimate for every nation: ONS for England and Wales, NRS for Scotland and NISRA for Northern Ireland (Home Office workbook table ${POPULATION_NOTES}, ${regEdition}).`,
      "The Home Office reports a known undercount of Homes for Ukraine arrivals into Northern Ireland via the Common Travel Area.",
      "Scottish and Welsh government super sponsor arrivals have no council and are not in any council figure.",
      "HMRC says sub-UK income estimates should be treated with particular caution, and table 3.14 does not fully capture people whose sole income is the state pension (table notes 1 and 4).",
      "Deprivation is England only: the English indices of deprivation 2025 rank the 296 English lower-tier councils against each other. Councils in Scotland, Wales and Northern Ireland carry nulls, never zero. The indices measure relative deprivation of neighbourhoods; a council summary is one of several published ways to sum them up, and the measures can rank the same council differently."
    ]
  },
  sources: SOURCES,
  definitions: {
    measures: Object.fromEntries(
      MEASURE_KEYS.map((key) => {
        const { field, ...rest } = MEASURES[key];
        return [key, { ...rest, inputField: field, date: routes.snapshotDate, dateMeaning: rest.kind === "stock" ? "Stock as at this date." : "Arrivals recorded up to this date." }];
      })
    ),
    population: POPULATION,
    medianIncome: {
      label: "Median total income of income taxpayers",
      counts: "The median total income, in pounds a year, of individuals liable to income tax and resident in the council, from HMRC's Survey of Personal Incomes. A sample estimate covering taxpayers only, not all residents.",
      edition: income.edition
    },
    ratePer10k: `count / population * 10,000, rounded to ${RATE_DP} decimal places. Inputs: the council's count and its Reg_02 population. Null where the count is suppressed.`,
    rank: "1 = highest. Standard competition ranking: equal values share the best rank and the next rank skips (1, 2, 2, 4). Rates are ranked on the stored rounded value. Councils with a null value are not ranked. Income is ranked the same way, so rank 1 is the highest median income.",
    fifth: "Councils with a published median income, sorted by median income from lowest to highest (ties broken by area code), split into five groups of equal council count. When the count does not divide by five, the lowest fifths take one extra council each, in order. Fifth 1 is the lowest income fifth.",
    fifthRate: "Sum of the fifth's counts divided by the summed population of the councils in the fifth that have a count, times 10,000. Not a mean of council rates.",
    sharePct: "The fifth's count as a percentage of the count across all councils in the fifths, rounded to 2 decimal places.",
    deprivation: {
      reading: iod.reading,
      coverage: iod.source.coverage,
      index: "The Index of Multiple Deprivation (IMD worksheet of File 10): the overall index, combining seven domains with the weights the workbook notes give. The domain worksheets are not carried.",
      measures: iod.measures
    }
  },
  incomeExceptions: INCOME_EXCEPTIONS,
  deprivationJoin,
  suppressedCells: SUPPRESSED.map((s) => ({ ...s, reason: SUPPRESSION_REASON })),
  totals: { ...totals, basis: "derived", note: "Councils with a published median income only (the fifths universe)." },
  fifths,
  correlations,
  reconciliation,
  councils
};

const text = `${JSON.stringify(mart, null, 2)}\n`;
const dash = text.match(/.{0,60}(?:[\u2012\u2013\u2014\u2015]| - ).{0,60}/);
if (dash) throw new Error(`Area comparisons mart contains a dash character; reword the text: ${dash[0]}`);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, text);
console.log(`area comparisons: ${councils.length} councils, ${n} in fifths (${sizes.join(", ")}), ${INCOME_EXCEPTIONS.length} income exception(s).`);
console.log(
  `deprivation: ${deprivationJoin.joined} of ${deprivationJoin.fileCouncils} File 10 councils joined, ${deprivationJoin.joinedThroughAlias.length} through the code resolver ` +
    `(${deprivationJoin.joinedThroughAlias.map((c) => c.areaName).join(", ")}), ${deprivationJoin.nameDifferences.length} name difference(s), ${deprivationJoin.outsideEngland} councils outside England left blank.`
);
