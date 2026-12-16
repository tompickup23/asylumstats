/**
 * Area views of the league tables: one table, restricted to the councils of one region,
 * nation or ceremonial county. A view adds nothing to its parent but the filter, the area's
 * totals and the UK figures for reference. Rows are the parent's own row objects, so every
 * cell and every rank is the UK table's; nothing is re-ranked within the area.
 *
 * The page route, the CSV, the share cards, the sitemap, the search index and llms.txt
 * all read getLeagueTableViews(), the way they read getLeagueTables(), so a new area or a
 * new table is one entry here and none of them can disagree about which views exist.
 *
 * Only three tables have views, the ones where a local cut means something: people on
 * asylum support, people in contingency accommodation, and penalties on the Home Office's
 * named illegal working lists. The penalties views keep that table's scope label
 * (enforcement_context) and its copy rules: counts are penalties on the named lists, never
 * employers, and nothing links them to asylum.
 */
import { formatFindingDate } from "../finding-dates";
import { formatRatePer10k } from "../rate-format";
import { ordinal } from "../ordinal";
import { firstThatFits, shortPeriod, DESCRIPTION_FONT_PX, DESCRIPTION_LIMIT_PX } from "../serp";
import { countyForAreaCode } from "../county-directory";
import { countySlug } from "../ceremonial-counties";
import { PENALTY_TABLE_SLUG, penaltyPeriod } from "../illegal-working-data";
import { areas, n, tableCsvPath } from "./shared";
import { getLeagueTable } from "./index";
import type { LeagueRow, LeagueTable, ViewArea, ViewMeta, ViewTotal } from "./types";

/** Fewer councils than this and the page would be thin: no view is made. */
export const VIEW_MIN_COUNCILS = 4;

export const VIEW_TABLE_SLUGS = ["asylum-seekers-by-council", "asylum-hotels-by-council", PENALTY_TABLE_SLUG] as const;

export interface LeagueTableView extends LeagueTable {
  view: ViewMeta;
}

const slugify = countySlug;
/** Regions whose name takes "the" in a sentence. */
const THE = new Set(["North East", "North West", "East Midlands", "West Midlands", "South East", "South West", "East of England"]);
const NATIONS = new Set(["England", "Scotland", "Wales", "Northern Ireland"]);

interface AreaGroup {
  area: ViewArea;
  codes: Set<string>;
}

/** Every area with enough councils: regions, nations, then counties, no two with the same councils. */
function areaGroups(): AreaGroup[] {
  const list = areas();
  const bucket = (pick: (code: string, region: string, country: string) => string | null) => {
    const map = new Map<string, Set<string>>();
    for (const a of list) {
      const key = pick(a.areaCode, a.regionName, a.countryName);
      if (!key) continue;
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(a.areaCode);
    }
    return map;
  };
  const groups: AreaGroup[] = [];
  const seen = new Set<string>();
  const add = (kind: ViewArea["kind"], name: string, codes: Set<string>, placePath: string | null, slug = slugify(name)) => {
    const key = [...codes].sort().join(",");
    if (codes.size < VIEW_MIN_COUNCILS || seen.has(key) || groups.some((g) => g.area.slug === slug)) return;
    seen.add(key);
    const inName = THE.has(name) ? `the ${name}` : name;
    groups.push({ area: { kind, name, inName, slug, placePath }, codes });
  };
  for (const [name, codes] of [...bucket((_, region) => region)].sort(([a], [b]) => a.localeCompare(b))) {
    add(NATIONS.has(name) ? "nation" : "region", name, codes, `/places/regions/${slugify(name)}/`);
  }
  for (const [name, codes] of bucket((_, __, country) => country)) add("nation", name, codes, null);
  const regionSlugs = new Set(groups.map((g) => g.area.slug));
  for (const [name, codes] of [...bucket((code) => countyForAreaCode(code))].sort(([a], [b]) => a.localeCompare(b))) {
    // The West Midlands county is seven councils inside the West Midlands region.
    const clash = regionSlugs.has(slugify(name));
    add("county", clash ? `${name} county` : name, codes, `/places/counties/${slugify(name)}/`, clash ? `${slugify(name)}-county` : slugify(name));
  }
  return groups;
}

const sum = (rows: LeagueRow[], key: string) => rows.reduce((total, row) => total + ((row.cells[key] as number | null) ?? 0), 0);

/** The rows sharing the largest value, as "A" or "A and B", with the value; null when it is zero. */
function leadOf(rows: LeagueRow[], key: string) {
  const values = rows.map((r) => (r.cells[key] as number | null) ?? 0);
  const top = Math.max(...values);
  if (top <= 0) return null;
  const names = rows.filter((r) => r.cells[key] === top).map((r) => r.displayName);
  const joined = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  const rank = rows.find((r) => r.cells[key] === top)!.cells.rank as number;
  return { top, names, joined, rank };
}

const fitDescription = (candidates: string[]) => firstThatFits(candidates, DESCRIPTION_LIMIT_PX, DESCRIPTION_FONT_PX);

/** The copy each table's views use: title, search title, description, answer, figure. */
interface ViewCopy {
  title: string;
  seoTitle: string;
  seoDescription: string;
  answer: string;
  figure: string;
  figureLabel: string;
  summary: string;
}

function copyFor(parent: LeagueTable, area: ViewArea, rows: LeagueRow[], meta: Omit<ViewMeta, "area">): ViewCopy {
  const where = area.inName;
  const count = rows.length;
  const councils = `${count} councils`;
  const [total] = meta.totals;
  const rate = meta.rate;
  const lead = leadOf(rows, total.key);
  const leadLine = lead
    ? `${lead.joined} had the most, ${n(lead.top)} (${lead.names.length > 1 ? "joint " : ""}${ordinal(lead.rank)} of ${meta.ukCouncils} UK councils).`
    : "";
  const rateLine = rate && rate.area !== null && rate.uk !== null
    ? `, ${formatRatePer10k(rate.area)} per 10,000 residents against ${formatRatePer10k(rate.uk)} across the UK`
    : "";
  const ranksLine = "Ranks are UK ranks.";
  const when = formatFindingDate(parent.source.asAt);
  const period = shortPeriod(parent.source.asAt);

  if (parent.slug === "asylum-seekers-by-council") {
    return {
      title: `People on asylum support in ${where}, by council`,
      seoTitle: firstThatFits([
        `Asylum seekers in ${where} by council: ${councils} ranked (${period})`,
        `Asylum seekers in ${where} by council (${period})`,
        `Asylum seekers in ${where} by council`
      ]),
      seoDescription: fitDescription([
        `How many asylum seekers in ${area.name}? ${n(total.area)} people on asylum support across its ${councils} at ${when}${rateLine}.${lead ? ` ${lead.joined} had the most.` : ""} Home Office source.`,
        `How many asylum seekers in ${area.name}? ${n(total.area)} people on asylum support across its ${councils} at ${when}. Every council, Home Office source.`,
        `Asylum seekers in ${area.name}: ${n(total.area)} people on asylum support at ${when}.`
      ]),
      answer: `At ${when}, the ${councils} in ${where} had ${n(total.area)} people on asylum support between them${rateLine}. ${leadLine} ${ranksLine}`.replace(/\s+/g, " ").trim(),
      figure: n(total.area),
      figureLabel: `People on asylum support across the ${councils} in ${where}`,
      summary: `The ${councils} in ${where} by people on asylum support, with UK ranks.`
    };
  }
  if (parent.slug === "asylum-hotels-by-council") {
    const withAny = rows.filter((r) => ((r.cells.contingency as number | null) ?? 0) > 0).length;
    return {
      title: `People in asylum hotels and other contingency accommodation in ${where}, by council`,
      seoTitle: firstThatFits([
        `Asylum hotels in ${where} by council: contingency accommodation (${period})`,
        `Asylum hotels in ${where} by council (${period})`,
        `Asylum hotels in ${where} by council`
      ]),
      seoDescription: fitDescription([
        `Asylum hotels in ${area.name}: ${n(total.area)} people in contingency accommodation, which includes hotels, across its ${councils} at ${when}.${lead ? ` ${lead.joined} had the most.` : ""} Home Office source.`,
        `Asylum hotels in ${area.name}: ${n(total.area)} people in contingency accommodation, which includes hotels, at ${when}.`,
        `Asylum hotels in ${area.name}: ${n(total.area)} people in contingency accommodation at ${when}.`
      ]),
      answer: (total.area === 0
        ? `At ${when}, nobody was in contingency accommodation, the Home Office category that includes hotels, in any of the ${councils} in ${where}.`
        : `At ${when}, ${n(total.area)} people were in contingency accommodation, the Home Office category that includes hotels, across the ${councils} in ${where}${rateLine}. ${leadLine} ${withAny} of the ${count} had anyone in it. ${ranksLine}`
      ).replace(/\s+/g, " ").trim(),
      figure: n(total.area),
      figureLabel: `People in contingency accommodation across the ${councils} in ${where}`,
      summary: `The ${councils} in ${where} by people in contingency accommodation, which includes hotels, with UK ranks.`
    };
  }
  // Penalties on the Home Office's named lists: never employers, never linked to asylum.
  const period2 = penaltyPeriod();
  const window = `${period2.windowFrom} to ${period2.windowTo}`;
  const since = meta.totals.find((t) => t.key === "named")!;
  return {
    title: `Named illegal working penalties in ${where}, by council, ${period2.fromYear} to ${period2.to}`,
    seoTitle: firstThatFits([
      `Named illegal working penalties in ${where} by council (${period2.fromYear} to ${period2.to})`,
      `Named illegal working penalties in ${where} by council`,
      `Illegal working penalties in ${where} by council`
    ]),
    seoDescription: fitDescription([
      `Penalties on the Home Office's named illegal working lists in the ${councils} in ${where}: ${n(total.area)} in the four lists covering ${window}, ${n(since.area)} since ${period2.from}. Built from every named list.`,
      `Penalties on the Home Office's named illegal working lists in the ${councils} in ${where}: ${n(total.area)} in the last four lists. Built from every named list.`,
      `Penalties on the Home Office's named illegal working lists in ${where}: ${n(total.area)} in the last four lists, by council.`
    ]),
    answer: (
      `In the four lists covering ${window}, ${n(total.area)} penalties on the Home Office's named lists were placed in the ${councils} in ${where}, of ${n(total.uk)} placed in a UK council; an employer penalised more than once is counted each time. ` +
      `${leadLine} From ${period2.from} to ${period2.to}, ${n(since.area)} were placed there. ${ranksLine}`
    ).replace(/\s+/g, " ").trim(),
    figure: n(total.area),
    figureLabel: `Penalties on the named lists in the ${councils} in ${where}, ${window}`,
    summary: `The ${councils} in ${where} by penalties on the Home Office's named lists, with UK ranks.`
  };
}

/** The count columns each table's views total. The first is the one the table is ordered on. */
const TOTAL_KEYS: Record<string, string[]> = {
  "asylum-seekers-by-council": ["supported", "contingency"],
  "asylum-hotels-by-council": ["contingency", "supported"],
  [PENALTY_TABLE_SLUG]: ["latest", "named"]
};

/** People per 10,000 residents over a set of rows: their count over their summed population. */
function ratePer10k(rows: LeagueRow[], key: string): number | null {
  const population = new Map(areas().map((a) => [a.areaCode, a.population]));
  const people = sum(rows, key);
  const residents = rows.reduce((total, row) => total + (population.get(row.areaCode) ?? 0), 0);
  return residents > 0 ? (people / residents) * 10_000 : null;
}

/** People per 10,000 residents across every council in an asylum table; null for the penalties table. */
export function ukRatePer10k(parent: LeagueTable): number | null {
  if (parent.slug === PENALTY_TABLE_SLUG || !TOTAL_KEYS[parent.slug]) return null;
  return ratePer10k(parent.rows, TOTAL_KEYS[parent.slug][0]);
}

/** The UK totals a full table's figures strip shows, in the same shape as a view's. */
export function ukTotals(parent: LeagueTable): ViewTotal[] {
  return (TOTAL_KEYS[parent.slug] ?? []).map((key) => {
    const total = sum(parent.rows, key);
    return { key, label: parent.columns.find((c) => c.key === key)!.label, area: total, uk: total };
  });
}

export function buildView(parent: LeagueTable, group: AreaGroup): LeagueTableView {
  const rows = parent.rows.filter((row) => group.codes.has(row.areaCode));
  const totals: ViewTotal[] = TOTAL_KEYS[parent.slug].map((key) => ({
    key,
    label: parent.columns.find((c) => c.key === key)!.label,
    area: sum(rows, key),
    uk: sum(parent.rows, key)
  }));
  const isAsylum = parent.slug !== PENALTY_TABLE_SLUG;
  const meta: Omit<ViewMeta, "area"> = {
    parentSlug: parent.slug,
    parentTitle: parent.title,
    councils: rows.length,
    ukCouncils: parent.rows.length,
    totals,
    ...(isAsylum
      ? { rate: { key: totals[0].key, label: "Per 10,000 residents", area: ratePer10k(rows, totals[0].key), uk: ukRatePer10k(parent) } }
      : {})
  };
  const copy = copyFor(parent, group.area, rows, meta);
  const slug = `${parent.slug}/${group.area.slug}`;
  return {
    ...parent,
    ...copy,
    slug,
    rows,
    topCount: Math.min(parent.topCount, rows.length),
    related: [],
    csvPath: tableCsvPath(slug),
    view: { ...meta, area: group.area }
  };
}

let cache: LeagueTableView[] | null = null;

export function getLeagueTableViews(): LeagueTableView[] {
  if (cache) return cache;
  const groups = areaGroups();
  cache = VIEW_TABLE_SLUGS.flatMap((slug) => {
    const parent = getLeagueTable(slug);
    return parent ? groups.map((group) => buildView(parent, group)) : [];
  });
  return cache;
}

export function getLeagueTableView(slug: string): LeagueTableView | undefined {
  return getLeagueTableViews().find((view) => view.slug === slug);
}

/** A table's views, in area order. */
export function viewsOf(parentSlug: string): LeagueTableView[] {
  return getLeagueTableViews().filter((view) => view.view.parentSlug === parentSlug);
}

/** The same area on the other tables. */
export function siblingViews(view: LeagueTableView): LeagueTableView[] {
  return getLeagueTableViews().filter((other) => other.view.area.slug === view.view.area.slug && other.slug !== view.slug);
}

/** The views of one table that hold a council: its region or nation, and its county. */
export function viewsForCouncil(areaCode: string, parentSlug: string): LeagueTableView[] {
  return viewsOf(parentSlug).filter((view) => view.view.area.kind !== "nation" || view.view.area.name !== "England")
    .filter((view) => view.rows.some((row) => row.areaCode === areaCode));
}
