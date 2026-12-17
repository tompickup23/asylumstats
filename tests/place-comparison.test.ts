import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { formatCell, getLeagueTable } from "../src/lib/league-tables";
import { FAIR_SHARE_SLUG } from "../src/lib/league-tables/fair-share";
import {
  DEPRIVATION_TABLE_SLUG, councilRowId, placeDeprivation, placeShareComparison
} from "../src/lib/league-tables/place-comparison";
import { getPublicPlaceAreas } from "../src/lib/site";
import { buildPlacePath } from "../src/lib/site-identity";

/**
 * The comparison block on each place page (PlaceComparison.astro) must print what the
 * league tables print for the same council. Every expectation is read from the table rows
 * or recomputed from them here; no figure from one release is typed.
 */
const share = getLeagueTable(FAIR_SHARE_SLUG)!;
const dep = getLeagueTable(DEPRIVATION_TABLE_SLUG)!;
const places = getPublicPlaceAreas();
const ratioCol = share.columns.find((c) => c.key === "ratio")!;
const rowOf = (slug: typeof share, code: string) => slug.rows.find((r) => r.areaCode === code);

/** Position in ratio order, computed independently: 1 + councils with a larger printed ratio. */
function expectedPosition(code: string): number | null {
  const row = rowOf(share, code);
  const value = row?.cells.ratio;
  if (typeof value !== "number" || value <= 0) return null;
  return 1 + share.rows.filter((r) => typeof r.cells.ratio === "number" && (r.cells.ratio as number) > value).length;
}

describe("place comparison block, from the table rows", () => {
  it("finds a row in both tables for every place page", () => {
    const missing = places.filter((a) => !rowOf(share, a.areaCode) || !rowOf(dep, a.areaCode)).map((a) => a.areaCode);
    expect(missing).toEqual([]);
  });

  it("prints the table's ratio and position for every council", () => {
    for (const area of places) {
      const c = placeShareComparison(area.areaCode, area.population);
      const row = rowOf(share, area.areaCode)!;
      expect(c.ratio, area.areaName).toBe(row.cells.ratio === null ? null : formatCell(ratioCol, row.cells.ratio));
      expect(c.position, area.areaName).toBe(expectedPosition(area.areaCode));
      expect(c.href).toBe(`/tables/${FAIR_SHARE_SLUG}/#${councilRowId(area.areaCode)}`);
      const state = row.cells.supported === null ? "withheld" : row.cells.supported === 0 ? "zero" : "published";
      expect(c.state, area.areaName).toBe(state);
    }
  });

  it("never prints NaN, undefined or an empty figure", () => {
    for (const area of places) {
      const c = placeShareComparison(area.areaCode, area.population);
      for (const value of [c.supportShare, c.populationShare, c.ratio]) {
        if (value === null) continue;
        expect(value, area.areaName).toMatch(/^\d[\d,]*(\.\d+)?%?$/);
      }
      if (c.state === "withheld") expect(c.supportShare).toBeNull();
      else expect(c.supportShare, area.areaName).not.toBeNull();
      expect(c.populationShare, area.areaName).not.toBeNull();
      expect(Number.isFinite(c.positionOf) && c.positionOf > 0).toBe(true);
    }
  });

  it("gives the table's IMD rank in England and the nation note everywhere else", () => {
    for (const area of places) {
      const d = placeDeprivation(area.areaCode, area.countryName);
      const row = rowOf(dep, area.areaCode)!;
      expect(d.rank, area.areaName).toBe(row.cells.imdRank);
      expect(d.state, area.areaName).toBe(area.countryName === "England" ? "ranked" : "outside-england");
      if (d.rank !== null) expect(d.rank >= 1 && d.rank <= d.of, area.areaName).toBe(true);
      expect(d.source).toMatch(/Indices of Deprivation 2025/i);
    }
  });

  it("resolves Barnsley and Sheffield under either of their codes", () => {
    for (const [retired, current] of [["E08000016", "E08000038"], ["E08000019", "E08000039"]]) {
      if (!rowOf(share, current)) continue;
      expect(placeShareComparison(retired, 1e6).ratio).toBe(placeShareComparison(current, 1e6).ratio);
      expect(placeDeprivation(retired, "England").rank).toBe(placeDeprivation(current, "England").rank);
    }
  });

  it("names a source and an as-at date for each half", () => {
    const c = placeShareComparison(places[0].areaCode, places[0].population);
    expect(c.sources[0]).toMatch(/Home Office.*Reg_02.*as at \d{1,2} \w+ \d{4}/);
    expect(c.sources.some((s) => /Reg_01/.test(s))).toBe(true);
  });
});

/** A data attribute's value; Astro writes an empty one as a bare attribute. */
const attr = (html: string, name: string) => {
  const m = html.match(new RegExp(`data-${name}(?:="([^"]*)")?[\\s>]`));
  return m ? m[1] ?? "" : undefined;
};

describe("place comparison block in the Sections menu", () => {
  // The block sits outside the tabs, straight after the citation block, so the page menu
  // is the way to reach it. The entry must follow "Cite" and point at the block's own id.
  const template = readFileSync(resolve(import.meta.dirname ?? __dirname, "../src/pages/places/[slug].astro"), "utf8");
  const component = readFileSync(resolve(import.meta.dirname ?? __dirname, "../src/components/PlaceComparison.astro"), "utf8");
  const ids = [...(template.match(/const placeSections = \[([\s\S]*?)\n\];/)?.[1] ?? "").matchAll(/id: "([^"]+)"/g)].map((m) => m[1]);

  it("lists the block straight after the citation entry", () => {
    expect(ids).toContain("place-comparison");
    expect(ids.indexOf("place-comparison")).toBe(ids.indexOf("cite") + 1);
  });

  it("points at the id the block renders with", () => {
    expect(component).toContain('<section id="place-comparison"');
  });
});

const DIST = resolve(import.meta.dirname ?? __dirname, "../dist");

describe.skipIf(!existsSync(join(DIST, "tables", FAIR_SHARE_SLUG, "index.html")))("place comparison block in the built site", () => {
  const tableIds = (slug: string) =>
    new Set([...readFileSync(join(DIST, "tables", slug, "index.html"), "utf8").matchAll(/<tr [^>]*\bid="([^"]+)"/g)].map((m) => m[1]));
  it("shows the table's ratio and rank on every place page, and its links land on a row", () => {
    const shareIds = tableIds(FAIR_SHARE_SLUG);
    const depIds = tableIds(DEPRIVATION_TABLE_SLUG);
    const problems: string[] = [];
    for (const area of places) {
      const file = join(DIST, buildPlacePath(area), "index.html");
      if (!existsSync(file)) {
        problems.push(`${area.areaName}: no page`);
        continue;
      }
      const html = readFileSync(file, "utf8");
      const menu = html.match(/<nav[^>]*aria-label="On this page"[^>]*>[\s\S]*?<\/nav>/)?.[0] ?? "";
      if (!menu.includes('href="#place-comparison"')) problems.push(`${area.areaName}: no Sections link`);
      const block = html.match(/<section id="place-comparison"[\s\S]*?<\/section>/)?.[0];
      if (!block) {
        problems.push(`${area.areaName}: no block`);
        continue;
      }
      const row = rowOf(share, area.areaCode)!;
      const ratio = attr(block, "ratio");
      const want = row.cells.ratio === null ? "" : formatCell(ratioCol, row.cells.ratio);
      if (ratio !== want) problems.push(`${area.areaName}: ratio ${ratio} v table ${want}`);
      const position = attr(block, "position");
      if (position !== String(expectedPosition(area.areaCode) ?? "")) problems.push(`${area.areaName}: position ${position}`);
      const rank = attr(block, "rank");
      if (rank !== String(rowOf(dep, area.areaCode)!.cells.imdRank ?? "")) problems.push(`${area.areaName}: rank ${rank}`);
      const text = block.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ");
      if (/\bNaN\b|\bundefined\b|\bnull\b/.test(text)) problems.push(`${area.areaName}: NaN, undefined or null in text`);
      for (const [, slug, id] of block.matchAll(/href="\/tables\/([^/]+)\/#([^"]+)"/g)) {
        const ids = slug === FAIR_SHARE_SLUG ? shareIds : slug === DEPRIVATION_TABLE_SLUG ? depIds : null;
        if (!ids?.has(id)) problems.push(`${area.areaName}: link to #${id} on ${slug} lands on no row`);
      }
      if (!/href="\/tables\/[^"]+"/.test(block)) problems.push(`${area.areaName}: no table link`);
    }
    expect(problems).toEqual([]);
  });
});
