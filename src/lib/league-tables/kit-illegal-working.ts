/**
 * The illegal working penalties table as an Estate Kit league (league part, 0.9.0). The
 * site's own table (illegal-working.ts) stays the producer: every value, word and source
 * here is read from it, and nothing is recomputed but the ranks, which the kit works out
 * from the values. The check at the end stops the build if any rank the kit gives differs
 * from the rank the site publishes for that row (the "rank" column of the same table, also
 * in the CSV), so moving onto the kit cannot move a published position.
 *
 * Ranked by default on the last four lists, by count, as the site has always ranked it
 * (Tom's decision of 17 December 2026); the rate is a measure one tap away, given only
 * where a council has at least RATE_FLOOR named penalties in those lists.
 */
import { assertLeague, leaguePages, placings, type LeagueImageRule, type LeaguePage, type LeagueTableData, type Scope, type ScopeDecl } from "../../vendor/estate-kit/dist/src/league/index.js";
import { TITLE_LIMIT_PX, firstThatFits } from "../serp";
import { RATE_FLOOR, businessSitesSource } from "../illegal-working-figures";
import { penaltyPeriod } from "../illegal-working-data";
import { illegalWorkingPenaltiesByCouncil } from "./illegal-working";
import { tablePath } from "./shared";
import type { LeagueTable } from "./types";
import imageSets from "../../data/league-images.json";

export const IW_SCOPES: ScopeDecl[] = [{ kind: "all" }, { kind: "group", key: "region" }, { kind: "near", n: 5 }];

/** A source line closes with a full stop: the kit sets its "Source page" link straight after it. */
export const endStop = (line: string | undefined) => (line && !/[.!?]$/.test(line.trim()) ? `${line.trim()}.` : line);

const column = (table: LeagueTable, key: string) => {
  const c = table.columns.find((x) => x.key === key);
  if (!c) throw new Error(`kit-illegal-working: no ${key} column`);
  return c;
};

export function iwLeague(table: LeagueTable = illegalWorkingPenaltiesByCouncil()): LeagueTableData {
  const period = penaltyPeriod();
  const window = `${period.windowFrom} to ${period.windowTo}`;
  const latest = column(table, "latest");
  const rate = column(table, "rate");
  const named = column(table, "named");
  const value = column(table, "value");
  const s = table.source;
  const b = businessSitesSource;
  const data: LeagueTableData = {
    id: "iw",
    site: "asylumstats",
    unit: { one: "council", many: "councils" },
    counts:
      "Penalties the Home Office named for illegal working, placed in a council by the employer's published postcode. An employer named for two penalties counts twice. Named penalties are not all penalties.",
    rankBy: "latest",
    path: tablePath(table.slug),
    filters: [{ key: "region", label: "Region", all: "All regions and nations" }],
    columns: [
      { key: "latest", label: latest.label, short: latest.short, sub: latest.sub, kind: "count", priority: 1, noun: "named illegal working penalties", period: window, counts: latest.counts,
        // Share images draw this one sentence in place of counts (kit 0.9.2), so no image drops the caveat.
        cardCounts: `Penalties on the Home Office's named lists covering ${window}, placed by postcode; an employer named for two penalties counts twice.`,
        basis: latest.basis ?? { basis: "published" } },
      {
        key: "rate", label: rate.label, short: rate.short, sub: rate.sub, kind: "rate", decimals: 1, priority: 2,
        noun: "named penalties per 10,000 business sites", period: window, counts: rate.counts,
        basis: rate.basis ?? { basis: "published" }, source: "ons",
        nullReasons: { floor: rate.nullLabel ?? `Under ${RATE_FLOOR} named` }
      },
      { key: "named", label: named.label, short: named.short, sub: named.sub, kind: "count", priority: 2, noun: "named penalties since " + period.fromYear, period: `${period.from} to ${period.to}`, counts: named.counts, basis: named.basis ?? { basis: "published" } },
      // A count of pounds, printed as the site prints it (no £ in the cell; the heading says £).
      { key: "value", label: value.label, short: value.short, sub: value.sub, kind: "count", priority: 3, noun: "value of named penalties", period: `${period.from} to ${period.to}`, counts: value.counts, basis: value.basis ?? { basis: "published" } }
    ],
    rows: table.rows.map((r) => ({
      id: r.areaCode,
      name: r.displayName,
      href: r.href ?? undefined,
      groups: { region: r.regionName },
      alias: r.areaName !== r.displayName ? [r.areaName] : undefined,
      cells: { latest: r.cells.latest, rate: r.cells.rate, named: r.cells.named, value: r.cells.value },
      ...(r.cells.rate === null ? { why: { rate: "floor" } } : {})
    })),
    sources: [
      {
        id: "ho", publisher: s.publisher, title: s.title, table: s.table, edition: s.asAt,
        ...(s.published ? { published: s.published } : {}), url: s.url, licence: "Open Government Licence v3.0",
        ...(s.line ? { line: endStop(s.line) } : {}),
        short: `Home Office, named illegal working penalty lists to ${period.to}`
      },
      {
        id: "ons", publisher: b.publisher, title: b.title, table: b.table, edition: b.asAt, published: b.published, url: b.url, licence: b.licence,
        line: endStop(table.columnSources?.[0]?.line), short: `ONS business sites, ${b.table}`
      }
    ],
    limits: table.limits,
    csvUrl: table.csvPath ?? undefined
  };
  // The check: the kit's ranks on the default measure equal the site's, row by row.
  const kit = placings(data, data.rows, "latest");
  const differ = table.rows.filter((r) => kit.get(r.areaCode)?.rank !== r.cells.rank).map((r) => `${r.displayName}: kit ${kit.get(r.areaCode)?.rank}, published ${r.cells.rank}`);
  if (differ.length) throw new Error(`kit-illegal-working: ranks differ from the published ranks on ${differ.length} rows:\n${differ.join("\n")}`);
  return data;
}

/**
 * Share images (Tom's decisions of 17 December 2026): the first ten of all councils and of
 * each region, and for each council its own place and stat images. Never the bottom ten
 * (74 councils tie at none), and never an image naming a business: the rows are councils.
 * An image the data cannot fill honestly is skipped by the kit with its reason.
 *
 * Two sets, in src/data/league-images.json. The full set is 1,109 images; the deploy carries
 * the light set by default: top images (square and og) for all councils and each region, and
 * each council's place image in og only, which is its "either side" page's link preview. The
 * square place and stat images are for social posts: npm run league:images:social draws the
 * full set outside the deploy. LEAGUE_IMAGES=full puts the full set back in the build.
 */
export const IW_IMAGE_SETS = imageSets as { light: LeagueImageRule[]; full: LeagueImageRule[] };
export const IW_IMAGE_SET: "light" | "full" = process.env.LEAGUE_IMAGES === "full" ? "full" : "light";
export const IW_IMAGES: LeagueImageRule[] = IW_IMAGE_SETS[IW_IMAGE_SET];

let cached: { data: LeagueTableData; pages: LeaguePage[] } | undefined;
/** The league and every scope page, built once per build. */
export function iwLeaguePages(): { data: LeagueTableData; pages: LeaguePage[] } {
  if (!cached) {
    const data = iwLeague();
    assertLeague(data);
    cached = { data, pages: leaguePages(data, IW_SCOPES, { images: IW_IMAGES }) };
  }
  return cached;
}

/** The near page of a council ("this council and the councils either side"), if it is ranked. */
export function iwNearPath(areaCode: string): string | undefined {
  return iwLeaguePages().pages.find((p) => p.scope.kind === "near" && (p.scope as { focus?: string }).focus === areaCode)?.path;
}

/**
 * The `<title>` of a scope page, inside the 600px Google shows. The kit's own title stays as
 * the page's h1; its wording runs past the cut in a search result. Longest form first, the
 * council or region at the front. Only the longest names drop "named" to fit; the page itself
 * says the counts are named penalties. A title never says "issued" or "employers".
 */
export function iwScopeSearchTitle(scope: Pick<Scope, "kind" | "name">): string {
  const { name } = scope;
  const short = name.replace(/ and /g, " & ");
  return firstThatFits(
    scope.kind === "near"
      ? [
          `${name}: named illegal working penalties, nearby ranks`,
          `${name}: named illegal working penalties`,
          `${short}: named illegal working penalties`,
          `${short}: illegal working penalties`
        ]
      : [
          `Named illegal working penalties: ${name} councils`,
          `Named illegal working penalties: ${name}`,
          `${short}: illegal working penalties`
        ],
    TITLE_LIMIT_PX
  );
}

/**
 * The league's scope pages, all councils left out: the 12 region and nation pages ("group")
 * and the 361 "either side" pages ("near"). The sitemap and llms.txt list all 373; the
 * search index takes the regions only, so a search for a council lands on its place page.
 */
export function iwScopePages(kind?: "group" | "near"): { path: string; title: string; description: string; kind: "group" | "near"; name: string }[] {
  return iwLeaguePages()
    .pages.filter((p) => p.scope.kind !== "all" && (!kind || p.scope.kind === kind))
    .map((p) => ({ path: p.path, title: iwScopeSearchTitle(p.scope), description: p.description, kind: p.scope.kind as "group" | "near", name: p.scope.name }));
}
