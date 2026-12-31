import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { liftSkippedHeadings } from "../src/lib/finding-body-html";
import { buildPlacePath, getPublicPlaceAreas } from "../src/lib/site";

/**
 * Heading order on findings and explainers, a name for the /places/ search box, and a
 * caption on the place money tables and the chart value tables.
 */
const DIST = resolve(__dirname, "../dist");
const built = existsSync(join(DIST, "index.html"));

function htmlFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) htmlFiles(full, out);
    else if (name === "index.html") out.push(full);
  }
  return out;
}

/** The page without its chrome, or anything a reader's heading list never sees. */
const content = (html: string) => html.replace(/<(header|footer|nav|script|template)\b[\s\S]*?<\/\1>/g, "");

function skips(html: string): string[] {
  const out: string[] = [];
  let last = 0;
  for (const [, level, inner] of content(html).matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)) {
    const now = Number(level);
    if (last && now > last + 1) out.push(`h${last} then h${now}: ${inner!.replace(/<[^>]+>/g, "").trim()}`);
    last = now;
  }
  return out;
}

describe("liftSkippedHeadings", () => {
  it("lifts a body written from h3, keeping siblings level and the written level as a class", () => {
    expect(liftSkippedHeadings('<h3 id="a">A</h3><h4>B</h4><h3>C</h3><h2>D</h2><h3>E</h3>')).toBe(
      '<h2 id="a" class="as-h3">A</h2><h3 class="as-h4">B</h3><h2 class="as-h3">C</h2><h2>D</h2><h3>E</h3>'
    );
  });
});

describe.skipIf(!built)("accessibility in the built site", () => {
  it("skips no heading level on a finding or an explainer", () => {
    const files = [...htmlFiles(join(DIST, "findings")), ...htmlFiles(join(DIST, "explained"))];
    expect(files.length).toBeGreaterThan(20);
    const offenders = files.flatMap((file) => skips(readFileSync(file, "utf8")).map((s) => `${file.slice(DIST.length)}: ${s}`));
    expect(offenders).toEqual([]);
  });

  it("names the council search box and announces its results", () => {
    const html = readFileSync(join(DIST, "places/index.html"), "utf8");
    expect(html).toMatch(/<label[^>]*for="place-search-input"/);
    expect(html).toMatch(/id="place-search-status"[^>]*aria-live="polite"/);
  });

  // The directory once reached councils only through its search box, which needs JavaScript, and in
  // December 2026 Google listed 119 council pages as found but never crawled.
  it("links every council page once in the /places/ A to Z", () => {
    const html = readFileSync(join(DIST, "places/index.html"), "utf8");
    const section = html.match(/<section id="all-councils"[\s\S]*?<\/section>/)?.[0] ?? "";
    const hrefs = [...section.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((match) => match[1]);
    expect(hrefs.sort()).toEqual(getPublicPlaceAreas().map((area) => buildPlacePath(area)).sort());
  });

  it("captions every place money table and every chart value table", () => {
    const files = [...htmlFiles(join(DIST, "places")), ...htmlFiles(join(DIST, "explained")), ...htmlFiles(join(DIST, "routes"))];
    let seen = 0;
    const offenders: string[] = [];
    for (const file of files) {
      for (const [table] of readFileSync(file, "utf8").matchAll(/<table[^>]*class="(?:pm-table|trend-table)"[^>]*>\s*(?:<caption)?/g)) {
        seen += 1;
        if (!table.endsWith("<caption")) offenders.push(file.slice(DIST.length));
      }
    }
    expect(seen).toBeGreaterThan(100);
    expect(offenders).toEqual([]);
  });

  // The kit heads a bar chart's table with the label of its first row's figure, so a label that names
  // one row ("... who declared Indian nationality") sat above every row on fifteen pages in December 2026.
  // Each chart's figures share one label for the measure; the row's own name is in the first column.
  it("heads no chart table's value column with the name of one of its rows", () => {
    let seen = 0;
    const offenders: string[] = [];
    for (const file of htmlFiles(DIST)) {
      for (const [table] of readFileSync(file, "utf8").matchAll(/<table\b(?:(?!<\/table>)[\s\S])*?<\/table>/g)) {
        const head = table.match(/<thead>[\s\S]*?<th[^>]*>[^<]*<\/th>\s*<th[^>]*class="ek-num"[^>]*>([^<]*)<\/th>/);
        if (!head) continue;
        seen += 1;
        const column = head[1].toLowerCase();
        const rows = [...table.matchAll(/<th scope="row"[^>]*>([^<]+)<\/th>/g)].map((m) => m[1].trim().toLowerCase());
        const named = rows.filter((row) => row.length > 3 && column.includes(row.split(":")[0]));
        if (rows.length > 1 && named.length) offenders.push(`${file.slice(DIST.length)}: "${head[1]}"`);
      }
    }
    expect(seen).toBeGreaterThan(10);
    expect(offenders).toEqual([]);
  });
});
