import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { SITE_NAME, buildAbsoluteUrl } from "../lib/site";
import { arrangeNews } from "../lib/research-sections";
import { inNewsWindow, newsHeadline } from "../lib/news";
import { editorialDateTime } from "../lib/page-dates";

export const prerender = true;

/**
 * /news-sitemap.xml in Google's news sitemap format: news pieces first published in the
 * last two days, as Google asks. It is built with the site, so the window is measured
 * from the build; a quiet week leaves it empty, which is valid. Referenced from robots.txt.
 */
function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export const GET: APIRoute = async () => {
  const now = new Date();
  const news = arrangeNews((await getCollection("findings")).filter((f) => !f.data.withdrawn)).filter((item) =>
    inNewsWindow(item.data.date, now)
  );

  const entries = news
    .map((item) => {
      const slug = item.id.replace(/\.md$/, "");
      return (
        `  <url>\n` +
        `    <loc>${escapeXml(buildAbsoluteUrl(`/findings/${slug}/`))}</loc>\n` +
        `    <news:news>\n` +
        `      <news:publication>\n` +
        `        <news:name>${escapeXml(SITE_NAME)}</news:name>\n` +
        `        <news:language>en</news:language>\n` +
        `      </news:publication>\n` +
        `      <news:publication_date>${escapeXml(editorialDateTime(item.data.date))}</news:publication_date>\n` +
        `      <news:title>${escapeXml(newsHeadline(item.data, slug))}</news:title>\n` +
        `    </news:news>\n` +
        `  </url>\n`
      );
    })
    .join("");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ` +
      `xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n` +
      entries +
      `</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } }
  );
};
