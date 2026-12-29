import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const findings = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/findings" }),
  schema: z.object({
    headline: z.string(),
    date: z.string(),
    /**
     * When the piece was last materially revised. Present in the frontmatter of several
     * findings and, until now, silently dropped: it was never in this schema, so Zod
     * stripped it and the site rendered and syndicated a stale date. Feeds and the sitemap
     * use it in preference to `date`.
     */
    updated: z.string().optional(),
    /**
     * "YYYY-MM-DD" of a correction that must not move the piece. It reaches the machine
     * dates (JSON-LD dateModified, the sitemap lastmod, the feed's atom:updated) and is
     * shown beside the date on the article. It never affects the shown listing date, any
     * sort order, "Latest", /news/ or the news sitemap. Use `updated` only for a revision
     * that should bring the piece forward. Never earlier than `date`.
     */
    corrected: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    category: z.enum(["spending", "routes", "demographics", "backlog", "accountability", "crime", "send", "social-care", "pressure-index", "asylum-crime"]),
    stat_value: z.string(),
    stat_label: z.string(),
    /**
     * "news" is a dated piece on something that happened this week: an announcement, a
     * scheme's first figures. It leads the Latest strip and links on to the evergreen
     * explainer that keeps the search traffic once the news has passed.
     */
    content_type: z.enum(["finding", "article", "news"]).default("finding"),
    /**
     * Position among the flagship investigations at the top of /findings/, 1 first. The
     * rest are grouped by topic, so a strong piece no longer sinks the week something
     * newer is published.
     */
    featured: z.number().int().positive().optional(),
    verdict: z.enum(["alert", "critical", "resolved", "info"]).default("info"),
    source_url: z.string().url(),
    source_label: z.string().default("Source"),
    summary: z.string(),
    /**
     * Title and description for search results only. The page keeps `headline` as its H1
     * and `summary` on the listing, in the feed and in the JSON-LD, because those are
     * editorial text written for a reader who is already here.
     *
     * They are separate fields because the two jobs have different budgets. Google clips
     * a title at about 600px and a snippet at about 920px, and every headline on this site
     * ran 900-1,050px: the reader saw a sentence, the searcher saw half of one. Google
     * rewrites roughly seven descriptions in ten anyway, and rewrites those over about 180
     * characters far more often than ones in range, so the gain from fitting is control of
     * the wording rather than any ranking effect.
     *
     * Check with `node scripts/audit/serp-widths.mjs --check` after the build.
     */
    seo_title: z.string().optional(),
    seo_description: z.string().optional(),
    /**
     * Slug of the article that replaces this one.
     *
     * Set when a later article covers the same claim on a newer data release. The page
     * stays at its URL, because deleting a published URL throws away whatever inbound
     * links and ranking it has, but it points its canonical at the replacement so search
     * engines consolidate the two rather than treating them as competing duplicates.
     * It also drops out of the listings, the sitemap and the search index.
     */
    superseded_by: z.string().optional(),
    /**
     * The claim has been withdrawn under the corrections policy. The page stays at its URL
     * with the correction on it and stays linked from /corrections/, but it is noindex and
     * left out of the sitemap: a withdrawn result serves no searcher.
     */
    withdrawn: z.boolean().default(false),
    /**
     * Written and built, not yet published. The page is built at its URL so it can be
     * fact-checked, but it is noindex and left out of /findings/, the homepage Latest
     * strip, the sitemap, the search index, the feed and related links. The owner removes
     * the flag once the figures have been fact-checked and a second implementation agrees.
     */
    draft: z.boolean().default(false),
        // SR integration
    sr_article_id: z.string().optional(),
    sr_published: z.boolean().default(false),
    // Social
    video_url: z.string().optional(),
    video_poster: z.string().optional(),
    /**
     * A film embedded in the article, by its key in src/lib/finding-videos.ts. The page adds
     * VideoObject structured data from that record; the player itself is placed by
     * src/components/finding-inserts.ts.
     */
    video_embed: z.string().optional()
  })
});

export const collections = { findings };
