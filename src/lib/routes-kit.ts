/**
 * Figure records for the Estate Kit Line charts on /routes/. Each series is read from
 * route-dashboard.json as the page read it before, and carries the sheet the routes and
 * tribunals transforms read it from (scripts/transform/transform-routes.mjs and
 * transform-tribunals.mjs), the release and its date from the payload's own source registry.
 * A chart whose source is not in the registry is not built, so a chart cannot credit a
 * release the transform has dropped.
 */
import { defineFigures, type FigureSet, type Source } from "../vendor/estate-kit/dist/src/index.js";
import { loadRouteDashboard } from "./route-data";

interface RegistryEntry { source_id: string; source_url: string; release_date?: string; period_label?: string }
interface Point { periodLabel: string; periodEnd: string | null; value: number }

const dashboard = loadRouteDashboard();
const registry = new Map((dashboard.sources as unknown as RegistryEntry[]).map((entry) => [entry.source_id, entry]));

/** Publisher, dataset and sheet for each registry id a chart uses. */
const SHEETS: Record<string, { publisher: string; dataset: string; title: (entry: RegistryEntry) => string }> = {
  asylum_claims: { publisher: "Home Office", dataset: "asylum claims", title: homeOfficeTitle },
  asylum_initial_decisions: { publisher: "Home Office", dataset: "asylum initial decisions", title: homeOfficeTitle },
  asylum_awaiting_decision: { publisher: "Home Office", dataset: "asylum work in progress", title: homeOfficeTitle },
  asylum_outcome_analysis: { publisher: "Home Office", dataset: "asylum outcome analysis", title: homeOfficeTitle },
  asylum_support: { publisher: "Home Office", dataset: "asylum support", title: homeOfficeTitle },
  returns: { publisher: "Home Office", dataset: "returns", title: homeOfficeTitle },
  moj_tribunals: { publisher: "Ministry of Justice", dataset: "tribunal statistics quarterly, main tables", title: () => dashboard.nationalSystemDynamics.postDecisionPath.appeals.sourceLabel }
};

function homeOfficeTitle(entry: RegistryEntry): string {
  if (!entry.period_label) throw new Error(`routes-kit: ${entry.source_id} has no period label`);
  return `Immigration system statistics, ${entry.period_label.replace(/^Year/, "year")}`;
}

function sourceFor(sourceId: string, registryId: string, table: string): Source | null {
  const entry = registry.get(registryId);
  if (!entry) return null;
  const sheet = SHEETS[sourceId];
  const released = entry.release_date
    ? new Date(entry.release_date).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
    : null;
  return {
    publisher: sheet.publisher,
    title: sheet.title(entry),
    table: `${sheet.dataset}, table ${table}`,
    edition: released ? `released ${released}` : "release date not recorded",
    url: entry.source_url
  };
}

export type RouteLineKey =
  | "claims" | "initialDecisions" | "awaitingInitialDecision" | "supportedAsylum"
  | "initialGrantRate" | "latestGrantRate" | "tribunalReceipts" | "tribunalOpenCaseload" | "returnsTotal";

let set: FigureSet | null = null;
let built: Set<string> = new Set();

/** The set, with one series for every chart whose source resolved. */
export function routeLineFigures(): FigureSet {
  if (set) return set;
  const dynamics = dashboard.nationalSystemDynamics;
  const post = dynamics.postDecisionPath;
  const records: Record<string, unknown> = {};
  const add = (
    key: RouteLineKey, points: Point[] | undefined, label: string, name: string,
    source: Source | null, options: { unit?: "count" | "percent"; axis?: "time" | "category" } = {}
  ) => {
    if (!source || !points || points.length < 2) return;
    const unit = options.unit ?? "count";
    const axis = options.axis ?? "time";
    if (axis === "time" && points.some((point) => !point.periodEnd)) return;
    records[key] = {
      kind: "series", axis, label, name, unit, source,
      ...(unit === "percent" ? { dp: 1 } : {}),
      points: points.map((point) => ({
        label: axis === "time" ? (point.periodEnd as string) : point.periodLabel,
        value: point.value,
        // The words the old chart printed, so no figure changes with the form.
        display: { full: unit === "percent" ? `${point.value.toLocaleString()}%` : point.value.toLocaleString() }
      }))
    };
  };
  add("claims", dynamics.flowSeries.claims, "Asylum claims in each quarter, by quarter end", "Claims", sourceFor("asylum_claims", "asylum_claims", "Asy_D01"));
  add("initialDecisions", dynamics.flowSeries.initialDecisions, "Initial decisions on asylum claims in each quarter, by quarter end", "Initial decisions", sourceFor("asylum_initial_decisions", "asylum_outcome_analysis", "Asy_D02"));
  add("awaitingInitialDecision", dynamics.stockSeries.awaitingInitialDecision, "People awaiting an initial asylum decision at each quarter end", "Awaiting", sourceFor("asylum_awaiting_decision", "asylum_awaiting_decision", "Asy_D03"));
  add("supportedAsylum", dynamics.stockSeries.supportedAsylum, "People on asylum support at each quarter end", "On support", sourceFor("asylum_support", "asylum_support", "Asy_D09"));
  add("initialGrantRate", dynamics.outcomeRateSeries.initialGrantRate, "Grant rate at initial decision, by year of claim", "Initial", sourceFor("asylum_outcome_analysis", "asylum_outcome_analysis", "Asy_D04"), { unit: "percent", axis: "category" });
  add("latestGrantRate", dynamics.outcomeRateSeries.latestGrantRate, "Grant rate at latest outcome, by year of claim", "Latest", sourceFor("asylum_outcome_analysis", "asylum_outcome_analysis", "Asy_D04"), { unit: "percent", axis: "category" });
  add("tribunalReceipts", post.appeals.series.receipts, "Appeals received by the First-tier Tribunal, Immigration and Asylum Chamber, in each quarter, by quarter end", "Received", sourceFor("moj_tribunals", "moj_tribunals", "FIA_1"));
  add("tribunalOpenCaseload", post.appeals.series.openCaseload, "Appeals open at the First-tier Tribunal, Immigration and Asylum Chamber, at each quarter end", "Open", sourceFor("moj_tribunals", "moj_tribunals", "FIA_4"));
  add("returnsTotal", post.returns.series.total, "Returns from the UK in each quarter, by quarter end", "Returns", sourceFor("returns", "returns", "Ret_D01"));
  built = new Set(Object.keys(records));
  set = defineFigures(records);
  return set;
}

/** True where the chart's series was built: its source resolved and it has two or more points. */
export function hasRouteLine(key: RouteLineKey): boolean {
  routeLineFigures();
  return built.has(key);
}
