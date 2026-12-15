import type { APIRoute } from "astro";
import { getPublicSearchEntries } from "../lib/site-search";
import { getCollection } from "astro:content";
import { explainerPath, getExplainers } from "../lib/explainers";
import { getLeagueTables, tablePath } from "../lib/league-tables";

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

  return new Response(JSON.stringify([...entries, ...explainerEntries, ...tableEntries, ...findingEntries]), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }
  });
};

