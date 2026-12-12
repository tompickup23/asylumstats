/**
 * The hotel count is said in prose, not published as a series, so these tests check that each
 * statement is sourced and dated and that the explainer reports it as said, never that any
 * one release's number is right. Change the figures in official-figures.ts; these should hold.
 */
import { describe, expect, it } from "vitest";
import { getExplainer } from "../src/lib/explainers";
import { formatLongDate } from "../src/lib/headline-figures";
import { HOTEL_EXITS_2026, HOTEL_EXITS_2026_STATED, HOTEL_SITE_COUNTS } from "../src/lib/official-figures";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const QUALIFIERS = new Set(["", "over", "fewer than", "around"]);
const explainer = getExplainer("how-many-asylum-hotels-are-there");
if (!explainer) throw new Error("hotels explainer missing");
const latest = HOTEL_SITE_COUNTS.at(-1)!;

describe("hotel site counts", () => {
  it("are sourced, dated and qualified as the source words them", () => {
    expect(HOTEL_SITE_COUNTS.length).toBeGreaterThan(1);
    for (const row of HOTEL_SITE_COUNTS) {
      expect(Number.isInteger(row.value) && row.value > 0, row.appliesTo).toBe(true);
      expect(QUALIFIERS.has(row.qualifier), row.qualifier).toBe(true);
      expect(row.url).toMatch(/^https:\/\//);
      expect(row.published).toMatch(ISO);
      expect(row.source.length).toBeGreaterThan(0);
      expect(row.saidBy.length).toBeGreaterThan(0);
      if (row.quote) expect(row.quote).toContain(String(row.value));
      for (const again of row.restatedBy ?? []) {
        expect(again.url).toMatch(/^https:\/\//);
        expect(again.published).toMatch(ISO);
        expect(again.published >= row.published).toBe(true);
        expect(again.quote).toContain(String(row.value));
      }
    }
  });

  it("claim an as-at date only where a recorded statement gives one", () => {
    for (const row of HOTEL_SITE_COUNTS) {
      if (!row.asAtSource) continue;
      expect(row.asAtGiven, row.appliesTo).toBe(true);
      expect(row.asAtSource.quote, row.appliesTo).toMatch(/\bas (of|at)\b/i);
      expect(row.asAtSource.quote).toContain(String(row.value));
      expect(row.asAtSource.published >= row.published).toBe(true);
      expect(row.restatedBy ?? [], "the dating statement is also linked").toContain(row.asAtSource);
    }
  });

  it("run oldest statement first, so the last one is the latest", () => {
    const dates = HOTEL_SITE_COUNTS.map((row) => row.published);
    // The peak and January counts share a source published after the November 2025 statement,
    // so order is checked from the third row, where each row is its own statement.
    const statements = dates.slice(2);
    expect([...statements].sort()).toEqual(statements);
  });

  it("record the latest count with its own words", () => {
    expect(latest.quote, "latest count needs its verbatim quote").toBeTruthy();
  });

  it("add up, month by month, to the Home Office's own running total", () => {
    const sum = Object.values(HOTEL_EXITS_2026).reduce((total, value) => total + value, 0);
    expect(sum).toBe(HOTEL_EXITS_2026_STATED.value);
    expect(HOTEL_EXITS_2026_STATED.quote).toContain(String(HOTEL_EXITS_2026_STATED.value));
  });
});

describe("hotels explainer", () => {
  it("leads with the latest statement and links its source and every restatement", () => {
    expect(explainer.seoTitle).toContain(String(latest.value));
    expect(explainer.answer.slice(0, 40)).toContain(String(latest.value));
    const urls = explainer.sources.map((source) => source.url);
    expect(urls).toContain(latest.url);
    for (const again of latest.restatedBy ?? []) expect(urls).toContain(again.url);
  });

  it("attributes the count and, where the source gives no as-at date, says so", () => {
    expect(explainer.answer).toContain(latest.saidBy);
    if (!latest.asAtGiven) {
      expect(explainer.answer).toContain(`said on ${formatLongDate(latest.published)}`);
      expect(explainer.answer).toMatch(/without giving the date/);
      expect(explainer.seoDescription).toMatch(/no as-at date/);
      expect(explainer.basis.join(" ")).toMatch(/no date the count applies to/);
    }
  });

  it("says where the as-at date came from when the first statement had none", () => {
    if (!latest.asAtSource) return;
    const basis = explainer.basis.join(" ");
    expect(basis).toContain(formatLongDate(latest.asAtSource.published));
    expect(basis).toMatch(/gave no date/);
    expect(explainer.sources.map((source) => source.url)).toContain(latest.asAtSource.url);
  });

  it("says plainly that no independent count exists", () => {
    expect(explainer.basis.join(" ")).toMatch(/No independent body/);
  });

  it("keeps every earlier statement as dated history", () => {
    const shown = explainer.keyFigures?.map((row) => row.label).join(" | ") ?? "";
    for (const row of HOTEL_SITE_COUNTS) expect(shown).toContain(row.appliesTo);
  });
});
