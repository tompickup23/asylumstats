/**
 * The arithmetic of the small boats mart, kept apart from the file reading in
 * scripts/transform/transform-small-boats.mjs so it can be run on synthetic series.
 *
 * tests/small-boats-year-turn.test.ts feeds it invented days around the change of year
 * (the last week of December, a source that has not yet published any of January, a
 * first week of January, a first week with no crossings at all) and checks what comes
 * out. Nothing here reads a file or a clock.
 */

export const SMALL_BOATS_LANDING =
  "https://www.gov.uk/government/publications/migrants-detected-crossing-the-english-channel-in-small-boats";

/**
 * @param {{ sourceFile: string, daily: Array<{date: string, arrivals: number, boats: number | null}>,
 *   weekly: Array<{weekEnding: string, arrivals: number, boats: number | null,
 *   migrantsPrevented: number | null, eventsPrevented: number | null}> }} input
 */
export function buildSmallBoatsMart({ sourceFile, daily: dailyIn, weekly: weeklyIn }) {
  if (!dailyIn.length) throw new Error("No daily rows to build the small boats mart from");
  if (!weeklyIn.length) throw new Error("No weekly rows to build the small boats mart from");
  const daily = [...dailyIn].sort((a, b) => a.date.localeCompare(b.date));
  const weekly = [...weeklyIn].sort((a, b) => a.weekEnding.localeCompare(b.weekEnding));

  const latestDaily = daily[daily.length - 1];
  const latestWeek = weekly[weekly.length - 1];
  const latestYear = Number(latestDaily.date.slice(0, 4));
  const cut = latestDaily.date.slice(5); // MM-DD

  /**
   * Year to date, cut at the same month and day in each year.
   *
   * Comparing a part-year against a whole year is the error that put an 89% collapse on
   * the homepage in PR #26. The cut-off is taken from the data, so it moves with the
   * series rather than being written down anywhere. In the first days of January this
   * is a handful of days against the same handful, never against the whole of last year.
   */
  const yearToDate = (year) =>
    daily
      .filter((day) => day.date.startsWith(`${year}-`) && day.date.slice(5) <= cut)
      .reduce((total, day) => total + day.arrivals, 0);

  const currentYtd = yearToDate(latestYear);
  const priorYtd = yearToDate(latestYear - 1);

  // A series that ends on 31 December holds the whole of that year. Only then does the
  // latest year join the finished ones; before that it is a part-year, and publishing it
  // beside finished years invites the like-for-like error this file exists to avoid.
  const complete = cut === "12-31";
  const calendarYears = {};
  for (const day of daily) {
    const year = day.date.slice(0, 4);
    calendarYears[year] = (calendarYears[year] ?? 0) + day.arrivals;
  }
  if (!complete) delete calendarYears[String(latestYear)];

  return {
    source: "Home Office, migrants detected crossing the English Channel in small boats",
    sourceFile,
    landing: SMALL_BOATS_LANDING,
    cadence: "weekly (Fridays)",
    coverageStart: daily[0].date,
    coverageEnd: latestDaily.date,
    latestWeekEnding: latestWeek.weekEnding,
    yearToDate: {
      // Labels derived, never written down: the guard from PR #26.
      asAt: latestDaily.date,
      year: latestYear,
      arrivals: currentYtd,
      priorYear: latestYear - 1,
      priorYearArrivals: priorYtd,
      changePct: priorYtd ? Number((((currentYtd - priorYtd) / priorYtd) * 100).toFixed(1)) : null
    },
    latestWeek,
    completeCalendarYears: calendarYears,
    weekly,
    daily
  };
}
