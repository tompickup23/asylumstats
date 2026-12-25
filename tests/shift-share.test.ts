/**
 * The shift-share decomposition on every place page must be computed from the
 * Census fields beside it. Until October 2026 the 2011 totals were all zero
 * and scripts/model/compute_shift_share.mjs fell back to a typed 80%, so every
 * page published a national effect of -6.4pp that the data did not support.
 * Nothing here pins a figure: each check recomputes from the file.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import rawProjections from "../src/data/live/ethnic-projections.json";
import rawSchoolTrend from "../src/data/live/school-fertility-proxy.json";
import { RETIRED_AREA_CODES } from "../src/lib/ethnic-projections";

interface Point {
  year: number;
  total_population: number;
  groups: Record<string, number>;
  groups_absolute?: Record<string, number>;
  census_groups?: Record<string, number>;
}
interface Area {
  areaName: string;
  baseline: Point;
  current: Point;
  shiftShare?: {
    totalChangePp: number;
    nationalEffectPp: number;
    structuralEffectPp: number;
    localEffectPp: number;
    dominantDriver: string;
  };
}

const areas = (rawProjections as unknown as { areas: Record<string, Area> }).areas;
// Barnsley and Sheffield are filed under two codes here; each authority counts once.
const compared = Object.entries(areas).filter(
  ([code, a]) => a.baseline.year !== a.current.year && !RETIRED_AREA_CODES.has(code)
);

/** White British share of the compared areas added together, at one census. */
function nationalShare(census: "baseline" | "current"): number {
  let whiteBritish = 0, residents = 0;
  for (const [, a] of compared) {
    whiteBritish += a[census].groups_absolute?.white_british ?? 0;
    residents += a[census].total_population;
  }
  return (whiteBritish / residents) * 100;
}
const nationalChange = () => nationalShare("current") - nationalShare("baseline");

describe("shift-share decomposition", () => {
  it("covers every area with a 2011 baseline", () => {
    const missing = compared.filter(([, a]) => !a.shiftShare).map(([c, a]) => `${c} ${a.areaName}`);
    expect(missing).toEqual([]);
  });

  it("uses the national change computed from the file's own Census counts", () => {
    const expected = Math.round(nationalChange() * 10) / 10;
    const wrong = compared
      .filter(([, a]) => a.shiftShare && a.shiftShare.nationalEffectPp !== expected)
      .map(([c, a]) => `${c} ${a.areaName}: ${a.shiftShare!.nationalEffectPp}`);
    expect(wrong.length, `national effect should be ${expected}pp; first: ${wrong.slice(0, 5).join("; ")}`).toBe(0);
  });

  it("has a total change equal to the 2011 to 2021 White British change shown on the page", () => {
    const wrong = compared
      .filter(([, a]) => a.shiftShare)
      .filter(([, a]) => {
        // The page's 2021 point is TS021 as published (census_groups) where the file has it.
        const change = (a.current.census_groups ?? a.current.groups).white_british - a.baseline.groups.white_british;
        return Math.abs(a.shiftShare!.totalChangePp - change) > 0.051;
      })
      .map(([c, a]) => `${c} ${a.areaName}: ${a.shiftShare!.totalChangePp}`);
    expect(wrong).toEqual([]);
  });

  it("has three components that add up to the total, within rounding", () => {
    const wrong = compared
      .filter(([, a]) => a.shiftShare)
      .filter(([, a]) => {
        const s = a.shiftShare!;
        return Math.abs(s.nationalEffectPp + s.structuralEffectPp + s.localEffectPp - s.totalChangePp) > 0.151;
      })
      .map(([c, a]) => `${c} ${a.areaName}`);
    expect(wrong).toEqual([]);
  });

  it("stores the label the page prints: the largest component in the direction of the change", () => {
    const label = (s: NonNullable<Area["shiftShare"]>) => {
      const parts: Array<[string, number]> = [
        ["national trend", s.nationalEffectPp],
        ["composition adjustment", s.structuralEffectPp],
        ["local residual", s.localEffectPp]
      ];
      const largest = (sign: number) => {
        const side = parts.filter(([, v]) => Math.sign(v) === sign);
        const size = Math.max(0, ...side.map(([, v]) => Math.abs(v)));
        return { size, names: side.filter(([, v]) => Math.abs(v) === size).map(([name]) => name) };
      };
      const [withIt, against] = [largest(Math.sign(s.totalChangePp)), largest(-Math.sign(s.totalChangePp))];
      return withIt.names.join(" and ") + (withIt.names.length > 1 ? ", equally" : "") +
        (against.size >= withIt.size ? `, offset by ${against.names[0]}` : "");
    };
    const wrong = compared.filter(([, a]) => a.shiftShare!.dominantDriver !== label(a.shiftShare!));
    expect(wrong.map(([c, a]) => `${c} ${a.areaName}: ${a.shiftShare!.dominantDriver}`)).toEqual([]);
  });
});

/**
 * Two of the components were called "Age structure" and "Local migration" here until
 * 25 December 2026, and the finding said Burnley would have changed almost as much "with
 * zero local migration". The calculation reads White British shares and nothing else, so it
 * cannot show either. UK Demographics withdrew the same words in October; this site had not.
 */
const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
const finding = read("src/content/findings/shift-share-what-drives-change.md");
/** The finding without its dated notices, which have to quote what they withdraw. */
const current = finding.replace(/^> .*$/gm, "").replace(/\*\*/g, "").replace(/\s+/g, " ");

describe("the shift-share finding", () => {
  // From the census counts, before any rounding, as the finding says it is.
  const share = (p: Point) => (p.groups_absolute!.white_british / p.total_population) * 100;
  const [start, end, national] = [nationalShare("baseline"), nationalShare("current"), nationalChange()];
  const rows = compared.map(([, a]) => {
    const [from, to] = [share(a.baseline), share(a.current)];
    const adjustment = (from - start) * (national / start);
    return { name: a.areaName, from, to, change: to - from, adjustment, residual: to - from - national - adjustment };
  });

  it("prints Burnley's split and the national shares the counts give", () => {
    const b = rows.find((r) => r.name === "Burnley")!;
    const pct = (part: number) => `${((part / b.change) * 100).toFixed(0)}%`;
    const points = (n: number) => `${n.toFixed(1)} percentage points`;
    for (const text of [
      `fell from ${b.from.toFixed(1)}% to ${b.to.toFixed(1)}% between the 2011 and 2021 censuses, a fall of ${points(-b.change)}`,
      `the ${rows.length} local authorities in England and Wales together it fell from ${start.toFixed(1)}% to ${end.toFixed(1)}%`,
      `National trend: ${points(national)} (${pct(national)} of the total change)`,
      `Composition adjustment: ${points(b.adjustment)} (${pct(b.adjustment)})`,
      `Local residual: ${points(b.residual)} (${pct(b.residual)})`,
      `stat_value: "${pct(national)}"`,
      `In Burnley the national component is ${pct(national)} of the fall`,
      `share fell ${(-b.change).toFixed(1)} points, 2011 to 2021. The national trend equals ${pct(national)} of that`
    ]) expect(current).toContain(text);
  });

  it("counts the areas by their largest component, and names the one that ties", () => {
    const size = (n: number) => Math.abs(n).toFixed(2);
    const tied = rows.filter((r) => size(r.residual) === size(national));
    const led = rows.filter((r) => !tied.includes(r) && Math.abs(r.residual) > Math.abs(national));
    const more = led.filter((r) => r.change < national).map((r) => r.name);
    const less = led.filter((r) => r.change > national).map((r) => r.name);
    expect(rows.every((r) => Math.abs(r.adjustment) < Math.abs(national))).toBe(true);
    expect(tied.map((r) => r.name)).toEqual(["Peterborough"]);
    for (const text of [
      `largest of the three components in ${rows.length - led.length - tied.length} of the ${rows.length} areas`,
      `The local residual is the largest in ${led.length}. In Peterborough the two are equal to two decimal places, at -${size(national)} points each`,
      `In ${more.length} of the ${led.length} the White British share fell by more than the national trend`,
      `In the other ${less.length}, among them the Isle of Anglesey and Torridge, it fell by less`
    ]) expect(current).toContain(text);
    expect(more).toEqual(expect.arrayContaining(["Barking and Dagenham", "Hillingdon", "Luton", "Slough", "Watford", "Cambridge"]));
    expect(less).toEqual(expect.arrayContaining(["Isle of Anglesey", "Torridge"]));
  });

  it("carries the dated correction, and names no cause outside it", () => {
    expect(finding).toMatch(/^> \*\*Correction, 25 December 2026\.\*\*/m);
    expect(finding).toContain("zero local migration");
    expect(current).not.toMatch(/local (im)?migration|age structure|really driving|what drives|not mainly about Burnley/i);
    expect(current).toContain("uses no data on age or migration");
  });
});

describe("the labels on place pages and in the glossary", () => {
  const place = read("src/pages/places/[slug].astro");
  const chart = read("src/components/ShiftShareChart.astro").split("---")[2];
  const entry = read("src/pages/glossary.astro").split("\n").find((line) => line.includes('slug: "shift-share"'))!;

  it("name the components and no cause", () => {
    for (const label of ["National trend", "Composition adjustment", "Local residual"]) expect(chart).toContain(`>${label}<`);
    expect(chart).not.toMatch(/\bage\b|migration|>\s*why\b/i);
    // migrationProfile is the data file's guess at a cause ("ethnic change is migration-driven"),
    // made from Census 2021 shares, not from any data on migration. Pages printed it above this chart
    // until 25 December 2026.
    expect(place).not.toMatch(/dominant driver:|Franklin|migrationProfile/i);
    expect(entry).not.toMatch(/age\/composition|driving change/i);
    expect(entry).toContain("does not show what caused the change");
  });

  it("call the school figure a share of primary pupils, over the years the file holds", () => {
    expect(place).not.toMatch(/fertility proxy|10-year school trend|demographic wave|accelerating/i);
    const trends = Object.values((rawSchoolTrend as unknown as {
      areas: Record<string, { wbiTrend: Array<{ year: string; wbiPct: number }>; annualWbiChangePp: number }>;
    }).areas);
    // Not every council has ten school years, so the page reads the period from the series.
    expect(new Set(trends.map((t) => t.wbiTrend.length)).size).toBeGreaterThan(1);
    for (const { wbiTrend, annualWbiChangePp } of trends) {
      const [first, last] = [wbiTrend[0], wbiTrend[wbiTrend.length - 1]];
      const years = Number(last.year.slice(0, 4)) - Number(first.year.slice(0, 4));
      expect(Math.abs((last.wbiPct - first.wbiPct) / years - annualWbiChangePp)).toBeLessThan(0.0051);
    }
  });
});
