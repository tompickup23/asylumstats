import type { APIRoute } from "astro";
import { buildPlaceCsv } from "../../../lib/datasets";
import { getPublicPlaceAreas, slugifyAreaName } from "../../../lib/site";

export const prerender = true;

// One file per council page, the figures that page shows, linked from the page as
// "Download these figures (CSV)" and declared as the distribution of its Dataset node.
export function getStaticPaths() {
  return getPublicPlaceAreas().map((area) => ({
    params: { slug: slugifyAreaName(area.areaName) },
    props: { area }
  }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(buildPlaceCsv(props.area), {
    headers: { "content-type": "text/csv; charset=utf-8" }
  });
