/**
 * The illegal working enforcement mart and the figures beside it. Shape and cross-source
 * agreement only: no figure from one release is pinned, so the next edition passes if it is
 * well formed and agrees with itself.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import mart from "../src/data/live/illegal-working-enforcement.json";
import manifest from "../data/raw/manifests/home_office_enforcement.json";
import { issuedBesideCollected, loadEnforcement } from "../src/lib/illegal-working";
import { PENALTY_DEBT_COLLECTED, ANNUAL_REPORT_ILLEGAL_WORKING_2025 } from "../src/lib/official-figures";
import { getExplainer } from "../src/lib/explainers";

const data = loadEnforcement();
const DASH = /[–—]| - /;

const nextQuarter = (q: string) => {
  const [y, n] = q.split(" Q").map(Number);
  return n === 4 ? `${y + 1} Q1` : `${y} Q${n + 1}`;
};
const contiguous = (quarters: string[]) => quarters.every((q, i) => i === 0 || q === nextQuarter(quarters[i - 1]));

describe("illegal working mart: provenance", () => {
  it("is the synced copy of the committed mart", () => {
    const committed = readFileSync("data/marts/home_office_enforcement/illegal-working-enforcement.json", "utf8");
    expect(JSON.parse(committed)).toEqual(mart);
  });

  it("cites every series with publisher, title, edition, date, URL and basis", () => {
    for (const source of [data.penalties.source, data.sponsorActions.source, data.activity.source, data.regionYears.source, data.sectorYears.source]) {
      expect(source.publisher).toBe("Home Office");
      expect(source.title).toBeTruthy();
      expect(source.edition).toBeTruthy();
      expect(source.published).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(source.url).toMatch(/^https:\/\/(www\.gov\.uk|assets\.publishing\.service\.gov\.uk)\//);
      expect(source.basis).toBe("published_statistic");
      expect(source.notes.length).toBeGreaterThan(0);
    }
    expect(data.penalties.source.table).toBe("CP_02");
    expect(data.sponsorActions.source.table).toBe("SC_01");
  });

  it("matches the manifest's files and hashes", () => {
    const files = new Map(manifest.files.map((f) => [f.id, f]));
    expect((mart as any).penalties.source.sha256).toBe(files.get("enforcement")!.sha256);
    expect((mart as any).sponsorActions.source.sha256).toBe(files.get("sponsorship")!.sha256);
    expect((mart as any).activity.source.sha256).toBe(files.get("activity")!.sha256);
  });

  it("keeps the CP_02 note that the value is gross, before objections, appeals and the discount", () => {
    const notes = (data.penalties.source.notes as Array<{ text: string }>).map((n) => n.text).join(" ");
    expect(notes).toMatch(/gross value/i);
    expect(notes).toMatch(/objections\/appeals/i);
    expect(notes).toMatch(/faster payment/i);
  });

  it("carries no dash in any label a page can print", () => {
    const labels = [
      ...data.activity.halfYears.map((h) => h.period),
      ...data.activity.regions.visits.map((r) => r.name),
      ...data.regionYears.visits.map((r) => r.name),
      ...data.sectorYears.visits.map((r) => r.name)
    ];
    for (const label of labels) expect(label, label).not.toMatch(DASH);
  });

  it("holds no names, addresses or postcodes", () => {
    const text = JSON.stringify(mart);
    expect(text).not.toMatch(/liable_party|business_name|"address"|postcode/i);
  });
});

describe("illegal working mart: shape", () => {
  it("has contiguous quarters for CP_02 from 2016 Q1 and SC_01 from 2012 Q1", () => {
    const cp = data.penalties.quarters.map((q) => q.quarter);
    const sc = data.sponsorActions.quarters.map((q) => String(q.quarter));
    expect(cp[0]).toBe("2016 Q1");
    expect(sc[0]).toBe("2012 Q1");
    expect(contiguous(cp)).toBe(true);
    expect(contiguous(sc)).toBe(true);
  });

  it("has non-negative counts and values", () => {
    for (const q of data.penalties.quarters) {
      expect(Number.isInteger(q.penaltiesIssued) && q.penaltiesIssued >= 0).toBe(true);
      expect(q.grossValueGbpMillion).toBeGreaterThanOrEqual(0);
      // No penalties, no value; and no value without a penalty.
      expect(q.penaltiesIssued === 0).toBe(q.grossValueGbpMillion === 0);
    }
  });

  it("has contiguous half-years from January 2019", () => {
    const halves = data.activity.halfYears;
    expect(halves[0].periodStart).toBe("2019-01-01");
    for (let i = 1; i < halves.length; i += 1) {
      const next = new Date(`${halves[i - 1].periodEnd}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      expect(halves[i].periodStart).toBe(next.toISOString().slice(0, 10));
    }
  });

  it("never has more arrests in a sector than in the whole of that half-year", () => {
    for (const h of data.activity.halfYears) {
      if (h.warehousingVisits !== null) expect(h.warehousingVisits).toBeLessThanOrEqual(h.visits);
      if (h.warehousingArrests !== null) expect(h.warehousingArrests).toBeLessThanOrEqual(h.arrests);
    }
  });
});

describe("illegal working mart: cross-source agreement", () => {
  const areaSums = (rows: Array<{ name: string; level: string; values: Array<number | null> }>, columns: number) => {
    for (let i = 0; i < columns; i += 1) {
      const sum = (level: string) => rows.filter((r) => r.level === level).reduce((t, r) => t + (r.values[i] ?? 0), 0);
      expect(sum("region"), `regions, column ${i}`).toBe(rows.find((r) => r.name === "England")!.values[i]);
      expect(sum("country"), `countries, column ${i}`).toBe(rows.find((r) => r.level === "uk")!.values[i]);
    }
  };

  it("adds regions to England and nations to the UK, wherever the notes print both", () => {
    areaSums(data.activity.regions.visits, data.activity.regions.periods.length);
    areaSums(data.activity.regions.arrests, data.activity.regions.periods.length);
    areaSums(data.regionYears.visits, data.regionYears.years.length);
    areaSums(data.regionYears.arrests, data.regionYears.years.length);
  });

  it("adds sectors to the total in the latest half-year", () => {
    for (const measure of ["visits", "arrests"] as const) {
      const rows = data.activity.sectors[measure];
      data.activity.sectors.periods.forEach((_, i) => {
        const sum = rows.filter((r) => r.level === "sector").reduce((t, r) => t + (r.values[i] ?? 0), 0);
        expect(sum).toBe(rows.find((r) => r.level === "uk")!.values[i]);
      });
    }
  });

  it("gives the same UK totals in the regional breakdown and the half-year series of one note", () => {
    data.activity.regions.periods.forEach((period, i) => {
      const half = data.activity.halfYears.find((h) => h.periodStart === period.periodStart)!;
      expect(data.activity.regions.visits.find((r) => r.level === "uk")!.values[i]).toBe(half.visits);
      expect(data.activity.regions.arrests.find((r) => r.level === "uk")!.values[i]).toBe(half.arrests);
    });
  });

  it("agrees with CP_02 wherever the activity note prints penalties for the same quarter", () => {
    for (const row of (mart as any).activity.penaltiesInNote) {
      const cp = data.penalties.quarters.find((q) => q.quarter === row.quarter);
      if (!cp) continue;
      expect(row.penaltiesIssued).toBe(cp.penaltiesIssued);
      expect(row.grossValueGbpMillion).toBe(cp.grossValueGbpMillion);
    }
  });

  it("records the 2025 visits and arrests the annual report states among the published versions", () => {
    const halves = data.activity.halfYears.filter((h) => h.periodStart.startsWith(String(ANNUAL_REPORT_ILLEGAL_WORKING_2025.year)));
    expect(halves).toHaveLength(2);
    expect(halves[0].visits + halves[1].visits).toBe(ANNUAL_REPORT_ILLEGAL_WORKING_2025.visits);
    expect(halves[0].arrests + halves[1].arrests).toBe(ANNUAL_REPORT_ILLEGAL_WORKING_2025.arrests);
  });

  it("keeps every published disagreement with both sources, unreconciled", () => {
    for (const d of data.disagreements) {
      expect(new Set(d.values.map((v) => v.value)).size).toBeGreaterThan(1);
      expect(d.values.map((v) => v.source)).toEqual(expect.arrayContaining(["regionYears", "sectorYears"]));
    }
  });
});

describe("issued beside collected: the basis rule", () => {
  const paired = issuedBesideCollected();

  it("labels the two columns with different bases and sources", () => {
    expect(paired.issued.basis).toBe("published_statistic");
    expect(paired.collected.basis).toBe("written_answer");
    expect(paired.issued.url).not.toBe(paired.collected.url);
  });

  it("returns no total, difference or rate across the two bases", () => {
    const keys = new Set([...Object.keys(paired), ...paired.rows.flatMap((row) => Object.keys(row))]);
    for (const key of keys) expect(key).not.toMatch(/rate|ratio|share|total|sum|gap|uncollected|outstanding|net/i);
  });

  it("covers contiguous quarters that CP_02 also publishes", () => {
    const quarters = paired.rows.map((row) => row.quarter);
    expect(contiguous(quarters)).toBe(true);
    for (const q of quarters) expect(data.penalties.quarters.some((p) => p.quarter === q)).toBe(true);
  });

  it("matches the written answer's own total row", () => {
    const sum = PENALTY_DEBT_COLLECTED.quarters.reduce((t, [, v]) => t + v, 0);
    expect(sum).toBeCloseTo(PENALTY_DEBT_COLLECTED.statedTotal, 6);
  });

  it("never prints a collection rate or a combined figure on the fine explainer", () => {
    const explainer = getExplainer("illegal-working-fine")!;
    const text = JSON.stringify(explainer);
    expect(text).not.toMatch(/collection rate of|per cent (of|was) collected|% collected|uncollected|outstanding/i);
    expect(text).toMatch(/never divided/);
  });
});

describe("worker status", () => {
  it("never puts a penalty or arrest count in the same sentence as asylum seekers", () => {
    for (const slug of ["illegal-working-arrests", "illegal-working-fine"]) {
      const explainer = getExplainer(slug)!;
      const prose = [explainer.answer, ...explainer.basis, ...explainer.questions.map((q) => q.answer), ...(explainer.leadQuestions ?? []).map((q) => q.answer)];
      for (const sentence of prose.join(" ").split(/(?<=\.)\s+/)) {
        // The names of the two Acts are not claims about anyone.
        const withoutActs = sentence.replace(/Border Security, Asylum and Immigration Act 2025|Immigration, Asylum and Nationality Act 2006/g, "");
        expect(withoutActs, sentence).not.toMatch(/asylum/i);
      }
    }
  });
});
