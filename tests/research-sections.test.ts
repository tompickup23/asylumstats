import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { KEPT_APART, keptApartSection } from "../src/lib/kept-apart";
import { arrangeResearch, type ResearchItem } from "../src/lib/research-sections";

// Read the frontmatter directly: the content collection is only available inside Astro.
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
      featured: field("featured") ? Number(field("featured")) : undefined,
      content_type: (field("content_type") ?? "finding") as ResearchItem["data"]["content_type"],
      superseded_by: field("superseded_by"),
      draft: field("draft") === "true"
    }
  };
});

describe("research page order", () => {
  const { latest, featured, groups } = arrangeResearch(items);
  const live = items.filter((item) => !item.data.superseded_by && !item.data.draft);

  // One piece at most from the sections kept apart: Latest draws each piece's figure side by side.
  const firstApart = latest.find((item) => keptApartSection(item.id));
  const eligible = live.filter((item) => !keptApartSection(item.id) || item === firstApart);

  it("leads with the three most recently published or revised pieces, one at most from a section kept apart", () => {
    expect(latest.filter((item) => keptApartSection(item.id)).length).toBeLessThanOrEqual(1);
    const newest = [...eligible]
      .map((item) => item.data.updated ?? item.data.date)
      .sort()
      .reverse()
      .slice(0, 3);
    expect(latest.map((item) => item.data.updated ?? item.data.date)).toEqual(newest);
  });

  it("puts today's news ahead of an older piece refreshed the same day", () => {
    const newestDate = latest[0].data.updated ?? latest[0].data.date;
    const newsThatDay = eligible.filter((item) => item.data.content_type === "news" && item.data.date === newestDate);
    for (const item of newsThatDay.slice(0, 3)) expect(latest.map((l) => l.id)).toContain(item.id);
  });

  it("lists featured investigations in their set order", () => {
    expect(featured.length).toBeGreaterThan(0);
    const ranks = featured.map((item) => item.data.featured);
    expect(ranks).toEqual([...ranks].sort((a, b) => a! - b!));
  });

  it("shows every live piece, and never a superseded one", () => {
    const shown = [...latest, ...featured, ...groups.flatMap((group) => group.items)].map((item) => item.id);
    for (const item of live) expect(shown, item.id).toContain(item.id);
    for (const item of items.filter((i) => i.data.superseded_by)) expect(shown).not.toContain(item.id);
  });

  it("gives each section kept apart its own group and landing page, and mixes none of its pieces into another", () => {
    for (const { id, hub } of Object.values(KEPT_APART)) {
      const group = groups.find((g) => g.id === id);
      expect(group?.hub, id).toBe(hub);
    }
    for (const group of groups) {
      for (const item of group.items) expect(keptApartSection(item.id)?.id ?? group.id, item.id).toBe(group.id);
      if (!group.hub) expect(group.items.some((item) => keptApartSection(item.id)), group.id).toBe(false);
    }
  });

  it("keeps a section's group, and its link, when Latest holds its only piece", () => {
    const only = { id: "asylum-seeker-crime-example.md", data: { category: "asylum-crime" as const, date: "2099-01-01", content_type: "finding" as const } };
    const { latest: top, groups: rest } = arrangeResearch([only]);
    expect(top).toHaveLength(1);
    expect(rest.map((g) => [g.id, g.hub, g.items.length])).toEqual([["asylum-crime", "/asylum-seeker-crime/", 0]]);
  });

  it("puts demographics last, after the asylum topics", () => {
    expect(groups.at(-1)?.id).toBe("demographics");
    expect(groups[0].id).toBe("money");
  });
});
