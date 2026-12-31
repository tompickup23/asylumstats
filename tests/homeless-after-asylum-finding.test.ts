import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  HOUSING_ENGLAND,
  HOUSING_SOURCES,
  getHousingPressure,
  leavingAsylumSupport,
  leavingAsylumSupportPrevious
} from "../src/lib/housing-pressure";
import { SHARE_FLOOR, homelessnessAfterAsylumSupportByCouncil } from "../src/lib/league-tables/homelessness";
import { MOVE_ON_PERIOD } from "../src/lib/official-figures";

/**
 * R744: the finding on households owed a homelessness duty after leaving Home Office
 * asylum accommodation quotes two named quarters. While the housing mart holds exactly
 * those quarters, every figure and table cell is recomputed from the mart here; once a
 * refresh moves the mart on, the finding describes editions the mart no longer holds and
 * the block is skipped (the dated-findings rule: a page right for its date is not an
 * error, and failing on it would park the refresh). No figure is typed in this file.
 */

const SLUG = "homeless-after-asylum-accommodation-apr-jun-2026";
const md = readFileSync(join(process.cwd(), "src/content/findings", `${SLUG}.md`), "utf8");
const body = md.slice(md.indexOf("---", 3) + 3);
const flat = body.replace(/\*\*/g, "").replace(/\s+/g, " ");
const fmt = (n: number) => n.toLocaleString("en-GB");
const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`;

const current = HOUSING_SOURCES.hclic.periodLabel === "April to June 2026";
const previous = HOUSING_SOURCES.hclicPrevious?.periodLabel === "January to March 2026";

describe.skipIf(!(current && previous))(`${SLUG}: figures match the mart for the quarters it names`, () => {
  const now = leavingAsylumSupport(HOUSING_ENGLAND)!;
  const before = leavingAsylumSupportPrevious(HOUSING_ENGLAND)!;

  it("reads the previous quarter from MHCLG's revised edition", () => {
    expect(HOUSING_SOURCES.hclicPrevious!.title).toMatch(/\(revised\)$/);
  });

  it("quotes England's totals, duties and shares for both quarters", () => {
    expect(md).toContain(`stat_value: "${fmt(now.leaving)}"`);
    expect(flat).toContain(`${fmt(now.leaving)} households in England were assessed by their council as homeless`);
    expect(flat).toMatch(/weighted to allow for councils whose data is missing/);
    expect(md).toMatch(new RegExp(`summary: "[^"]*${fmt(now.leaving)} households[^"]*recorded ${fmt(before.leaving)} \\(${pct1(before.share!)}\\), but the two quarters are not counted`));
    expect(flat).toContain(`That is ${pct1(now.share!)} of the ${fmt(now.owed)} households owed`);
    expect(flat).toContain(`the figure was ${fmt(before.leaving)}, ${pct1(before.share!)} of ${fmt(before.owed)}`);
    const fall = before.leaving - now.leaving;
    expect(flat).toContain(`so the gap of ${fmt(fall)} is not a like-for-like fall`);
    expect(body).toContain(
      `| January to March 2026 (revised) | ${fmt(before.prevention)} | ${fmt(before.relief)} | ${fmt(before.leaving)} | ${pct1(before.share!)} |`
    );
    expect(body).toContain(`| April to June 2026 | ${fmt(now.prevention)} | ${fmt(now.relief)} | ${fmt(now.leaving)} | ${pct1(now.share!)} |`);
    expect(flat).toContain(`${fmt(now.relief)} of ${fmt(now.leaving)} in April to June (${Math.round((now.relief / now.leaving) * 100)}%)`);
    expect(flat).toContain(`${fmt(before.relief)} of ${fmt(before.leaving)} in January to March (${Math.round((before.relief / before.leaving) * 100)}%)`);
  });

  it("recomputes every council row and the counts of councils", () => {
    const rows = [...body.matchAll(/^\| ([^|]+) \| ([\d,]+) \| ([\d.]+%) \| ([^|]+) \|$/gm)];
    expect(rows.length).toBe(20);
    const mart = JSON.parse(readFileSync(join(process.cwd(), "src/data/live/housing-pressure.json"), "utf8"));
    const byName = new Map(Object.entries(mart.areas).map(([code, area]: [string, any]) => [area.areaName, code]));
    let sum = 0;
    for (const [, name, count, share, prev] of rows) {
      const code = byName.get(name.trim());
      expect(code, name).toBeDefined();
      const area = getHousingPressure(code!)!;
      const a = leavingAsylumSupport(area)!;
      const b = leavingAsylumSupportPrevious(area);
      expect(count, name).toBe(fmt(a.leaving));
      expect(share, name).toBe(pct1(a.share!));
      expect(prev.trim(), name).toBe(b ? fmt(b.leaving) : area.previousQuarterDuties?.prevention.status === "not_submitted" ? "missing" : "not available");
      sum += a.leaving;
    }
    expect(flat).toContain(`The 20 councils below account for ${fmt(sum)} households`);

    const all = Object.keys(mart.areas).map((code) => leavingAsylumSupport(getHousingPressure(code)!));
    const published = all.filter((x): x is NonNullable<typeof x> => x !== null);
    const ranked = published.map((x) => x.leaving).sort((p, q) => q - p);
    expect(rows.map((r) => Number(r[2].replace(/,/g, "")))).toEqual(ranked.slice(0, 20));
    expect(flat).toContain(
      `${published.filter((x) => x.leaving > 0).length} of the ${all.length} English councils covered here recorded at least one`
    );
    expect(flat).toContain(`${published.filter((x) => x.leaving === 0).length} recorded none, and ${all.length - published.length} have no figures`);
  });
});

describe.skipIf(!(current && previous))(`${SLUG}: the highest shares match the table`, () => {
  it("names the councils with the highest share among those that owed at least the floor, in order", () => {
    const t = homelessnessAfterAsylumSupportByCouncil();
    const top = t.rows
      .filter((r) => typeof r.cells.share === "number" && (r.cells.owed as number) >= SHARE_FLOOR)
      .sort((a, b) => (b.cells.share as number) - (a.cells.share as number) || a.areaName.localeCompare(b.areaName))
      .slice(0, 4);
    const of = (r: (typeof top)[number]) => `${fmt(r.cells.leaving as number)} of ${fmt(r.cells.owed as number)}`;
    const share = (r: (typeof top)[number]) => `${(r.cells.share as number).toFixed(1)}%`;
    expect(top[2].cells.share).toBe(top[3].cells.share);
    expect(flat).toContain(
      `at least ${SHARE_FLOOR} households in the quarter, the share was highest in ${top[0].displayName} (${of(top[0])} households, ${share(top[0])}), ` +
        `then ${top[1].displayName} (${of(top[1])}, ${share(top[1])}), then ${top[2].displayName} (${of(top[2])}) and ${top[3].displayName} (${of(top[3])}), both ${share(top[2])}.`
    );
    expect(body).toContain(`](/tables/${t.slug}/)`);
  });
});

describe(`${SLUG}: the move on period is the one in official-figures.ts`, () => {
  const long = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const m = MOVE_ON_PERIOD;

  it("gives the statutory period and each change with its date, days and source", () => {
    expect(flat).toContain(`The law gives ${m.statutory.days} days.`);
    expect(flat).toContain(`and ${m.statutory.otherCasesDays} days in any other case (regulation 2(2) and (2A))`);
    expect(flat).toContain(`${long(m.pilotStart.date)}. A pilot began giving ${m.pilotStart.days} days`);
    expect(flat).toContain(`${long(m.pilotPausedForSingleAdults.date)}. The pilot was paused for single adults`);
    expect(flat).toContain(`${long(m.current.date)}. The pilot ended on ${long(m.current.pilotEnded).replace(/ \d{4}$/, "")}.`);
    expect(flat).toContain(`gets ${m.current.days} days from the day they are told of the decision, and at least ${m.current.minimumFromDiscontinuationLetterDays} days from the letter ending their support`);
    for (const entry of [m.pilotStart, m.pilotPausedForSingleAdults, m.current, m.mhclgOnTheCategory]) expect(body).toContain(`(${entry.url})`);
    expect(flat).toContain(`"${m.mhclgOnTheCategory.quote}"`);
  });

  it("does not say what the changes did to the numbers", () => {
    expect(flat).toMatch(/cannot show what any of these changes did to the numbers/);
  });
});

describe(`${SLUG}: says what it counts`, () => {
  it("says it is homelessness demand, not the housing register, lettings or people", () => {
    expect(flat).toMatch(/not the housing register, not social housing lettings, and not people/);
    expect(flat).toMatch(/Renters' Rights Act 2025/);
    expect(flat).toMatch(/England only/);
  });
});
