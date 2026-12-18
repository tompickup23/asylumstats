import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

function loadSourceScope(): Array<Record<string, string>> {
  const url = new URL("../src/data/live/source-scope.json", import.meta.url);
  return JSON.parse(readFileSync(url, "utf8"));
}

describe("source-scope.json", () => {
  const sources = loadSourceScope();

  it("has at least 10 sources", () => {
    expect(sources.length).toBeGreaterThanOrEqual(10);
  });

  it("every source has required fields", () => {
    for (const source of sources) {
      expect(source).toHaveProperty("name");
      expect(source).toHaveProperty("type");
      expect(source).toHaveProperty("scope");
      expect(source).toHaveProperty("sourceUrl");
      expect(source.sourceUrl).toMatch(/^https?:\/\//);
    }
  });

  it("does not reference AI DOGE, by name or by address", () => {
    // The address matters too: "General council spending corpus" linked aidoge.co.uk until
    // December 2026 and passed a check for the name alone.
    const json = JSON.stringify(sources);
    expect(json).not.toMatch(/aidoge|ai[\s-]*doge/i);
  });

  // Tom, 18 December 2026: the row cites the council's own page as publisher and says
  // plainly that the site's copy was not downloaded from it. The copy's repository is not named.
  it("cites the council page for the general council spending corpus and says where the copy is from", () => {
    const row = sources.find((s) => s.name === "General council spending corpus");
    expect(row?.sourceUrl).toBe(
      "https://www.lancashire.gov.uk/council/transparency/published-information/council-information/check-council-spending/payments-to-suppliers/"
    );
    expect(row?.use).toContain("The site holds a compiled copy of those reports and did not download them from that page.");
    expect(JSON.stringify(row)).not.toMatch(/github|tompickup23|gh-pages/i);
  });

  it("does not reference ECA CRM", () => {
    const json = JSON.stringify(sources);
    expect(json).not.toContain("ECA CRM");
  });

  it("does not link to private GitHub repos", () => {
    for (const source of sources) {
      expect(source.sourceUrl).not.toContain("github.com/tompickup23/tompickup23.github.io");
      expect(source.sourceUrl).not.toContain("github.com/tompickup23/eca");
    }
  });
});

describe("follow-money.json integrity techniques", () => {
  it("does not reference AI DOGE in origin fields", () => {
    const url = new URL("../src/data/live/follow-money.json", import.meta.url);
    const data = JSON.parse(readFileSync(url, "utf8"));
    const origins = (data.integrityTechniques || []).map((t: { origin: string }) => t.origin);
    for (const origin of origins) {
      expect(origin).not.toContain("AI DOGE");
    }
  });
});
