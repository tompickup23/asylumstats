import { describe, expect, it } from "vitest";
import { ASYLUM_RELATED_RETURNS } from "../src/lib/official-figures";
import { getExplainer, getExplainers } from "../src/lib/explainers";
import { calendarYearTotals, latestFourQuarters, smallBoatsLastSevenDays } from "../src/lib/explainers/series";
import { fmtInt, grantRateSeries } from "../src/lib/headline-figures";
import { SUPPORT_RATES, gbp } from "../src/lib/official-figures";
import { loadLocalRouteLatest, loadRouteDashboard, type RouteSeriesPoint } from "../src/lib/route-data";
import smallBoatsData from "../src/data/live/small-boats.json";
import { arrivalsInBoats } from "../src/lib/small-boats-copy";

/**
 * The search-led explainers and the typed variants on the older ones. Shape and agreement
 * only: every check compares a page's figure with the mart it was computed from, so the
 * next release moves both together and nothing here needs editing on release day.
 */

const dynamics = loadRouteDashboard().nationalSystemDynamics;
const must = <T>(value: T | undefined, what: string): T => {
  if (value === undefined) throw new Error(what);
  return value;
};

describe("explainer shape for the new fields", () => {
  for (const explainer of getExplainers()) {
    it(`${explainer.slug}: lead questions are questions, tables are rectangular`, () => {
      for (const item of explainer.leadQuestions ?? []) {
        expect(item.question.endsWith("?"), item.question).toBe(true);
        expect(item.answer).toMatch(/[.!]$/);
        expect(item.answer).not.toMatch(/ - |–|—/);
      }
      if (explainer.table) {
        expect(explainer.table.rows.length).toBeGreaterThan(0);
        for (const row of explainer.table.rows) expect(row).toHaveLength(explainer.table.columns.length);
        expect(explainer.table.sourceUrl).toMatch(/^https:\/\//);
      }
      for (const chart of explainer.moreCharts ?? []) expect(chart.sourceUrl).toMatch(/^https:\/\//);
    });
  }
});

describe("calendar year totals", () => {
  it("sum whole years only, and agree with the quarters", () => {
    const series: RouteSeriesPoint[] = dynamics.flowSeries.claims;
    const years = calendarYearTotals(series);
    for (const year of years) {
      const quarters = series.filter((point) => point.periodEnd?.startsWith(year.year));
      expect(quarters).toHaveLength(4);
      expect(year.value).toBe(quarters.reduce((sum, point) => sum + point.value, 0));
    }
    const lastQuarter = must(series.at(-1), "claims series").periodEnd!;
    if (!lastQuarter.endsWith("12-31")) expect(years.at(-1)!.year < lastQuarter.slice(0, 4)).toBe(true);
  });
});

describe("how many asylum seekers are in the UK", () => {
  const explainer = must(getExplainer("how-many-asylum-seekers-are-in-the-uk"), "explainer");

  it("puts claims in the latest four quarters beside people on support, with the year in a heading", () => {
    const claims = must(latestFourQuarters(dynamics.flowSeries.claims) ?? undefined, "claims");
    const lead = explainer.leadQuestions ?? [];
    expect(lead.some((item) => /\b20\d\d\?$/.test(item.question))).toBe(true);
    expect(lead.some((item) => item.answer.includes(fmtInt(claims.value)) && /support/.test(item.answer))).toBe(true);
  });

  it("charts and tables the same complete years of claims", () => {
    const chart = must(explainer.moreCharts?.[0], "claims chart");
    const years = calendarYearTotals(dynamics.flowSeries.claims);
    expect(chart.points.map((point) => point.label)).toEqual(years.map((year) => year.year));
    expect(explainer.table!.rows.map((row) => row[1])).toEqual([...years].reverse().map((year) => fmtInt(year.value)));
  });
});

describe("returns and deportation", () => {
  const explainer = must(getExplainer("how-many-asylum-seekers-are-deported-from-the-uk"), "returns explainer");
  const series = dynamics.postDecisionPath.returns.series as Record<string, RouteSeriesPoint[]>;
  const enforced = latestFourQuarters(series.enforced)!;
  const voluntary = latestFourQuarters(series.voluntary)!;
  const port = latestFourQuarters(series.refusedEntryDeparted)!;
  const removed = enforced.value + voluntary.value;
  const text = [explainer.answer, ...(explainer.leadQuestions ?? []).map((item) => item.answer)].join(" ");

  it("never publishes enforced, voluntary and port returns as one total", () => {
    const all = [text, ...explainer.basis, ...(explainer.keyFigures ?? []).map((item) => item.value)].join(" ");
    expect(all).toContain(fmtInt(removed));
    expect(all).toContain(fmtInt(port.value));
    expect(all).not.toContain(fmtInt(removed + port.value));
    expect(explainer.figure).not.toBe(fmtInt(removed + port.value));
  });

  it("holds an asylum-related figure that fits inside the all-returns figures for the same period", () => {
    expect(ASYLUM_RELATED_RETURNS.enforced + ASYLUM_RELATED_RETURNS.voluntary).toBe(ASYLUM_RELATED_RETURNS.value);
    if (ASYLUM_RELATED_RETURNS.periodEnd === enforced.periodEnd) {
      expect(ASYLUM_RELATED_RETURNS.enforced).toBeLessThanOrEqual(enforced.value);
      expect(ASYLUM_RELATED_RETURNS.voluntary).toBeLessThanOrEqual(voluntary.value);
    }
  });

  it("leads with the asylum-related figure only while it describes the same period as the marts", () => {
    const inStep = ASYLUM_RELATED_RETURNS.periodEnd === enforced.periodEnd;
    expect(explainer.figure).toBe(fmtInt(inStep ? ASYLUM_RELATED_RETURNS.value : removed));
    expect(explainer.answer).toContain(ASYLUM_RELATED_RETURNS.appliesTo);
  });

  it("uses both the searched word and the Home Office's, and counts returns, not people", () => {
    expect(text).toMatch(/deport/i);
    expect(text).toMatch(/return/i);
    expect(explainer.answer).not.toMatch(/people were returned/);
    expect(explainer.basis.join(" ")).toMatch(/counts of returns, not of people/);
  });

  it("charts only the years the Home Office counts the same way, with port returns apart", () => {
    expect(Number(explainer.chart!.points[0].label)).toBeGreaterThanOrEqual(2010);
    explainer.table!.rows.forEach((row, index) => {
      const [, enforcedYear, voluntaryYear, both] = row.map((cell) => Number(cell.replace(/,/g, "")));
      expect(enforcedYear + voluntaryYear).toBe(both);
      expect(explainer.chart!.points.at(-1 - index)!.value).toBe(both);
    });
  });
});

describe("which council has the most asylum seekers", () => {
  const explainer = must(getExplainer("which-council-has-the-most-asylum-seekers"), "council explainer");
  const areas = loadLocalRouteLatest().areas;

  it("names the council with the highest count and the one with the highest rate", () => {
    const top = [...areas].sort((a, b) => b.supportedAsylum - a.supportedAsylum)[0];
    const topRate = [...areas]
      .filter((area) => area.supportedAsylumRate !== null)
      .sort((a, b) => b.supportedAsylumRate! - a.supportedAsylumRate!)[0];
    expect(explainer.figure).toBe(fmtInt(top.supportedAsylum));
    expect(explainer.answer).toContain(top.areaName);
    expect(explainer.answer).toContain(topRate.areaName);
    expect(explainer.table!.rows[0][0]).toBe(topRate.areaName);
    expect(explainer.areas!.rows[0].name).toBe(top.areaName);
  });

  it("calls the measure people on asylum support", () => {
    expect(explainer.answer).toMatch(/on asylum support/);
  });
});

describe("people in hotels", () => {
  it("answers with the people count from the support breakdown, not the hotel count", () => {
    const explainer = must(getExplainer("how-many-asylum-hotels-are-there"), "hotels explainer");
    const hotel = must(dynamics.latestSupportBreakdown.find((row) => row.metricId === "hotel"), "hotel row");
    expect(hotel.value).toBe(dynamics.latestQuarter.hotelAccommodation);
    const lead = must(explainer.leadQuestions?.find((item) => /in hotels\?$/.test(item.question)), "people in hotels question");
    expect(lead.answer.startsWith(fmtInt(hotel.value))).toBe(true);
    expect(lead.answer).toMatch(/people, not of hotels/);
  });
});

describe("weekly allowance per month", () => {
  it("is the weekly rate times 52 over 12, with the arithmetic stated", () => {
    const explainer = must(getExplainer("how-much-do-asylum-seekers-get-a-week"), "allowance explainer");
    const month = must(explainer.leadQuestions?.find((item) => /a month\?$/.test(item.question)), "month question");
    expect(month.answer).toContain(gbp(Math.round(((SUPPORT_RATES.standard.value * 52) / 12) * 100) / 100));
    expect(month.answer).toMatch(/52 weeks, divided by 12/);
    expect(explainer.leadQuestions!.some((item) => item.answer.startsWith(gbp(SUPPORT_RATES.catered.value)))).toBe(true);
  });
});

describe("the backlog explainer", () => {
  it("defines the backlog first and shares its words with the title", () => {
    const explainer = must(getExplainer("how-many-asylum-seekers-are-waiting-for-a-decision"), "backlog explainer");
    expect(explainer.leadQuestions?.[0].question).toBe("What is the asylum backlog?");
    expect(explainer.seoTitle).toMatch(/asylum backlog/i);
    expect(explainer.answer.split(". ")[0]).toMatch(/asylum backlog/i);
  });
});

describe("small boats in the last seven days", () => {
  it("adds up seven consecutive days ending on the last day of the series", () => {
    const days = smallBoatsData.daily.slice(-7);
    for (let i = 1; i < days.length; i += 1) {
      expect(Date.parse(days[i].date) - Date.parse(days[i - 1].date)).toBe(86_400_000);
    }
    const week = smallBoatsLastSevenDays();
    expect(week.to).toBe(smallBoatsData.coverageEnd);
    const explainer = must(getExplainer("how-many-small-boats-have-crossed-this-year"), "small boats explainer");
    // Whatever the week held: "no one arrived", "1 person in 1 boat arrived", "N people in M boats arrived".
    expect(explainer.answer).toContain(`, ${arrivalsInBoats(week.arrivals, week.boats)} arrived.`);
    expect(explainer.answer).not.toMatch(/\b0 (people|person|boats?)\b/);
  });

  it("words no one, one person and many people as a reader would", () => {
    expect(arrivalsInBoats(0, 0)).toBe("no one");
    expect(arrivalsInBoats(1, 1)).toBe("1 person in 1 boat");
    expect(arrivalsInBoats(2, 1)).toBe("2 people in 1 boat");
    expect(arrivalsInBoats(1234, 21)).toBe("1,234 people in 21 boats");
  });
});

describe("the national questions block", () => {
  it("lists every explainer through the topic groups, and /national/ renders it", async () => {
    const { explainersByTopic } = await import("../src/lib/explainers");
    const listed = explainersByTopic().flatMap((group) => group.items.map((item) => item.slug));
    expect(new Set(listed)).toEqual(new Set(getExplainers().map((item) => item.slug)));
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("src/pages/national.astro", "utf8")).toContain("<ExplainerList");
  });
});

describe("the grant rate chart", () => {
  it("labels each point with the quarter its window ends in", () => {
    const grants = dynamics.flowSeries.mainApplicantGrants;
    const last = must(grants.at(-1), "grants series");
    const month = { Q1: "Mar", Q2: "Jun", Q3: "Sep", Q4: "Dec" }[last.periodLabel.split(" ")[1] as "Q1"];
    expect(grantRateSeries().at(-1)!.label).toBe(`YE ${month} ${last.periodLabel.slice(0, 4)}`);
    for (const point of grantRateSeries()) expect(point.label.startsWith(`YE ${month} `)).toBe(true);
  });
});
