/**
 * How old the newest small boats day may be before the series counts as stalled.
 *
 * The time series is published on Fridays, so ten days covers a normal week and a bank
 * holiday. Over Christmas the Friday file is skipped: GOV.UK's change history shows time
 * series uploads on 19 December and then 31 December 2025, and in 2026 the file after
 * 18 December is dated 29 December. Data that ends in mid December is therefore allowed
 * fifteen days. A real stall from then is still reported, a few days later than usual.
 *
 * @param {string} coverageEnd newest day in the data, YYYY-MM-DD
 */
export function maxAgeDaysFor(coverageEnd) {
  const monthDay = coverageEnd.slice(5);
  return monthDay >= "12-10" && monthDay <= "12-24" ? 15 : 10;
}
