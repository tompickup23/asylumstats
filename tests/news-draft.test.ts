import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildReleaseNewsDraft, compareEditions } from "../scripts/news/draft-release-news.mjs";

/**
 * The release-day draft: built from two held editions, refusing when they are the same.
 * Reads the held releases file for shape only; no figure from one release is pinned.
 */
const held = JSON.parse(readFileSync("src/data/live/local-route-releases.json", "utf8")).releases;
const edition = (snapshotDate: string, sha: string, figures: Record<string, number | null>) => ({
  snapshotDate,
  release: `Release ${snapshotDate}`,
  releaseDate: snapshotDate,
  releasePage: "https://www.gov.uk/x",
  table: "Reg_02",
  fileName: `${snapshotDate}.ods`,
  sourceUrl: `https://assets.publishing.service.gov.uk/${snapshotDate}.ods`,
  fileSha256: sha,
  areas: Object.fromEntries(Object.entries(figures).map(([name, n]) => [name, { areaName: name, supportedAsylum: n }]))
});

describe("release-day news draft", () => {
  const before = edition("2026-06-30", "a", { Alpha: 100, Beta: 50, Gamma: 10, Delta: null });
  const after = edition("2026-09-30", "b", { Alpha: 140, Beta: 20, Gamma: 10, Delta: 5 });

  it("refuses the same edition twice, the same file, or identical figures", () => {
    expect(() => compareEditions(after, after)).toThrow(/Refusing/);
    expect(() => compareEditions(after, { ...before, fileSha256: "b" })).toThrow(/same source file/);
    expect(() => compareEditions(after, { ...after, snapshotDate: "2026-06-30", fileSha256: "c" })).toThrow(/identical/);
    expect(() => compareEditions(before, after)).toThrow(/older/);
  });

  it("compares only councils with a figure in both editions", () => {
    const c = compareEditions(after, before);
    expect(c.councils).toBe(3);
    expect(c.rises.map((r: { name: string }) => r.name)).toEqual(["Alpha"]);
    expect(c.falls.map((r: { name: string }) => r.name)).toEqual(["Beta"]);
    expect(c.currentTotal - c.previousTotal).toBe(10);
  });

  it("writes a news draft with both dates, both sources and an evergreen link, and no dashes", () => {
    const { markdown } = buildReleaseNewsDraft(after, before);
    expect(markdown).toContain("content_type: news");
    expect(markdown).toContain("30 June 2026");
    expect(markdown).toContain("30 September 2026");
    expect(markdown).toContain(after.sourceUrl);
    expect(markdown).toContain(before.sourceUrl);
    expect(markdown).toMatch(/\]\(\/(tables|explained)\//);
    expect(markdown).not.toMatch(/[–—]| - /);
  });

  it("can be built from the held editions when they differ", () => {
    if (held.length < 2 || held[0].snapshotDate === held[1].snapshotDate) return;
    const { slug, markdown } = buildReleaseNewsDraft(held[0], held[1]);
    expect(slug).toBe(`asylum-support-by-council-${held[0].snapshotDate}`);
    expect(markdown.startsWith("---\n")).toBe(true);
  });
});
