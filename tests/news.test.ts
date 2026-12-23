import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { NEWS_HEADLINE_LIMIT, evergreenLinks, inNewsWindow, newsHeadline } from "../src/lib/news";

/**
 * News pieces: dated, with a headline Google will take in NewsArticle markup, and linked on
 * to a page that keeps the figure current once the news has passed (CLAUDE.md, "News").
 * Shape only: nothing here pins a figure or a date from one release.
 */
const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const DIR = join(ROOT, "src/content/findings");
const DIST = join(ROOT, "dist");

interface Piece {
  slug: string;
  date?: string;
  headline?: string;
  seo_title?: string;
  contentType?: string;
  body: string;
}

const pieces: Piece[] = readdirSync(DIR)
  .filter((file) => file.endsWith(".md"))
  .map((file) => {
    const text = readFileSync(join(DIR, file), "utf8");
    const [, front = "", ...rest] = text.split(/^---\s*$/m);
    const field = (name: string) => {
      const m = new RegExp(`^${name}:\\s*(.+)$`, "m").exec(front);
      return m ? m[1].trim().replace(/^"(.*)"$/, "$1").replace(/\\"/g, '"') : undefined;
    };
    return {
      slug: file.replace(/\.md$/, ""),
      date: field("date"),
      headline: field("headline"),
      seo_title: field("seo_title"),
      contentType: field("content_type"),
      body: rest.join("---")
    };
  });
const news = pieces.filter((piece) => piece.contentType === "news");
/** A draft is built but not published: it is left off /news/ and declares a plain Article. */
const publishedNews = news.filter((piece) => !/^draft:\s*true\s*$/m.test(readFileSync(join(DIR, `${piece.slug}.md`), "utf8")));

describe("news pieces", () => {
  it("exist, so the checks below can fail", () => {
    expect(news.length).toBeGreaterThan(0);
  });

  it("each carry a publication date", () => {
    const undated = news.filter((piece) => !/^\d{4}-\d{2}-\d{2}$/.test(piece.date ?? "")).map((p) => p.slug);
    expect(undated).toEqual([]);
  });

  it(`each declare a headline of at most ${NEWS_HEADLINE_LIMIT} characters`, () => {
    for (const piece of news) {
      const headline = newsHeadline({ headline: piece.headline!, seo_title: piece.seo_title }, piece.slug);
      expect([...headline].length, piece.slug).toBeLessThanOrEqual(NEWS_HEADLINE_LIMIT);
    }
  });

  it("each link on to at least one evergreen page", () => {
    const orphans = news.filter((piece) => evergreenLinks(piece.body).length === 0).map((p) => p.slug);
    expect(orphans, "link to an explainer, a table, a place page or a finding").toEqual([]);
  });
});

describe("news helpers", () => {
  it("falls back to the search title when the headline is too long, and refuses when neither fits", () => {
    const long = "x".repeat(NEWS_HEADLINE_LIMIT + 1);
    expect(newsHeadline({ headline: "Short", seo_title: "Other" })).toBe("Short");
    expect(newsHeadline({ headline: long, seo_title: "Fits" })).toBe("Fits");
    expect(() => newsHeadline({ headline: long })).toThrow();
  });

  it("keeps the news sitemap to the last two days", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    expect(inNewsWindow("2026-12-14", now)).toBe(true);
    expect(inNewsWindow("2026-12-13", now)).toBe(true);
    expect(inNewsWindow("2026-12-11", now)).toBe(false);
    expect(inNewsWindow("2026-12-15", now)).toBe(false);
  });

  it("finds evergreen links and ignores sources", () => {
    expect(evergreenLinks("See [this](/explained/a/) and [that](https://www.gov.uk/x).")).toEqual(["/explained/a/"]);
  });
});

describe.skipIf(!existsSync(join(DIST, "news/index.html")))("news in the built site", () => {
  const ld = (html: string) =>
    [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(([, json]) =>
      ([] as Array<Record<string, unknown>>).concat(JSON.parse(json))
    );

  it("lists every news piece on /news/", () => {
    const index = readFileSync(join(DIST, "news/index.html"), "utf8");
    for (const piece of publishedNews) expect(index, piece.slug).toContain(`/findings/${piece.slug}/`);
  });

  it("marks each news piece as a NewsArticle from the site, never a person", () => {
    for (const piece of publishedNews) {
      const html = readFileSync(join(DIST, "findings", piece.slug, "index.html"), "utf8");
      const article = ld(html).find((node) => node["@type"] === "NewsArticle");
      expect(article, piece.slug).toBeDefined();
      expect(String(article!.headline).length).toBeLessThanOrEqual(NEWS_HEADLINE_LIMIT);
      for (const key of ["datePublished", "dateModified", "image", "publishingPrinciples"]) {
        expect(article![key], `${piece.slug} ${key}`).toBeTruthy();
      }
      expect((article!.author as Record<string, unknown>)["@type"]).toBe("Organization");
      expect((article!.publisher as Record<string, unknown>)["@type"]).toBe("Organization");
    }
  });

  it("publishes a news sitemap that robots.txt names, valid when empty", () => {
    const xml = readFileSync(join(DIST, "news-sitemap.xml"), "utf8");
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/);
    expect(xml).toContain('xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"');
    expect(xml.trim().endsWith("</urlset>")).toBe(true);
    for (const [, loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      expect(news.map((p) => `https://asylumstats.co.uk/findings/${p.slug}/`)).toContain(loc);
    }
    expect(readFileSync(join(DIST, "robots.txt"), "utf8")).toMatch(/^Sitemap: https:\/\/asylumstats\.co\.uk\/news-sitemap\.xml$/m);
  });
});
