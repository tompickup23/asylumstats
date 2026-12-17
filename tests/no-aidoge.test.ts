import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { familyFooterHtml, type FamilyKey } from "../src/vendor/estate-kit/dist/src/family/family.js";
import frame from "../src/data/site-frame.json";

/**
 * Critical Rule 3: no page links to or names AI DOGE (and roadmap R516, 5 October 2026, refused
 * it in other sites' footers). The kit's family block lists it on every host, so the footer
 * leaves it out with the kit's own exclude option (kit 0.9.1), read from the footer settings in
 * src/data/site-frame.json, which BaseLayout passes to the kit's FamilyFooter. This reads every page, feed, sitemap, data file and
 * text file the build writes, so a link from any source, data included, fails here. Script
 * bundles under _astro/ are left out: they are code, not pages. Skips until a build exists.
 */
const DIST = resolve(import.meta.dirname ?? __dirname, "../dist");
const built = existsSync(DIST);
const AIDOGE = /aidoge|ai[\s-]*doge/i;
const READ = /\.(html|xml|txt|json|csv|webmanifest)$/;

function files(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry !== "_astro") out.push(...files(full));
    } else if (READ.test(entry)) out.push(full);
  }
  return out;
}

describe("AI DOGE is not referenced (Critical Rule 3)", () => {
  const exclude = frame.footer.exclude as FamilyKey[];

  it("the kit's own block names it, so the exclusion has work to do", () => {
    expect(familyFooterHtml("asylumstats", { variant: "compact", sign: "none" })).toMatch(AIDOGE);
  });

  it("the site's footer settings exclude it, and the block then leaves it out and keeps the other sisters", () => {
    expect(exclude).toContain("aidoge");
    for (const variant of ["full", "compact", "line"] as const) {
      const html = familyFooterHtml("asylumstats", { variant, sign: "none", exclude });
      expect(html, variant).not.toMatch(AIDOGE);
      expect(html, variant).toContain("ukdemographics.co.uk");
      expect(html, variant).toContain("ukcounciltax.co.uk");
    }
  });

  it.skipIf(!built)("no built page, feed or data file links to or names it", () => {
    const hits = files(DIST)
      .filter((file) => AIDOGE.test(readFileSync(file, "utf8")))
      .map((file) => relative(DIST, file));
    expect(hits).toEqual([]);
  });
});
