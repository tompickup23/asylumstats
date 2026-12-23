import type { APIRoute } from "astro";
import { buildLeagueCsv, getLeagueTable, getLeagueTables } from "../../../lib/league-tables";

export const prerender = true;

// Each league table as a file, in its default order: the distribution of the Dataset on
// /tables/<slug>/. A table with no csvPath (the council money tables) gets no file. Blank cells are values the Home Office did not print. See
// src/lib/league-tables/shared.ts for the columns.
export function getStaticPaths() {
  return getLeagueTables().filter((table) => table.csvPath).map((table) => ({ params: { slug: table.slug } }));
}

export const GET: APIRoute = ({ params }) => {
  const table = getLeagueTable(String(params.slug));
  if (!table) return new Response("Not found", { status: 404 });
  return new Response(buildLeagueCsv(table), {
    headers: { "content-type": "text/csv; charset=utf-8" }
  });
};
