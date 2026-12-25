import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import asc from "../src/data/live/asc-dashboard.json";
import send from "../src/data/live/send-dashboard.json";
import localRouteLatest from "../src/data/live/local-route-latest.json";
import projections from "../src/data/live/ethnic-projections.json";
import { computePressureScore } from "../src/lib/pressure-index";

/**
 * The Blackpool finding's table against the synced social care and SEND files
 * and the Home Office local authority data. Each figure and rank is read out of the
 * table row and recomputed, so a refresh fails here, naming the row, until the prose
 * moves with it. No release figure is typed in this file.
 */

const md = readFileSync(join(process.cwd(), "src/content/findings/blackpool-worst-every-metric.md"), "utf8");
const BLACKPOOL = "E06000009";

const row = (label: string): string[] => {
  const line = md.split("\n").find((l) => l.startsWith(`| ${label}`));
  if (!line) throw new Error(`row "${label}" not found in the Blackpool table`);
  return line.split("|").slice(1, -1).map((c) => c.trim());
};

const ordinalNumber = (s: string) => Number(/^(\d+)(st|nd|rd|th) of ([\d,]+)/.exec(s)![1]);
const ofCount = (s: string) => Number(/ of ([\d,]+)/.exec(s)![1].replace(/,/g, ""));

/** Rank (1 = highest) of `code` among non-null values, and the count of values. */
function rankOf(values: Record<string, number | null | undefined>, code: string) {
  const own = values[code]!;
  const all = Object.values(values).filter((v): v is number => v != null);
  return { rank: all.filter((v) => v > own).length + 1, of: all.length };
}

const pick = <T,>(areas: Record<string, T>, f: (a: T) => number | null) =>
  Object.fromEntries(Object.entries(areas).map(([k, a]) => [k, f(a)]));

describe("Blackpool finding", () => {
  it("quotes social care spend per adult, its rank and England from the social care file", () => {
    const [, value, rank, england] = row("Adult social care");
    const areas = (asc as any).areas as Record<string, any>;
    expect(value).toBe(`£${areas[BLACKPOOL].grossSpendPerCapita}`);
    expect(england).toBe(`£${(asc as any).england.grossSpendPerCapita}`);
    const r = rankOf(pick(areas, (a) => a.grossSpendPerCapita), BLACKPOOL);
    expect([ordinalNumber(rank), ofCount(rank)]).toEqual([r.rank, r.of]);
  });

  it("quotes SEND growth, its rank and England from the SEND file", () => {
    const [, value, rank, england] = row("Growth in pupils with an EHC plan");
    const areas = (send as any).areas as Record<string, any>;
    expect(value).toBe(`+${areas[BLACKPOOL].fiveYearGrowthPct.toFixed(1)}%`);
    expect(england).toBe(`+${(send as any).england.fiveYearGrowthPct.toFixed(1)}%`);
    const r = rankOf(pick(areas, (a) => a.fiveYearGrowthPct), BLACKPOOL);
    expect([ordinalNumber(rank), ofCount(rank)]).toEqual([r.rank, r.of]);
  });

  it("quotes the asylum support rate and rank from the Home Office data", () => {
    const [, value, rank] = row("People on asylum support");
    const areas = (localRouteLatest as any).areas as Array<{ areaCode: string; supportedAsylumRate: number | null }>;
    const rates = Object.fromEntries(areas.map((a) => [a.areaCode, a.supportedAsylumRate ?? 0]));
    // Half-up to one decimal, as the place pages print it (16.45 reads 16.5).
    expect(Number(value)).toBe(Math.round(rates[BLACKPOOL] * 10) / 10);
    const r = rankOf(rates, BLACKPOOL);
    expect([ordinalNumber(rank), ofCount(rank)]).toEqual([r.rank, r.of]);
  });

  it("quotes the composite score and rank from the pressure index", () => {
    const m = /Blackpool scores ([\d.]+) and ranks (\d+)(?:st|nd|rd|th) of the ([\d,]+) English authorities/.exec(md.replace(/\s+/g, " "));
    expect(m).not.toBeNull();
    const areas = (localRouteLatest as any).areas as Array<{ areaCode: string; areaName: string; supportedAsylumRate: number | null }>;
    const all = areas.map((a) => a.supportedAsylumRate ?? 0);
    const ranked = areas
      .map((a) => computePressureScore(a.areaCode, a.areaName, a.supportedAsylumRate, all))
      .filter((s) => s.availableModules === 4)
      .sort((a, b) => b.compositeScore - a.compositeScore || a.areaName.localeCompare(b.areaName));
    const i = ranked.findIndex((s) => s.areaCode === BLACKPOOL);
    expect(Number(m![1])).toBe(ranked[i].compositeScore);
    expect(Number(m![2])).toBe(i + 1);
    expect(Number(m![3])).toBe(ranked.length);
  });
});

/**
 * The SEND finding's comparison with demographic change, recomputed from both files. It said
 * -0.04 across 123 authorities until 25 December 2026: five councils had no growth figure because
 * their area codes changed between DfE's two years, and two were held at no change.
 */
describe("SEND finding", () => {
  const text = readFileSync(join(process.cwd(), "src/content/findings/send-demand-demographic-areas.md"), "utf8")
    .split("\n").filter((l) => !l.startsWith(">")).join(" ").replace(/\*\*/g, "").replace(/\s+/g, " ");

  /** Ranks with ties sharing the mean rank. */
  const ranks = (v: number[]) => v.map((x) => v.filter((y) => y < x).length + (v.filter((y) => y === x).length + 1) / 2);
  const correlation = (a: number[], b: number[]) => {
    const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
    const [ma, mb] = [mean(a), mean(b)];
    const sum = (f: (i: number) => number) => a.reduce((s, _, i) => s + f(i), 0);
    return sum((i) => (a[i] - ma) * (b[i] - mb)) / Math.sqrt(sum((i) => (a[i] - ma) ** 2) * sum((i) => (b[i] - mb) ** 2));
  };

  it("quotes the rank correlation and the number of authorities as the two files give them", () => {
    const change: number[] = [], growth: number[] = [];
    for (const [code, a] of Object.entries((send as any).areas as Record<string, any>)) {
      const p = (projections as any).areas[code];
      if (a.fiveYearGrowthPct == null || !p) continue;
      change.push(p.current.groups.white_british - p.baseline.groups.white_british);
      growth.push(a.fiveYearGrowthPct);
    }
    const m = /Across the (\d+) unitary, metropolitan and London authorities with both figures, the rank correlation between five-year growth and the 2011 to 2021 change in the White British share is (-?[\d.]+)/.exec(text);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(growth.length);
    expect(Number(m![2])).toBe(Number(correlation(ranks(change), ranks(growth)).toFixed(2)));
  });
});
