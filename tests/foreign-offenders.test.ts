import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import returns from "../src/data/live/foreign-offender-returns.json";
import { loadFnoCommunity } from "../src/lib/fno-community";
import { sentenceTotals } from "../src/lib/foreign-offender-returns";
import { drawnAlone, keptApartSection } from "../src/lib/kept-apart";
import { arrangeResearch } from "../src/lib/research-sections";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const COMMUNITY = "foreign-offenders-living-in-the-community";
const RETURNED = "foreign-offenders-returned-by-crime";
const community = read(`src/content/findings/${COMMUNITY}.md`);
const returned = read(`src/content/findings/${RETURNED}.md`);
const COMPONENTS = ["FoCommunityChart", "FoReturnsChart", "FoSentenceTable"].map((c) => read(`src/components/foreign-offenders/${c}.astro`));
const int = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const offence = (name: string) => returns.offences.find((o) => o.name === name)!;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("returns of foreign national offenders, data", () => {
  it("adds up by offence and by sentence", () => {
    expect(sum(returns.offences.map((o) => o.returns))).toBe(returns.total.returns);
    for (const o of [...returns.offences, returns.total]) expect(sum(o.bySentence)).toBe(o.returns);
    expect(sum(Object.values(sentenceTotals()))).toBe(returns.total.returns);
  });
  it("is sourced and holds no nationality", () => {
    expect(returns.scope).toBe("enforcement_context");
    expect(returns.source.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify([returns.offences, returns.total])).not.toMatch(/Albania|Romania|Poland|national/i);
  });
});

describe("foreign offender findings, copy", () => {
  it("the returns finding matches its data", () => {
    const sexual = offence("Rape").returns + offence("Sexual offences other than rape").returns;
    const g = sentenceTotals();
    const rapeEightYears = sum(offence("Rape").bySentence.slice(5, 7));
    for (const n of [returns.total.returns, offence("Drugs").returns, offence("Theft").returns, offence("Violence, not including homicide").returns,
      sexual, offence("Rape").returns, offence("Sexual offences other than rape").returns, offence("Murder or manslaughter").returns,
      g.underOne, g.fourOrMore, rapeEightYears]) expect(returned, String(n)).toContain(int(n));
    expect(returned).toContain(returns.period);
    expect(returned).toContain(`${Math.round((offence("Drugs").returns / returns.total.returns) * 100)}%`);
    expect(offence("Drugs")).toBe(returns.offences[0]);
  });
  // The community table is refreshed every quarter and may be revised, so its figures are dated in the
  // copy and checked only while the edition the copy names is the one held.
  it("the community finding matches the edition it names", () => {
    const { source, quarters } = loadFnoCommunity().enforcementAction;
    if (!community.includes(source.title)) return;
    for (const q of [quarters[0], quarters.at(-1)!, quarters.find((x) => x.quarter === "2025 Q4")!]) expect(community).toContain(int(q.people));
  });
  // Set side by side only over the same twelve months: two year-ends in FNO_08a and the year between them in Ret_02a.
  it("the community finding compares one and the same year, in both tables", () => {
    const [before, latest] = returns.annual.years;
    for (const n of [before.returns, latest.returns]) expect(community).toContain(int(n));
    expect(community).toContain(latest.period.replace("year ending", "year to"));
    const { source, quarters } = loadFnoCommunity().enforcementAction;
    if (!community.includes(source.title)) return;
    const end = quarters.at(-1)!;
    const start = quarters.at(-5)!;
    expect(end.periodEnd).toBe("2026-09-30");
    expect(start.periodEnd).toBe("2025-09-30");
    expect(community).toContain(int(start.people));
    expect(community).toContain(int(end.people - start.people));
    expect(community).toContain("cannot be added together or subtracted");
  });
  it("names no nationality, ties nothing to asylum seekers and keeps to the wording rules", () => {
    for (const text of [community, returned]) {
      expect(text).toMatch(/not a figure about asylum seekers/);
      expect(text).not.toMatch(/\b(Albanian?|Romanian?|Polish|Poland|Indian?|Vietnam\w*)\b/);
      expect(text).not.toMatch(/facing deportation|awaiting deportation|[\u2013\u2014]| - |migrants?\b/i);
    }
    expect(community).not.toMatch(/\d ?%/);
    expect(returned).not.toMatch(/\d[\d,]* (?:foreign offenders|people) (?:were )?(?:deported|removed)/i);
  });
  it("draws charts with no download", () => {
    for (const c of COMPONENTS.filter((x) => /<(?:Line|RankedBars)/.test(x))) expect(c).toMatch(/csv=\{false\}/);
  });
});

describe("foreign offender findings, placement", () => {
  it("take one place at most in Latest, shared with the sections kept apart", () => {
    const item = (id: string, category: "routes" | "asylum-crime") => ({ id: `${id}.md`, data: { category, date: "2099-01-01", content_type: "finding" as const } });
    const { latest, groups } = arrangeResearch([item(COMMUNITY, "routes"), item(RETURNED, "routes"), item("asylum-seeker-crime-by-type", "asylum-crime")]);
    expect(latest).toHaveLength(1);
    expect(groups.find((g) => g.id === "arrivals")!.items.length).toBeGreaterThan(0);
    for (const slug of [COMMUNITY, RETURNED]) {
      expect(drawnAlone(slug)).toBe(true);
      expect(keptApartSection(slug)).toBeUndefined();
    }
  });
});
