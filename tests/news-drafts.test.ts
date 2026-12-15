import { describe, expect, it } from "vitest";
import { arrangeNews, arrangeResearch, isDraft, type ResearchItem } from "../src/lib/research-sections";

// A draft is built at its URL for fact-checking but must not reach /news/, the news sitemap,
// the /news/ lastmod in the sitemap, the homepage Latest strip or /findings/.
const piece = (id: string, date: string, extra: Partial<ResearchItem["data"]> = {}): ResearchItem => ({
  id,
  data: { category: "routes", date, content_type: "news", ...extra }
});

const published = piece("published-news.md", "2026-12-10");
const draft = piece("draft-news.md", "2026-12-14", { draft: true });
const olderFinding = piece("older-finding.md", "2026-12-01", { content_type: "finding" });

describe("drafts stay out of news", () => {
  it("arrangeNews leaves out a draft news piece, even when it is the newest", () => {
    expect(arrangeNews([published, draft, olderFinding]).map((item) => item.id)).toEqual(["published-news.md"]);
  });

  it("arrangeNews keeps a piece whose draft flag is false or absent", () => {
    const notDraft = piece("not-draft.md", "2026-12-12", { draft: false });
    expect(arrangeNews([published, notDraft]).map((item) => item.id)).toEqual(["not-draft.md", "published-news.md"]);
  });

  it("the Latest strip leaves out a draft", () => {
    const ids = arrangeResearch([published, draft, olderFinding]).latest.map((item) => item.id);
    expect(ids).not.toContain("draft-news.md");
    expect(ids).toContain("published-news.md");
  });

  it("isDraft reads the flag on an entry whose schema may not declare it", () => {
    expect(isDraft({ draft: true })).toBe(true);
    expect(isDraft({ draft: false })).toBe(false);
    expect(isDraft({ headline: "No flag" })).toBe(false);
  });
});
