/**
 * Wording for the small boats year to date, shared by the explainer at
 * /explained/how-many-small-boats-have-crossed-this-year/ and the homepage card.
 *
 * The figures change every week and the year turns once a year, so the sentences have
 * to read right in five situations: most of the year; the last week of December; a
 * series that ends on 31 December (the whole year); the first days of January, when the
 * total is a few days against the same few days of last year; and a first week with no
 * crossings at all. tests/small-boats-year-turn.test.ts renders each from synthetic data.
 */
import { fmtInt, formatLongDate, type SmallBoats } from "./headline-figures";

export type SmallBoatsYear = Pick<
  SmallBoats,
  "year" | "asAt" | "days" | "complete" | "arrivals" | "priorYear" | "priorYearArrivals" | "quotableChangePct"
>;

export const withoutYear = (text: string) => text.replace(/ \d{4}$/, "");

/** For a sentence: "between 1 January and 7 January 2027", "on 1 January 2027", "in 2026". */
export function smallBoatsPeriod(b: SmallBoatsYear): string {
  if (b.complete) return `in ${b.year}`;
  if (b.days === 1) return `on ${formatLongDate(b.asAt)}`;
  return `between 1 January and ${formatLongDate(b.asAt)}`;
}

/** For a label: "1 January to 7 January 2027", "1 January 2027", "the whole of 2026". */
export function smallBoatsPeriodLabel(b: SmallBoatsYear): string {
  if (b.complete) return `the whole of ${b.year}`;
  if (b.days === 1) return formatLongDate(b.asAt);
  return `1 January to ${formatLongDate(b.asAt)}`;
}

/**
 * "no one", "1 person in 1 boat", "1,234 people in 21 boats": who arrived in a span of
 * days, for "..., <this> arrived". A span with no crossings is "no one", never "0 people".
 */
export function arrivalsInBoats(arrivals: number, boats: number): string {
  if (arrivals === 0) return "no one";
  return `${fmtInt(arrivals)} ${arrivals === 1 ? "person" : "people"} in ${fmtInt(boats)} ${boats === 1 ? "boat" : "boats"}`;
}

/** "No one crossed", "1 person crossed", "1,234 people crossed". */
export function peopleCrossed(count: number): string {
  if (count === 0) return "No one crossed";
  return `${fmtInt(count)} ${count === 1 ? "person" : "people"} crossed`;
}

/** "12% fewer than", "about the same as"; only called with a quotable percentage. */
function changeWords(pct: number): string {
  if (Math.abs(pct) < 0.5) return "about the same as";
  return `${Math.abs(pct).toFixed(0)}% ${pct < 0 ? "fewer" : "more"} than`;
}

/**
 * The comparison with the same days of last year, as a clause to follow the count
 * (", 35% fewer than the 39,292 at the same point in 2025"), and a sentence to follow
 * that when no percentage is given, saying why.
 */
export function smallBoatsComparison(b: SmallBoatsYear): { clause: string; caveat: string } {
  const prior = fmtInt(b.priorYearArrivals);
  const samePoint = b.complete ? `in ${b.priorYear}` : `at the same point in ${b.priorYear}`;
  if (b.arrivals === 0 && b.priorYearArrivals === 0) {
    return { clause: `, and none had by the same date in ${b.priorYear}`, caveat: "" };
  }
  if (b.quotableChangePct !== null) {
    return { clause: `, ${changeWords(b.quotableChangePct)} the ${prior} ${samePoint}`, caveat: "" };
  }
  return {
    clause: `, against ${prior} over the same days of ${b.priorYear}`,
    caveat: "Totals this small swing with a few calm days, so no percentage is given."
  };
}

/** Title for search results: "Small boat crossings 2027: 412 so far". */
export function smallBoatsSeoTitle(b: SmallBoatsYear): string {
  const count = b.arrivals === 0 ? "none" : fmtInt(b.arrivals);
  return `Small boat crossings ${b.year}: ${count} ${b.complete ? "in the year" : "so far"}`;
}

/** Description for search results, kept inside the pixel budget by tests/explainers.test.ts. */
export function smallBoatsSeoDescription(b: SmallBoatsYear): string {
  const to = b.complete ? `in ${b.year}` : b.days === 1 ? `on 1 January ${b.year}` : `in ${b.year} to ${withoutYear(formatLongDate(b.asAt))}`;
  const count = b.arrivals === 0 ? "No one" : fmtInt(b.arrivals);
  const verb = b.arrivals === 1 ? "person" : "people";
  const subject = b.arrivals === 0 ? `${count} crossed the Channel in a small boat ${to}` : `${count} ${verb} crossed the Channel in small boats ${to}`;
  const byThen = b.complete ? "in" : "by that date in";
  const compare =
    b.arrivals === 0 && b.priorYearArrivals === 0
      ? `, and no one had ${byThen} ${b.priorYear}. `
      : b.quotableChangePct !== null
        ? `, ${changeWords(b.quotableChangePct)} ${byThen} ${b.priorYear}. `
        : `, against ${fmtInt(b.priorYearArrivals)} ${byThen} ${b.priorYear}. `;
  return `${subject}${compare}Every year since 2018.`;
}

/** The homepage card's context line, up to the full stop before the quarterly figure. */
export function smallBoatsCardContext(b: SmallBoatsYear): string {
  const prior = fmtInt(b.priorYearArrivals);
  const lead = b.complete
    ? `The whole of ${b.year}, against ${prior} in ${b.priorYear}`
    : `${b.days === 1 ? formatLongDate(b.asAt) : `1 January to ${formatLongDate(b.asAt)}`}, against ${prior} at the same point in ${b.priorYear}`;
  if (b.arrivals === 0 && b.priorYearArrivals === 0) {
    return `${b.days === 1 ? formatLongDate(b.asAt) : `1 January to ${formatLongDate(b.asAt)}`}, and none by the same date in ${b.priorYear}.`;
  }
  const pct = b.quotableChangePct;
  if (pct === null) return `${lead}.`;
  if (Math.abs(pct) < 0.5) return `${lead}, about the same.`;
  return `${lead}, a ${pct < 0 ? "fall" : "rise"} of ${Math.abs(pct).toFixed(0)}%.`;
}
