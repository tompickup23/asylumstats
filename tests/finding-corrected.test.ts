import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findingDateLine, findingDisplayDate, findingModifiedDate } from "../src/lib/finding-dates";
import { arrangeNews, arrangeResearch, newestFirst, type ResearchItem } from "../src/lib/research-sections";

/**
 * A `corrected` date must reach the machine dates and never move a piece in a listing.
 */
const dir = join(process.cwd(), "src/content/findings");
const items: ResearchItem[] = readdirSync(dir).map((file) => {
  const front = readFileSync(join(dir, file), "utf8").split("---")[1];
  const field = (name: string) => new RegExp(`^${name}:\\s*"?([^"\\n]+)"?`, "m").exec(front)?.[1];
  return {
    id: file,
    data: {
      category: field("category") as ResearchItem["data"]["category"],
      date: field("date")!,
      updated: field("updated"),
      corrected: field("corrected"),
      featured: field("featured") ? Number(field("featured")) : undefined,
      content_type: (field("content_type") ?? "finding") as ResearchItem["data"]["content_type"],
      superseded_by: field("superseded_by"),
      draft: field("draft") === "true",
      withdrawn: field("withdrawn") === "true"
    }
  };
});

const ids = (list: ResearchItem[]) => list.map((item) => item.id);
const orderings = (list: ResearchItem[]) => {
  const { latest, featured, groups } = arrangeResearch(list);
  return {
    latest: ids(latest),
    featured: ids(featured),
    groups: groups.map((group) => ids(group.items)),
    newest: ids(newestFirst(list)),
    news: ids(arrangeNews(list))
  };
};

describe("a finding's corrected date", () => {
  it("never changes the order of any listing", () => {
    const without = items.map((item) => ({ ...item, data: { ...item.data, corrected: undefined } }));
    // Every piece corrected later than anything published: the hardest case.
    const all = items.map((item) => ({ ...item, data: { ...item.data, corrected: "2999-01-01" } }));
    expect(orderings(items)).toEqual(orderings(without));
    expect(orderings(all)).toEqual(orderings(without));
  });

  it("is never earlier than publication, and the modified date is never earlier than it", () => {
    const corrected = items.filter((item) => item.data.corrected);
    expect(corrected.length).toBeGreaterThan(0);
    for (const { id, data } of corrected) {
      expect(data.corrected! >= data.date, id).toBe(true);
      expect(findingModifiedDate(data) >= data.corrected!, id).toBe(true);
      expect(findingModifiedDate(data) >= findingDisplayDate(data), id).toBe(true);
    }
  });

  it("is shown beside the publication or update date", () => {
    expect(findingDateLine({ date: "2000-01-02", corrected: "2000-03-04" })).toBe("2 January 2000. Corrected 4 March 2000");
    expect(findingDateLine({ date: "2000-01-02", updated: "2000-02-03", corrected: "2000-03-04" })).toBe(
      "Updated 3 February 2000, first published 2 January 2000. Corrected 4 March 2000"
    );
    expect(findingDateLine({ date: "2000-01-02" })).toBe("2 January 2000");
  });

  const dist = join(process.cwd(), "dist");
  it.skipIf(!existsSync(join(dist, "sitemap.xml")))("reaches the sitemap, the page and the feed", () => {
    const sitemap = readFileSync(join(dist, "sitemap.xml"), "utf8");
    const feed = readFileSync(join(dist, "feed.xml"), "utf8");
    for (const { id, data } of items.filter((i) => i.data.corrected && !i.data.superseded_by && !i.data.draft && !i.data.withdrawn)) {
      const path = `/findings/${id.replace(/\.md$/, "")}/`;
      const lastmod = new RegExp(`<loc>[^<]*${path}</loc>\\s*<lastmod>([^<]+)</lastmod>`).exec(sitemap)?.[1];
      expect(lastmod?.slice(0, 10), path).toBe(findingModifiedDate(data));
      const html = readFileSync(join(dist, "findings", id.replace(/\.md$/, ""), "index.html"), "utf8");
      expect(html, path).toContain(`"dateModified":"${lastmod}"`);
      expect(html, path).toContain(findingDateLine(data));
      // The feed is capped at 50 items, so a piece may not be in it.
      const item = feed.split("<item>").find((part) => part.includes(`${path}</link>`));
      if (item && data.corrected! > findingDisplayDate(data)) {
        expect(item, path).toContain(`<atom:updated>${lastmod}</atom:updated>`);
      }
    }
  });
});
