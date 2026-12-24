/**
 * The three Estate Kit charts on /routes/ offer no CSV download (owner's decision, 24 December
 * 2026): small boat arrivals by recorded nationality, twice, and foreign national offenders
 * living in the community. A file of counts by nationality, or of a series that cannot be read
 * without the Home Office's notes on 2026, travels without the notes beside the chart. Each
 * chart keeps its table and its source line.
 *
 * The first block reads the components. The second reads the built page and skips until a
 * build exists, so this file is in the built-site guard lists in deploy.yml and site-checks.yml.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const COMPONENTS = ["src/components/routes/BoatNationalities.astro", "src/components/routes/FnoCommunity.astro"];
const CHART_IDS = ["boat-nationality-latest", "boat-nationality-years", "fno-community-quarters"];
const PAGE = join(ROOT, "dist/routes/index.html");

describe("routes charts: no CSV download, in the components", () => {
  // A chart tag holds arrow functions, so it ends at the closing "/>" on a line of its own.
  const tags = COMPONENTS.flatMap(
    (file) => readFileSync(join(ROOT, file), "utf8").match(/<(?:Line|RankedBars)\b[\s\S]*?\n\s*\/>/g) ?? []
  );

  it("finds every kit chart the two sections draw", () => {
    expect(tags.map((tag) => tag.match(/\bid="([^"]+)"/)?.[1]).sort()).toEqual(CHART_IDS);
  });

  it("draws each one with csv={false}", () => {
    for (const tag of tags) expect(tag).toMatch(/\bcsv=\{false\}/);
  });
});

describe.skipIf(!existsSync(PAGE))("routes charts: no CSV download, in the built page", () => {
  const html = existsSync(PAGE) ? readFileSync(PAGE, "utf8") : "";
  const figureOf = (id: string) => {
    const at = html.indexOf(`id="${id}"`);
    const start = html.lastIndexOf("<figure", at);
    const end = html.indexOf("</figure>", at);
    return at < 0 || start < 0 || end < 0 ? "" : html.slice(start, end);
  };

  it.each(CHART_IDS)("%s keeps its table and source line, and has no download", (id) => {
    const figure = figureOf(id);
    expect(figure).toContain("The figures as a table");
    expect(figure).toContain("ek-source");
    expect(figure).not.toMatch(/ek-csv|text\/csv|\.csv\b|download/i);
  });
});
