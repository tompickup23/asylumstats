/**
 * The national detention summary (src/data/live/detention.json), in the shape the file has had
 * since May 2026, built from whichever detention workbook fetch-routes.mjs fetched.
 *
 * It replaces scripts/transform/transform-detention.mjs, which opened the March 2026 file by
 * name and so could never move to a later edition. That script also chose the latest snapshot
 * by comparing "31 Mar 2026" style strings, which sorts by day of month, not by date.
 */
const text = (value) => String(value ?? "").trim();

function table(rows, wanted) {
  const header = rows[1].map(text);
  const at = Object.fromEntries(
    wanted.map((name) => {
      const i = header.indexOf(name);
      if (i < 0) throw new Error(`Detention sheet "${rows[0][0]}" has no "${name}" column`);
      return [name, i];
    })
  );
  return rows.slice(2).filter((row) => row.some((cell) => text(cell) !== "")).map((row) => Object.fromEntries(wanted.map((name) => [name, row[at[name]]])));
}
const add = (map, key, n) => map.set(key, (map.get(key) ?? 0) + n);
const sorted = (map) => [...map].sort(([a, x], [b, y]) => y - x || String(a).localeCompare(String(b), "en-GB"));

export function buildDetentionSummary({ entering, inDetention, leaving, source, isoDate }) {
  const enteringRows = table(entering, ["Year", "Quarter", "Nationality", "First place of detention", "Entering"]);
  const stockRows = table(inDetention, ["Date (as at…)", "Length of detention", "People"]);
  const leavingRows = table(leaving, ["Year", "Quarter", "Reason for leaving detention", "Leaving"]);

  const quarters = [...new Set(enteringRows.map((r) => text(r.Quarter)))].sort();
  const latestYear = Number(quarters.at(-1).slice(0, 4));
  const latestYearQuarters = quarters.filter((q) => q.startsWith(String(latestYear)));

  const enteringByYear = new Map();
  const byNationality = new Map();
  const byLocation = new Map();
  for (const r of enteringRows) {
    add(enteringByYear, Number(r.Year), r.Entering);
    if (Number(r.Year) !== latestYear) continue;
    add(byNationality, text(r.Nationality), r.Entering);
    add(byLocation, text(r["First place of detention"]), r.Entering);
  }
  const leavingByYear = new Map();
  const reasonsByYear = new Map();
  for (const r of leavingRows) {
    const year = Number(r.Year);
    add(leavingByYear, year, r.Leaving);
    if (!reasonsByYear.has(year)) reasonsByYear.set(year, new Map());
    add(reasonsByYear.get(year), text(r["Reason for leaving detention"]), r.Leaving);
  }
  const stockByDate = new Map();
  for (const r of stockRows) add(stockByDate, isoDate(r["Date (as at…)"]), r.People);
  const latestDate = [...stockByDate.keys()].sort().at(-1);
  const byLength = new Map();
  for (const r of stockRows) if (isoDate(r["Date (as at…)"]) === latestDate) add(byLength, text(r["Length of detention"]), r.People);

  const period = latestYearQuarters.length === 4 ? `Calendar ${latestYear}` : `${latestYear}, ${latestYearQuarters[0].slice(5)} to ${latestYearQuarters.at(-1).slice(5)} only`;
  return {
    $note: "Built by scripts/transform/transform-nationalities.mjs (scripts/lib/detention-summary.mjs). Never edit by hand.",
    source: `Home Office, Immigration system statistics, ${source.edition.replace(/^Year/, "year")}: ${source.dataset}, sheets Data_Det_D01 (entering), Data_Det_D02 (in detention at a date) and Data_Det_D03 (leaving). Published ${source.releaseDate}.`,
    sourceUrl: source.sourceUrl,
    attachmentUrl: source.attachmentUrl,
    fileName: source.fileName,
    sha256: source.sha256,
    edition: source.edition,
    release_date: source.releaseDate,
    caveat:
      "Entering and leaving count occasions: a person who enters detention twice in a year is counted twice. 'Returned' is the only reason for leaving that means the person was removed from the UK directly from detention. Length of detention is not available for snapshots from 31 December 2022.",
    headline: {
      entering_latest_year: enteringByYear.get(latestYear) ?? 0,
      entering_latest_year_period: period,
      leaving_latest_year: leavingByYear.get(latestYear) ?? 0,
      in_detention_latest_date: stockByDate.get(latestDate) ?? 0,
      in_detention_snapshot_date: latestDate
    },
    annual_series: [...enteringByYear.keys()].sort().map((year) => ({
      year,
      quarters: quarters.filter((q) => q.startsWith(String(year))).length,
      entering: enteringByYear.get(year) ?? 0,
      leaving: leavingByYear.get(year) ?? 0,
      leaving_by_reason: Object.fromEntries(sorted(reasonsByYear.get(year) ?? new Map()))
    })),
    top_nationalities_entering_latest: sorted(byNationality).slice(0, 15).map(([nationality, count]) => ({ nationality, count })),
    in_detention_by_length: Object.fromEntries(sorted(byLength)),
    entering_by_location_latest: sorted(byLocation).map(([location, count]) => ({ location, count })),
    leaving_by_reason_latest_year: Object.fromEntries(sorted(reasonsByYear.get(latestYear) ?? new Map()))
  };
}
