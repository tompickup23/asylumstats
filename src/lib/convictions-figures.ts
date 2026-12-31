/**
 * The convictions by nationality section's figure record. Every number a page, a component, an
 * explainer or a social card shows is read from here by key, with its source, its basis and its
 * checked flag. Nothing here is typed: every value comes from src/data/live/convictions-nationality.json
 * (built by `npm run ingest:convictions` from the Ministry of Justice workbook and the analysis export).
 *
 * Rules carried by this file (CLAUDE.md, "Convictions by nationality section"):
 * - Unit: conviction occasions on the Police National Computer, not people, not offences committed.
 * - Every share is three readings: low (Unknown counted as UK), recorded (Unknown left out) and high
 *   (Unknown counted as foreign). The recorded figure is shown with the low to high range.
 * - Every ratio is a "ratio to the age and sex benchmark", shown as a range, naming its population
 *   basis (country of birth and passport). Never a single figure, never a rank.
 * - Only figures flagged reproduced_twice may appear in headlines, tiles, explainer answers and cards:
 *   `headline()` and `kitFigures()` refuse anything else. single_run figures may appear in the full
 *   table, marked.
 * - Police computer violence figures after 2022 appear only in the faults block (`faultFigure()`).
 * - Trends compare 2020 to 2022 with 2023 to 2025 pooled, and a raw change is always shown with the
 *   per head change beside it.
 */
import { defineFigures, type FigureSet, type Source } from "../vendor/estate-kit/dist/src/index.js";
import { convictionsMart, offenceName, type Basis as MartBasis, type Checked, type NationalityRecord, type Quantity, type Verdict } from "./convictions-data";

export type Basis = MartBasis | "official_document";
export type Unit = "percent" | "count" | "ratio" | "change";

export const BASIS_LABEL: Record<Basis, string> = {
  published_statistic: "Published statistic",
  derived: "Derived",
  official_document: "Stated in the official document"
};
export const CHECKED_LABEL: Record<Checked, string> = {
  reproduced_twice: "Reproduced by two independent calculations",
  single_run: "Calculated once; not independently reproduced"
};

export interface ConvFigure {
  key: string;
  /** What the figure is a count of, said plainly. */
  label: string;
  unit: Unit;
  /** The central figure: for a share, the recorded reading. Absent for a range with no central. */
  value?: number;
  low?: number;
  high?: number;
  dp: number;
  basis: Basis;
  checked: Checked;
  source: Source;
  /** For ratios: the population bases the range covers. */
  population?: string;
  note?: string;
  /** True for police computer violence figures after 2022, allowed only in the faults block. */
  violenceAfter2022?: boolean;
}

const mart = convictionsMart();
const PUBLISHED = mart.source.published;
const EDITION = "published 18 December 2026";
const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
if (longDate(PUBLISHED) !== "18 December 2026") throw new Error("The release date in the mart has changed; check EDITION");

export const PNC_TITLE = mart.source.title;
export const PNC_PAGE = mart.source.page;
export const PNC_PUBLISHED = PUBLISHED;

const pnc = (table: string): Source => ({
  publisher: mart.source.publisher,
  title: mart.source.title,
  table,
  edition: EDITION,
  url: mart.source.page,
  publicationDate: PUBLISHED
});
const courts: Source = {
  publisher: mart.source.courts.publisher,
  title: "Criminal Justice Statistics Quarterly: December 2025",
  table: "Outcomes by Offence data (csv), defendants convicted",
  edition: "first published 30 April 2026, updated 29 June 2026",
  url: mart.source.courts.url,
  publicationDate: "2026-06-29"
};
const pncAndCourts: Source = {
  publisher: mart.source.publisher,
  title: `${mart.source.title}; Criminal Justice Statistics Quarterly: December 2025`,
  table: "Tables 1A to 6A; Outcomes by Offence data (csv)",
  edition: `${EDITION}; updated 29 June 2026`,
  url: mart.source.page,
  publicationDate: PUBLISHED
};
const benchmarkSource = (table: string): Source => ({
  publisher: "Asylum Stats analysis of Ministry of Justice, ONS and other official data",
  title: `${mart.source.title}; Criminal Justice Statistics Quarterly: December 2025; ONS mid-year population estimates and Census 2021, among other inputs listed in the method`,
  table,
  edition: `analysis of ${longDate(mart.export.built)}`,
  url: mart.source.page,
  publicationDate: PUBLISHED
});
const informationSheet: Source = {
  publisher: mart.source.publisher,
  title: "Police National Computer conviction data by Nationality Adhoc 2020-2025 (information sheet)",
  table: "Suppression",
  edition: EDITION,
  url: mart.source.informationSheet.url,
  publicationDate: PUBLISHED
};

/** The Information Commissioner's decision notice, as its own summary page gives it. */
export const ICO = {
  publisher: "Information Commissioner's Office",
  reference: "IC-416928-D9J8",
  date: "22 June 2026",
  url: "https://ico.org.uk/action-weve-taken/decision-notices/2026/06/ic-416928-d9j8/",
  tribunal: "FT/EA/2026/0269",
  /**
   * The Ministry's own statement that the appeal was dropped (fact sheet, read 28 December 2026). The
   * Commissioner's page still listed the decision as under appeal that day, so the mart's tribunal fact stands.
   */
  withdrawal: {
    date: "18 December 2026",
    title: "Conviction data by nationality: fact sheet",
    url: "https://www.gov.uk/government/news/conviction-data-by-nationality-fact-sheet"
  },
  /** The facts the analysis confirmed on the Commissioner's own page, and those it did not. */
  facts: mart.provenance.facts
};
/** What became of the appeal, in the Ministry's account. */
export const APPEAL_SENTENCE = `The Ministry appealed (${ICO.tribunal}), then said on ${ICO.withdrawal.date} that the Lord Chancellor had decided to withdraw the appeal.`;
const icoSource: Source = {
  publisher: ICO.publisher,
  title: `Decision notice ${ICO.reference}: Ministry of Justice`,
  table: "summary page",
  edition: ICO.date,
  url: ICO.url,
  publicationDate: "2026-06-22"
};

/** Lower-cases the first letter only, so offence codes keep their case. */
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const worst = (...flags: Checked[]): Checked => (flags.every((f) => f === "reproduced_twice") ? "reproduced_twice" : "single_run");
const qValue = (q: Quantity): number => ("value" in q ? q.value : NaN);
const qLow = (q: Quantity): number => ("value" in q ? q.value : q.lower);
const qHigh = (q: Quantity): number => ("value" in q ? q.value : q.upper);

const PERIOD_LABEL: Record<string, string> = {
  "2020-2022": "2020 to 2022",
  "2023-2025": "2023 to 2025",
  "2020-2025": "2020 to 2025"
};
export const periodLabel = (p: string) => PERIOD_LABEL[p] ?? p;

const records: Record<string, ConvFigure> = {};
const add = (f: ConvFigure) => {
  if (records[f.key]) throw new Error(`Duplicate convictions figure ${f.key}`);
  records[f.key] = f;
};

const SHARE_OFFENCES = ["all7", "six", "sexual", "20A.2", "19C", "robbery", "theft", "cda", "drugs", "weapons", "violence"];
const SHARE_PERIODS = ["2025", "2020-2022", "2023-2025", "2020-2025"];
const violenceAfter2022 = (offence: string, period: string) =>
  offence === "violence" && period !== "2020-2022" && !["2020", "2021", "2022"].includes(period);

// Shares, with the counts behind them.
for (const row of mart.shares) {
  if (!SHARE_OFFENCES.includes(row.offenceKey) || !SHARE_PERIODS.includes(row.period)) continue;
  const name = offenceName(row.offenceKey);
  const when = periodLabel(row.period);
  add({
    key: `share.${row.offenceKey}.${row.period}`,
    label: row.offenceKey === "all7"
      ? `Share of conviction occasions in the seven published offence groups recorded under a foreign nationality, ${when}`
      : `Share of conviction occasions for ${lc(name)} recorded under a foreign nationality, ${when}`,
    unit: "percent",
    value: qValue(row.shareRecorded) * 100,
    low: qLow(row.shareLow) * 100,
    high: qHigh(row.shareHigh) * 100,
    dp: 1,
    basis: "derived",
    checked: worst(row.shareLow.checked, row.shareRecorded.checked, row.shareHigh.checked),
    source: pnc(row.sourceTable),
    note: "Recorded: Unknown left out. Low: every Unknown counted as UK. High: every Unknown counted as foreign.",
    violenceAfter2022: violenceAfter2022(row.offenceKey, row.period) || (row.offenceKey === "all7" && row.period !== "2020-2022")
  });
  if (row.counts.foreignRecorded !== null && row.counts.unknown !== null) {
    const c = row.counts;
    const subject = row.offenceKey === "all7" ? "in the seven published offence groups" : `for ${lc(name)}`;
    const counts: Array<[string, string, number]> = [
      ["foreign", `Conviction occasions ${subject} recorded under a foreign nationality, ${when}`, c.foreignRecorded!],
      ["known", `Conviction occasions ${subject} with a recorded nationality, ${when}`, c.total - c.unknown!],
      ["total", `Conviction occasions ${subject}, ${when}`, c.total],
      ["unknown", `Conviction occasions ${subject} with nationality recorded as Unknown, ${when}`, c.unknown!],
      ["uk", `Conviction occasions ${subject} recorded as United Kingdom, ${when}`, c.uk]
    ];
    for (const [part, label, value] of counts) {
      add({
        key: `count.${row.offenceKey}.${row.period}.${part}`,
        label,
        unit: "count",
        value,
        dp: 0,
        basis: part === "total" || part === "unknown" || part === "uk" ? (["all7", "six"].includes(row.offenceKey) || row.period.includes("-") ? "derived" : "published_statistic") : "derived",
        checked: worst(row.shareRecorded.checked),
        source: pnc(row.sourceTable),
        violenceAfter2022: violenceAfter2022(row.offenceKey, row.period) || (row.offenceKey === "all7" && row.period !== "2020-2022")
      });
    }
  }
}

// Benchmarks: observed share against the share age and sex would give.
const BENCH_PERIODS = ["2020-2022", "2023-2025", "2020-2025"];
export const BENCH_OFFENCES = ["all7", "six", "sexual", "20A.2", "19C", "robbery", "theft", "cda", "drugs", "weapons", "violence"];
export const BOTH_BASES = "country of birth and passport bases";
for (const b of mart.benchmarks) {
  if (!BENCH_OFFENCES.includes(b.offence_key) || !BENCH_PERIODS.includes(b.period)) continue;
  const name = lc(offenceName(b.offence_key));
  /** All seven groups include police computer violence, which breaks in 2023: faults block only. */
  const carriesBreak = violenceAfter2022(b.offence_key, b.period) || (b.offence_key === "all7" && b.period !== "2020-2022");
  const when = periodLabel(b.period);
  const table = `ratio of the observed foreign recorded share to the share age and sex would give, ${when}`;
  add({
    key: `bench.${b.offence_key}.${b.period}`,
    label: `Ratio to the age and sex benchmark, ${name}, ${when}, main population model`,
    unit: "ratio",
    low: b.ratio_main_model.min_with_poisson.value,
    high: b.ratio_main_model.max_with_poisson.value,
    dp: 2,
    basis: "derived",
    checked: worst(b.ratio_main_model.min_with_poisson.checked, b.ratio_main_model.max_with_poisson.checked),
    source: benchmarkSource(table),
    population: BOTH_BASES,
    note: "Range over the three share readings, both population bases, the low, central and high population estimates and the exact Poisson interval.",
    violenceAfter2022: carriesBreak
  });
  add({
    key: `benchAll.${b.offence_key}.${b.period}`,
    label: `Ratio to the age and sex benchmark, ${name}, ${when}, every sensitivity tested`,
    unit: "ratio",
    low: b.ratio_all_sensitivities.min_with_poisson.value,
    high: b.ratio_all_sensitivities.max_with_poisson.value,
    dp: 2,
    basis: "derived",
    checked: worst(b.ratio_all_sensitivities.min_with_poisson.checked, b.ratio_all_sensitivities.max_with_poisson.checked),
    source: benchmarkSource(table),
    population: BOTH_BASES,
    note: "Adds same-year conviction rates and Census 2021 populations held fixed.",
    violenceAfter2022: carriesBreak
  });
  for (const basis of ["birth", "passport"] as const) {
    add({
      key: `expected.${b.offence_key}.${b.period}.${basis}`,
      label: `Share of conviction occasions for ${name} that age and sex alone would give the population ${basis === "birth" ? "born outside the UK" : "holding a non-UK passport and no UK one"}, ${when}`,
      unit: "percent",
      value: b.expected_share[basis].central.value * 100,
      dp: 1,
      basis: "derived",
      checked: b.expected_share[basis].central.checked,
      source: benchmarkSource(`expected share, ${basis === "birth" ? "country of birth" : "passport"} basis, central population`),
      population: basis === "birth" ? "country of birth basis" : "passport basis",
      violenceAfter2022: carriesBreak
    });
  }
}

/** The benchmark verdicts, as the export words them. */
export function benchmarkReading(offence: string, period = "2020-2025") {
  const b = mart.benchmarks.find((x) => x.offence_key === offence && x.period === period);
  if (!b) throw new Error(`No benchmark for ${offence} ${period}`);
  return { main: b.verdict_main_model, all: b.verdict_all_sensitivities, reading: b.reading, flags: b.flags };
}

// Sexual assault on a female: how large a non-resident share would bring the ratio to 1.
{
  const b = mart.benchmarks.find((x) => x.offence_key === "20A.2" && x.period === "2020-2025");
  const be = b?.breakeven_nonresident_share as Record<string, { ratio: { value: number; checked: Checked }; share_needed: { value: number; checked: Checked } }> | undefined;
  if (!be) throw new Error("No break-even shares for 20A.2");
  const rows: Array<[string, string, string]> = [
    ["lowestMain", "lowest_ratio_main_model", "from the lowest ratio on the main population model"],
    ["passportCentral", "passport_central_recorded", "from the central ratio on the passport basis"],
    ["birthCentral", "birth_central_recorded", "from the central ratio on the country of birth basis"],
    ["lowestAll", "lowest_ratio_all_sensitivities", "from the lowest ratio in any sensitivity"]
  ];
  for (const [k, field, from] of rows) {
    add({
      key: `breakeven.${k}`,
      label: `Share of foreign recorded occasions for sexual assault on a female that would have to involve people not usually resident for the ratio to reach 1, ${from}`,
      unit: "percent",
      value: be[field].share_needed.value * 100,
      dp: 0,
      basis: "derived",
      checked: be[field].share_needed.checked,
      source: benchmarkSource("break-even share of people not usually resident, 2020 to 2025"),
      note: "No source measures the real share."
    });
    add({
      key: `breakevenRatio.${k}`,
      label: `Ratio to the age and sex benchmark used for that break-even share, sexual assault on a female, 2020 to 2025`,
      unit: "ratio",
      value: be[field].ratio.value,
      dp: 2,
      basis: "derived",
      checked: be[field].ratio.checked,
      source: benchmarkSource("break-even share of people not usually resident, 2020 to 2025")
    });
  }
}

// Trends: 2020 to 2022 pooled against 2023 to 2025 pooled, raw beside per head.
export const TREND_OFFENCES = ["six", "sexual", "20A.2", "19C", "robbery", "theft", "cda", "drugs", "weapons"];
for (const t of mart.trends) {
  if (!TREND_OFFENCES.includes(t.offence_key)) continue;
  const name = lc(offenceName(t.offence_key));
  for (const [side, data, who] of [["foreign", t.foreign_recorded, "recorded under a foreign nationality"], ["uk", t.uk_recorded, "recorded as United Kingdom"]] as const) {
    const base = `trend.${t.offence_key}.${side}`;
    const tableA = ["20A.2", "19C"].includes(t.offence_key) ? "Tables 1C to 6C" : "Tables 1A to 6A";
    add({ key: `${base}.before`, label: `Conviction occasions for ${name} ${who}, 2020 to 2022`, unit: "count", value: data.count_2020_2022.value, dp: 0, basis: side === "uk" ? "derived" : "derived", checked: data.count_2020_2022.checked, source: pnc(tableA) });
    add({ key: `${base}.after`, label: `Conviction occasions for ${name} ${who}, 2023 to 2025`, unit: "count", value: data.count_2023_2025.value, dp: 0, basis: "derived", checked: data.count_2023_2025.checked, source: pnc(tableA) });
    add({ key: `${base}.raw`, label: `Change in conviction occasions for ${name} ${who}, 2023 to 2025 against 2020 to 2022`, unit: "change", value: data.count_change.value * 100, dp: 0, basis: "derived", checked: data.count_change.checked, source: pnc(tableA) });
    add({
      key: `${base}.perHead`,
      label: `Change per head in conviction occasions for ${name} ${who}, 2023 to 2025 against 2020 to 2022`,
      unit: "change",
      low: data.per_head_change_full_both_bases.lower * 100,
      high: data.per_head_change_full_both_bases.upper * 100,
      dp: 0,
      basis: "derived",
      checked: data.per_head_change_full_both_bases.checked,
      source: benchmarkSource("change in occasions per head of the matching population aged 10 and over"),
      population: side === "foreign" ? BOTH_BASES : "the rest of the population, on both bases",
      note: "Range over both population bases, the low, central and high population estimates and the Poisson interval."
    });
    for (const basis of ["birth", "passport"] as const) {
      const ph = basis === "birth" ? data.per_head_change_birth : data.per_head_change_passport;
      add({
        key: `${base}.perHead.${basis}`,
        label: `Change per head, ${name}, ${who}, ${basis === "birth" ? "country of birth" : "passport"} basis, central population`,
        unit: "change",
        value: ph.central.value * 100,
        dp: 0,
        basis: "derived",
        checked: ph.central.checked,
        source: benchmarkSource("change in occasions per head of the matching population aged 10 and over"),
        population: basis === "birth" ? "country of birth basis" : "passport basis"
      });
    }
  }
}

// Faults in the release. Police computer violence after 2022 appears only here.
for (const y of mart.faults.violenceSeries.rows) {
  add({ key: `fault.violence.pnc.${y.year}`, label: `Conviction occasions for violence against the person on the Police National Computer, ${y.year}`, unit: "count", value: y.pnc_violence_occasions.value, dp: 0, basis: "published_statistic", checked: y.pnc_violence_occasions.checked, source: pnc(`Table ${y.year - 2019}A`), violenceAfter2022: y.year > 2022 });
  add({ key: `fault.violence.courts.${y.year}`, label: `Defendants convicted of violence against the person in the courts data, ${y.year}`, unit: "count", value: y.courts_violence_convicted.value, dp: 0, basis: "published_statistic", checked: y.courts_violence_convicted.checked, source: courts });
  add({ key: `fault.violence.coverage.${y.year}`, label: `Police computer occasions over courts convictions, violence against the person, ${y.year} (a coverage check, not a rate)`, unit: "ratio", value: y.pnc_over_courts_violence.value, dp: 2, basis: "derived", checked: y.pnc_over_courts_violence.checked, source: pncAndCourts, violenceAfter2022: y.year > 2022 });
  add({ key: `fault.sexual.coverage.${y.year}`, label: `Police computer occasions over courts convictions, sexual offences, ${y.year} (a coverage check, not a rate)`, unit: "ratio", value: y.pnc_over_courts_sexual.value, dp: 2, basis: "derived", checked: y.pnc_over_courts_sexual.checked, source: pncAndCourts });
}
for (const u of mart.faults.unknownShare) {
  if (!["all7", "sexual"].includes(u.offence_key)) continue;
  add({ key: `fault.unknown.${u.offence_key}.${u.year}`, label: `Share of conviction occasions for ${lc(offenceName(u.offence_key))} with nationality recorded as Unknown, ${u.year}`, unit: "percent", value: u.unknown_share.value * 100, dp: 1, basis: "derived", checked: u.unknown_share.checked, source: pnc(`Table ${u.year - 2019}A`) });
}
{
  const s = mart.faults.suppression;
  add({ key: "fault.cells.total", label: "Cells in every table of the workbook", unit: "count", value: s.cells_total.value, dp: 0, basis: "derived", checked: s.cells_total.checked, source: pnc("every table") });
  add({ key: "fault.cells.suppressed", label: "Cells suppressed in the workbook", unit: "count", value: s.cells_suppressed.value, dp: 0, basis: "derived", checked: s.cells_suppressed.checked, source: pnc("every table") });
  add({ key: "fault.cells.forcedZero", label: "Suppressed cells the published totals prove are zero", unit: "count", value: s.suppressed_cells_forced_zero.value, dp: 0, basis: "derived", checked: s.suppressed_cells_forced_zero.checked, source: pnc("every table") });
  add({ key: "fault.cells.forcedTenPlus", label: "Suppressed cells the published totals prove are 10 or more", unit: "count", value: s.suppressed_cells_forced_10_or_more.value, dp: 0, basis: "derived", checked: s.suppressed_cells_forced_10_or_more.checked, source: pnc("every table") });
  for (const r of s.table_a_by_year) {
    add({ key: `fault.tableA.suppressedShare.${r.year}`, label: `Share of cells suppressed in the offence group table, ${r.year}`, unit: "percent", value: (r.suppressed / r.cells) * 100, dp: 1, basis: "derived", checked: "single_run", source: pnc(`Table ${r.year - 2019}A`) });
  }
}
{
  const r = mart.faults.table4C2023Row;
  const row = "fault.row4C";
  add({ key: `${row}.filled`, label: `Filled cells in the 2023 Table 4C row for ${r.row}`, unit: "count", value: r.filled_cells, dp: 0, basis: "derived", checked: "single_run", source: pnc("Table 4C") });
  add({ key: `${row}.blank`, label: `Blank cells in the 2023 Table 4C row for ${r.row}`, unit: "count", value: r.blank_cells, dp: 0, basis: "derived", checked: "single_run", source: pnc("Table 4C") });
  add({ key: `${row}.columns4G`, label: "Columns in Table 4G (drug offences), 2023", unit: "count", value: r.columns_in_table_4G_2023, dp: 0, basis: "derived", checked: "single_run", source: pnc("Table 4G") });
}
/** The misplaced row's nationality, as the workbook names it. */
export const MISPLACED_ROW = mart.faults.table4C2023Row.row;
add({ key: "ico.threshold", label: "Numbers below which the Information Commissioner's decision found section 40(2), the personal information exemption, applied", unit: "count", value: 5, dp: 0, basis: "official_document", checked: "reproduced_twice", source: icoSource, note: "Confirmed on the Commissioner's own summary page." });
add({ key: "release.threshold", label: "Counts the release suppresses: every count below this number", unit: "count", value: 10, dp: 0, basis: "official_document", checked: "reproduced_twice", source: informationSheet, note: "The information sheet: all counts below ten have been suppressed." });

// The two constants above are the only values not read from the mart. Both are checked against
// their documents' words in tests/convictions.test.ts and confirmed against the mart's provenance.
{
  const finding = ICO.facts.find((f) => f.item === "finding");
  if (!finding || !/below five/.test(finding.text) || finding.confirmed_on_ico_page !== true) throw new Error("The mart no longer confirms the threshold of five on the ICO page");
  const tribunal = ICO.facts.find((f) => f.item === "tribunal");
  if (!tribunal || !tribunal.text.includes(ICO.tribunal) || tribunal.confirmed_on_ico_page !== true) throw new Error("The mart no longer confirms the tribunal reference");
}

/* -------------------------------------------------------------------------------------------- */

export function fig(key: string): ConvFigure {
  const f = records[key];
  if (!f) throw new Error(`No convictions figure ${key}`);
  return f;
}

/** A figure for a headline, tile, explainer answer or card: refuses one not reproduced twice. */
export function headline(key: string): ConvFigure {
  const f = fig(key);
  if (f.checked !== "reproduced_twice") throw new Error(`${key} is ${f.checked}; only reproduced_twice figures may lead`);
  // The one exception: the published 2025 share and counts for the seven groups, the figure in
  // circulation, always worded "in the seven published offence groups" and cited to Table 6A. Every
  // all-seven benchmark, expected share, pooled share and trend carries the violence break and may
  // appear only in the faults block, flagged as carrying it (faultFigure()).
  if (f.violenceAfter2022 && !key.startsWith("fault.") && key !== "share.all7.2025" && !key.startsWith("count.all7.2025.")) {
    throw new Error(`${key} carries the police computer violence break after 2022, allowed only in the faults block`);
  }
  return f;
}

/**
 * A figure carrying the violence break, for the faults block alone: the all-seven benchmark appears
 * there once, flagged. Refuses anything not reproduced twice, and anything that does not carry the break.
 */
export function faultFigure(key: string): ConvFigure {
  const f = fig(key);
  if (f.checked !== "reproduced_twice") throw new Error(`${key} is ${f.checked}; only reproduced_twice figures may lead`);
  if (!f.violenceAfter2022) throw new Error(`${key} does not carry the violence break; use headline()`);
  return f;
}

const nf = (dp: number) => new Intl.NumberFormat("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp });

/** Formats one number in a unit. A negative change reads "minus", never a dash. */
export function fmt(value: number, unit: Unit, dp: number): string {
  if (unit === "change") {
    const n = nf(dp).format(Math.abs(value));
    if (Number(n) === 0) return "0%";
    return value < 0 ? `minus ${n}%` : `+${n}%`;
  }
  if (unit === "percent") return `${nf(dp).format(value)}%`;
  if (unit === "ratio") return ratioText(value, dp);
  return nf(dp).format(value);
}

/**
 * A ratio at dp places, except that a bound is never rounded onto or across 1: 1.0046 reads 1.005,
 * not 1.00, and 0.9996 reads 0.9996, so the text never hides which side of 1 a bound lies.
 */
export function ratioText(value: number, dp: number): string {
  let d = dp;
  let t = nf(d).format(value);
  while (value !== 1 && d < 6 && (Number(t) === 1 || (Number(t) > 1) !== (value > 1))) t = nf(++d).format(value);
  return t;
}

/** The central figure. */
export function show(key: string): string {
  const f = fig(key);
  if (f.value === undefined) throw new Error(`${key} has no central figure; show its range`);
  return fmt(f.value, f.unit, f.dp);
}

/** The range, "low to high". */
export function range(key: string): string {
  const f = fig(key);
  if (f.low === undefined || f.high === undefined) throw new Error(`${key} has no range`);
  const lo = fmt(f.low, f.unit, f.dp);
  const hi = fmt(f.high, f.unit, f.dp);
  return `${lo} to ${hi}`;
}

/** "31.0% (28.6% to 36.3%)", or the range alone where there is no central figure. */
export function withRange(key: string): string {
  const f = fig(key);
  if (f.value === undefined) return range(key);
  if (f.low === undefined) return show(key);
  return `${show(key)} (${range(key)})`;
}

export function sourceLine(key: string): string {
  const s = fig(key).source;
  return [s.publisher, s.title, s.table, s.page, s.edition].filter(Boolean).join(", ");
}

export function allFigures(): ConvFigure[] {
  return Object.values(records);
}

/**
 * The record as a kit figure set, for StatTile and ZeroBar. A range registers its ends as
 * `<key>.low` and `<key>.high`; a perspective clause takes them by slot. Only reproduced_twice
 * figures are registered, so a kit form cannot lead with a single_run figure.
 */
let kitSet: FigureSet | undefined;
export function kitFigures(): FigureSet {
  if (kitSet) return kitSet;
  const data: Record<string, unknown> = {};
  const kitUnit = (u: Unit) => (u === "count" ? "count" : u === "percent" ? "percent" : "index");
  for (const f of Object.values(records)) {
    if (f.checked !== "reproduced_twice") continue;
    const display = (v: number) => ({ full: fmt(v, f.unit, f.dp), round: fmt(v, f.unit, 0), short: fmt(v, f.unit, f.dp) });
    const base = { label: f.label, unit: kitUnit(f.unit), dp: f.dp, source: f.source, note: f.note };
    if (f.value !== undefined) data[f.key] = { kind: "value", ...base, value: f.value, display: display(f.value) };
    if (f.low !== undefined) data[`${f.key}.low`] = { kind: "value", ...base, label: `${f.label}, low end`, value: f.low, display: display(f.low) };
    if (f.high !== undefined) data[`${f.key}.high`] = { kind: "value", ...base, label: `${f.label}, high end`, value: f.high, display: display(f.high) };
  }
  const years = mart.faults.violenceSeries.rows;
  data["series.violence.pnc"] = {
    kind: "series", axis: "category", unit: "count", label: "Conviction occasions for violence against the person on the Police National Computer, by year", name: "Police computer occasions",
    points: years.map((y) => ({ label: String(y.year), value: y.pnc_violence_occasions.value })), source: pnc("Tables 1A to 6A, row Total conviction occasions")
  };
  data["series.violence.courts"] = {
    kind: "series", axis: "category", unit: "count", label: "Defendants convicted of violence against the person in the courts data, by year", name: "Courts convictions",
    points: years.map((y) => ({ label: String(y.year), value: y.courts_violence_convicted.value })), source: courts
  };
  data["series.unknown.sexual"] = {
    kind: "series", axis: "category", unit: "percent", dp: 1, label: "Share of conviction occasions for sexual offences with nationality recorded as Unknown, by year", name: "Unknown nationality",
    points: mart.faults.unknownShare.filter((u) => u.offence_key === "sexual").map((u) => ({ label: String(u.year), value: u.unknown_share.value * 100, display: { full: fmt(u.unknown_share.value * 100, "percent", 1) } })),
    source: pnc("Tables 1A to 6A")
  };
  data["series.unknown.all7"] = {
    kind: "series", axis: "category", unit: "percent", dp: 1, label: "Share of conviction occasions in all seven offence groups with nationality recorded as Unknown, by year", name: "Unknown nationality",
    points: mart.faults.unknownShare.filter((u) => u.offence_key === "all7").map((u) => ({ label: String(u.year), value: u.unknown_share.value * 100, display: { full: fmt(u.unknown_share.value * 100, "percent", 1) } })),
    source: pnc("Tables 1A to 6A")
  };
  data["series.share.2025"] = {
    kind: "series", axis: "category", unit: "percent", dp: 1, label: "Share of conviction occasions recorded under a foreign nationality, 2025, recorded reading (Unknown left out)", name: "Recorded share",
    points: ["all7", "sexual", "20A.2"].map((k) => ({ label: offenceName(k), value: fig(`share.${k}.2025`).value!, display: { full: show(`share.${k}.2025`) } })),
    source: pnc("Tables 6A and 6C")
  };
  for (const s of Object.values(data) as Array<{ kind: string; points?: unknown[] }>) if (s.kind === "series" && !s.points?.length) throw new Error("Empty convictions series");
  kitSet = defineFigures(data);
  return kitSet;
}

/* Nationality results ------------------------------------------------------------------------ */

export const VERDICT_LABEL: Record<Verdict, string> = {
  above: "Above",
  "above on the country of birth measure only": "Above on the country of birth measure only",
  below: "Below",
  "below on the country of birth measure only": "Below on the country of birth measure only",
  "depends on the population measure": "Depends on the measure",
  "not distinguishable": "Not distinguishable"
};
export const VERDICT_SENTENCE: Record<Verdict, string> = {
  above: "above the age and sex benchmark on every test, including the strictest, on both population measures, for usual residents; not tested against people not usually resident",
  "above on the country of birth measure only": "above the benchmark on every test on the country of birth measure, the only usable one, for usual residents; not tested against people not usually resident",
  below: "below the age and sex benchmark on every test, including the strictest, on both population measures",
  "below on the country of birth measure only": "below the benchmark on every test on the country of birth measure, the only usable one",
  "depends on the population measure": "above or below the benchmark depending on the population measure",
  "not distinguishable": "not distinguishable from the age and sex benchmark"
};
/** Verdict groups in display order: never an order of size. */
export const VERDICT_ORDER: Verdict[] = [
  "above",
  "above on the country of birth measure only",
  "below",
  "below on the country of birth measure only",
  "depends on the population measure",
  "not distinguishable"
];

/** The two states that rest on the country of birth measure alone; read them with BIRTH_MEASURE_NOTE. */
export const BIRTH_ONLY: Verdict[] = ["above on the country of birth measure only", "below on the country of birth measure only"];

/** What the country of birth measure does to a ratio: both directions, neither privileged. */
export const BIRTH_MEASURE_NOTE =
  "The country of birth measure counts naturalised British citizens, which pulls a ratio down, and misses nationals born elsewhere, which pulls it up. Which is nearer the truth is not known.";

/** How every displayed nationality range is described. */
export const RANGE_DESCRIPTION =
  "lowest to highest ratio on the usable population measures across every sensitivity; the strictest test decides the result and can reach beyond the range shown";

/** Offence groups in the grid: the seven groups (violence 2020 to 2022 only) and the six groups. Single codes stay in the full table. */
export const GRID_OFFENCES = ["sexual", "robbery", "theft", "cda", "drugs", "weapons", "violence_2020_2022", "six"] as const;

/** The grid: its rows, its cells and the counts by state, all computed from the mart at build time. */
export function gridSummary() {
  const rows = mart.matrixRows;
  const cells = mart.nationalities.filter((n) => rows.includes(n.nationality) && (GRID_OFFENCES as readonly string[]).includes(n.offenceKey));
  const byState = Object.fromEntries(VERDICT_ORDER.map((v) => [v, cells.filter((c) => c.verdict === v).length])) as Record<Verdict, number>;
  const calculatedOnce = cells.filter((c) => c.checked === "single_run").length;
  return { rows, cells, total: cells.length, byState, calculatedOnce };
}

/** Names in alphabetical order (en-GB): the order every nationality list is built in. */
export function alphabetical<T extends { name: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
}

/** Pairs over the threshold with no usable population measure, for one offence or all. */
export function excludedPairs(offence?: string) {
  return mart.excludedNoBasis.filter((e) => !offence || e.offenceKey === offence);
}

/** The verdict counts across every pair: the reply and the tests read these, never a typed number. */
export function verdictCounts(): Record<Verdict, number> {
  return Object.fromEntries(VERDICT_ORDER.map((v) => [v, mart.nationalities.filter((n) => n.verdict === v).length])) as Record<Verdict, number>;
}

export function nationalityRecords(offence?: string): NationalityRecord[] {
  return mart.nationalities
    .filter((n) => !offence || n.offenceKey === offence)
    .slice()
    .sort((a, b) => a.nationality.localeCompare(b.nationality, "en-GB") || a.offenceKey.localeCompare(b.offenceKey));
}

/**
 * The orders a reader may choose on the full table. Alphabetical is the order the page is built in.
 * None prints a rank number, and none orders by conviction occasions, which mostly tracks population size.
 */
export const TABLE_ORDERS = [
  { key: "name", label: "Alphabetical" },
  { key: "result", label: "Grouped by result" },
  { key: "above", label: "Range furthest above 1 first" },
  { key: "below", label: "Range furthest below 1 first" }
] as const;

/**
 * The sort key for the two range orders: the end of the range shown nearest 1, the most cautious
 * reading of an above or below result. Every other state gets 1, so results that cannot be told from
 * the benchmark are never ordered against each other and stay alphabetical.
 */
export function nearestOne(n: NationalityRecord): number {
  if (n.verdict.startsWith("above")) return n.range.min;
  if (n.verdict.startsWith("below")) return n.range.max;
  return 1;
}

export function nationalityRecord(nationality: string, offence: string): NationalityRecord | undefined {
  return mart.nationalities.find((n) => n.nationality === nationality && n.offenceKey === offence);
}

/** A ratio range as text: "0.59 to 0.94". Ratios of 10 or more lose their decimals. */
export function ratioRange(min: number, max: number): string {
  const r = (v: number) => (v >= 10 ? nf(0).format(v) : ratioText(v, 2));
  return `${r(min)} to ${r(max)}`;
}

/** Observed occasions, 2020 to 2025 pooled, with bounds where suppressed cells feed the pool. */
export function observedText(n: NationalityRecord): string {
  const lo = n.observed.lower;
  const hi = n.observed.upper;
  return lo === hi ? nf(0).format(lo) : `${nf(0).format(lo)} to ${nf(0).format(hi)}`;
}

/**
 * Conviction occasions that age and sex alone would give, as whole numbers, on one measure: country of
 * birth, or passport where that is the only usable one. Low and high are the population estimates' ends.
 */
export function expectedText(n: NationalityRecord): { central: string; range: string; passportOnly: boolean } {
  const b = n.birth ?? n.passport;
  if (!b) throw new Error(`${n.nationality} ${n.offenceKey} has no usable population measure`);
  const { central, low, high } = b.expected;
  return { central: nf(0).format(central), range: `${nf(0).format(low)} to ${nf(0).format(high)}`, passportOnly: !n.birth };
}

/** Names that take "the" in a sentence. */
const WITH_ARTICLE = new Set(["Czech Republic", "Gambia", "Netherlands", "United States of America"]);

/** The Census 2021 count on each usable measure, as a sentence. An unusable measure is never mentioned with a number. */
export function censusText(n: NationalityRecord): string {
  const country = WITH_ARTICLE.has(n.nationality) ? `the ${n.nationality}` : n.nationality;
  const parts = [
    n.birth ? `${nf(0).format(n.birth.census2021Count)} usual residents born in ${country}` : "",
    n.passport ? `${nf(0).format(n.passport.census2021Count)} usual residents counted as holding a passport of ${country} (a person with more than one passport is counted once: a UK passport first, then an Irish one, then any other)` : ""
  ].filter(Boolean);
  return `Census 2021, England and Wales: ${parts.join("; ")}. Census counts here are summed from a Census 2021 custom table by age and sex, and can differ slightly from the totals the ONS publishes.`;
}
export const CENSUS_SOURCE_LINE = `${mart.source.census.publisher}, ${mart.source.census.title}`;

/** Every recorded nationality on the full table, alphabetical: the options a reader or a link may pick. */
export function tableNationalities(): string[] {
  return [...new Set([...mart.nationalities, ...mart.excludedNoBasis].map((n) => n.nationality))].sort((a, b) => a.localeCompare(b, "en-GB"));
}

export const NATIONALITY_SOURCE = benchmarkSource("standardised ratios by recorded nationality, pooled 2020 to 2025");
export const NATIONALITY_SOURCE_LINE = [NATIONALITY_SOURCE.publisher, NATIONALITY_SOURCE.title, NATIONALITY_SOURCE.table, NATIONALITY_SOURCE.edition].join(", ");

/** The newest publication date among the section's sources: its sitemap lastmod. */
export const SECTION_CHANGED_ON = PUBLISHED;
