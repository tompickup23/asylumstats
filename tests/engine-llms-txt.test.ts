import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { getExplainers, explainerPath } from "../src/lib/explainers";
import { SITE_URL } from "../src/lib/site";

/**
 * /llms.txt: low value, stated as such in the endpoint, but if it is published it must be
 * right. It lists every explainer, links only to things the build produced, and follows
 * the house rule on dashes. Robots and the optional Bing verification tag are checked here
 * too, since all three are plumbing for engines rather than pages for readers.
 */
const DIST = resolve(__dirname, "../dist");
const LLMS = join(DIST, "llms.txt");
const built = existsSync(LLMS);

describe.skipIf(!built)("llms.txt", () => {
  const body = built ? readFileSync(LLMS, "utf8") : "";
  const links = [...body.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map(([, url]) => url);

  it("follows the llmstxt.org shape: H1, blockquote summary, H2 sections", () => {
    const lines = body.split("\n");
    expect(lines[0]).toMatch(/^# \S/);
    expect(lines.find((l) => l.trim() !== "" && l !== lines[0])).toMatch(/^> \S/);
    expect(body).toMatch(/^## /m);
  });

  it("lists every explainer", () => {
    const explainers = getExplainers();
    expect(explainers.length).toBeGreaterThan(0);
    const missing = explainers.filter((e) => !links.includes(`${SITE_URL}${explainerPath(e.slug)}`)).map((e) => e.slug);
    expect(missing).toEqual([]);
  });

  it("links only to pages and files the build produced", () => {
    expect(links.length).toBeGreaterThan(10);
    const broken = links
      .filter((url) => url.startsWith(SITE_URL))
      .filter((url) => {
        const path = decodeURIComponent(new URL(url).pathname);
        const file = path.endsWith("/") ? join(DIST, path, "index.html") : join(DIST, path);
        return !existsSync(file);
      });
    expect(broken).toEqual([]);
    for (const required of ["/places/", "/national/", "/explained/", "/methodology/", "/sources/", "/figures.json", "/data/local-authority-asylum-support.csv"]) {
      expect(links, required).toContain(`${SITE_URL}${required}`);
    }
  });

  it("names both licences", () => {
    expect(body).toContain("Open Government Licence v3.0");
    expect(body).toContain("National Audit Office copyright");
  });

  it("uses no dashes as punctuation", () => {
    // A list item's leading "- " is Markdown syntax, not punctuation; strip it first.
    const prose = body.split("\n").map((l) => l.replace(/^- /, "")).join("\n");
    expect(prose).not.toMatch(/[–—]/);
    expect(prose).not.toMatch(/ - /);
    expect(prose).not.toMatch(/&[mn]dash;/);
  });
});

describe.skipIf(!existsSync(join(DIST, "robots.txt")))("robots.txt", () => {
  const robots = existsSync(join(DIST, "robots.txt")) ? readFileSync(join(DIST, "robots.txt"), "utf8") : "";

  it("names the sitemap", () => {
    expect(robots).toMatch(new RegExp(`^Sitemap: ${SITE_URL}/sitemap\\.xml$`, "m"));
  });

  it("blocks nothing", () => {
    expect(robots).not.toMatch(/^Disallow:\s*\S/m);
  });
});

describe.skipIf(!existsSync(join(DIST, "index.html")))("Bing verification tag", () => {
  it("is emitted only when BING_SITE_VERIFICATION is set at build time", () => {
    const home = readFileSync(join(DIST, "index.html"), "utf8");
    const token = process.env.BING_SITE_VERIFICATION?.trim();
    if (token) expect(home).toContain(`<meta name="msvalidate.01" content="${token}">`);
    else expect(home).not.toContain("msvalidate.01");
  });
});
