import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import frame from "../src/data/site-frame.json";
import sourceScope from "../src/data/live/source-scope.json";
import { getIndexableSitePaths } from "../src/lib/site";
import { getPublicSearchEntries } from "../src/lib/site-search";
import { tableNationalities } from "../src/lib/convictions-figures";
import { scoreEntry } from "../src/scripts/site-search";
import { descriptionWidth, titleWidth, BRAND_SUFFIX, DESCRIPTION_LIMIT_PX, TITLE_LIMIT_PX } from "../src/lib/serp";
import { CONVICTIONS_FINDINGS, CONVICTIONS_HUB_PATH, CONVICTIONS_SOURCE_FILES, CONVICTIONS_TABLE_PATH, NATIONALITY_PAGES, nationalityPagePath } from "../src/lib/convictions-section";
import { NATIONALITIES_PATH, nationalityProfiles } from "../src/lib/nationality-pages";

/**
 * How the convictions by nationality section is wired into the site, the way the illegal working
 * section is: the header menu, the sitemap, the search index, llms.txt and /sources/. The hub and
 * the table are public; the four findings stay out of every listing while they carry draft: true,
 * and the hub lists a finding only once its flag is off (the rule ExplainerRelated applies).
 * The section's copy rules themselves are in tests/convictions.test.ts.
 */
const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const DIST = join(ROOT, "dist");
const isDraft = (slug: string) => /^draft:\s*true\s*$/m.test(readFileSync(join(ROOT, "src/content/findings", `${slug}.md`), "utf8"));
const DRAFTS = CONVICTIONS_FINDINGS.filter((f) => isDraft(f.slug)).map((f) => `/findings/${f.slug}/`);

/** Words the section never uses of a count (CLAUDE.md, the section's copy rules). */
const BANNED = /\b(offenders?|criminals?|migrants?|foreigners?|crime rates?|propensity|worst|highest|lowest|ranked|ranking|league)\b|\basylum\b/i;

describe("convictions section: header menu", () => {
  const menu = frame.header.sections.find((s) => s.id === "crime")!;

  it("lists the hub in the Crime and enforcement menu, after illegal working", () => {
    const hrefs = menu.links.map((l) => l.href);
    expect(hrefs).toContain(CONVICTIONS_HUB_PATH);
    expect(hrefs.indexOf(CONVICTIONS_HUB_PATH)).toBe(hrefs.indexOf("/illegal-working/") + 1);
  });

  it("records the link in the frame's link map, and its words keep the copy rules", () => {
    expect(frame.linkMap.some((l) => l.href === CONVICTIONS_HUB_PATH && l.goes === "sections.crime")).toBe(true);
    const link = menu.links.find((l) => l.href === CONVICTIONS_HUB_PATH)!;
    expect(`${link.label} ${link.description}`).not.toMatch(BANNED);
    expect(link.description).not.toMatch(/\d/);
  });
});

describe("convictions section: sitemap, search and sources", () => {
  it("offers the hub and the table for indexing, and no draft finding", () => {
    const paths = getIndexableSitePaths();
    expect(paths).toContain(CONVICTIONS_HUB_PATH);
    expect(paths).toContain(CONVICTIONS_TABLE_PATH);
    for (const d of DRAFTS) expect(paths).not.toContain(d);
  });

  it("puts the hub and the table in the search index, in words that keep the copy rules", () => {
    const entries = getPublicSearchEntries().filter((e) => e.href === CONVICTIONS_HUB_PATH || e.href === CONVICTIONS_TABLE_PATH);
    expect(entries.map((e) => e.href).sort()).toEqual([CONVICTIONS_HUB_PATH, CONVICTIONS_TABLE_PATH].sort());
    for (const e of entries) expect(`${e.title} ${e.kicker} ${e.description} ${e.searchText}`, e.href).not.toMatch(BANNED);
  });

  it("adds one search entry per recorded nationality, opening its page or view and never ahead of a place or region", () => {
    const all = getPublicSearchEntries();
    const entries = all.filter((e) => e.href.startsWith(`${CONVICTIONS_TABLE_PATH}?`) || NATIONALITY_PAGES.some((p) => nationalityPagePath(p.slug) === e.href));
    const own = new Map<string, string>(NATIONALITY_PAGES.map((p) => [nationalityPagePath(p.slug), p.name]));
    const nameOf = (href: string) => own.get(href) ?? new URL(href, "https://asylumstats.co.uk").searchParams.get("nationality");
    expect(entries.map((e) => nameOf(e.href)).sort()).toEqual([...tableNationalities()].sort());
    for (const e of entries) {
      expect(e.kind, e.href).toBe("page");
      expect(`${e.title} ${e.kicker} ${e.description} ${e.searchText}`, e.href).not.toMatch(BANNED);
    }
    for (const place of all.filter((e) => e.kind !== "page")) {
      const best = Math.max(...entries.map((e) => scoreEntry(e, place.title)));
      expect(best, place.title).toBeLessThan(scoreEntry(place, place.title));
    }
  });

  it("gives the table a title and description that fit what Google renders, in words that keep the copy rules", () => {
    const page = readFileSync(join(ROOT, "src/pages/tables/convictions-by-nationality.astro"), "utf8");
    const [title, description] = ["title", "description"].map((k) => new RegExp(`^const ${k} = "([^"]+)";$`, "m").exec(page)![1]);
    expect(titleWidth(title + BRAND_SUFFIX), title).toBeLessThanOrEqual(TITLE_LIMIT_PX);
    expect(descriptionWidth(description), description).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
    expect(description).toMatch(/recorded nationality/);
    expect(description).toMatch(/conviction occasions/);
    expect(`${title} ${description}`).not.toMatch(BANNED);
  });

  it("carries the convictions release and the prison tables as the two justice_context rows in source-scope.json", () => {
    const rows = sourceScope.filter((s) => s.scope === "justice_context");
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.sourceUrl)).toContain("https://www.gov.uk/government/publications/pnc-conviction-data-by-nationality-adhoc-2020-2025");
    expect(rows.map((r) => r.sourceUrl)).toContain("https://www.gov.uk/government/collections/offender-management-statistics-quarterly");
  });
});

describe.skipIf(!existsSync(join(DIST, "sitemap.xml")))("convictions section: built listings", () => {
  const built = (rel: string) => readFileSync(join(DIST, rel), "utf8");

  it("lists the hub and the table in the sitemap, search index and llms.txt", () => {
    for (const rel of ["sitemap.xml", "search-index.json", "llms.txt"]) {
      const text = built(rel);
      expect(text, rel).toContain(CONVICTIONS_HUB_PATH);
      expect(text, rel).toContain(CONVICTIONS_TABLE_PATH);
    }
  });

  it("keeps every draft finding out of the sitemap, search index, llms.txt, feed and /findings/", () => {
    const listings = ["sitemap.xml", "search-index.json", "llms.txt", "findings/index.html", "news/index.html"];
    if (existsSync(join(DIST, "feed.xml"))) listings.push("feed.xml");
    for (const rel of listings) {
      const text = built(rel);
      for (const d of DRAFTS) expect(text.includes(d), `${d} in ${rel}`).toBe(false);
    }
  });

  it("links no draft finding from the hub, the table or the header menu on any section page", () => {
    for (const rel of ["convictions-by-nationality/index.html", "tables/convictions-by-nationality/index.html"]) {
      const html = built(rel);
      for (const d of DRAFTS) expect(html.includes(`href="${d}"`), `${d} linked from ${rel}`).toBe(false);
      expect(html, `${rel}: header menu link`).toContain(`href="${CONVICTIONS_HUB_PATH}"`);
    }
  });
});

/**
 * The asylum system by nationality (/nationalities/, scope label route_specific) is a separate
 * section from another publisher. One plain link runs each way between the pages for the same
 * nationality, and nothing else crosses: no asylum figure here, no conviction figure there.
 */
describe("kept apart from the asylum nationality pages", () => {
  const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
  const PAGE = "src/pages/convictions-by-nationality/[nationality].astro";

  it("lets one convictions file know the asylum pages exist, and only as a link", () => {
    for (const rel of CONVICTIONS_SOURCE_FILES.filter((f) => existsSync(join(ROOT, f)))) {
      const text = read(rel);
      const mentions = /lib\/nationality-(pages|figures|table)"|lib\/nationalities"|asylum-nationalities/.test(text);
      expect(mentions, rel).toBe(rel === PAGE);
    }
    const imports = read(PAGE).match(/^import .*nationalit.*$/gm) ?? [];
    expect(imports.filter((line) => /lib\/nationality-pages"/.test(line))).toEqual(['import { nationalityProfileHref } from "../../lib/nationality-pages";']);
  });

  it("keeps the asylum pages out of the convictions menu group, hub and table", () => {
    const crime = frame.header.sections.find((s) => s.id === "crime")!;
    expect(crime.links.map((l) => l.href)).not.toContain(NATIONALITIES_PATH);
    for (const rel of ["src/pages/convictions-by-nationality.astro", "src/pages/tables/convictions-by-nationality.astro"]) expect(read(rel)).not.toContain(NATIONALITIES_PATH);
  });

  it("gives a search for a country its asylum page ahead of its convictions entry, each named for what it counts", () => {
    const entries = getPublicSearchEntries();
    for (const p of NATIONALITY_PAGES) {
      const asylum = nationalityProfiles().find((n) => n.name === p.name);
      if (!asylum) continue;
      const a = entries.find((e) => e.href === asylum.path)!;
      const c = entries.find((e) => e.href === nationalityPagePath(p.slug))!;
      expect(a.title).toMatch(/asylum/i);
      expect(a.title).not.toMatch(/convict/i);
      expect(c.title).toMatch(/convictions/i);
      expect(c.title).not.toMatch(/asylum/i);
      expect(a.priority).toBeGreaterThan(c.priority);
    }
  });
});
