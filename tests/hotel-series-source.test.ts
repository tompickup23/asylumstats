import { describe, expect, it } from "vitest";
import { getExplainers } from "../src/lib/explainers";
import { asylumSupportReleaseUrl } from "../src/lib/explainers/cost";
import { loadRouteDashboard } from "../src/lib/route-data";

/**
 * The people-in-hotels series refreshes each quarter. Its source link once stayed on the
 * June 2026 release while the figure beside it was for September. The link is now built
 * from the series' own period end, and these tests hold the two together without pinning
 * any one release.
 */
describe("hotel population source link", () => {
  const series = loadRouteDashboard().nationalSystemDynamics.stockSeries.hotelAccommodation;
  const last = series.at(-1)!;
  const expected = asylumSupportReleaseUrl(last.periodEnd);

  it("names the release the series ends on", () => {
    const end = new Date(`${last.periodEnd}T00:00:00Z`);
    const month = end.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }).toLowerCase();
    expect(expected).toContain(`year-ending-${month}-${end.getUTCFullYear()}/`);
    expect(expected).toMatch(/^https:\/\/www\.gov\.uk\/government\/statistics\//);
  });

  it("is the same release the rest of the dashboard cites", () => {
    const release = (url: string) => url.match(/immigration-system-statistics-year-ending-[a-z]+-\d{4}/)?.[0];
    const cards = loadRouteDashboard().nationalSystemDynamics.stockFlowCards;
    expect(cards.length).toBeGreaterThan(0);
    expect(release(expected)).toBe(release(cards[0].sourceUrl));
  });

  it("is what both hotel explainers link their chart to", () => {
    const hotelCharts = getExplainers().filter((explainer) => explainer.chart?.source === "Home Office, Asy_D09");
    expect(hotelCharts.length).toBeGreaterThanOrEqual(2);
    for (const explainer of hotelCharts) {
      expect(explainer.chart?.sourceUrl).toBe(expected);
    }
  });

  it("rejects a period end that is missing or not a date", () => {
    expect(() => asylumSupportReleaseUrl("not a date")).toThrow();
    expect(() => asylumSupportReleaseUrl(null)).toThrow();
  });
});
