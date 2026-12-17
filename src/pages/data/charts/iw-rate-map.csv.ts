import type { APIRoute } from "astro";
import { chartCsvFile } from "../../../vendor/estate-kit/dist/src/index.js";
import { iwRateMap } from "../../../lib/illegal-working-rate-map";

export const prerender = true;

// The rate map's own rows (src/lib/illegal-working-rate-map.ts), as the kit writes them.
// Over the kit's 8 KB data URI limit, so the chart links here instead.
export const GET: APIRoute = () =>
  new Response(chartCsvFile(iwRateMap().out, "iw-rate-map").body, {
    headers: { "content-type": "text/csv; charset=utf-8" }
  });
