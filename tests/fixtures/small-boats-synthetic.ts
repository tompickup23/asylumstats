/**
 * SYNTHETIC small boats series, for rehearsing the change of year. Every number here is
 * invented by a formula; none is a Home Office figure and none may be published.
 *
 * The shape copies the real one closely enough to exercise the code: a daily row from
 * 1 January 2018, many days with no crossings, bursts on others, a weekly sheet whose
 * weeks end on Sundays and can lag the daily sheet. The source file name carries a
 * Friday publication date, as the real ones do.
 */
import { buildSmallBoatsMart } from "../../scripts/lib/small-boats-mart.mjs";

export interface SyntheticOptions {
  /** Last day in the daily sheet, ISO. */
  end: string;
  /** From this day on (ISO, inclusive) every day records no crossings. */
  zeroFrom?: string;
  /** Publication date for the file name, ISO. Defaults to the day after `end`. */
  published?: string;
  /** Sets the last seven days: this many people in this many boats on the last day, none on the six before. */
  lastSevenDays?: { arrivals: number; boats: number };
}

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Deterministic: about two days in five have crossings, of up to a few hundred people. */
function syntheticDay(index: number): { arrivals: number; boats: number } {
  if ((index * 7919) % 5 > 1) return { arrivals: 0, boats: 0 };
  const arrivals = 20 + ((index * 104_729) % 380);
  return { arrivals, boats: Math.max(1, Math.round(arrivals / 55)) };
}

export function syntheticSmallBoatsMart({ end, zeroFrom, published, lastSevenDays }: SyntheticOptions) {
  const start = Date.parse("2018-01-01T00:00:00Z");
  const last = Date.parse(`${end}T00:00:00Z`);
  const daily: Array<{ date: string; arrivals: number; boats: number }> = [];
  for (let at = start, index = 0; at <= last; at += DAY, index += 1) {
    const date = iso(at);
    daily.push({ date, ...(zeroFrom && date >= zeroFrom ? { arrivals: 0, boats: 0 } : syntheticDay(index)) });
  }
  if (lastSevenDays) {
    for (const day of daily.slice(-7)) Object.assign(day, { arrivals: 0, boats: 0 });
    Object.assign(daily[daily.length - 1], lastSevenDays);
  }

  // Weeks end on Sundays; only complete weeks are in the weekly sheet.
  const weekly: Array<{ weekEnding: string; arrivals: number; boats: number; migrantsPrevented: number; eventsPrevented: number }> = [];
  for (let i = 6; i < daily.length; i += 1) {
    if (new Date(`${daily[i].date}T00:00:00Z`).getUTCDay() !== 0) continue;
    const days = daily.slice(i - 6, i + 1);
    const arrivals = days.reduce((sum, day) => sum + day.arrivals, 0);
    weekly.push({
      weekEnding: daily[i].date,
      arrivals,
      boats: days.reduce((sum, day) => sum + day.boats, 0),
      migrantsPrevented: Math.round(arrivals / 4),
      eventsPrevented: Math.round(arrivals / 120)
    });
  }

  const pub = new Date(published ? `${published}T00:00:00Z` : last + DAY);
  const month = pub.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  const sourceFile = `${pub.getUTCDate()}_${month}_${pub.getUTCFullYear()}_Small_boats_-_time_series.ods`;
  return buildSmallBoatsMart({ sourceFile, daily, weekly });
}

/** The situations the year turn has to read right in. */
export const YEAR_TURN_SCENARIOS = {
  // The last Friday file before Christmas, which is also what a reader sees on 1 to 3
  // January: the year has turned but the Home Office has not published any of it.
  lastWeekOfDecember: { end: "2026-12-24", published: "2026-12-25" },
  // A file whose daily sheet runs to 31 December holds the whole year.
  wholeYear: { end: "2026-12-31", published: "2027-01-01" },
  firstDayOfJanuary: { end: "2027-01-01", published: "2027-01-02" },
  firstDaysOfJanuary: { end: "2027-01-04", published: "2027-01-08" },
  thirdWeekOfJanuary: { end: "2027-01-21", published: "2027-01-22" },
  firstWeekWithNoCrossings: { end: "2027-01-07", published: "2027-01-08", zeroFrom: "2027-01-01" },
  midMarch: { end: "2027-03-18", published: "2027-03-19" },
  // Mid-December with no crossings in the last seven days, as in the series of 18 December
  // 2026, and with exactly one person in one boat.
  lastSevenDaysNoCrossings: { end: "2026-12-16", published: "2026-12-18", lastSevenDays: { arrivals: 0, boats: 0 } },
  lastSevenDaysOnePerson: { end: "2026-12-16", published: "2026-12-18", lastSevenDays: { arrivals: 1, boats: 1 } }
} satisfies Record<string, SyntheticOptions>;
