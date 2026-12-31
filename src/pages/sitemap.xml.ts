import type { APIRoute } from "astro";
import { buildAbsoluteUrl, getIndexableSitePaths, getPublicPlaceAreas, buildPlacePath } from "../lib/site";
import { getCollection } from "astro:content";
import { ROUTES_RELEASE_DATE, newestDate } from "../lib/data-releases";
import { parseCorrections } from "../lib/corrections-parse";
import releases from "../data/site/releases.json";
import { explainerPath, getExplainers } from "../lib/explainers";
import { getLeagueTables, tablePath } from "../lib/league-tables";
import { placeLastmod, tableLastmod } from "../lib/page-lastmod";
import { iwScopePages } from "../lib/league-tables/kit-illegal-working";
import { PENALTY_TABLE_SLUG } from "../lib/illegal-working-data";
import { areaCostDateModified } from "../lib/area-cost-dataset";
import { CITATIONS } from "../lib/citations";
import { hubChangedOn } from "../lib/illegal-working-figures";
import { SECTION_CHANGED_ON as CONVICTIONS_CHANGED_ON } from "../lib/convictions-figures";
import { CONVICTIONS_HUB_PATH, CONVICTIONS_TABLE_PATH, NATIONALITY_PAGES, NATIONALITY_PAGES_ADDED, nationalityPagePath } from "../lib/convictions-section";
import { PRISONERS_PATH, prisonSource } from "../lib/prison-nationality";
import { NATIONALITIES_ADDED, NATIONALITIES_PATH, nationalityProfiles, nationalityRelease } from "../lib/nationality-pages";
import { ASYLUM_CRIME_ADDED, ASYLUM_CRIME_HUB_PATH } from "../lib/asylum-crime-register";
import { arrangeNews } from "../lib/research-sections";
import { findingModifiedDate } from "../lib/finding-dates";
import {
  editorialDateTime, explainerDateTime, newestDateTime, routesReleaseDateTime, ukDateTime,
  OFFICIAL_RELEASE_TIME
} from "../lib/page-dates";

export const prerender = true;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export const GET: APIRoute = async () => {
  const paths = getIndexableSitePaths();

  // lastmod where a real date exists, and nowhere else. A sitemap that stamps every URL
  // with today's date teaches a crawler that the dates mean nothing, which is worse than
  // having none: the point of lastmod is to tell it which of 471 pages is worth refetching,
  // and the trust decision is made once for the whole domain. Every date below is either
  // the publication date of a release the page renders or the date the piece itself was
  // written or revised. No build times. See src/lib/data-releases.ts.
  //
  // Each date carries a time and the UK offset for that day (src/lib/page-dates.ts): 09:30
  // for an official statistics release, the start of the day where only the day is known.
  // The same helper stamps the Article JSON-LD, so the two cannot disagree.
  //
  // changefreq and priority are deliberately absent: Google ignores both entirely.
  const lastmod = new Map<string, string>();

  // Every page whose figures come out of the Home Office quarterly release changed on the
  // day that release was published, and changes again on the next one. That is a real
  // per-record date rather than a build stamp: it comes from the fetch manifest, so it
  // only moves when the underlying data does. Pages built on data with no published
  // release date, and the editorial pages, are deliberately left without one.
  const tablePaths = ["/tables/", ...getLeagueTables().map((table) => tablePath(table.slug))];
  for (const path of tablePaths) if (!paths.includes(path)) paths.push(path);
  const routesChanged = routesReleaseDateTime(ROUTES_RELEASE_DATE);
  if (routesChanged) {
    const routeDriven = [
      "/places/", "/places/counties/", "/national/", "/regional/", "/compare/", "/routes/"
    ];
    for (const path of routeDriven) lastmod.set(path, routesChanged);
    lastmod.set("/tables/", routesChanged);
    for (const path of paths) {
      if (path.startsWith("/places/counties/") || path.startsWith("/places/regions/")) {
        lastmod.set(path, routesChanged);
      }
    }
  }

  // A league table or a place page changed when the newest of the sources it prints was
  // published: see src/lib/page-lastmod.ts.
  for (const table of getLeagueTables()) {
    const changed = tableLastmod(table);
    if (changed) lastmod.set(tablePath(table.slug), changed);
  }
  for (const area of getPublicPlaceAreas()) {
    const changed = placeLastmod(area);
    if (changed) lastmod.set(buildPlacePath(area), changed);
  }

  // The illegal working table's 373 scope pages (12 regions and nations, 361 "either side"
  // pages) show the same figures as the table, so they changed when it did.
  const penaltyTableChanged = lastmod.get(tablePath(PENALTY_TABLE_SLUG));
  for (const scope of iwScopePages()) {
    if (!paths.includes(scope.path)) paths.push(scope.path);
    if (penaltyTableChanged) lastmod.set(scope.path, penaltyTableChanged);
  }

  // The illegal working hub shows figures from six sources; it changes when the newest of
  // them was published.
  lastmod.set("/illegal-working/", ukDateTime(hubChangedOn(), "00:00"));

  // The convictions by nationality hub and table read one Ministry of Justice release (ad hoc,
  // not in the refresh job), so they changed when it was published.
  lastmod.set(CONVICTIONS_HUB_PATH, ukDateTime(CONVICTIONS_CHANGED_ON, "00:00"));
  lastmod.set(CONVICTIONS_TABLE_PATH, ukDateTime(CONVICTIONS_CHANGED_ON, "00:00"));
  for (const p of NATIONALITY_PAGES) lastmod.set(nationalityPagePath(p.slug), ukDateTime(NATIONALITY_PAGES_ADDED, "00:00"));
  // The asylum system by nationality: the hub and a page for each nationality at or above the
  // floor. They change when the Home Office release does, and not before the day they were added.
  const nationalitiesChanged = [NATIONALITIES_ADDED, nationalityRelease().published].sort().at(-1)!;
  for (const path of [NATIONALITIES_PATH, ...nationalityProfiles().map((p) => p.path)]) {
    if (!paths.includes(path)) paths.push(path);
    lastmod.set(path, ukDateTime(nationalitiesChanged, nationalitiesChanged === NATIONALITIES_ADDED ? "00:00" : OFFICIAL_RELEASE_TIME));
  }
  lastmod.set(ASYLUM_CRIME_HUB_PATH, ukDateTime(ASYLUM_CRIME_ADDED, "00:00"));
  lastmod.set(PRISONERS_PATH, ukDateTime(prisonSource.published, "00:00"));

  // /cost/ prices the Home Office count at published rates, so it changes when any of its
  // inputs is republished: the date its Dataset carries as dateModified.
  const costChanged = areaCostDateModified();
  // When the newest input is the routes release itself, it came out at 09:30.
  if (costChanged && paths.includes("/cost/")) {
    lastmod.set("/cost/", ukDateTime(costChanged, costChanged === ROUTES_RELEASE_DATE ? OFFICIAL_RELEASE_TIME : "00:00"));
  }

  // A superseded article declares another page canonical, so listing it here would ask
  // search engines to index a URL we have just told them is not the canonical one.
  const findings = (await getCollection("findings")).filter((f) => !f.data.superseded_by);
  // A withdrawn or draft finding is noindex, so it is not offered for indexing here either.
  for (const finding of findings.filter((f) => !f.data.withdrawn && !f.data.draft)) {
    const path = `/findings/${finding.id.replace(/\.md$/, "")}/`;
    paths.push(path);
    const changed = findingModifiedDate(finding.data);
    if (changed) lastmod.set(path, editorialDateTime(changed));
  }
  if (!paths.includes("/findings/")) paths.push("/findings/");

  // Each explainer changed on the day its source was published, which is what its
  // figures and its dateModified both say.
  const explainers = getExplainers();
  for (const explainer of explainers) {
    const path = explainerPath(explainer.slug);
    paths.push(path);
    lastmod.set(path, explainerDateTime(explainer));
  }
  if (!paths.includes("/explained/")) paths.push("/explained/");
  const newestExplainer = newestDateTime(...explainers.map(explainerDateTime));
  if (newestExplainer) lastmod.set("/explained/", newestExplainer);

  const newestFinding = newestDate(...findings.map((f) => f.data.updated ?? f.data.date));
  // /news/ lists the news pieces, so it changed when the newest of them did.
  const newestNews = newestDate(...arrangeNews(findings).map((f) => f.data.updated ?? f.data.date));
  if (newestNews && paths.includes("/news/")) lastmod.set("/news/", editorialDateTime(newestNews));
  // /findings/ lists the explainers under "Questions answered" as well as the findings.
  const findingsHubChanged = newestDateTime(newestFinding && editorialDateTime(newestFinding), newestExplainer);
  if (findingsHubChanged) lastmod.set("/findings/", findingsHubChanged);

  // The homepage carries the release KPIs and the newest research (the same "Latest"
  // helper as /findings/), so it changed on whichever is later.
  const homeChanged = newestDateTime(findingsHubChanged, routesChanged);
  if (homeChanged) lastmod.set("/", homeChanged);

  const newestRelease = newestDate(...releases.map((r) => r.date));
  if (newestRelease) lastmod.set("/releases/", editorialDateTime(newestRelease));

  // /cited-by/ changes when a citation is added or rechecked, and each record carries
  // both dates and prints the second.
  const newestCitation = newestDate(...CITATIONS.flatMap((c) => [c.datePublished, c.checked]));
  if (newestCitation && paths.includes("/cited-by/")) lastmod.set("/cited-by/", editorialDateTime(newestCitation));

  // /corrections/ collects every dated correction from two places, and this reads the same
  // two so the date cannot drift from the page: the inline "Correction, <date>." leads in
  // the findings, and the release-diary entries the page selects by title.
  const newestCorrection = newestDate(
    ...findings.flatMap((f) => parseCorrections(f.body ?? "").map((c) => c.date)),
    ...releases.filter((r) => /correction|withdraw|recalibrat/i.test(r.title)).map((r) => r.date)
  );
  if (newestCorrection) lastmod.set("/corrections/", editorialDateTime(newestCorrection));

  // Left without lastmod, because no honest date exists: /spending/, /entities/ and
  // /what-the-home-office-publishes/ read the Home Office transparency files, whose
  // manifest records no publication date and whose mart generatedAt moves on every run
  // whether or not a figure changed; /methodology/, /sources/, /glossary/ and /about/ are
  // prose with no recorded revision date.

  const urlEntries = paths
    .map((path) => {
      const changed = lastmod.get(path);
      return (
        `  <url>\n    <loc>${escapeXml(buildAbsoluteUrl(path))}</loc>` +
        (changed ? `\n    <lastmod>${escapeXml(changed)}</lastmod>` : "") +
        `\n  </url>`
      );
    })
    .join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries}\n</urlset>\n`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8"
      }
    }
  );
};
