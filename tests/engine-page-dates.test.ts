import { describe, it, expect } from "vitest";
import {
  ukOffset,
  ukDateTime,
  newestDateTime,
  explainerDateTime,
  editorialDateTime,
  routesReleaseDateTime,
  OFFICIAL_RELEASES
} from "../src/lib/page-dates";

/**
 * The one helper behind sitemap lastmod and Article JSON-LD dates. The UK offset is the
 * part that goes wrong: a stamp written as +00:00 in August claims the page changed an
 * hour later than it did, and the clocks change on a Sunday chosen by rule, not by date.
 */
describe("ukOffset", () => {
  it("is GMT in winter and BST in summer", () => {
    expect(ukOffset("2026-11-26", "09:30")).toBe("+00:00");
    expect(ukOffset("2026-01-15", "00:00")).toBe("+00:00");
    expect(ukOffset("2026-08-27", "09:30")).toBe("+01:00");
    expect(ukOffset("2026-06-21", "00:00")).toBe("+01:00");
  });

  it("changes at 01:00 UTC on the last Sunday of March", () => {
    // 29 March 2026 is the last Sunday of March.
    expect(ukOffset("2026-03-28", "09:30")).toBe("+00:00");
    expect(ukOffset("2026-03-29", "00:00")).toBe("+00:00");
    expect(ukOffset("2026-03-29", "09:30")).toBe("+01:00");
    // 31 March 2024 was the last Sunday, and the last day, of the month.
    expect(ukOffset("2024-03-30", "09:30")).toBe("+00:00");
    expect(ukOffset("2024-03-31", "09:30")).toBe("+01:00");
  });

  it("changes back at 01:00 UTC on the last Sunday of October", () => {
    // 25 October 2026 is the last Sunday of October.
    expect(ukOffset("2026-10-24", "09:30")).toBe("+01:00");
    expect(ukOffset("2026-10-25", "00:00")).toBe("+01:00");
    expect(ukOffset("2026-10-25", "09:30")).toBe("+00:00");
    expect(ukOffset("2026-10-26", "00:00")).toBe("+00:00");
  });

  it("refuses malformed input rather than guessing", () => {
    expect(() => ukOffset("26/11/2026", "09:30")).toThrow();
    expect(() => ukOffset("2026-11-26", "9:30")).toThrow();
  });
});

describe("ukDateTime", () => {
  it("writes W3C datetime with seconds and the offset for that day", () => {
    expect(ukDateTime("2026-11-26", "09:30")).toBe("2026-11-26T09:30:00+00:00");
    expect(ukDateTime("2026-08-27", "09:30")).toBe("2026-08-27T09:30:00+01:00");
    expect(editorialDateTime("2026-07-01")).toBe("2026-07-01T00:00:00+01:00");
  });

  it("parses back to the instant it names", () => {
    expect(new Date(ukDateTime("2026-08-27", "09:30")).toISOString()).toBe("2026-08-27T08:30:00.000Z");
    expect(new Date(ukDateTime("2026-11-26", "09:30")).toISOString()).toBe("2026-11-26T09:30:00.000Z");
  });
});

describe("newestDateTime", () => {
  it("compares instants, not strings", () => {
    // 00:30 BST on the 25th is 23:30 UTC on the 24th, so it is the earlier of the two.
    expect(newestDateTime("2026-10-25T00:30:00+01:00", "2026-10-24T23:45:00+00:00")).toBe("2026-10-24T23:45:00+00:00");
    expect(newestDateTime(null, undefined)).toBeNull();
  });
});

describe("release stamps", () => {
  it("stamps official statistics at 09:30 and anything else at the start of the day", () => {
    expect(routesReleaseDateTime(null)).toBeNull();
    expect(routesReleaseDateTime("2026-11-26")).toBe("2026-11-26T09:30:00+00:00");
    expect(OFFICIAL_RELEASES.length).toBeGreaterThan(0);
    const release = OFFICIAL_RELEASES[0];
    expect(explainerDateTime({ published: release.date, sources: [{ url: `${release.page}/summary` }] }))
      .toMatch(/T09:30:00\+0[01]:00$/);
    expect(explainerDateTime({ published: release.date, sources: [{ url: "https://committees.parliament.uk/x" }] }))
      .toMatch(/T00:00:00\+0[01]:00$/);
  });
});
