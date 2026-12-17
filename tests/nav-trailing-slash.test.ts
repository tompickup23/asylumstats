import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * GitHub Pages answers /places with a 301 to /places/. Every main menu link lacked the
 * slash, so every click on the menu on every page was a redirect hop (SEO audit,
 * 2 November 2026, register task T37). Section links in the menu carry the slash.
 *
 * Since the Estate Kit header (0.9.0) the menu is data, in src/data/site-frame.json, and
 * the kit draws it; the rule reads every address in that data.
 */
type Link = { href: string };
const frame = JSON.parse(readFileSync(join(process.cwd(), "src/data/site-frame.json"), "utf8"));
const hrefs: string[] = [
  ...frame.header.links.map((l: Link) => l.href),
  ...frame.header.sections.flatMap((s: { href?: string; links: Link[] }) => [...(s.href ? [s.href] : []), ...s.links.map((l) => l.href)]),
  frame.header.door.browse.href
];

describe("main menu links", () => {
  it("end in a trailing slash", () => {
    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs.filter((href) => href.startsWith("/") && !href.endsWith("/"))).toEqual([]);
  });

  // The league tables hub was once reachable only from the footer.
  it("include the league tables hub", () => {
    expect(hrefs).toContain("/tables/");
  });

  it("are drawn by the header from that data", () => {
    const header = readFileSync(join(process.cwd(), "src/components/SiteHeader.astro"), "utf8");
    expect(header).toContain('from "../data/site-frame.json"');
  });
});
