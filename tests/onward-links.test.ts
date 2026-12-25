import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CONVICTIONS_FINDINGS, CONVICTIONS_HUB_PATH, CONVICTIONS_TABLE_PATH } from "../src/lib/convictions-section";
import { getExplainers } from "../src/lib/explainers";
import { explainerKeptApart, findingKeptApart, latestFindingLink } from "../src/lib/onward-links";

/**
 * No county, region, finding or explainer page is a dead end: each has a link inside <main> to a
 * page of another kind. And the strip on the convictions and illegal working pages stays neutral
 * navigation, because their data hold no immigration status (CLAUDE.md). Rules and shape only.
 */
const DIST = resolve(import.meta.dirname ?? __dirname, "../dist");
const html = (path: string) => readFileSync(join(DIST, path, "index.html"), "utf8");
/** Built pages in a folder. An old address kept as a redirect has no content of its own. */
const pages = (dir: string) =>
  readdirSync(join(DIST, dir), { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(DIST, dir, e.name, "index.html")))
    .map((e) => `/${dir}/${e.name}/`)
    .filter((path) => !/http-equiv="refresh"/i.test(html(path)));
const main = (path: string) => /<main[\s\S]*?<\/main>/.exec(html(path))?.[0] ?? "";
const hrefs = (markup: string) => [...markup.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)/g)].map((m) => m[1]);
/** A withdrawn finding stays up to say what was wrong, and does not ask to be shared. */
const isWithdrawn = (path: string) => {
  const file = resolve(import.meta.dirname ?? __dirname, "../src/content/findings", `${path.split("/")[2]}.md`);
  return path.startsWith("/findings/") && existsSync(file) && /^withdrawn: true$/m.test(readFileSync(file, "utf8"));
};
const strip = (path: string) => /<nav class="onward[\s\S]*?<\/nav>/.exec(html(path))?.[0] ?? "";

/** Pages that lead to other sections: corrections, sources and the like do not count. */
const SECTIONS = ["places", "tables", "explained", "findings"];
const sectionOf = (href: string) => href.split("/")[1];

const finding = (id: string, date: string, extra = {}) => ({
  id: `${id}.md`,
  data: { category: "routes" as const, content_type: "finding" as const, date, headline: id, ...extra }
});

describe("the latest finding link", () => {
  it("skips the page it is on, unpublished pieces and the two sections kept apart", () => {
    const list = [
      finding("draft", "2099-01-09", { draft: true }),
      finding("withdrawn", "2099-01-08", { withdrawn: true }),
      finding("superseded", "2099-01-07", { superseded_by: "older" }),
      finding(CONVICTIONS_FINDINGS[0].slug, "2099-01-06"),
      finding("illegal-working-example", "2099-01-05"),
      finding("newer", "2099-01-04"),
      finding("older", "2099-01-03")
    ];
    expect(latestFindingLink(list).href).toBe("/findings/newer/");
    expect(latestFindingLink(list, "newer").href).toBe("/findings/older/");
  });
});

describe.skipIf(!existsSync(join(DIST, "index.html")))("onward links in the built site", { timeout: 60_000 }, () => {
  const kinds: Array<[string, string]> = [
    ["places/counties", "places"],
    ["places/regions", "places"],
    ["findings", "findings"],
    ["explained", "explained"]
  ];

  it.each(kinds)("every page in %s links to another section", (dir, own) => {
    const paths = pages(dir);
    expect(paths.length).toBeGreaterThan(0);
    const deadEnds = paths.filter((p) => !hrefs(main(p)).some((h) => SECTIONS.includes(sectionOf(h)) && sectionOf(h) !== own));
    expect(deadEnds).toEqual([]);
  });

  it("no strip links to its own page", () => {
    const selfLinks = [...pages("findings"), ...pages("explained")].filter((p) => hrefs(strip(p)).includes(p));
    expect(selfLinks).toEqual([]);
  });

  it("links the homepage's top areas and the two council explainers to their tables", () => {
    expect(hrefs(main("/"))).toContain("/tables/asylum-seekers-by-council/");
    expect(hrefs(main("/explained/which-council-has-the-most-asylum-seekers/"))).toContain("/tables/asylum-seekers-by-council/");
    expect(hrefs(main("/explained/how-many-asylum-hotels-are-there/"))).toContain("/tables/asylum-hotels-by-council/");
  });

  it("keeps the strip on convictions and illegal working pages to neutral navigation, after the article", () => {
    const apart = [
      CONVICTIONS_HUB_PATH,
      CONVICTIONS_TABLE_PATH,
      ...pages("findings").filter((p) => findingKeptApart(p.split("/")[2])),
      ...getExplainers().filter(explainerKeptApart).map((e) => `/explained/${e.slug}/`)
    ];
    for (const path of apart) {
      const nav = strip(path);
      expect(nav, path).not.toBe("");
      const words = nav.replace(/<[^>]+>/g, " ");
      expect(words, path).not.toMatch(/\d|asylum|refugee|migra|foreign|nationalit|convict|illegal|crim/i);
      expect(hrefs(nav), path).toEqual(["/places/", "/tables/", "/findings/"]);
      const page = html(path);
      expect(page.indexOf(nav), path).toBeGreaterThan(page.lastIndexOf("</article>"));
    }
  });

  it("offers Facebook and WhatsApp as plain links wherever it offers X, loads nothing from them, and offers none on a withdrawn finding", () => {
    // The cost calculator's own share row on a council page keeps to X, so that page has one fewer of each.
    const place = html("/places/birmingham/");
    expect(place).toMatch(/aria-label="Share on Facebook"/);
    expect(place).toMatch(/aria-label="Share on WhatsApp"/);
    for (const path of ["/", ...pages("findings"), ...pages("explained"), ...pages("places/counties"), ...pages("places/regions")]) {
      const page = html(path);
      const count = (re: RegExp) => [...page.matchAll(re)].length;
      const x = count(/href="https:\/\/twitter\.com\/intent\/tweet\?/g);
      if (isWithdrawn(path)) expect(x, path).toBe(0);
      else expect(x, path).toBeGreaterThan(0);
      expect(count(/href="https:\/\/www\.facebook\.com\/sharer\/sharer\.php\?u=https%3A%2F%2F[^"&]*" target="_blank" rel="noopener"/g), path).toBe(x);
      expect(count(/href="https:\/\/wa\.me\/\?text=[^"&]*https%3A%2F%2F[^"&]*" target="_blank" rel="noopener"/g), path).toBe(x);
      expect(page, path).not.toMatch(/<(?:script|iframe|img)[^>]+src="[^"]*(?:facebook|whatsapp|wa\.me)/i);
    }
  });
});
