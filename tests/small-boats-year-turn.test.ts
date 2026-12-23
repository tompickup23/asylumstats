import { afterEach, describe, expect, it, vi } from "vitest";
import { syntheticSmallBoatsMart, YEAR_TURN_SCENARIOS } from "./fixtures/small-boats-synthetic";
import { descriptionWidth, titleWidth, DESCRIPTION_LIMIT_PX, TITLE_LIMIT_PX } from "../src/lib/serp";

/**
 * The change of year, rehearsed on SYNTHETIC series (tests/fixtures/small-boats-synthetic.ts).
 *
 * The first refresh of 2027 is on Monday 4 January. On 1 to 3 January the Home Office's
 * own series has recorded no crossings in each of 2024, 2025 and 2026, so a page cut at
 * those dates compares nothing with nothing; a few days later it compares a few hundred
 * people with a few hundred, and a percentage on that base swings wildly. These tests
 * render the explainer and the homepage card from each situation and check what they
 * say: shape and wording branches, never a figure from a real release.
 */
type Scenario = keyof typeof YEAR_TURN_SCENARIOS;
const SLUG = "how-many-small-boats-have-crossed-this-year";

async function render(name: Scenario) {
  vi.resetModules();
  const mart = syntheticSmallBoatsMart(YEAR_TURN_SCENARIOS[name]);
  vi.doMock("../src/data/live/small-boats.json", () => ({ default: mart }));
  const { getExplainers } = await import("../src/lib/explainers");
  const { smallBoats, smallBoatsRunningTotals } = await import("../src/lib/headline-figures");
  const { smallBoatsCardContext } = await import("../src/lib/small-boats-copy");
  const explainer = getExplainers().find((entry) => entry.slug === SLUG)!;
  const headline = smallBoats();
  return { mart, explainer, headline, running: smallBoatsRunningTotals(), card: smallBoatsCardContext(headline) };
}

afterEach(() => {
  vi.doUnmock("../src/data/live/small-boats.json");
  vi.resetModules();
});

const wordCount = (text: string) => text.trim().split(/\s+/).length;
/** Every reader-facing string on the page, plus the homepage card. */
const pageText = (page: Awaited<ReturnType<typeof render>>) => JSON.stringify(page.explainer) + page.card;

describe("small boats at the change of year (synthetic data)", () => {
  for (const name of Object.keys(YEAR_TURN_SCENARIOS) as Scenario[]) {
    describe(name, () => {
      it("cuts both years at the same month and day", async () => {
        const { mart } = await render(name);
        const cut = mart.coverageEnd.slice(5);
        const sumTo = (year: number) =>
          mart.daily
            .filter((day: { date: string }) => day.date.startsWith(`${year}-`) && day.date.slice(5) <= cut)
            .reduce((total: number, day: { arrivals: number }) => total + day.arrivals, 0);
        expect(mart.yearToDate.year).toBe(Number(mart.coverageEnd.slice(0, 4)));
        expect(mart.yearToDate.arrivals).toBe(sumTo(mart.yearToDate.year));
        expect(mart.yearToDate.priorYearArrivals).toBe(sumTo(mart.yearToDate.priorYear));
      });

      it("keeps a part-year out of the finished years, and a whole year in", async () => {
        const { mart } = await render(name);
        const years = Object.keys(mart.completeCalendarYears);
        if (mart.coverageEnd.endsWith("-12-31")) expect(years.at(-1)).toBe(String(mart.yearToDate.year));
        else expect(years).not.toContain(String(mart.yearToDate.year));
        expect(years.at(-1)).toBe(String(Number(mart.coverageEnd.slice(0, 4)) - (mart.coverageEnd.endsWith("-12-31") ? 0 : 1)));
      });

      it("fits the search title and description, and answers in 30 to 70 words", async () => {
        const { explainer } = await render(name);
        expect(titleWidth(explainer.seoTitle), explainer.seoTitle).toBeLessThanOrEqual(TITLE_LIMIT_PX);
        expect(descriptionWidth(explainer.seoDescription), explainer.seoDescription).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
        expect(wordCount(explainer.answer), explainer.answer).toBeGreaterThanOrEqual(30);
        expect(wordCount(explainer.answer), explainer.answer).toBeLessThanOrEqual(70);
        expect(explainer.answer.slice(0, 160)).toMatch(/\d/);
      });

      it("prints no zero counts, no empty ranges and no unfilled values", async () => {
        const page = await render(name);
        const text = pageText(page);
        expect(text).not.toMatch(/\b0 (people|boats|person|boat)\b/);
        expect(text).not.toMatch(/ 0 so far|0% (more|fewer)|100% fewer/);
        expect(text).not.toMatch(/between 1 January and 1 January|1 January to 1 January/);
        expect(text).not.toMatch(/undefined|NaN|null%|\[object/);
        expect(text).not.toMatch(/[–—]/);
      });

      it("gives a percentage only once the year is four weeks old and last year's base is at least 1,000", async () => {
        const { headline, explainer, card } = await render(name);
        const pctInAnswer = /\d+% (fewer|more) than/.test(explainer.answer);
        const pctOnCard = /(fall|rise) of \d+%/.test(card);
        const allowed = headline.days >= 28 && headline.priorYearArrivals >= 1_000;
        if (!allowed) {
          expect(headline.quotableChangePct).toBeNull();
          expect(pctInAnswer, explainer.answer).toBe(false);
          expect(pctOnCard, card).toBe(false);
          expect(explainer.seoDescription).not.toMatch(/%/);
        }
        if (headline.quotableChangePct !== null && Math.abs(headline.quotableChangePct) >= 0.5) {
          expect(pctInAnswer, explainer.answer).toBe(true);
          expect(pctOnCard, card).toBe(true);
        }
        // Both counts are always given, so a reader can make the comparison themselves.
        if (headline.arrivals > 0 || headline.priorYearArrivals > 0) {
          expect(explainer.answer).toContain(headline.priorYearArrivals.toLocaleString("en-GB"));
        }
      });

      it("names both years when the last seven days straddle New Year", async () => {
        const { mart, explainer } = await render(name);
        const from = mart.daily.at(-7)!.date;
        const to = mart.coverageEnd;
        const lead = explainer.leadQuestions![0].answer;
        if (from.slice(0, 4) !== to.slice(0, 4)) {
          expect(lead).toContain(`December ${from.slice(0, 4)} to `);
          expect(lead).toContain(`January ${to.slice(0, 4)}`);
        }
      });

      it("says 'so far' only of an unfinished year", async () => {
        const { headline, explainer } = await render(name);
        if (headline.complete) {
          expect(explainer.seoTitle).not.toContain("so far");
          expect(explainer.chart!.description).not.toContain("not finished");
        } else {
          expect(explainer.seoTitle).toContain("so far");
          expect(explainer.chart!.description).toContain(`${headline.year} is not plotted`);
        }
      });

      it("draws a running total of at least two readings that ends on the headline figures", async () => {
        const { headline, explainer, running } = await render(name);
        const last = running.at(-1)!;
        expect(last.current).toBe(headline.arrivals);
        expect(last.prior).toBe(headline.priorYearArrivals);
        const step = headline.days < 21 ? 1 : 7;
        for (let i = 1; i < running.length; i += 1) {
          expect((Date.parse(running[i].date) - Date.parse(running[i - 1].date)) / 86_400_000).toBe(step);
        }
        if (running.length < 2) expect(explainer.answerChart).toBeUndefined();
        else expect(explainer.answerChart!.points).toHaveLength(running.length);
      });
    });
  }

  it("reads the year's first day as one day, not a range", async () => {
    const { explainer, card } = await render("firstDayOfJanuary");
    expect(explainer.answer).toMatch(/on 1 January 2027/);
    expect(card.startsWith("1 January 2027,")).toBe(true);
  });

  it("says no one crossed when the year so far records no crossings", async () => {
    const { explainer } = await render("firstWeekWithNoCrossings");
    expect(explainer.answer.startsWith("No one crossed")).toBe(true);
    expect(explainer.seoTitle).toMatch(/none so far$/);
  });

  it("says no one arrived when the last seven days record no crossings", async () => {
    const { explainer } = await render("lastSevenDaysNoCrossings");
    expect(explainer.answer).toMatch(/, no one arrived\./);
    expect(explainer.leadQuestions![0].answer.startsWith("No one crossed the Channel in the seven days from ")).toBe(true);
    expect(JSON.stringify(explainer)).not.toMatch(/\b0 (people|person|boats?)\b/);
  });

  it("says 1 person in 1 boat when the last seven days record one crossing", async () => {
    const { explainer } = await render("lastSevenDaysOnePerson");
    expect(explainer.answer).toMatch(/, 1 person in 1 boat arrived\./);
    expect(explainer.leadQuestions![0].answer.startsWith("1 person in 1 boat crossed the Channel in the seven days from ")).toBe(true);
    expect(explainer.answer).not.toMatch(/\b1 (people|boats)\b/);
  });

  it("calls a series ending on 31 December the whole year", async () => {
    const { explainer, card, mart } = await render("wholeYear");
    expect(Object.keys(mart.completeCalendarYears)).toContain("2026");
    expect(explainer.question).toBe("How many small boats crossed the Channel in 2026?");
    expect(explainer.answer).not.toMatch(/at the same point|between 1 January and 31 December/);
    expect(card.startsWith("The whole of 2026")).toBe(true);
  });
});
