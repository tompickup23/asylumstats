/**
 * Two rules for the three Estate Kit charts on /routes/: small boat arrivals by recorded
 * nationality, twice, and foreign national offenders living in the community.
 *
 * No CSV download (owner's decision, 24 December 2026). A file of counts by nationality, or of a
 * series that cannot be read without the Home Office's notes on 2026, travels without the notes
 * beside the chart. Each chart keeps its table and its source line.
 *
 * A link to the source. The kit prints a chart's source line as plain words, so each section
 * links its Home Office publication in copy a reader sees without opening anything: the lede of
 * the nationality section and the last note of the offenders section.
 *
 * The first block reads the components. The second reads the built page and skips until a
 * build exists, so this file is in the built-site guard lists in deploy.yml and site-checks.yml.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const BOATS = "src/components/routes/BoatNationalities.astro";
const OFFENDERS = "src/components/routes/FnoCommunity.astro";
const CHART_IDS = ["boat-nationality-latest", "boat-nationality-years", "fno-community-quarters"];
const PAGE = join(ROOT, "dist/routes/index.html");

describe("routes kit charts, in the components", () => {
  // A chart tag holds arrow functions, so it ends at the closing "/>" on a line of its own.
  const tags = [BOATS, OFFENDERS].flatMap((file) => read(file).match(/<(?:Line|RankedBars)\b[\s\S]*?\n\s*\/>/g) ?? []);

  it("finds every kit chart the two sections draw", () => {
    expect(tags.map((tag) => tag.match(/\bid="([^"]+)"/)?.[1]).sort()).toEqual(CHART_IDS);
  });

  it("draws each one with csv={false}", () => {
    for (const tag of tags) expect(tag).toMatch(/\bcsv=\{false\}/);
  });

  it("links each section's source from the mart, never a typed address", () => {
    const section = (file: string) => {
      const text = read(file);
      return text.slice(text.indexOf("<section"), text.indexOf("</section>"));
    };
    expect(section(BOATS)).toMatch(/<a href=\{source\.sourceUrl\}/);
    expect(section(OFFENDERS)).toMatch(/<a href=\{s\.source\.landing\}/);
    for (const file of [BOATS, OFFENDERS]) expect(section(file)).not.toMatch(/href="https?:/);
  });
});

describe.skipIf(!existsSync(PAGE))("routes kit charts, in the built page", () => {
  const html = existsSync(PAGE) ? readFileSync(PAGE, "utf8").replaceAll("&amp;", "&") : "";
  const figureOf = (id: string) => {
    const at = html.indexOf(`id="${id}"`);
    const start = html.lastIndexOf("<figure", at);
    const end = html.indexOf("</figure>", at);
    return at < 0 || start < 0 || end < 0 ? "" : html.slice(start, end);
  };
  // The section alone: the year by year table sits in a drawer after it, and a link there does not count.
  const sectionOf = (id: string) => {
    const at = html.search(new RegExp(`<section\\b[^>]*\\bid="${id}"`));
    return at < 0 ? "" : html.slice(at, html.indexOf("</section>", at));
  };
  const mart = (file: string) => JSON.parse(read(file));

  it.each(CHART_IDS)("%s keeps its table and source line, and has no download", (id) => {
    const figure = figureOf(id);
    expect(figure).toContain("The figures as a table");
    expect(figure).toContain("ek-source");
    expect(figure).not.toMatch(/ek-csv|text\/csv|\.csv\b|download/i);
  });

  // Astro's JSX whitespace rule drops a line break between words and a tag on the next line.
  it.each(["small-boat-nationalities", "offenders-in-the-community"])("%s: no word runs straight into a link", (id) => {
    expect(sectionOf(id)).not.toMatch(/[A-Za-z0-9\u2019',;:.]<a\s/);
  });

  it("the nationality section links the Home Office release", () => {
    const { sourceUrl } = mart("data/marts/uk_routes/small-boat-nationalities.json").source;
    expect(sourceUrl).toMatch(/^https:\/\/www\.gov\.uk\//);
    expect(sectionOf("small-boat-nationalities")).toContain(`href="${sourceUrl}"`);
  });

  it("the offenders section links the Home Office publication", () => {
    const { landing } = mart("data/marts/home_office_enforcement/fno-community.json").enforcementAction.source;
    expect(landing).toMatch(/^https:\/\/www\.gov\.uk\//);
    expect(sectionOf("offenders-in-the-community")).toContain(`href="${landing}"`);
  });
});
