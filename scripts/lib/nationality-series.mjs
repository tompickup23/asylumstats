/**
 * One Home Office detailed dataset sheet, turned into counts by nationality.
 *
 * Every "Data_" sheet in the immigration system statistics workbooks is the same shape: a title
 * row, a header row, then one row per combination of period, nationality and a few breakdowns,
 * with a count in the last column. Beside it sits a pivot sheet showing the latest eight
 * periods with the workbook's own totals. `buildNationalitySeries` reads the first and checks
 * it against the second.
 *
 * Rules held here, for every series:
 *
 *  - A label is kept as printed. Aliases join two printings of one label and nothing else.
 *  - A nationality with no row in a period the sheet covers has 0: the sheet prints no zeros.
 *  - Where the sheet does not split a period by nationality, the count is null, never 0, and the
 *    publisher's own marker ("Total (pre-2006)", "N/A - Section 4 (pre-2018)") is kept with it.
 *  - The nationality rows must add up to the pivot sheet's totals for each of its periods,
 *    exactly. Both are whole counts cut from one workbook, so any difference at all is a
 *    misread sheet, not rounding. The series is refused and nothing is written.
 */
import { NOT_BY_NATIONALITY, regionNamesCountry } from "./nationality-names.mjs";

const text = (value) => String(value ?? "").trim();
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// "Total (pre-2006)", "Work Visa Total (pre-2020)", "N/A - Section 98 (pre-2023)"
const DIMENSION_MARKER = /(^N\/A\b|Total \()/;

/** "30 Sep 2026" or an Excel serial -> "2026-09-30". */
export function isoDate(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000).toISOString().slice(0, 10);
  }
  const match = text(value).match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})$/);
  const month = match ? MONTHS.indexOf(match[2].toLowerCase()) : -1;
  if (month < 0) throw new Error(`Cannot read a date from "${value}"`);
  return `${match[3]}-${String(month + 1).padStart(2, "0")}-${String(match[1]).padStart(2, "0")}`;
}

const nextQuarter = (q) => (q.endsWith("Q4") ? `${Number(q.slice(0, 4)) + 1} Q1` : `${q.slice(0, 6)}${Number(q.slice(6)) + 1}`);

/** The quarter end three months after an ISO quarter end. */
function nextQuarterEnd(iso) {
  const [year, month] = iso.split("-").map(Number);
  const next = new Date(Date.UTC(year, month + 3, 0));
  return next.toISOString().slice(0, 10);
}

/**
 * The pivot sheet beside a data sheet: its period headings and one row of numbers per label.
 * A label printed twice (a group and its only member) keeps its first row.
 */
export function readPivot(rows, { table, dates = false }) {
  if (!text(rows[0]?.[0]).startsWith(`${table}:`)) throw new Error(`${table}: the pivot sheet's title is "${rows[0]?.[0]}"`);
  const headerAt = rows.findIndex((row) => text(row[0]) === "Row Labels");
  if (headerAt < 0) throw new Error(`${table}: the pivot sheet has no "Row Labels" row`);
  const header = rows[headerAt];
  const columns = [];
  for (let i = 1; i < header.length; i += 1) {
    if (text(header[i]) === "" || text(header[i]) === "Grand Total") continue;
    columns.push({ at: i, period: dates ? isoDate(header[i]) : text(header[i]) });
  }
  const byLabel = new Map();
  for (const row of rows.slice(headerAt + 1)) {
    const label = text(row[0]);
    if (!label || byLabel.has(label)) continue;
    byLabel.set(
      label,
      columns.map(({ at }) => {
        const cell = row[at];
        if (cell === "" || cell === undefined) return 0;
        if (typeof cell !== "number" || !Number.isInteger(cell)) throw new Error(`${table}: pivot row "${label}" holds "${cell}"`);
        return cell;
      })
    );
  }
  return { periods: columns.map((c) => c.period), row: (label) => byLabel.get(label) ?? null, labels: [...byLabel.keys()] };
}

/**
 * @param spec      what to read: see transform-nationalities.mjs for the list
 * @param dataRows  the Data_ sheet as arrays, title row first
 * @param pivotRows the pivot sheet as arrays
 * @param aliases   as_published -> use
 */
export function buildNationalitySeries(spec, dataRows, pivotRows, aliases = new Map()) {
  const fail = (message) => {
    throw new Error(`${spec.table}: ${message}`);
  };
  if (!text(dataRows[0]?.[0]).startsWith(`${spec.table}:`)) fail(`the data sheet's title is "${dataRows[0]?.[0]}"`);
  const header = dataRows[1].map(text);
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) fail(`no "${name}" column; the sheet has ${header.filter(Boolean).join(", ")}`);
    return i;
  };
  const snapshot = spec.period === "date";
  const periodAt = col(snapshot ? spec.dateColumn : "Quarter");
  const yearAt = snapshot ? -1 : col("Year");
  const nameAt = col(spec.keyColumn);
  const regionAt = spec.regionColumn ? col(spec.regionColumn) : -1;
  const valueAt = col(spec.valueColumn);
  const at = Object.fromEntries((spec.columns ?? []).map((c) => [c, col(c)]));

  // period -> measure -> name -> count, plus why a measure is not split by nationality in a period
  const cells = new Map();
  const markers = new Map(); // `${measure}|${period}` -> { marker, kind }
  const regions = new Map();
  const printedAs = new Map();
  const periodSet = new Set();

  for (let r = 2; r < dataRows.length; r += 1) {
    const row = dataRows[r];
    if (row.every((cell) => text(cell) === "")) continue;
    const printed = text(row[nameAt]);
    const value = row[valueAt];
    const period = snapshot ? isoDate(row[periodAt]) : text(row[periodAt]);
    if (!printed || typeof value !== "number" || !Number.isInteger(value) || value < 0) {
      fail(`row ${r + 1} cannot be read: ${JSON.stringify(row)}`);
    }
    if (!snapshot && (!/^\d{4} Q[1-4]$/.test(period) || Number(period.slice(0, 4)) !== Number(row[yearAt]))) {
      fail(`row ${r + 1} has year "${row[yearAt]}" and quarter "${period}"`);
    }
    const name = aliases.get(printed) ?? printed;
    if (name !== printed) printedAs.set(printed, name);
    periodSet.add(period);
    if (regionAt >= 0) {
      if (!regions.has(name)) regions.set(name, new Set());
      regions.get(name).add(text(row[regionAt]));
    }
    const get = (column) => text(row[at[column]]);
    for (const measure of spec.measures) {
      const key = `${measure.id}|${period}`;
      if (measure.marker && DIMENSION_MARKER.test(get(measure.marker)) && value > 0) {
        markers.set(key, { marker: get(measure.marker), kind: "all" });
      }
      if (!measure.where(get)) continue;
      if (NOT_BY_NATIONALITY.test(name) && value > 0 && !markers.has(key)) markers.set(key, { marker: name, kind: "nationality" });
      if (!cells.has(key)) cells.set(key, new Map());
      const byName = cells.get(key);
      byName.set(name, (byName.get(name) ?? 0) + value);
    }
  }

  // Every quarter from the sheet's first to its last. A quarter with no rows at all (resettlement
  // was paused for two quarters of 2020) is a quarter of zeros, and is listed so it can be said.
  const seen = [...periodSet].sort();
  const periods = [seen[0]];
  while (periods.at(-1) < seen.at(-1)) periods.push(snapshot ? nextQuarterEnd(periods.at(-1)) : nextQuarter(periods.at(-1)));
  if (seen.some((period) => !periods.includes(period))) fail(`a period is not a quarter: ${seen.filter((p) => !periods.includes(p)).join(", ")}`);
  const periodsWithNoRows = periods.filter((period) => !periodSet.has(period));

  // Flows are published by quarter and shown by calendar year, with the latest eight quarters
  // kept beside them. Snapshots are kept at every quarter end.
  const years = snapshot ? [] : [...new Set(periods.map((p) => Number(p.slice(0, 4))))];
  const quartersOf = (year) => periods.filter((p) => Number(p.slice(0, 4)) === year);
  const partYears = years.filter((year) => quartersOf(year).length < 4).map((year) => ({ year, quarters: quartersOf(year) }));
  const recentPeriods = periods.slice(-8);
  const allPeriods = snapshot ? periods : years;

  const beforeStart = (measure, period) => {
    if (!measure.publishedFrom) return false;
    return snapshot ? period < measure.publishedFrom : Number(period.slice(0, 4)) < measure.publishedFrom;
  };
  /** Why a named nationality has no count for this measure in this period, or null if it has one. */
  const gap = (measure, period, forTotal = false) => {
    if (beforeStart(measure, period)) return { marker: null, kind: "all" };
    const found = markers.get(`${measure.id}|${period}`);
    if (!found) return null;
    return forTotal && found.kind === "nationality" ? null : found;
  };
  const quarterValue = (measure, period, name) => cells.get(`${measure.id}|${period}`)?.get(name) ?? 0;
  const quarterTotal = (measure, period) => {
    let sum = 0;
    for (const value of cells.get(`${measure.id}|${period}`)?.values() ?? []) sum += value;
    return sum;
  };
  const overPeriods = (measure, list, name) =>
    list.map((entry) => {
      const members = snapshot || typeof entry === "string" ? [entry] : quartersOf(entry);
      if (members.some((p) => gap(measure, p, name === null))) return null;
      return members.reduce((sum, p) => sum + (name === null ? quarterTotal(measure, p) : quarterValue(measure, p, name)), 0);
    });

  // The reconciliation: nationality rows against the pivot sheet's own totals.
  const pivot = readPivot(pivotRows, { table: spec.table, dates: snapshot });
  if (pivot.periods.join("|") !== recentPeriods.slice(-pivot.periods.length).join("|")) {
    fail(`the pivot sheet shows ${pivot.periods.join(", ")}; the data sheet ends ${recentPeriods.join(", ")}`);
  }
  const measureById = new Map(spec.measures.map((m) => [m.id, m]));
  const reconciliation = spec.checks.map((check) => {
    // A pivot sheet leaves out a row with nothing in its eight periods (a closed scheme). Such a
    // check is marked optional and then the rows must add up to nothing too.
    const sheetTotals = pivot.row(check.pivotRow) ?? (check.optional ? pivot.periods.map(() => 0) : null);
    if (!sheetTotals) fail(`the pivot sheet has no "${check.pivotRow}" row; it has ${pivot.labels.slice(0, 12).join(", ")}`);
    const nationalitySums = pivot.periods.map((period) =>
      check.measures.reduce((sum, id) => sum + quarterTotal(measureById.get(id), period), 0)
    );
    const worst = Math.max(...sheetTotals.map((total, i) => Math.abs(total - nationalitySums[i])));
    if (worst !== 0) {
      fail(
        `nationality rows do not add up to the sheet's "${check.pivotRow}" total. ` +
          `Sheet: ${sheetTotals.join(", ")}. Rows: ${nationalitySums.join(", ")} (${pivot.periods.join(", ")}).`
      );
    }
    return { against: `${spec.table} pivot sheet, row "${check.pivotRow}"`, measures: check.measures, periods: pivot.periods, sheetTotals, nationalitySums, difference: 0 };
  });

  const measures = spec.measures.map((measure) => {
    const gaps = {};
    for (const period of measure.recentOnly ? recentPeriods : periods) {
      const found = gap(measure, period);
      if (found) gaps[period] = found.marker ?? `Not published before ${measure.publishedFrom}`;
    }
    return {
      id: measure.id,
      label: measure.label,
      ...(measure.group ? { group: measure.group } : {}),
      ...(measure.recentOnly ? { recentOnly: true } : {}),
      // period -> the publisher's marker, wherever this measure is not split by nationality
      notByNationality: gaps
    };
  });

  const names = new Set();
  for (const byName of cells.values()) for (const name of byName.keys()) names.add(name);
  const rows = {};
  for (const name of [...names].sort((a, b) => a.localeCompare(b, "en-GB"))) {
    const entry = {};
    const marker = NOT_BY_NATIONALITY.test(name);
    for (const measure of spec.measures) {
      // A marker label ("N/A - Section 4 (pre-2018)") is the sheet's own total for the periods it
      // covers, so it keeps its counts; a named nationality is null wherever a marker stands in.
      const read = (list) =>
        marker
          ? list.map((entry2) => (snapshot || typeof entry2 === "string" ? [entry2] : quartersOf(entry2)).reduce((s, p) => s + quarterValue(measure, p, name), 0))
          : overPeriods(measure, list, name);
      const all = measure.recentOnly ? null : read(allPeriods);
      const recent = snapshot && !measure.recentOnly ? null : read(recentPeriods);
      if (![...(all ?? []), ...(recent ?? [])].some((v) => v)) continue;
      entry[measure.id] = { ...(all ? { all } : {}), ...(recent ? { recent } : {}) };
    }
    if (Object.keys(entry).length) rows[name] = entry;
  }

  const totals = {};
  for (const measure of spec.measures) {
    totals[measure.id] = {
      ...(measure.recentOnly ? {} : { all: overPeriods(measure, allPeriods, null) }),
      ...(snapshot && !measure.recentOnly ? {} : { recent: overPeriods(measure, recentPeriods, null) })
    };
  }

  return {
    series: {
      table: spec.table,
      sheet: spec.sheet,
      title: spec.title,
      counts: spec.counts,
      unit: spec.unit,
      keyedBy: spec.keyedBy ?? "nationality",
      periodType: snapshot ? "quarter_end" : "calendar_year",
      periods: allPeriods,
      ...(snapshot ? {} : { partYears }),
      recentPeriods,
      periodsWithNoRows,
      measures,
      totals,
      reconciliation,
      rows
    },
    regions,
    printedAs
  };
}

/** name -> { region, namesCountry } across every series; a label filed under two regions keeps both. */
export function nationalityIndex(regionMaps) {
  const merged = new Map();
  for (const regions of regionMaps) {
    for (const [name, set] of regions) {
      if (!merged.has(name)) merged.set(name, new Set());
      for (const region of set) merged.get(name).add(region);
    }
  }
  return new Map(
    [...merged].map(([name, set]) => {
      const all = [...set].sort();
      const real = all.filter(regionNamesCountry);
      return [name, { regions: all, region: real[0] ?? all[0] ?? "", namesCountry: real.length > 0 && !NOT_BY_NATIONALITY.test(name) }];
    })
  );
}

/** The notes for one table from a workbook's Notes sheet, word for word. */
export function readTableNotes(noteRows, table) {
  const notes = [];
  const notices = [];
  let kind = null;
  for (const row of noteRows) {
    const first = text(row[0]);
    const second = text(row[1]);
    if (first === "Note number") {
      kind = second === "Note text" ? "notes" : null;
      continue;
    }
    if (first === "Notice number") {
      kind = "notices";
      continue;
    }
    if (!kind || !/^\d+$/.test(first) || !second) continue;
    if (kind === "notices") {
      notices.push({ number: Number(first), text: second });
      continue;
    }
    const tables = text(row[2]);
    if (tables && !tables.split(",").map((t) => t.trim().replace(/^Data_/, "")).includes(table)) continue;
    notes.push({ number: Number(first), text: second });
  }
  if (!notes.length) throw new Error(`${table}: no notes found on the Notes sheet`);
  return { notes, notices };
}

/** Pretty JSON with each run of numbers and nulls on one line, so a new quarter is a readable diff. */
export function stringifyMart(mart) {
  const json = JSON.stringify(mart, null, 2).replace(/\[\s+((?:-?\d+|null)(?:,\s+(?:-?\d+|null))*)\s+\]/g, (_, run) => `[${run.replace(/\s+/g, " ")}]`);
  return `${json}\n`;
}
