import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import validation from "../src/data/live/newethpop-validation.json";

/**
 * NEWETHPOP against Census 2021, corrected 25 December 2026.
 *
 * The page said the projection was too high in 282 of 296 areas, by 3.95 points on
 * average. Our script had mapped the Black groups to codes NEWETHPOP's file does not use,
 * so all three fell out of every total, and it set a group that also counts White Irish
 * and Gypsy or Irish Traveller against White British alone. These tests rebuild the
 * printed figures from the area rows, and fail if the old figures or the claims withdrawn
 * with them come back.
 */
const path = (p: string) => join(process.cwd(), p);
const finding = readFileSync(path("src/content/findings/newethpop-validation-2021.md"), "utf8");
const [, frontmatter, body] = finding.split(/^---$/m);
/** Notices removed: a dated correction has to be able to quote what it corrects. */
const published = `${frontmatter}\n${body.replace(/^>.*$/gm, "")}`;

const areas = Object.values(validation.units).map((u) => {
  const c = u.census2021;
  const projected = (u.predictedGroups.WBI / Object.values(u.predictedGroups).reduce((a, b) => a + b, 0)) * 100;
  const actual = ((c.whiteBritish + c.whiteIrish + c.gypsyIrishTraveller) / c.total) * 100;
  return { ...u, projected, actual, error: projected - actual };
});
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const within = (points: number) => areas.filter((a) => Math.abs(a.error) <= points).length;

describe("NEWETHPOP against Census 2021", () => {
  it("counts the three Black groups in every area, and like is set against like", () => {
    for (const a of areas) {
      const { BLA, BLC, OBL } = a.predictedGroups;
      expect(BLA + BLC + OBL, a.areaName).toBeGreaterThan(0);
      expect(Math.abs(a.projected - a.predictedWBI), a.areaName).toBeLessThan(0.01);
      expect(Math.abs(a.actual - a.actualWBI), a.areaName).toBeLessThan(0.001);
    }
    expect(new Set(areas.flatMap((a) => a.members)).size).toBe(validation.summary.councilsCovered);
  });

  it("prints the figures the area rows give", () => {
    const over = areas.filter((a) => a.error > 0).length;
    const share = (n: number) => `${Math.round((n / areas.length) * 100)}%`;
    const mae = mean(areas.map((a) => Math.abs(a.error))).toFixed(2);
    const rmse = Math.sqrt(mean(areas.map((a) => a.error ** 2))).toFixed(2);

    expect(frontmatter).toContain(`stat_value: "${mae}pp"`);
    expect(frontmatter).toMatch(new RegExp(`^headline: .*White British and Irish share.*${share(over)} of areas`, "m"));
    for (const field of ["summary", "seo_description"]) {
      expect(frontmatter).toMatch(new RegExp(`^${field}: .*${over} of ${areas.length} areas.*${mae}`, "m"));
    }
    expect(body).toContain(`too high in ${over} of ${areas.length} areas (${share(over)}) and too low in ${areas.length - over}.`);
    expect(body).toContain(`Mean absolute error: ${mae} percentage points.`);
    expect(body).toContain(`Mean error: ${mean(areas.map((a) => a.error)).toFixed(1)} points too high`);
    expect(body).toContain(`RMSE: ${rmse}pp.`);
    for (const points of [1, 2, 5]) {
      expect(body).toContain(`- Within ${points}pp: ${within(points)} areas (${share(within(points))})`);
    }
    expect(within(10)).toBe(areas.length);
    expect(body).toContain("- Over 10pp error: none");
  });

  it("names the largest misses the area rows give", () => {
    const ranked = [...areas].sort((a, b) => Math.abs(b.error) - Math.abs(a.error));
    const listed = [...body.matchAll(/^- \*\*(.+?)\*\*: projected (\S+)%, actual (\S+)%, error of \+(\S+)pp$/gm)].map((m) => m.slice(1));
    expect(listed).toEqual(ranked.slice(0, 5).map((a) => [a.areaName, a.projected.toFixed(1), a.actual.toFixed(1), a.error.toFixed(1)]));
    const lowest = [...areas].sort((a, b) => a.error - b.error)[0];
    expect(body).toContain(
      `${lowest.areaName}: projected ${lowest.projected.toFixed(1)}%, actual ${lowest.actual.toFixed(1)}%, which is ${(-lowest.error).toFixed(1)} points too low`
    );
  });

  it("keeps the withdrawn figures and claims out", () => {
    const withdrawn: Array<[RegExp, string]> = [
      [/3\.95|5\.21|\b282\b|\b296\b|95% of areas|average of 4 percentage points/, "a figure from the faulty comparison"],
      [/over-predicted (the )?White British (population )?share/i, "the group called White British alone"],
      [/visa surge|pre-2016 patterns/i, "an untested cause"],
      [/comparable with NEWETHPOP|head-to-head/i, "a comparison with this site's model"],
      [/Goodwin|CHSS|gold-standard|slow rather than fast/i, "a claim about other projections"],
      [/nobody else has published|is, to our knowledge, the first|most cited/i, "a claim to be first, or with no source"],
    ];
    for (const [pattern, what] of withdrawn) expect(published, what).not.toMatch(pattern);
  });

  it("opens with one dated notice and keeps the earlier ones", () => {
    expect(frontmatter).toMatch(/^corrected: "2026-12-25"$/m);
    expect(body.trimStart().startsWith("> **Correction, 25 December 2026.** ")).toBe(true);
    const dates = [...body.matchAll(/^> \*\*Correction, (.+?)\.\*\*/gm)].map((m) => m[1]);
    expect(dates).toEqual(["25 December 2026", "19 December 2026", "23 August 2026"]);
  });

  it("no longer carries the video made from the old figures", () => {
    expect(frontmatter).not.toMatch(/^video_/m);
    expect(existsSync(path("public/videos/newethpop_validation_reel.mp4"))).toBe(false);
    expect(existsSync(path("scripts/reel_configs/newethpop_validation.json"))).toBe(false);
  });
});
