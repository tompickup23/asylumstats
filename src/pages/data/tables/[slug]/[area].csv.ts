import type { APIRoute } from "astro";
import { buildLeagueCsv } from "../../../../lib/league-tables";
import { getLeagueTableView, getLeagueTableViews } from "../../../../lib/league-tables/views";

export const prerender = true;

// Each area view as a file, through the same builder as the UK tables: the parent's
// columns and UK ranks, the area's councils only. See src/lib/league-tables/views.ts.
export function getStaticPaths() {
  return getLeagueTableViews().map((view) => ({ params: { slug: view.view.parentSlug, area: view.view.area.slug } }));
}

export const GET: APIRoute = ({ params }) => {
  const view = getLeagueTableView(`${params.slug}/${params.area}`);
  if (!view) return new Response("Not found", { status: 404 });
  return new Response(buildLeagueCsv(view), {
    headers: { "content-type": "text/csv; charset=utf-8" }
  });
};
