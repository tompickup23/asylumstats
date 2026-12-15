import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { organizationNode } from "../src/lib/site";
import { PUBLISHER_DISCLOSURE, PUBLISHER_ID, publisherPersonNode } from "../src/lib/publisher";

/**
 * The About page and the Organization node point at one Person, and the declared interest
 * travels with the name wherever it is emitted (see tests/anonymity.test.ts for the rule).
 */
const DIST = resolve(import.meta.dirname ?? __dirname, "../dist");

describe("publisher and organization", () => {
  it("carries the declaration in the Person node itself", () => {
    expect(String(publisherPersonNode().description)).toMatch(/reform uk/i);
    expect(PUBLISHER_DISCLOSURE).toMatch(/reform uk/i);
  });

  it("names the founder by reference and points at the site's policies", () => {
    const org = organizationNode();
    expect((org.founder as Record<string, unknown>)["@id"]).toBe(PUBLISHER_ID);
    expect(org.publishingPrinciples).toBe("https://asylumstats.co.uk/methodology/");
    expect(org.correctionsPolicy).toBe("https://asylumstats.co.uk/corrections/");
    expect(org.ownershipFundingInfo).toBe("https://asylumstats.co.uk/about/#who-runs-it");
    expect((org.contactPoint as Record<string, unknown>).email).toBe("info@asylumstats.co.uk");
  });
});

describe.skipIf(!existsSync(join(DIST, "about/index.html")))("/about/ in the built site", () => {
  const html = existsSync(join(DIST, "about/index.html")) ? readFileSync(join(DIST, "about/index.html"), "utf8") : "";
  const nodes = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    ([, json]) => ([] as Array<Record<string, unknown>>).concat(JSON.parse(json))
  );

  it("is an AboutPage whose author is the Person, declaration included", () => {
    const page = nodes.find((node) => node["@type"] === "AboutPage");
    expect(page).toBeDefined();
    expect(page!.author).toEqual(publisherPersonNode());
  });

  it("has the section the Organization's ownershipFundingInfo points at", () => {
    expect(html).toContain('id="who-runs-it"');
    expect(html).toContain('id="contact"');
  });
});
