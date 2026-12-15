/**
 * The comparisons findings (register row R756): statistics computed from the area
 * comparisons mart, written to a JSON the findings read, and the findings' markdown
 * rendered from templates so that no computed number is typed into prose by hand.
 *
 *   node scripts/findings/comparison-findings.mjs          compute, write JSON, render
 *   node scripts/findings/comparison-findings.mjs --check  fail if either is out of date
 *
 * Inputs: data/marts/area_comparisons/area-comparisons.json (Home Office Reg_02 counts and
 * population, HMRC table 3.14 median income, MHCLG IoD 2025 File 10).
 * Outputs: data/marts/area_comparisons/comparison-findings.json and one markdown file per
 * template in scripts/findings/templates/ written to src/content/findings/.
 *
 * The findings are dated: they describe the edition named in the JSON. The weekly refresh
 * does not run this script, so a new Home Office edition moves the mart on and leaves the
 * findings describing their own date, as every other dated finding on the site does.
 * Rerun it by hand, read the result, and change the templates if a claim no longer holds.
 *
 * England only wherever deprivation is involved: the English indices of deprivation cover
 * the 296 English lower-tier councils and nothing else.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { intoFifths, roundHalfUp, spearman } from "../lib/rank-stats.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const MART_PATH = join(ROOT, "data/marts/area_comparisons/area-comparisons.json");
export const OUTPUT_PATH = join(ROOT, "data/marts/area_comparisons/comparison-findings.json");
export const TEMPLATE_DIR = join(ROOT, "scripts/findings/templates");
export const FINDINGS_DIR = join(ROOT, "src/content/findings");

const MEASURES = ["supported", "dispersal", "contingency", "ukraine"];

// Who provides asylum housing. Prose sources, read in full (GOV.UK through the Content API,
// the NAO report as its PDF) on 15 December 2026. NAO material is not OGL: cite and link only.
const CONTRACT_SOURCES = {
  award:
    "[Home Office, New asylum accommodation contracts awarded, GOV.UK news story, 8 January 2019]" +
    "(https://www.gov.uk/government/news/new-asylum-accommodation-contracts-awarded)",
  nao:
    "[National Audit Office, The Home Office's asylum accommodation contracts, HC 874, 7 May 2025, " +
    "corrected 1 July 2025, paragraphs 1.4 and 1.12, pages 9 and 12]" +
    "(https://www.nao.org.uk/reports/the-home-offices-asylum-accommodation-contracts/)"
};
const SIGNIFICANCE_LEVEL = 0.05;

// ---------------------------------------------------------------------------------------
// Formatting. Every string the prose shows is made here and stored in `display`.
// ---------------------------------------------------------------------------------------
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const longDate = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const int = (n) => n.toLocaleString("en-GB");
const one = (x) => roundHalfUp(x, 1).toFixed(1);
const pct = (x) => `${one(x)}%`;
const signed = (x) => {
  const r = roundHalfUp(x, 2);
  return `${r > 0 ? "+" : r < 0 ? "-" : ""}${Math.abs(r).toFixed(2)}`;
};
export const pText = (p) => {
  if (p < 0.001) return "p < 0.001";
  if (p < 0.01) return `p = ${roundHalfUp(p, 3).toFixed(3)}`;
  return `p = ${roundHalfUp(p, 2).toFixed(2)}`;
};
const sigText = (p) =>
  p < SIGNIFICANCE_LEVEL ? "significant at the 5% level" : "not significant at the 5% level";

// ---------------------------------------------------------------------------------------
// Computation
// ---------------------------------------------------------------------------------------
const rate = (count, population) => (count === null ? null : (count / population) * 10000);

export function computeComparisonFindings(mart) {
  const england = mart.councils.filter((c) => c.countryName === "England");
  const iod = mart.sources.iod;
  const ho = mart.sources.homeOffice;
  // The year of the population estimates, read from the mart's own definition, never typed.
  const populationYear = mart.definitions.population.counts.match(/mid-\d{4}/)?.[0];
  if (!populationYear) throw new Error("comparison-findings: the mart no longer states the population estimate year");
  const populationBasis = `Office for National Statistics ${populationYear} population estimate`;
  const hmrc = mart.sources.hmrc;

  const missingRank = england.filter((c) => c.deprivation.rankOfAverageScore === null);
  if (missingRank.length) throw new Error(`English councils with no IoD rank: ${missingRank.map((c) => c.areaName).join(", ")}`);

  const value = (c, m) => c.measures[m].count;
  const pop = (c) => c.population.value;
  const ratePer10k = (c, m) => rate(value(c, m), pop(c));

  // England totals, from the councils.
  const totalPopulation = england.reduce((s, c) => s + pop(c), 0);
  const totals = Object.fromEntries(
    MEASURES.map((m) => {
      const withCount = england.filter((c) => value(c, m) !== null);
      const count = withCount.reduce((s, c) => s + value(c, m), 0);
      const population = withCount.reduce((s, c) => s + pop(c), 0);
      return [m, { count, population, ratePer10k: rate(count, population), councilsWithCount: withCount.length }];
    })
  );

  // Deprivation fifths by MHCLG's published rank of average score (1 = most deprived).
  const byDeprivation = [...england].sort(
    (a, b) => a.deprivation.rankOfAverageScore - b.deprivation.rankOfAverageScore || a.areaCode.localeCompare(b.areaCode)
  );
  const rankSet = new Set(england.map((c) => c.deprivation.rankOfAverageScore));
  const publishedRankTies = england.length - rankSet.size;
  const fifths = intoFifths(byDeprivation).map((group, i) => {
    const population = group.reduce((s, c) => s + pop(c), 0);
    const measures = Object.fromEntries(
      MEASURES.map((m) => {
        const withCount = group.filter((c) => value(c, m) !== null);
        const count = withCount.reduce((s, c) => s + value(c, m), 0);
        const popWith = withCount.reduce((s, c) => s + pop(c), 0);
        return [m, { count, sharePct: (100 * count) / totals[m].count, ratePer10k: rate(count, popWith), councilsWithCount: withCount.length }];
      })
    );
    return {
      fifth: i + 1,
      label: ["Most deprived fifth", "Second", "Middle", "Fourth", "Least deprived fifth"][i],
      councils: group.length,
      rankFrom: group[0].deprivation.rankOfAverageScore,
      rankTo: group[group.length - 1].deprivation.rankOfAverageScore,
      population,
      populationSharePct: (100 * population) / totalPopulation,
      measures,
      areaCodes: group.map((c) => c.areaCode),
      basis: "derived"
    };
  });

  // Correlations. Deprivation enters as the published rank with its sign turned, so a
  // positive rho means more deprived councils tend to have higher values.
  const dep = (c) => -c.deprivation.rankOfAverageScore;
  const income = (c) => c.income.medianIncome;
  const corr = (id, label, xLabel, yLabel, x, y, inputs, dates) => {
    const s = spearman(england.map((c) => [x(c), y(c)]));
    return { id, label, x: xLabel, y: yLabel, rho: s.rho, n: s.n, t: s.t, df: s.df, p: s.p, significantAt5pct: s.p < SIGNIFICANCE_LEVEL, method: "spearman", basis: "derived", inputs, dates };
  };
  const depLabel = "MHCLG IoD 2025 rank of IMD average score, sign turned so higher is more deprived";
  const rateLabel = (m) => `${mart.definitions.measures[m].label} per 10,000 residents (Home Office Reg_02 count / Reg_02 population)`;
  const depInputs = (m) => [`deprivation.rankOfAverageScore`, `measures.${m}.count`, `population.value`];
  const depDates = { homeOffice: ho.date, iod: iod.edition };
  const correlations = [
    ...["supported", "dispersal", "contingency", "ukraine"].map((m) =>
      corr(`deprivation_${m}`, `Deprivation and ${mart.definitions.measures[m].label.toLowerCase()} per 10,000 residents`, depLabel, rateLabel(m), dep, (c) => ratePer10k(c, m), depInputs(m), depDates)
    ),
    ...["dispersal", "contingency"].map((m) =>
      corr(`income_${m}`, `Median taxpayer income and ${mart.definitions.measures[m].label.toLowerCase()} per 10,000 residents`, "HMRC table 3.14 median total income of taxpayers", rateLabel(m), income, (c) => ratePer10k(c, m), ["income.medianIncome", `measures.${m}.count`, "population.value"], { homeOffice: ho.date, hmrc: hmrc.edition })
    ),
    corr("ukraine_dispersal", "Homes for Ukraine arrivals and people in dispersal accommodation, both per 10,000 residents", rateLabel("ukraine"), rateLabel("dispersal"), (c) => ratePer10k(c, "ukraine"), (c) => ratePer10k(c, "dispersal"), ["measures.ukraine.count", "measures.dispersal.count", "population.value"], { homeOffice: ho.date })
  ];
  const byId = Object.fromEntries(correlations.map((c) => [c.id, c]));

  // Councils that share a median income with another English council (HMRC rounds).
  const incomeCounts = new Map();
  for (const c of england) if (income(c) !== null) incomeCounts.set(income(c), (incomeCounts.get(income(c)) ?? 0) + 1);
  const incomeTied = england.filter((c) => income(c) !== null && incomeCounts.get(income(c)) > 1).length;
  const incomeMissing = england.filter((c) => income(c) === null).map((c) => c.areaName);

  // Support-rate fifths among English councils, for the cross-tabulation.
  const bySupportRate = [...england].sort(
    (a, b) => ratePer10k(b, "supported") - ratePer10k(a, "supported") || a.areaCode.localeCompare(b.areaCode)
  );
  const supportGroups = intoFifths(bySupportRate);
  for (let i = 1; i < supportGroups.length; i++) {
    const above = supportGroups[i - 1].at(-1), below = supportGroups[i][0];
    if (ratePer10k(above, "supported") === ratePer10k(below, "supported")) {
      throw new Error(`A tie in the support rate straddles the boundary of support fifths ${i} and ${i + 1}; set a tie rule before publishing.`);
    }
  }
  const supportFifthOf = new Map(supportGroups.flatMap((g, i) => g.map((c) => [c.areaCode, i + 1])));
  const depFifthOf = new Map(fifths.flatMap((f) => f.areaCodes.map((code) => [code, f.fifth])));
  const crossTab = fifths.map((f) => ({
    deprivationFifth: f.fifth,
    bySupportFifth: [1, 2, 3, 4, 5].map((s) => f.areaCodes.filter((code) => supportFifthOf.get(code) === s).length)
  }));
  const mostDeprived = byDeprivation.filter((c) => depFifthOf.get(c.areaCode) === 1);
  const englandSupportRate = totals.supported.ratePer10k;
  const belowEngland = mostDeprived
    .filter((c) => ratePer10k(c, "supported") < englandSupportRate)
    .map((c) => ({
      areaCode: c.areaCode,
      areaName: c.areaName,
      rankOfAverageScore: c.deprivation.rankOfAverageScore,
      supported: value(c, "supported"),
      dispersal: value(c, "dispersal"),
      population: pop(c),
      ratePer10k: ratePer10k(c, "supported")
    }));
  const topSupport = supportGroups[0];

  // -------------------------------------------------------------------------------------
  // Display strings: the only place a number becomes text.
  // -------------------------------------------------------------------------------------
  const display = {
    hoDate: longDate(ho.date),
    hoPublished: longDate(ho.publishedAt),
    hoEdition: ho.edition.charAt(0).toLowerCase() + ho.edition.slice(1),
    hoTable: ho.table.split(":")[0],
    hoUrl: ho.sourceUrl,
    hoFileUrl: ho.attachmentUrl,
    populationBasis,
    iodTitle: iod.title,
    iodPublished: longDate(iod.publishedAt),
    iodReissued: longDate(iod.reissuedAt),
    iodFile: "File 10 (local authority district summaries, lower tier), version 2, IMD worksheet",
    iodUrl: iod.landingPage,
    hmrcTitle: hmrc.title,
    hmrcTable: `table ${hmrc.table.split(":")[0]}`,
    hmrcPublished: longDate(hmrc.publishedAt),
    hmrcEdition: hmrc.edition,
    hmrcUrl: hmrc.landingPage,
    contractsAwardSource: CONTRACT_SOURCES.award,
    contractsNaoSource: CONTRACT_SOURCES.nao,
    englandCouncils: int(england.length),
    fifthLargest: int(fifths[0].councils),
    fifthSmallest: int(fifths[4].councils),
    mostDeprivedCount: int(fifths[0].councils),
    englandPopulation: int(totalPopulation),
    incomeN: int(byId.income_dispersal.n),
    incomeTied: int(incomeTied),
    incomeMissing: incomeMissing.join(" and "),
    ukraineN: int(byId.ukraine_dispersal.n),
    englandSupportRate: one(englandSupportRate),
    englandSupported: int(totals.supported.count),
    englandDispersal: int(totals.dispersal.count),
    englandContingency: int(totals.contingency.count),
    englandUkraine: int(totals.ukraine.count),
    belowCount: int(belowEngland.length),
    topSupportCount: int(topSupport.length),
    topSupportFromMostDeprived: int(topSupport.filter((c) => depFifthOf.get(c.areaCode) === 1).length),
    topSupportFromLeastDeprived: int(topSupport.filter((c) => depFifthOf.get(c.areaCode) === 5).length),
    mostDeprivedInTopSupport: int(crossTab[0].bySupportFifth[0]),
    mostDeprivedInBottomTwoSupport: int(crossTab[0].bySupportFifth[3] + crossTab[0].bySupportFifth[4])
  };
  for (const f of fifths) {
    const k = `f${f.fifth}`;
    display[`${k}Councils`] = int(f.councils);
    display[`${k}Ranks`] = `${f.rankFrom} to ${f.rankTo}`;
    display[`${k}PopShare`] = pct(f.populationSharePct);
    for (const m of MEASURES) {
      display[`${k}${m}Count`] = int(f.measures[m].count);
      display[`${k}${m}Share`] = pct(f.measures[m].sharePct);
      display[`${k}${m}Rate`] = one(f.measures[m].ratePer10k);
    }
  }
  for (const c of correlations) {
    display[`${c.id}Rho`] = signed(c.rho);
    display[`${c.id}N`] = int(c.n);
    display[`${c.id}P`] = pText(c.p);
    display[`${c.id}Sig`] = sigText(c.p);
  }
  for (const [i, row] of crossTab.entries()) {
    row.bySupportFifth.forEach((n, s) => { display[`cross${i + 1}${s + 1}`] = int(n); });
  }
  display.belowTable = [
    "| Council | Deprivation rank (1 = most deprived) | People on asylum support | Per 10,000 residents | Of whom in dispersal accommodation |",
    "|---|--:|--:|--:|--:|",
    ...belowEngland.map((c) => `| ${c.areaName} | ${c.rankOfAverageScore} | ${int(c.supported)} | ${one(c.ratePer10k)} | ${int(c.dispersal)} |`)
  ].join("\n");

  return {
    schemaVersion: 1,
    register: "R756",
    snapshotDate: ho.date,
    inputs: {
      mart: "data/marts/area_comparisons/area-comparisons.json",
      homeOffice: { edition: ho.edition, date: ho.date, publishedAt: ho.publishedAt, table: ho.table },
      iod: { edition: iod.edition, publishedAt: iod.publishedAt, reissuedAt: iod.reissuedAt, measure: "rankOfAverageScore", sha256: iod.sha256 },
      hmrc: { edition: hmrc.edition, publishedAt: hmrc.publishedAt, table: hmrc.table }
    },
    sources: { homeOffice: ho, iod, hmrc },
    coverage: {
      country: "England",
      councils: england.length,
      rule: "English councils only, because the English indices of deprivation 2025 rank the 296 English lower-tier councils and no others. Income results leave out any council with no HMRC median; Homes for Ukraine results leave out councils whose count the Home Office suppressed."
    },
    definitions: {
      deprivationMeasure: "MHCLG's published rank of the IMD average score (File 10, IMD worksheet, column F): 1 is the most deprived of 296. Used as published, never re-ranked.",
      fifths: "English councils sorted by that rank, then split into five groups of equal council count; the first groups take one extra council each when the count does not divide by five. Fifth 1 is the most deprived.",
      fifthRate: "Sum of the fifth's counts divided by the summed Reg_02 population of its councils that have a count, times 10,000.",
      share: "The fifth's count as a percentage of the England total of the same measure, summed from the councils.",
      correlation: "Spearman's rank correlation, average ranks for ties, pairs with a null left out. Deprivation enters as the published rank with its sign turned, so a positive rho means more deprived councils tend to have higher values. Significance from the t approximation on n - 2 degrees of freedom, two-sided, at the 5% level. A correlation describes a pattern across councils; it says nothing about cause or about any one council.",
      supportFifths: "English councils sorted by people on asylum support per 10,000 residents, highest first (ties by area code), split into fifths the same way. The script stops if a tie straddles a boundary.",
      basis: "Counts, populations, median incomes and deprivation ranks are published. Rates, shares, fifths, correlations and the cross-tabulation are derived by this site from them. Homes for Ukraine is cumulative arrivals; the asylum measures are stocks on the snapshot date: shown side by side, never added."
    },
    england: { councils: england.length, population: totalPopulation, totals, publishedRankTies, incomeTiedCouncils: incomeTied, incomeMissing, basis: "derived" },
    fifths,
    correlations,
    crossTab,
    mostDeprivedBelowEnglandRate: belowEngland,
    topSupportFifth: topSupport.map((c) => ({ areaCode: c.areaCode, areaName: c.areaName, deprivationFifth: depFifthOf.get(c.areaCode) })),
    display
  };
}

// ---------------------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------------------
export const TOKEN = /\{\{(\w+)\}\}/g;

export function render(template, display) {
  return template.replace(TOKEN, (_, key) => {
    if (!(key in display)) throw new Error(`Template token {{${key}}} has no display value`);
    return display[key];
  });
}

export function templates() {
  return readdirSync(TEMPLATE_DIR)
    .filter((f) => f.endsWith(".md"))
    .map((f) => ({ slug: f.replace(/\.md$/, ""), template: readFileSync(join(TEMPLATE_DIR, f), "utf8") }));
}

function main() {
  const check = process.argv.includes("--check");
  const mart = JSON.parse(readFileSync(MART_PATH, "utf8"));
  const result = computeComparisonFindings(mart);
  const json = `${JSON.stringify(result, null, 2)}\n`;
  const outputs = [[OUTPUT_PATH, json], ...templates().map(({ slug, template }) => [join(FINDINGS_DIR, `${slug}.md`), render(template, result.display)])];
  const stale = [];
  for (const [path, text] of outputs) {
    if (check) {
      let current = null;
      try { current = readFileSync(path, "utf8"); } catch { /* missing */ }
      if (current !== text) stale.push(path);
    } else {
      writeFileSync(path, text);
    }
  }
  if (check && stale.length) {
    console.error(`Out of date:\n${stale.join("\n")}\nRun node scripts/findings/comparison-findings.mjs`);
    process.exit(1);
  }
  console.log(check ? "Comparison findings are up to date." : `Wrote ${outputs.length} files.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
