import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fmtInt, formatLongDate, hotelPopulationSeries } from "../src/lib/headline-figures";
import { loadRouteDashboard } from "../src/lib/route-data";
import { UK_FRANCE } from "../src/lib/official-figures";
import grantRates from "../src/data/live/grant-rates-nationality.json";

/**
 * Figures that once read as contradictions because a date or a basis was missing (site audit,
 * 23 December 2026). Checks shape and agreement; no release figure is typed here.
 */
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const page = (path: string) => join(process.cwd(), "dist", path, "index.html");
const text = (path: string) =>
  readFileSync(page(path), "utf8").replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("hotel population", () => {
  const last = hotelPopulationSeries().at(-1)!;

  it("gives the same latest count and share as the dashboard", () => {
    const latest = loadRouteDashboard().nationalSystemDynamics.latestQuarter;
    expect(last.hotel).toBe(latest.hotelAccommodation);
    expect(last.supported).toBe(latest.supportedAsylum);
    expect(Number(last.sharePct.toFixed(1))).toBe(latest.hotelShareOfSupportPct);
  });

  it("never states the December 2025 share in the present tense", () => {
    for (const slug of ["hotel-budget-share", "true-cost-of-asylum"]) {
      expect(read(`src/content/findings/${slug}.md`)).not.toMatch(/\bhotels (house|hold) (approximately |about )?\d/i);
    }
  });

  for (const slug of ["hotel-budget-share", "daily-hotel-cost", "true-cost-of-asylum", "three-providers-monopoly"]) {
    it.skipIf(!existsSync(page(`findings/${slug}`)))(`/findings/${slug}/ prints the latest quarter`, () => {
      expect(text(`findings/${slug}`)).toContain(`At ${formatLongDate(last.periodEnd)}`);
      expect(text(`findings/${slug}`)).toContain(fmtInt(last.hotel));
    });
  }
});

describe("grant rates by nationality name their basis", () => {
  const iran = grantRates.leagueTable.find((row) => row.nationality === "Iran")!;
  const cohort = grantRates.outcomeAnalysis.trueGrantRates.Iran;

  it("explains the two initial rates with the figures the mart holds", () => {
    const note = grantRates.caveats.find((caveat) => caveat.includes("Iran"))!;
    for (const rate of [iran.grantRatePct, cohort.initialGrantRatePct, cohort.trueGrantRatePct]) {
      expect(note).toContain(`${rate.toFixed(1)}%`);
    }
    expect(note).toContain("Asy_D02");
    expect(note).toContain("Asy_D04");
    expect(note).toContain(grantRates.recentPeriod);
  });

  it("sets each after-appeals rate beside the same table's initial rate", () => {
    for (const row of Object.values(grantRates.outcomeAnalysis.trueGrantRates)) {
      if (row.initialGrantRatePct === null || row.appealUpliftPp === null) continue;
      expect(row.trueGrantRatePct - row.initialGrantRatePct).toBeCloseTo(row.appealUpliftPp, 1);
    }
    expect(read("src/pages/national.astro").match(/\{appealInitialRate\(row\)\}/g)).toHaveLength(2);
  });
});

describe("/routes/ and the UK-France agreement", () => {
  it.skipIf(!existsSync(page("routes")))("says it has ended, with the source, and keeps capitals on months", () => {
    const body = text("routes");
    if (UK_FRANCE.ended) {
      expect(body).toContain("The UK-France agreement has ended.");
      expect(body).toContain(UK_FRANCE.endedSource);
    }
    expect(body).not.toMatch(/\d (january|february|march|april|may|june|july|august|september|october|november|december) \d{4}/);
  });
});
