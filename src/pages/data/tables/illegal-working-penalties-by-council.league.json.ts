import type { APIRoute } from "astro";
import { IW_IMAGES, IW_SCOPES, iwLeaguePages } from "../../../lib/league-tables/kit-illegal-working";

export const prerender = true;

// The illegal working league as the Estate Kit reads it (LeagueTableData), with its scopes
// and image rules: the input scripts/build/league-images.mjs hands to the kit's own
// estate-kit-league command after the build, which draws the share images.
export const GET: APIRoute = () =>
  new Response(JSON.stringify({ data: iwLeaguePages().data, scopes: IW_SCOPES, images: IW_IMAGES }), {
    headers: { "content-type": "application/json; charset=utf-8" }
  });
