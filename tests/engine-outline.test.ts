import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

/**
 * The site search panel and the sister-sites strip are site chrome. As h2 elements they
 * were the first and last headings of every page's outline, ahead of the page's own h1.
 * They are now labels, still naming their dialog and region for assistive technology.
 *
 * Since the Estate Kit family footer (0.9.0, decision of 17 Dec 2026) "Sister sites" is
 * again a visible heading: the kit's standard names the footer's nav landmark with it, and
 * the kit offers levels 2 to 4, never a label. It sits in the footer, after main, so it no
 * longer opens the outline; the search panel title stays a label.
 */
const DIST = resolve(__dirname, "../dist");
const built = existsSync(join(DIST, "index.html"));

function htmlFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== "_astro") htmlFiles(full, out);
    } else if (name === "index.html") out.push(full);
  }
  return out;
}

const HEADING = /<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/g;
const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

describe.skipIf(!built)("chrome is not part of the heading outline", () => {
  const files = built ? htmlFiles(DIST) : [];

  it("finds pages to check", () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it("never renders the search panel title as a heading, and keeps sister sites after main", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const html = readFileSync(file, "utf8");
      for (const [, , inner] of html.matchAll(HEADING)) {
        const t = text(inner);
        if (t === "Pages, regions, and place profiles") {
          offenders.push(`${file.slice(DIST.length)}: ${t}`);
        }
      }
      const sisters = html.indexOf('id="ek-family-title"');
      if (sisters !== -1 && sisters < html.indexOf("</main>")) offenders.push(`${file.slice(DIST.length)}: Sister sites before the end of main`);
    }
    expect(offenders).toEqual([]);
  });

  it("keeps both labelled for assistive technology", () => {
    const home = readFileSync(join(DIST, "index.html"), "utf8");
    expect(home).toMatch(/aria-labelledby="site-search-title"/);
    expect(home).toMatch(/<p id="site-search-title" class="site-search-title"[^>]*>Pages, regions, and place profiles<\/p>/);
    expect(home).toMatch(/<nav class="ek-family" aria-labelledby="ek-family-title"/);
    expect(home).toMatch(/<h2 class="ek-family-title" id="ek-family-title">Sister sites<\/h2>/);
  });

  it("starts the outline of the main content pages with their h1", () => {
    const pages = ["index.html", "places/index.html", "national/index.html", "explained/index.html"]
      .map((p) => join(DIST, p))
      .filter(existsSync);
    expect(pages.length).toBeGreaterThan(0);
    for (const file of pages) {
      const first = HEADING.exec(readFileSync(file, "utf8"));
      HEADING.lastIndex = 0;
      expect(first?.[1], file.slice(DIST.length)).toBe("h1");
    }
  });
});
