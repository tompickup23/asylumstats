import type { APIRoute } from "astro";
import { getPublicSearchEntries } from "../lib/site-search";
import { getCollection } from "astro:content";
import { explainerPath, getExplainers } from "../lib/explainers";
import { getLeagueTables, tablePath } from "../lib/league-tables";
import { iwScopePages } from "../lib/league-tables/kit-illegal-working";
import { getLeagueTableViews } from "../lib/league-tables/views";
import { PENALTY_TABLE_SLUG } from "../lib/illegal-working-data";

export const prerender = true;

export const GET: APIRoute = async () => {
  const entries = getPublicSearchEntries();

  // Add findings to search index
  const findings = (await getCollection("findings")).filter((f) => !f.data.superseded_by && !f.data.draft);
  const findingEntries = findings.map((f) => ({
    href: `/findings/${f.id.replace(/\.md$/, "")}/`,
    title: f.data.headline,
    kind: "finding" as const,
    kicker: f.data.category,
    description: f.data.summary,
    priority: 80,
    searchText: `${f.data.headline} ${f.data.summary} ${f.data.category} ${f.data.stat_value} finding research analysis`.toLowerCase()
  }));

  // Explainers are "page" entries: every consumer already handles that kind (see the
  // search-index-consumers note), and they answer the question a searcher typed.
  const explainerEntries = getExplainers().map((e) => ({
    href: explainerPath(e.slug),
    title: e.question,
    kind: "page" as const,
    kicker: "Explained",
    description: e.answer,
    priority: 100,
    searchText: `${e.question} ${e.figure} ${e.figureLabel} ${e.answer} explained question`.toLowerCase()
  }));

  // League tables are "page" entries too, for the same reason.
  const tableEntries = getLeagueTables().map((t) => ({
    href: tablePath(t.slug),
    title: t.title,
    kind: "page" as const,
    kicker: "League table",
    description: t.answer,
    priority: 95,
    searchText: `${t.title} ${t.seoTitle} ${t.summary} league table ranking councils`.toLowerCase()
  }));

  // Area views of the two asylum tables: "asylum seekers in Lancashire" finds the view. They
  // rank below the place and region pages, like the region league pages below, so a search for
  // Derby lands on Derby and not on the Derbyshire view. The penalty table's views are left
  // out: its 12 region and nation league pages are that table's only scope pages in the index.
  const viewEntries = getLeagueTableViews().filter((v) => v.view.parentSlug !== PENALTY_TABLE_SLUG).map((v) => ({
    href: tablePath(v.slug),
    title: v.title,
    kind: "page" as const,
    kicker: "League table",
    description: v.answer,
    priority: 60,
    searchText: `${v.title} ${v.seoTitle} ${v.view.area.name} league table councils`.toLowerCase()
  }));
  const chartsEntry = {
    href: "/charts/",
    title: "Charts to download",
    kind: "page" as const,
    kicker: "Charts",
    description: "Every league table chart as an image to download and share, each with its source.",
    priority: 60,
    searchText: "charts download images share league table cards"
  };

  // The illegal working table's 12 region and nation pages. Their words name the region, not
  // its councils, and they rank below the place and region pages, so a search for a place
  // lands on its place page. The 361 "either side" pages are left out for the same reason.
  const regionLeagueEntries = iwScopePages("group").map((p) => ({
    href: p.path,
    title: p.title,
    kind: "page" as const,
    kicker: "League table",
    description: p.description,
    priority: 60,
    searchText: `${p.title} ${p.name} illegal working penalties league table ranking councils region`.toLowerCase()
  }));

  return new Response(JSON.stringify([...entries, ...explainerEntries, ...tableEntries, ...viewEntries, ...regionLeagueEntries, chartsEntry, ...findingEntries]), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }
  });
};

