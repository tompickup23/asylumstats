import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { leaguePages, placings } from "../src/vendor/estate-kit/dist/src/league/index.js";
import { TITLE_LIMIT_PX, titleWidth } from "../src/lib/serp";
import { IW_IMAGES, IW_IMAGE_SET, IW_IMAGE_SETS, IW_SCOPES, iwLeague, iwLeaguePages, iwScopePages } from "../src/lib/league-tables/kit-illegal-working";
import { illegalWorkingPenaltiesByCouncil } from "../src/lib/league-tables/illegal-working";

/**
 * The illegal working table on the Estate Kit league part (0.9.0). Shape and agreement only:
 * no figure from one list is pinned here.
 */
describe("illegal working league from the kit", () => {
  const table = illegalWorkingPenaltiesByCouncil();
  const data = iwLeague(table);

  it("gives every council the rank the site publishes", () => {
    const kit = placings(data, data.rows, "latest");
    expect(table.rows.length).toBeGreaterThan(300);
    for (const row of table.rows) expect(kit.get(row.areaCode)?.rank, row.displayName).toBe(row.cells.rank);
  });

  it("carries every value unchanged", () => {
    const byId = new Map(data.rows.map((r) => [r.id, r]));
    for (const row of table.rows) {
      for (const key of ["latest", "rate", "named", "value"]) expect(byId.get(row.areaCode)?.cells[key], `${row.displayName} ${key}`).toBe(row.cells[key]);
    }
  });

  it("ranks by count by default, with the rate one choice away", () => {
    expect(data.rankBy).toBe("latest");
    expect(data.columns.find((c) => c.key === "latest")?.kind).toBe("count");
    expect(data.columns.find((c) => c.key === "rate")?.kind).toBe("rate");
    const all = iwLeaguePages().pages.find((p) => p.scope.kind === "all")!;
    expect(all.title).toMatch(/by named illegal working penalties/);
  });

  it("fits every region and either side page title in what Google renders", () => {
    const pages = iwScopePages();
    expect(pages.length).toBeGreaterThan(300);
    for (const p of pages) {
      expect(titleWidth(p.title), p.title).toBeLessThanOrEqual(TITLE_LIMIT_PX);
      expect(p.title).toContain(p.name.split(" and ")[0]);
      expect(p.title).toMatch(/illegal working penalties/i);
      // "Named" may go only where the shortest title that keeps it is over the limit.
      const shortest = `${p.name.replace(/ and /g, " & ")}: named illegal working penalties`;
      if (titleWidth(shortest) <= TITLE_LIMIT_PX) expect(p.title).toMatch(/named/i);
      expect(p.title).not.toMatch(/issued|employer|asylum|per ?cent|%/i);
    }
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
  });

  it("declares all councils, each region and either side of each council", () => {
    expect(IW_SCOPES.map((s) => s.kind)).toEqual(["all", "group", "near"]);
    const { pages } = iwLeaguePages();
    expect(pages.filter((p) => p.scope.kind === "group").length).toBeGreaterThanOrEqual(12);
    expect(pages.filter((p) => p.scope.kind === "near").length).toBe(data.rows.length);
  });

  it("draws no bottom image and no image of a business, in either image set", () => {
    for (const set of [IW_IMAGE_SETS.light, IW_IMAGE_SETS.full]) expect(set.map((r) => r.template)).not.toContain("bottom");
    expect(data.level ?? "place").toBe("place");
    const templates = new Set(iwLeaguePages().pages.flatMap((p) => p.images.map((i) => i.card.template)));
    expect([...templates].sort()).toEqual(IW_IMAGE_SET === "full" ? ["place", "stat", "top"] : ["place", "top"]);
  });

  it("deploys the light image set unless LEAGUE_IMAGES=full, and the light set is inside the full one", () => {
    expect(IW_IMAGE_SET).toBe(process.env.LEAGUE_IMAGES === "full" ? "full" : "light");
    expect(IW_IMAGES).toBe(IW_IMAGE_SETS[IW_IMAGE_SET]);
    const keys = (set: typeof IW_IMAGES) => set.flatMap((r) => r.formats.flatMap((f) => r.scopes!.map((s) => `${r.template} ${f} ${s}`)));
    const full = new Set(keys(IW_IMAGE_SETS.full));
    for (const k of keys(IW_IMAGE_SETS.light)) expect(full.has(k), k).toBe(true);
    // Every scope page keeps a link preview image.
    if (IW_IMAGE_SET === "light") for (const p of iwLeaguePages().pages) expect(p.og, p.path).toBeTruthy();
  });

  it("ends every source line with a full stop: the kit 0.9.2 stops the source list, not its signature line", () => {
    for (const src of data.sources) if (src.line) expect(src.line, src.id).toMatch(/[.!?]$/);
  });

  it("keeps the counts twice caveat on every share image, with nothing left out, in either image set", () => {
    for (const set of [IW_IMAGE_SETS.light, IW_IMAGE_SETS.full]) {
      const pages = leaguePages(data, IW_SCOPES, { images: set, quiet: true });
      expect(pages.flatMap((p) => p.warnings ?? [])).toEqual([]);
      for (const { card } of pages.flatMap((p) => p.images)) {
        expect(card.dropped ?? [], card.title).toEqual([]);
        const drawn = [...card.svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((m) => m[1]).join(" ");
        expect(drawn, `${card.template} ${card.format} ${card.title}`).toMatch(/counts\s+twice/);
      }
    }
  });

  it("keeps the copy rules in every word the kit prints from the data", () => {
    const words = JSON.stringify(data) + JSON.stringify(iwLeaguePages().pages.map((p) => [p.title, p.description]));
    expect(words).not.toMatch(/penalties issued/i);
    expect(words).not.toMatch(/asylum seeker|asylum support/i);
    expect(words).not.toMatch(/\d[\d,]* employers/i);
  });

  const dist = join(process.cwd(), "dist");
  it.skipIf(!existsSync(join(dist, "tables/illegal-working-penalties-by-council/index.html")))("is the table on the built page, ranked by count", () => {
    const html = readFileSync(join(dist, "tables/illegal-working-penalties-by-council/index.html"), "utf8");
    expect(html).toContain('<section class="ek-lt" id="iw"');
    expect(html).toContain('data-measure="0"');
    expect(html).not.toContain("data-league-table");
  });
});
