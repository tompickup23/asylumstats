/**
 * Small boat arrivals by recorded nationality and quarter, from sheet Data_IER_D01 of the Home
 * Office's "Illegal entry routes to the UK" workbook. Called by transform-routes.mjs.
 *
 * Every nationality label is kept as published, including the four that name no country
 * ("Not currently recorded", "Other and unknown", "Refugee", "Stateless"). The workbook files
 * those under its own regions "Other" and "Not currently recorded", which is what
 * `namesCountry` reads: nothing here is a typed list of labels.
 *
 * This is the quarterly statistics series. The daily series in small_boats/small-boats.json is
 * another Home Office publication whose year totals differ slightly; the two are never mixed.
 */

const METHOD = "Small boat arrivals";
const REGIONS_WITHOUT_COUNTRY = new Set(["Other", "Not currently recorded"]);
const text = (value) => String(value ?? "").trim();

/**
 * @param rows            Data_IER_D01 rows, keyed by column heading
 * @param quarters        every quarter in the sheet, in order ("2018 Q1")
 * @param totalForQuarter the small boat total the transform already holds for a quarter
 * @param source          the citation carried by the mart
 */
export function buildSmallBoatNationalities({ rows, quarters, totalForQuarter, source }) {
  quarters.forEach((quarter, i) => {
    const [, year, q] = quarter.match(/^(\d{4}) Q([1-4])$/) ?? [];
    const expected = i === 0 ? null : quarters[i - 1].endsWith("Q4") ? `${Number(quarters[i - 1].slice(0, 4)) + 1} Q1` : `${quarters[i - 1].slice(0, 6)}${Number(quarters[i - 1].slice(6)) + 1}`;
    if (!year || !q || (expected && quarter !== expected)) throw new Error(`Data_IER_D01 quarters are not continuous at "${quarter}"`);
  });
  const index = new Map(quarters.map((quarter, i) => [quarter, i]));
  const byName = new Map();
  for (const row of rows) {
    if (text(row["Method of entry"]) !== METHOD) continue;
    const name = text(row.Nationality);
    const region = text(row.Region);
    const quarter = text(row.Quarter);
    const count = Number(text(row["Number of detections"]).replace(/,/g, "") || NaN);
    if (!name || !region || !index.has(quarter) || !Number.isInteger(count) || count < 0) {
      throw new Error(`Data_IER_D01: a small boat row cannot be read: ${JSON.stringify(row)}`);
    }
    if (!byName.has(name)) {
      byName.set(name, { name, region, namesCountry: !REGIONS_WITHOUT_COUNTRY.has(region), values: quarters.map(() => 0) });
    }
    byName.get(name).values[index.get(quarter)] += count;
  }

  const nationalities = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
  if (nationalities.length === 0) throw new Error(`Data_IER_D01 has no "${METHOD}" rows`);
  const totals = quarters.map((quarter, i) => {
    const sum = nationalities.reduce((total, row) => total + row.values[i], 0);
    const expected = totalForQuarter(quarter);
    if (sum !== expected) {
      throw new Error(`Data_IER_D01 ${quarter}: nationalities add up to ${sum}, the small boat total is ${expected}`);
    }
    return sum;
  });

  return {
    title: "Small boat arrivals detected, by recorded nationality and quarter",
    scope: "route_specific",
    basis: "published_statistic",
    measure:
      "People detected arriving in the UK in small boats, by the nationality recorded. Not asylum claims, grants, or people still in the UK. 0 means the sheet has no row for that nationality in that quarter.",
    notToBeMixedWith:
      "The Home Office's daily small boats series, a separate publication whose calendar year totals differ slightly.",
    source,
    quarters,
    totals,
    nationalities
  };
}

/** Pretty JSON with each run of quarterly numbers on one line, so a new quarter is a readable diff. */
export function stringifyNationalityMart(mart) {
  const json = JSON.stringify(mart, null, 2).replace(/\[\s+(\d+(?:,\s+\d+)*)\s+\]/g, (_, run) => `[${run.replace(/\s+/g, " ")}]`);
  return `${json}\n`;
}
