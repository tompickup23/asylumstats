import { beforeAll, describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import boats from "../src/data/live/small-boat-nationalities.json";
import siteFrame from "../src/data/site-frame.json";
import scopeRows from "../src/data/live/source-scope.json";
import { line } from "../src/vendor/estate-kit/dist/src/index.js";
import { NATIONALITY_PAGES, nationalityPagePath } from "../src/lib/convictions-section";
import { nationalityGrantRate, nationalitySeries, yearEnding } from "../src/lib/nationalities";
import { barRows, has, profileFigures, RATE_CLASS_KEY } from "../src/lib/nationality-figures";
import {
  HUB_TITLE, NATIONALITIES_PATH, PAGE_FLOOR, RATE_FLOOR, allNationalityProfiles, coverage, hubDescription, nationalityProfileHref,
  nationalityProfiles, profileAnswer, profileDescription, profileHeading, profileTitle, ratePlacedClass
} from "../src/lib/nationality-pages";
import { nationalityTableColumns, nationalityTableRows, nationalityTableSource } from "../src/lib/nationality-table";
import { DESCRIPTION_LIMIT_PX, TITLE_LIMIT_PX, descriptionWidth, titleWidth } from "../src/lib/serp";
import { getPublicSearchEntries } from "../src/lib/site-search";

/**
 * The asylum system by nationality: /nationalities/ and /nationalities/<slug>/ (scope label
 * route_specific). Shape and agreement between sources only: no figure from one release is
 * pinned, so a refresh cannot park here. The rule this file exists for: no conviction or
 * prison figure on these pages and no asylum figure on the convictions pages, with one plain
 * link each way and nothing more.
 */
const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
const pages = nationalityProfiles();
const all = allNationalityProfiles();
const OWN_FILES = [
  "src/lib/nationality-pages.ts",
  "src/lib/nationality-figures.ts",
  "src/lib/nationality-table.ts",
  "src/styles/nationalities.css",
  "src/pages/nationalities/index.astro",
  "src/pages/nationalities/[nationality].astro",
  ...readdirSync(join(ROOT, "src/components/nationalities")).map((f) => `src/components/nationalities/${f}`)
];

describe("which nationalities have a page", () => {
  it("gives a page to every named nationality at or above the floor, and to no other", () => {
    expect(pages.length).toBeGreaterThanOrEqual(10);
    for (const p of all) expect(pages.includes(p), p.name).toBe(p.claims.people >= PAGE_FLOOR);
    expect(new Set(pages.map((p) => p.slug)).size).toBe(pages.length);
    for (const p of pages) expect(p.slug, p.name).toMatch(/^[a-z][a-z-]*[a-z]$/);
  });

  it("leaves labels that name no country without a page, and keeps them in the totals", () => {
    for (const p of all) expect(p.name).not.toMatch(/^(Stateless|Refugee|Other and unknown)$/);
    const c = coverage();
    expect(c.pagedClaims).toBeLessThanOrEqual(c.allClaims);
    expect(c.pagedClaims).toBe(pages.reduce((a, p) => a + p.claims.people, 0));
    const named = all.reduce((a, p) => a + p.claims.people, 0);
    expect(named).toBeLessThanOrEqual(c.allClaims);
  });

  it("lists the pages alphabetically by the name shown", () => {
    const names = pages.map((p) => p.displayName);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en-GB")));
  });
});

describe("the figures on a page agree with the tables they come from", () => {
  it("adds main applicants and dependants to the people claiming", () => {
    for (const p of pages) expect(p.claims.main + p.claims.dependants, p.name).toBe(p.claims.people);
  });

  it("has the routes of table Asy_D01a adding up to the people claiming in table Asy_D01", () => {
    // The two sheets agree from 2020; the latest four quarters are well inside that.
    for (const p of pages) expect(p.routes.total, p.name).toBe(p.claims.people);
  });

  it("takes the grant rate from the one implementation, on main applicants", () => {
    for (const p of pages) {
      const rate = nationalityGrantRate(p.name);
      expect(p.decisions.rate).toEqual(rate);
      const grants = (yearEnding("initialDecisions", p.name, "mainGrantsOfProtection").latest ?? 0) + (yearEnding("initialDecisions", p.name, "mainGrantsOfOtherLeave").latest ?? 0);
      expect(rate.grants, p.name).toBe(grants);
      expect(p.decisions.placed, p.name).toBe(rate.decisions >= RATE_FLOOR);
    }
  });

  it("reads small boat arrivals from the small boats mart, over the same four quarters as the claims", () => {
    expect(boats.quarters.slice(-4)).toEqual(nationalitySeries("claims").recentPeriods.slice(4));
    for (const p of pages) {
      const row = boats.nationalities.find((n) => n.name === p.name);
      expect(p.boats?.value, p.name).toBe(row ? row.values.slice(-4).reduce((a, v) => a + v, 0) : 0);
    }
  });

  it("names every country in the small boats table the way the asylum tables do", () => {
    const known = new Set(all.map((p) => p.name));
    const unmatched = boats.nationalities.filter((n) => n.namesCountry && !known.has(n.name)).map((n) => n.name);
    expect(unmatched).toEqual([]);
  });

  it("splits enforced and voluntary returns by destination without losing any", () => {
    for (const p of pages) {
      const [enforced, voluntary] = p.returns.rows;
      if (p.returns.home === null || p.returns.eu === null || p.returns.elsewhere === null) continue;
      expect(p.returns.home + p.returns.eu + p.returns.elsewhere, p.name).toBe((enforced.value ?? 0) + (voluntary.value ?? 0));
    }
  });
});

describe("the kit figure record", () => {
  // Building the record draws each claims line once; on a slow runner that passes the default limit.
  beforeAll(() => { for (const p of pages) profileFigures(p); }, 120_000);

  it("draws every claims line with its end label whole", () => {
    for (const p of pages) {
      const set = profileFigures(p);
      if (!has(p, "claims.years")) continue;
      expect(line({ set, series: ["claims.years"], site: "asylumstats", titlePlacement: "html", sourcePlacement: "html" }).svg, p.name).not.toContain("…");
    }
  }, 120_000);

  it("builds for every page, with a figure only where a number is published", () => {
    for (const p of pages) {
      const set = profileFigures(p);
      expect(set.value("claims.people").value).toBe(p.claims.people);
      expect(has(p, "support.total") === null, p.name).toBe(p.support.total === null);
      for (const k of set.keys()) expect(set.get(k).source.table, `${p.name} ${k}`).toMatch(/^table [A-Za-z]+_D\d+/);
    }
  });

  it("gives every figure in one bar chart the same label for the measure and its own row name", () => {
    for (const p of pages) {
      const set = profileFigures(p);
      for (const [prefix, rows] of [["route", p.routes.rows], ["decision", p.decisions.rows], ["support", p.support.accommodation], ["returns", p.returns.rows], ["leaving", p.detention.leaving], ["scheme", p.resettlement.rows]] as const) {
        const figures = barRows(p, prefix, [...rows]).map((r) => set.get(r.figure));
        expect(new Set(figures.map((f) => f.label)).size, `${p.name} ${prefix}`).toBeLessThanOrEqual(1);
        expect(new Set(figures.map((f) => f.name)).size).toBe(figures.length);
      }
    }
  });

  it("places a grant rate among others only where it rests on enough decisions", () => {
    const placed = ratePlacedClass();
    expect(placed.length).toBeGreaterThanOrEqual(10);
    for (const p of pages) {
      expect(has(p, RATE_CLASS_KEY) !== null, p.name).toBe(p.decisions.placed);
      if (!p.decisions.placed) continue;
      const point = profileFigures(p).series(RATE_CLASS_KEY).points.find((pt) => pt.label === p.name);
      expect(point?.value, p.name).toBe(p.decisions.rate.pct);
    }
  });
});

describe("titles, descriptions and words", () => {
  it("keeps every title and description inside the search result budget", () => {
    // Both pages set brandTitle={false}, as the league tables do, so the title is measured as written.
    for (const rel of ["src/pages/nationalities/index.astro", "src/pages/nationalities/[nationality].astro"]) expect(read(rel)).toMatch(/brandTitle=\{false\}/);
    expect(titleWidth(HUB_TITLE)).toBeLessThanOrEqual(TITLE_LIMIT_PX);
    expect(descriptionWidth(hubDescription(nationalityTableRows().length))).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
    for (const p of pages) {
      expect(titleWidth(profileTitle(p)), profileTitle(p)).toBeLessThanOrEqual(TITLE_LIMIT_PX);
      expect(descriptionWidth(profileDescription(p)), profileDescription(p)).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
      expect(profileDescription(p).length).toBeGreaterThan(60);
    }
  });

  it("uses no dash, no rank and no word of blame in any generated sentence", () => {
    const banned = /[–—]| - |\b(worst|best|top|bottom|highest|lowest|ranked|ranking|league|flood|influx|surge|swamp|invasion|illegal immigrants?|bogus|failed)\b/i;
    for (const p of pages) for (const text of [profileTitle(p), profileHeading(p), profileDescription(p), profileAnswer(p)]) expect(text).not.toMatch(banned);
    for (const column of nationalityTableColumns()) expect(`${column.label} ${column.counts}`).not.toMatch(banned);
  });

  it("types no number into a page or component: every figure comes from the libraries", () => {
    for (const rel of OWN_FILES.filter((f) => f.endsWith(".astro"))) {
      const body = read(rel).split("---").slice(2).join("---").replace(/<style>[\s\S]*?<\/style>/g, "");
      let words = body;
      // Expressions go first, innermost braces outwards, so only the words a reader sees are left.
      for (let before = ""; before !== words; ) { before = words; words = words.replace(/\{[^{}]*\}/g, " "); }
      words = words.replace(/<[^>]+>/g, " ");
      // The only numerals allowed in the words are ages and the months of a wait, which are the Home Office's own categories.
      expect(words.replace(/\b(12 months|17 or under|18 or over|under 18|section 98)\b/g, "").match(/\d[\d,.]*/g) ?? [], rel).toEqual([]);
    }
  });
});

describe("the hub table", () => {
  const rows = nationalityTableRows();
  it("lists every named nationality with a figure, links only those with a page, and carries no rank column", () => {
    expect(nationalityTableColumns().some((c) => c.kind === "rank")).toBe(false);
    for (const row of rows) expect(row.href, row.displayName).toBe(nationalityProfileHref(row.areaName));
    expect(rows.filter((r) => r.href).length).toBe(pages.length);
    expect(rows.length).toBeGreaterThanOrEqual(pages.length);
  });

  it("shows a grant rate only at or above the floor, and names its source tables", () => {
    for (const row of rows) {
      const p = all.find((x) => x.name === row.areaName)!;
      expect(row.cells.grantRate === null, row.displayName).toBe(!p.decisions.placed);
    }
    const source = nationalityTableSource();
    for (const table of ["Asy_D01", "Asy_D02", "Asy_D03", "Asy_D09", "Ret_D01"]) expect(source.line).toContain(table);
  });

  it("offers no download", () => {
    expect(read("src/pages/nationalities/index.astro")).toMatch(/csvName=\{null\}/);
    for (const rel of OWN_FILES.filter((f) => f.endsWith(".astro"))) {
      const text = read(rel);
      for (const tag of text.match(/<(RankedBars|Line|PositionStrip)\b[\s\S]*?\/>/g) ?? []) expect(tag, rel).toMatch(/csv=\{false\}/);
    }
  });
});

describe("kept apart from the convictions and prison pages", () => {
  it("reads no conviction, prison or case register data in the nationality files", () => {
    for (const rel of OWN_FILES) {
      const text = read(rel);
      expect(text, rel).not.toMatch(/convictions-nationality|convictions-figures|convictions-data|prison-nationality|asylum-crime-register|illegal-working|fno-community|foreign-offender/);
      const imports = (text.match(/^import .*$/gm) ?? []).filter((line) => /convictions|prison|crime/.test(line));
      // One import is allowed, in one file: the list of convictions pages, for the link.
      expect(imports.every((line) => rel.endsWith("NatAbout.astro") && /NATIONALITY_PAGES, nationalityPagePath/.test(line)), `${rel}: ${imports.join()}`).toBe(true);
    }
  });

  it("says nothing about crime in the nationality files beyond the one link sentence", () => {
    for (const rel of OWN_FILES) {
      const words = read(rel)
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(/^\s*(\/\/|\*|import ).*$/gm, " ")
        .replace(/Conviction occasions recorded under this nationality are on a <a href=\{nationalityPagePath\(separate\.slug\)\}>separate page<\/a>\./, " ")
        // The methodology block says the two sections are kept apart, and says no more than that.
        .replace("The convictions and prison pages are a separate section from a different publisher. No figure from one appears on the other.", " ");
      expect(words, rel).not.toMatch(/\b(convict\w*|prison\w*|offen[cd]\w*|crim\w*|sentenc\w*|custody)\b/i);
    }
  });

  it("links each way once, in plain words, and only between pages for the same nationality", () => {
    const about = read("src/components/nationalities/NatAbout.astro");
    expect(about.match(/nationalityPagePath\(/g)?.length).toBe(1);
    const convictions = read("src/pages/convictions-by-nationality/[nationality].astro");
    expect(convictions.match(/asylumPage/g)?.length).toBe(3);
    expect(convictions).toContain("Asylum claims and decisions recorded under this nationality are on a <a href={asylumPage}>separate page</a>.");
    expect(convictions).not.toMatch(/nationality-figures|nationality-table|nationalities"/);
    for (const page of NATIONALITY_PAGES) {
      const href = nationalityProfileHref(page.name);
      if (href) expect(pages.find((p) => p.path === href)!.name).toBe(page.name);
    }
  });
});

describe("wiring", () => {
  it("is in the menu, the search index and the source ledger", () => {
    const links = siteFrame.header.sections.flatMap((s) => s.links.map((l) => l.href));
    expect(links).toContain(NATIONALITIES_PATH);
    expect(siteFrame.header.sections.find((s) => s.id === "crime")!.links.map((l) => l.href)).not.toContain(NATIONALITIES_PATH);
    const index = getPublicSearchEntries();
    expect(index.some((e) => e.href === NATIONALITIES_PATH)).toBe(true);
    for (const p of pages) expect(index.filter((e) => e.href === p.path).length, p.name).toBe(1);
    const row = (scopeRows as Array<{ name: string; scope: string; sourceUrl: string }>).find((r) => /by nationality/.test(r.name) && r.scope === "route_specific");
    expect(row?.sourceUrl).toMatch(/^https:\/\/www\.gov\.uk\//);
  });

  it("is in the sitemap, llms.txt, the preview cards and the methodology page", () => {
    expect(read("src/pages/sitemap.xml.ts")).toMatch(/nationalityProfiles\(\)/);
    expect(read("src/pages/llms.txt.ts")).toMatch(/nationalityProfiles\(\)/);
    expect(read("src/lib/og/endpoint.ts")).toMatch(/slug: `nationalities\/\$\{p\.slug\}`/);
    expect(read("src/pages/methodology.astro")).toMatch(/id="method-nationalities"/);
    for (const rel of ["src/pages/national.astro", "src/pages/routes.astro"]) expect(read(rel).match(/href="\/nationalities\/"/g)?.length, rel).toBe(1);
  });
});

const DIST = join(ROOT, "dist");
const built = existsSync(join(DIST, "nationalities/index.html"));
describe.skipIf(!built)("the built pages", () => {
  const text = (html: string) => html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  it("builds one page per nationality with its answer, no cut label and no download", () => {
    for (const p of pages) {
      const html = readFileSync(join(DIST, "nationalities", p.slug, "index.html"), "utf8");
      const main = html.slice(html.indexOf("<article"), html.indexOf("</article>"));
      expect(text(main), p.name).toContain(profileAnswer(p).replace(/&/g, "&amp;"));
      expect(main, p.name).not.toMatch(/…|\.csv|download/i);
      expect(text(main), p.name).not.toMatch(/\b(prison\w*|offen[cd]\w*|crim\w*|sentenc\w*)\b/i);
      const convictionWords = text(main).match(/convict\w*/gi) ?? [];
      expect(convictionWords.length, p.name).toBe(NATIONALITY_PAGES.some((c) => c.name === p.name) ? 1 : 0);
      for (const id of main.match(/href="#[^"]+"/g) ?? []) expect(main, `${p.name} ${id}`).toContain(`id="${id.slice(7, -1)}"`);
    }
  });

  it("puts no asylum figure on a convictions page: the link sentence carries no number", () => {
    for (const c of NATIONALITY_PAGES) {
      const html = readFileSync(join(DIST, nationalityPagePath(c.slug), "index.html"), "utf8");
      const main = text(html.slice(html.indexOf("<article"), html.indexOf("</article>")));
      const expected = nationalityProfileHref(c.name) ? 1 : 0;
      // The whole link sentence, which holds no numeral, once; and no other way across.
      expect(main.split("Asylum claims and decisions recorded under this nationality are on a separate page .").length - 1, c.name).toBe(expected);
      expect(html.slice(html.indexOf("<article"), html.indexOf("</article>")).match(/href="\/nationalities\//g)?.length ?? 0, c.name).toBe(expected);
    }
  });
});
