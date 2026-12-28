/**
 * People held in custody in England and Wales by recorded nationality (scope label justice_context),
 * from src/data/live/prison-nationality.json, built by `npm run ingest:prisons`.
 *
 * These are people on one day: never add them to, divide them by or join them with conviction
 * occasions, and never set them beside asylum support or any count of asylum seekers. The counts
 * partly reflect how many people of each nationality live here, and how old they are.
 */
import { defineFigures, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import mart from "../data/live/prison-nationality.json";
import { formatLongDate } from "./headline-figures";

export const PRISONERS_PATH = "/foreign-prisoners-by-nationality/";
/** Rows below this are added together on the page; the Ministry's own table lists every one. */
export const LISTED_FROM = 10;
const CHART_ROWS = 10;

const int = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const pct = (part: number, whole: number) => `${((part / whole) * 100).toFixed(1)}%`;

export interface PrisonRow { region: string; nationality: string; all: number | null; men: number | null; women: number | null }
const rows = mart.nationalities as PrisonRow[];
const latest = mart.quarters.at(-1)!;
const yearAgo = mart.quarters[0];

export const prisonSource = {
  publisher: mart.source.publisher,
  title: mart.source.title,
  page: mart.source.page,
  pageUrl: mart.source.pageUrl,
  published: mart.source.published
};

export function prisonSummary() {
  const listed = rows.filter((r) => (r.all ?? 0) >= LISTED_FROM);
  const small = rows.filter((r) => r.all !== null && r.all < LISTED_FROM);
  return {
    asAt: mart.asAt,
    date: formatLongDate(mart.asAt),
    published: formatLongDate(mart.source.published),
    total: int(latest.all.all),
    british: int(latest.british.all),
    foreign: int(latest.foreign.all),
    notRecorded: int(latest.notRecorded.all),
    share: pct(latest.foreign.all, latest.all.all),
    shareKnown: pct(latest.foreign.all, latest.all.all - latest.notRecorded.all),
    yearAgoDate: formatLongDate(yearAgo.date),
    yearAgoForeign: int(yearAgo.foreign.all),
    direction: latest.foreign.all < yearAgo.foreign.all ? "down from" : latest.foreign.all > yearAgo.foreign.all ? "up from" : "the same as",
    custody: [
      { label: "Remand (awaiting trial or sentence)", foreign: int(latest.foreign.remand), british: int(latest.british.remand) },
      { label: "Sentenced", foreign: int(latest.foreign.sentenced), british: int(latest.british.sentenced) },
      { label: "Non-criminal", foreign: int(latest.foreign.nonCriminal), british: int(latest.british.nonCriminal) }
    ],
    /** Alphabetical, as the mart is written. */
    listed: listed.map((r) => ({ name: r.nationality, region: r.region, all: int(r.all!) })),
    smallCount: small.length,
    smallTotal: int(small.reduce((n, r) => n + r.all!, 0)),
    recorded: rows.length
  };
}

/** One nationality's row, by the name the Ministry prints ("Romanian"). Throws if it is not there. */
export function prisonRow(label: string) {
  const r = rows.find((x) => x.nationality === label);
  if (!r || r.all === null) throw new Error(`No prison population row for ${label}`);
  return { all: int(r.all), men: r.men === null ? null : int(r.men), women: r.women === null ? null : int(r.women) };
}

const kitSource = (table: string) => ({
  publisher: mart.source.publisher,
  title: `Offender management statistics quarterly, ${mart.source.title}`,
  table,
  edition: `published ${formatLongDate(mart.source.published)}`,
  url: mart.source.pageUrl,
  publicationDate: mart.source.published
});

/** The nationalities with the most people held: the Ministry's bulletin names the first five the same way. */
const largest = [...rows].sort((a, b) => (b.all ?? 0) - (a.all ?? 0) || a.nationality.localeCompare(b.nationality, "en-GB")).slice(0, CHART_ROWS);
export const largestNames = largest.map((r) => r.nationality);
export const largestKeys = largest.map((r) => `prison.${r.nationality}`);

export function prisonFigures(): FigureSet {
  const data: Record<string, unknown> = {
    "series.prison.foreign": {
      kind: "series", axis: "category", unit: "count",
      label: "Foreign nationals held in custody in England and Wales, by quarter end",
      name: "Foreign nationals held",
      points: mart.quarters.map((q) => ({ label: new Date(`${q.date}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }), value: q.foreign.all })),
      source: kitSource("Table 1.Q.9")
    }
  };
  for (const r of largest) {
    data[`prison.${r.nationality}`] = {
      kind: "value", unit: "count", dp: 0, value: r.all, name: r.nationality,
      label: `People recorded as ${r.nationality} held in custody, ${formatLongDate(mart.asAt)}`,
      display: { full: int(r.all!), round: int(r.all!), short: int(r.all!) },
      source: kitSource("Table 1.Q.12")
    };
  }
  return defineFigures(data);
}
