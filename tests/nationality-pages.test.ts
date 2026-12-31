import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import mart from "../src/data/live/prison-nationality.json";
import { getExplainers } from "../src/lib/explainers";
import { ASYLUM_CRIME_SLUG } from "../src/lib/explainers/asylum-crime";
import { charted, nationalityPages } from "../src/lib/convictions-nationality-pages";
import { NATIONALITY_PAGES, nationalityPagePath } from "../src/lib/convictions-section";
import { explainerKeptApart } from "../src/lib/onward-links";
import { PRISONERS_PATH, prisonRow, prisonSummary } from "../src/lib/prison-nationality";
import { DESCRIPTION_LIMIT_PX, TITLE_LIMIT_PX, descriptionWidth, titleWidth } from "../src/lib/serp";

/**
 * The six nationality pages, the prison page and the asylum explainer (Tom, 28 December 2026).
 * Shape and rules only: no figure from one release is pinned.
 */
const DIST = join(resolve(import.meta.dirname ?? __dirname, ".."), "dist");
const mainOf = (path: string) => /<main[\s\S]*?<\/main>/.exec(readFileSync(join(DIST, path, "index.html"), "utf8"))![0];
const words = (html: string) => html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const pages = nationalityPages();

describe("nationality pages", () => {
  it("are listed alphabetically, one for each entry, with results that are not all one way", () => {
    expect(pages.map((p) => p.name)).toEqual(NATIONALITY_PAGES.map((p) => p.name));
    expect(pages.map((p) => p.name)).toEqual([...pages.map((p) => p.name)].sort((a, b) => a.localeCompare(b, "en-GB")));
    const states = new Set(pages.flatMap((p) => p.records.map((r) => r.verdict.split(" ")[0])));
    expect([...states]).toEqual(expect.arrayContaining(["above", "below", "not"]));
  });

  for (const p of pages) {
    it(`${p.name}: title and description fit, "crime" is in the title only`, () => {
      expect(titleWidth(p.title)).toBeLessThanOrEqual(TITLE_LIMIT_PX);
      expect(descriptionWidth(p.description)).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
      expect(p.title).toMatch(/crime statistics/);
      expect(`${p.description} ${p.answer} ${p.results.join(" ")}`).not.toMatch(/\bcrimes?\b/i);
      expect(p.answer).toMatch(/England and Wales/);
    });

    it(`${p.name}: every above carries the usual residents caveat, single codes stay in the full table`, () => {
      for (const s of [p.answer, ...p.results]) if (/\babove the\b/.test(s)) expect(s).toMatch(/not tested against people not usually resident/);
      expect(p.records.some((r) => /^\d/.test(r.offenceKey))).toBe(false);
      expect(charted(p).every((r) => r.checked === "reproduced_twice")).toBe(true);
    });
  }
});

describe("prison population mart", () => {
  it("adds up: nationalities to the foreign total, groups to the whole", () => {
    const q = mart.quarters.at(-1)!;
    expect(mart.asAt).toBe(q.date);
    expect(q.all.all).toBe(q.british.all + q.foreign.all + q.notRecorded.all);
    if (mart.suppressedRows === 0) expect(mart.nationalities.reduce((n, r) => n + (r.all ?? 0), 0)).toBe(q.foreign.all);
  });

  it("has a row for each nationality with a page, under the Ministry's own name for it", () => {
    for (const p of NATIONALITY_PAGES) expect(prisonRow(p.demonym).all, p.name).toMatch(/\d/);
  });
});

describe("asylum seeker crime explainer", () => {
  const e = getExplainers().find((x) => x.slug === ASYLUM_CRIME_SLUG)!;
  const text = JSON.stringify([e.question, e.seoTitle, e.seoDescription, e.figure, e.answer, e.table, e.basis, e.questions]);

  it("carries no count, share or ratio, and says so from the first word", () => {
    expect(e.answer).toMatch(/^No\./);
    // Dates and reference numbers are the only digits allowed.
    const left = text
      .replace(/FOI-\d{4}-\d{4}/g, "")
      .replace(/\bUIN \d{5}\b/g, "")
      .replace(/\b\d{1,2} (January|May|October|November|December)( \d{4})?/g, "")
      .replace(/\b20\d\d\b/g, "")
      .replace(/https?:[^"]+/g, "");
    expect(left.match(/\d[\d,.]*%?/g)).toBeNull();
  });

  it("is kept apart from the convictions and prison pages", () => {
    expect(explainerKeptApart(e)).toBe(true);
    expect(e.topic).not.toBe("crime");
    const links = JSON.stringify([e.relatedPages, e.relatedExplainers, e.relatedFindings]);
    expect(links).not.toMatch(/convict|prison/i);
  });
});

describe.skipIf(!existsSync(join(DIST, PRISONERS_PATH, "index.html")))("nationality and prison pages, built", () => {
  it("keeps prison counts in their own section, with the words that keep them apart", () => {
    for (const p of pages) {
      const main = mainOf(nationalityPagePath(p.slug));
      const section = /<section[^>]*data-prison[\s\S]*?<\/section>/.exec(main)?.[0] ?? "";
      expect(words(section), p.name).toMatch(/cannot be set against the counts above/);
      expect(words(section), p.name).not.toMatch(/conviction occasion|ratio|asylum/i);
      expect(words(main.replace(section, "")), p.name).not.toMatch(/\bheld in custody\b/);
      expect(main, p.name).not.toMatch(/\.csv/);
    }
  });

  const built = () => [...pages.map((p) => [p.name, mainOf(nationalityPagePath(p.slug))]), ["prison page", mainOf(PRISONERS_PATH)]];
  /** The ONS passport and birth place wording, and moving to the country: the only places "UK" belongs on these pages. */
  const UK_ALLOWED = /\bnon-UK\b|\bUK passport\b|\bborn outside the UK\b|\ba UK (passport )?first\b|\bcame to the UK\b/g;

  it("never calls the convictions or prison data UK data", () => {
    for (const [name, main] of built()) expect(words(main).replace(UK_ALLOWED, ""), name).not.toMatch(/\bUK\b/);
  });

  it("says crime in headings only", () => {
    for (const [name, main] of built()) expect(words(main.replace(/<(h[1-6])\b[\s\S]*?<\/\1>/g, " ")), name).not.toMatch(/\bcrimes?\b/i);
  });

  it("has no dash in any prison section", () => {
    for (const p of pages) {
      const section = /<section[^>]*data-prison[\s\S]*?<\/section>/.exec(mainOf(nationalityPagePath(p.slug)))?.[0];
      expect(section, p.name).toBeDefined();
      expect(words(section!), p.name).not.toMatch(/—|–|&mdash;|&ndash;| - /);
    }
  });

  it("sets no asylum figure, rate or dash on the prison page", () => {
    const text = words(mainOf(PRISONERS_PATH));
    expect(text).not.toMatch(/\basylum\b|\bcrime rate|per 10,000|—|–| - /i);
    expect(text).toContain(prisonSummary().foreign);
  });
});
