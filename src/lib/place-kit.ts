/**
 * Figure records for the Estate Kit forms on place, compare, county and region pages: the
 * quarter-end support series (kit Line) and a place's value within every UK council (kit
 * PositionStrip). Nothing is typed here: values come from the live marts, and each record
 * carries the source the mart itself records.
 *
 * Two sources, kept apart:
 * - the latest snapshot (count, rate, contingency) is Home Office table Reg_02, from the held
 *   release in local-route-releases.json;
 * - the quarterly series is the North West RSMP workbook series (sheet "Supported"), which
 *   republishes Home Office quarter-end counts; its title, date and link are read from
 *   regional-source-watch.json.
 */
import { defineFigures, type FigureSet, type Source } from "../vendor/estate-kit/dist/src/index.js";
import regionalSourceWatch from "../data/live/regional-source-watch.json";
import { getAreaTrendSummary } from "./area-series";
import { formatFindingDate } from "./finding-dates";
import { heldReleases } from "./release-change";
import { loadLocalRouteLatest } from "./route-data";
import { formatRatePer10k } from "./rate-format";

/** The latest Home Office local authority table, as a kit source. */
export function reg02Source(): Source {
  const [release] = heldReleases();
  if (!release) throw new Error("No Home Office release is held.");
  return {
    id: "ho-reg-02",
    publisher: "Home Office",
    title: release.release,
    table: `regional and local authority dataset, table ${release.table}`,
    edition: `published ${formatFindingDate(release.releaseDate)}`,
    url: release.releasePage,
    publicationDate: release.releaseDate
  };
}

/** The workbook the quarterly series is read from, as a kit source. */
export function supportSeriesSource(): Source {
  const series = regionalSourceWatch.nwrsmp.supportedSeries;
  return {
    id: "nwrsmp-supported",
    publisher: "North West RSMP",
    title: series.primaryWorkbookTitle,
    table: "sheet Supported, Home Office quarter-end counts",
    edition: `published ${formatFindingDate(series.primaryWorkbookPublishedAt)}`,
    url: series.primaryWorkbookUrl,
    publicationDate: series.primaryWorkbookPublishedAt
  };
}

export const supportTrendKey = (areaCode: string) => `support-${areaCode}`;

/** One series per area that has one, keyed supportTrendKey(code). Areas without a series are left out. */
export function supportTrendFigures(areaCodes: string[]): FigureSet {
  const source = supportSeriesSource();
  const records: Record<string, unknown> = {};
  for (const code of areaCodes) {
    const trend = getAreaTrendSummary(code);
    if (!trend) continue;
    records[supportTrendKey(code)] = {
      kind: "series",
      axis: "time",
      label: `People on asylum support in ${trend.areaName} at each quarter end`,
      name: trend.areaName,
      unit: "count",
      source,
      points: trend.points.map((point) => ({ label: point.periodEnd, value: point.value }))
    };
  }
  return defineFigures(records);
}

export const BENCHMARKS = [
  {
    id: "supported",
    title: "Supported asylum count",
    label: "People on asylum support",
    basis: "people on Home Office asylum support living in the area at the snapshot date",
    unit: "count"
  },
  {
    id: "rate",
    title: "Supported asylum rate",
    label: "People on asylum support per 10,000 residents",
    basis: "people on asylum support per 10,000 residents, worked out from the count and the population in the same table",
    unit: "rate"
  },
  {
    id: "contingency",
    title: "Contingency accommodation",
    label: "People in contingency accommodation, a category that includes hotels",
    basis: "people on asylum support housed in contingency accommodation at the snapshot date",
    unit: "count"
  }
] as const;

export type BenchmarkId = (typeof BENCHMARKS)[number]["id"];
export const BENCHMARK_CLASS = "UK councils";
export const benchmarkValueKey = (id: BenchmarkId, areaCode: string) => `${id}-${areaCode}`;
export const benchmarkClassKey = (id: BenchmarkId) => `${id}-all`;

let benchmarkSet: FigureSet | null = null;

/**
 * Every council's value and the class each sits in, for the three strips. A council with no
 * published population has no rate, so it has no rate figure and is not in the rate class.
 */
export function benchmarkFigures(): FigureSet {
  if (benchmarkSet) return benchmarkSet;
  const source = reg02Source();
  const areas = loadLocalRouteLatest().areas;
  const read = {
    supported: (area: (typeof areas)[number]) => area.supportedAsylum as number | null,
    rate: (area: (typeof areas)[number]) => area.supportedAsylumRate as number | null,
    contingency: (area: (typeof areas)[number]) => area.contingencyAccommodation as number | null
  };
  const show = (id: BenchmarkId, value: number) => (id === "rate" ? formatRatePer10k(value) : value.toLocaleString());
  const records: Record<string, unknown> = {};
  for (const benchmark of BENCHMARKS) {
    const members = areas.filter((area) => typeof read[benchmark.id](area) === "number");
    const dp = benchmark.id === "rate" ? 1 : 0;
    records[benchmarkClassKey(benchmark.id)] = {
      kind: "series",
      axis: "category",
      label: benchmark.label,
      unit: benchmark.unit,
      dp,
      source,
      points: members.map((area) => {
        const value = read[benchmark.id](area) as number;
        return { label: area.areaCode, value, display: { full: show(benchmark.id, value) } };
      })
    };
    for (const area of members) {
      const value = read[benchmark.id](area) as number;
      records[benchmarkValueKey(benchmark.id, area.areaCode)] = {
        kind: "value",
        label: benchmark.label,
        name: area.areaName,
        unit: benchmark.unit,
        dp,
        value,
        display: { full: show(benchmark.id, value) },
        source
      };
    }
  }
  benchmarkSet = defineFigures(records);
  return benchmarkSet;
}

/** True where the area has a figure for the strip (false only for a rate with no published population). */
export function hasBenchmark(id: BenchmarkId, areaCode: string): boolean {
  return benchmarkFigures().keys().includes(benchmarkValueKey(id, areaCode));
}
