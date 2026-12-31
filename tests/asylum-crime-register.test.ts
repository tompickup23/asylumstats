import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import mart from "../src/data/live/asylum-crime-register.json";
import frame from "../src/data/site-frame.json";
import sources from "../src/data/live/source-scope.json";
import { ASYLUM_CRIME_FINDINGS, ASYLUM_CRIME_HUB_PATH, nationalityRows, nationalityOrderNote, registerSummary, typeKeys, typeOrderNote, typeRows } from "../src/lib/asylum-crime-register";
import { findingKeptApart } from "../src/lib/onward-links";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const byType = read("src/content/findings/asylum-seeker-crime-by-type.md");
const byNat = read("src/content/findings/asylum-seeker-crime-by-nationality.md");
const FILES = [
  "src/pages/asylum-seeker-crime.astro",
  "src/components/asylum-crime/AcTypeChart.astro",
  "src/components/asylum-crime/AcNationalityChart.astro",
  ...ASYLUM_CRIME_FINDINGS.map((f) => `src/content/findings/${f.slug}.md`)
];
const sum = (xs: Array<{ cases: number }>) => xs.reduce((n, x) => n + x.cases, 0);
const type = (start: string) => mart.types.find((t) => t.name.startsWith(start))!;
const nat = (name: string) => mart.nationality.listed.find((n) => n.name === name)!.cases;
const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`;
/** One frontmatter value of a finding. */
const field = (text: string, name: string) => text.match(new RegExp(`^${name}: "(.*)"$`, "m"))![1];
const decisions = mart.sources.tribunal + mart.sources.courtOfAppeal + mart.sources.otherCourts;

describe("asylum seeker crime register, data", () => {
  it("adds up by type, source and nationality", () => {
    expect(sum(mart.types)).toBe(mart.cases);
    expect(decisions + mart.sources.reports).toBe(mart.cases);
    for (const t of mart.types) expect(t.decisions + t.reports, t.name).toBe(t.cases);
    expect(mart.types.reduce((n, t) => n + t.decisions, 0)).toBe(decisions);
    expect(mart.types.reduce((n, t) => n + t.hardestYears, 0)).toBe(mart.hardestYears.cases);
    expect(mart.years.bands.find((b) => b.from === mart.hardestYears.from)!.cases).toBe(mart.hardestYears.cases);
    for (const n of [...mart.nationality.bySource.decisions, ...mart.nationality.bySource.reports]) expect(n.cases).toBeGreaterThanOrEqual(mart.nationality.minListed);
    expect(sum(mart.nationality.listed) + mart.nationality.smallCases).toBe(mart.nationality.stated);
    expect(mart.nationality.stated + mart.nationality.notStated).toBe(mart.cases);
    expect(sum(mart.years.bands) + mart.years.notKnown).toBe(mart.cases);
  });

  it("names no nationality below the threshold and carries no name, place, link or case id", () => {
    for (const n of mart.nationality.listed) expect(n.cases).toBeGreaterThanOrEqual(mart.nationality.minListed);
    expect(Object.keys(mart).sort()).toEqual(["$note", "asOf", "cases", "hardestYears", "inputSha256", "nationality", "sources", "types", "years"]);
    expect(JSON.stringify(mart)).not.toMatch(/https?:|UTIAC|REG-|UK-\d{4}-/);
  });
});

describe("asylum seeker crime register, prose", () => {
  it("states the figures the data hold", () => {
    const s = registerSummary();
    const top = mart.types.slice(0, 4);
    const sexual = type("Rape");
    const drugs = type("Drugs");
    for (const words of [
      `holds ${s.cases} UK court cases`, `with ${sexual.cases} cases, or ${pct(sexual.cases, mart.cases)} of the register`,
      `threats has ${type("Violence").cases} cases`, `Drugs has ${drugs.cases}`, `make up ${pct(sum(top), mart.cases)} of the cases`,
      `account for ${decisions} cases`, `with ${drugs.decisions} cases, or ${pct(drugs.decisions, decisions)}`,
      `Sexual offences make up ${pct(sexual.decisions, decisions)}.`, `the other ${s.reports} cases`,
      `Sexual offences make up ${pct(sexual.reports, mart.sources.reports)} of those, and drugs ${pct(drugs.reports, mart.sources.reports)}`,
      `has ${s.recent} cases from 2025 and 2026`, `${s.tribunal} from decisions of the Upper Tribunal`, s.appealSource, `${s.otherCourts} from the European Court`,
      `${s.reports} from news`, `not known for ${mart.years.notKnown} cases`, `leaves ${s.cases}`
    ]) expect(byType).toContain(words);
    expect(byType).toContain(`false documents has ${type("Fraud").cases}`);
    for (const f of FILES) expect(read(f), f).not.toMatch(/(asylum|refugee|status)[^.]{0,40} before the offence/);
    const four = ["Somalia", "Iran", "Iraq", "Afghanistan"];
    for (const words of [
      `holds ${s.cases} cases`, `nationality in ${s.stated} of them`, `with ${nat("Somalia")} cases, or ${pct(nat("Somalia"), mart.nationality.stated)}`,
      `Iran has ${nat("Iran")}, Iraq ${nat("Iraq")} and Afghanistan ${nat("Afghanistan")}`,
      `make up ${pct(four.reduce((n, x) => n + nat(x), 0), mart.nationality.stated)} of the cases`,
      `Albania has ${nat("Albania")} and Zimbabwe ${nat("Zimbabwe")}`,
      `Another ${s.smallNationalities} nationalities`, `${s.smallCases} in all`, `In ${s.notStated} cases`
    ]) expect(byNat).toContain(words);
    expect(mart.nationality.listed.slice(0, 4).map((n) => n.name)).toEqual(four);
    expect(byType).toContain(`stat_value: "${s.cases}"`);
    expect(byNat).toContain(`stat_value: "${s.stated}"`);
    expect(typeRows()).toHaveLength(mart.types.length);
    const cut = mart.types[typeKeys.length - 1].cases;
    expect(mart.types.slice(typeKeys.length).some((t) => t.cases >= cut), "a tie is never split").toBe(false);
    expect(nationalityRows()).toHaveLength(mart.nationality.listed.length);
  });

  it("says beside the claim that the order depends on where the site looked", () => {
    const h = mart.hardestYears;
    const other = (start: string) => type(start).cases - type(start).hardestYears;
    const rest = [...mart.types].sort((a, b) => b.cases - b.hardestYears - (a.cases - a.hardestYears)).map((t) => t.name);
    expect(mart.types[0].name).toBe("Rape and other sexual offences");
    expect(rest.slice(0, 3)).toEqual(["Fraud, money laundering and false documents", "Drugs", "Rape and other sexual offences"]);
    const typeLead = byType.slice(0, byType.indexOf('id="ac-types"'));
    for (const words of [
      `In the ${h.cases} cases from ${h.from} and ${h.to}, ${type("Rape").hardestYears} are sexual offences`,
      `In the other ${mart.cases - h.cases}, fraud, money laundering and false documents comes first with ${other("Fraud")} cases, then drugs with ${other("Drugs")} and sexual offences with ${other("Rape")}`
    ]) expect(typeLead).toContain(words);
    expect(h.cases - h.reports, "all but one from reports").toBe(1);
    expect(field(byType, "summary")).toMatch(/only because of the two years searched hardest, 2025 and 2026\. In the other cases fraud comes first, then drugs/);
    const { decisions: d, reports: r } = mart.nationality.bySource;
    expect(d.slice(0, 3).map((n) => n.name)).toEqual(["Somalia", "Iran", "Iraq"]);
    expect(r.map((n) => n.name)).toEqual(["Iran", "Afghanistan", "Iraq", "Somalia"]);
    const natLead = byNat.slice(0, byNat.indexOf('id="ac-nationalities"'));
    expect(natLead).toContain(`Somalia comes first, with ${d[0].cases} cases, then Iran with ${d[1].cases} and Iraq with ${d[2].cases}`);
    expect(natLead).toContain(`Iran has ${r[0].cases}, Afghanistan ${r[1].cases} and Iraq ${r[2].cases}, and Somalia has ${r[3].cases}`);
    expect(typeOrderNote()).toContain("This is not a trend.");
    expect(nationalityOrderNote()).toContain(`Somalia ${d[0].cases}`);
    expect(read(FILES[1])).toContain("{typeOrderNote()}");
    expect(read(FILES[2])).toContain("{nationalityOrderNote()}");
  });

  it("holds the frontmatter to the data, on the page and on the share card", () => {
    const s = registerSummary();
    expect(field(byType, "headline")).toContain(`what ${s.cases} UK court cases show`);
    expect(field(byType, "seo_title")).toContain(`${s.cases} UK court cases`);
    expect(field(byType, "seo_description")).toContain(`${s.cases} UK court cases`);
    expect(field(byType, "stat_label")).toMatch(/found by this site/);
    expect(field(byNat, "seo_description")).toContain(`${s.stated} UK court cases`);
    expect(field(byNat, "seo_description"), "no ranking in the search snippet").not.toMatch(/Somalia|Iran|Iraq|Afghanistan|most often/);
    for (const f of [byType, byNat]) {
      expect(field(f, "stat_label")).toContain(`${s.from} to ${s.to}`);
      expect(field(f, "stat_label")).toMatch(/Not a crime rate$/);
      expect(field(f, "source_label")).toContain(`as at ${s.asOf}`);
      expect(f.split("## Sources")[1]).toContain(`as at ${s.asOf}`);
      expect(f).toContain(`${s.cases}`);
      expect(f).toMatch(/^corrected: "\d{4}-\d\d-\d\d"$/m);
    }
  });

  it("does not ask a reader to verify a private list", () => {
    expect(read("src/pages/findings/[...slug].astro")).toContain('finding.data.category === "asylum-crime" ? "What gets into the register" : "Verify this yourself"');
    for (const f of ASYLUM_CRIME_FINDINGS) {
      const page = join(process.cwd(), "dist/findings", f.slug, "index.html");
      if (existsSync(page)) expect(readFileSync(page, "utf8")).not.toContain("Verify this yourself");
    }
  });

  it("says it is a count of cases found, never a rate, a national count or a trend", () => {
    for (const f of [byType, byNat, read(FILES[0])]) {
      expect(f).not.toMatch(/crime rate of|times more likely|per 10,000|per 1,000|surge|soar|wave of|—|–| - [a-z]/i);
      expect(f).not.toMatch(/convictions-by-nationality|foreign-prisoners|illegal-working/);
    }
    expect(byType).toMatch(/it is not a crime rate/);
    expect(byNat).toMatch(/do not show that people from one country are likelier/);
    for (const f of FILES) expect(read(f), f).not.toMatch(/\.csv|csv=\{true\}/);
  });
});

describe("asylum seeker crime register, wiring", () => {
  it("is in the menu after convictions by nationality, with one source row and its own scope label", () => {
    const links = frame.header.sections.find((s) => s.id === "crime")!.links.map((l) => l.href);
    expect(links.indexOf(ASYLUM_CRIME_HUB_PATH)).toBe(links.indexOf("/convictions-by-nationality/") + 1);
    expect(sources.filter((s) => s.scope === "case_register")).toHaveLength(1);
    for (const f of ASYLUM_CRIME_FINDINGS) {
      expect(existsSync(join(process.cwd(), "src/content/findings", `${f.slug}.md`))).toBe(true);
      expect(findingKeptApart(f.slug)).toBe(true);
    }
  });
});
