import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stoppedMart as m } from "../src/lib/foreign-offender-stopped-tables";
import { drawnAlone } from "../src/lib/kept-apart";

const SLUG = "foreign-offenders-figures-stopped";
const copy = readFileSync(`src/content/findings/${SLUG}.md`, "utf8");
const int = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("the offender tables no longer updated", () => {
  it("adds up, and holds no nationality", () => {
    expect(sum(m.timeSinceSentence.bands.map((b) => b.people))).toBe(m.timeSinceSentence.people);
    expect(sum(m.releaseReasons.reasons.map((r) => r.releases))).toBe(m.releaseReasons.releases);
    expect(m.scope).toBe("enforcement_context");
    expect(m.source.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it("matches the copy", () => {
    const [, , , twoToFive, overFive] = m.timeSinceSentence.bands.map((b) => b.people);
    const [judge, , appeal] = m.releaseReasons.reasons.map((r) => r.releases);
    for (const n of [m.timeSinceSentence.people, overFive, twoToFive + overFive, m.releaseReasons.releases, judge]) expect(copy).toContain(int(n));
    expect(judge / m.releaseReasons.releases).toBeGreaterThan(0.74);
    expect(judge / m.releaseReasons.releases).toBeLessThan(0.78);
    expect(copy).toContain(`${m.releaseReasons.reasons[1].releases} cases`);
    expect(copy).toContain(int(sum(m.timeSinceSentence.bands.slice(5).map((b) => b.people))));
    expect(appeal).toBe(4);
    expect([m.tables.length, m.offenderTables]).toEqual([5, 6]);
    expect(copy).toContain("Five of the six");
    expect(m.tables.filter((t) => t.last === "2022 Q3")).toHaveLength(3);
  });
  it("holds the earlier years' judge bail shares and the detention count to their tables", () => {
    for (const y of m.releaseReasons.earlier) expect(copy).toContain(`${Math.round((y.judgeBail / y.releases) * 100)}% in ${y.period}`);
    expect(m.releaseReasons.earlier.map((y) => y.period)).toEqual(["2019", "2020"]);
    expect(m.detentionEntries.table).toBe("Det_06a");
    expect(m.detentionEntries.sha256).toMatch(/^[0-9a-f]{64}$/);
    // Det_06a counts entries, not people (note 6), and the copy says so.
    expect(m.detentionEntries.note).toContain("occurrences, rather than the number of individuals");
    expect(copy).toContain(`${int(m.detentionEntries.entries)} times in the ${m.detentionEntries.period.replace("year ending", "year to")}`);
    expect(copy).toContain("That counts entries, not people");
  });
  it("keeps to the wording rules", () => {
    expect(copy).toContain("None of this is a figure about asylum seekers");
    expect(copy).toContain("cannot be compared with today's total");
    // Its own answers stay in, dated: held in April 2024, refused in November, not published in December 2026.
    for (const s of ["held the information and intended to publish it", "FOI2024/03509", "FOI2024/08945", "not available from published information"]) expect(copy).toContain(s);
    expect(copy).not.toMatch(/how long .{0,30}been out|Five of the six Home Office tables/i);
    expect(copy).not.toMatch(/22,571|[\u2013\u2014]| - |migrants?\b/i);
    expect(copy).not.toMatch(/\b(Albanian?|Romanian?|Polish|Poland|Indian?|Vietnam\w*)\b/);
    expect(copy).not.toMatch(/cover.?up|hid(?:ing|den)|secret/i);
    expect(drawnAlone(SLUG)).toBe(true);
    expect(readFileSync("src/components/foreign-offenders/FoSinceSentence.astro", "utf8")).toMatch(/csv=\{false\}/);
  });
});
