import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { readCsv } from "../scripts/lib/csv-parser.mjs";
import { buildLeagueCsv, getLeagueTable } from "../src/lib/league-tables";
import { SCOPE_LABEL_IDS } from "../src/lib/scope-labels";
import { loadLocalRouteLatest } from "../src/lib/route-data";

/**
 * The illegal working mart (scripts/transform/transform-illegal-working-penalties.mjs)
 * is built from a private store of every named list. The lists print the names of
 * businesses and people, and their addresses. None of that may reach the repository:
 * these checks fail if the mart, the table built from it, or its source ledger entry
 * carries a name, address or postcode field, or a value shaped like one.
 *
 * Shape and agreement only. No figure from one list is pinned: the counts move with each
 * named list.
 */
const ROOT = process.cwd();
const MART_PATH = join(ROOT, "src/data/live/illegal-working-penalties.json");
const martText = readFileSync(MART_PATH, "utf8");
const mart = JSON.parse(martText);
const table = getLeagueTable("illegal-working-penalties-by-council")!;
const csv = buildLeagueCsv(table);
const ledger = JSON.parse(readFileSync(join(ROOT, "src/data/live/source-scope.json"), "utf8")) as Array<Record<string, string>>;
const ledgerText = JSON.stringify(ledger.filter((s) => s.scope === "enforcement_context"));

const FORBIDDEN_KEY = /^(liable_?party|business_?name|trading_?name|employer_?name|address|postcode|pc_?key|pckey_?best|pid|name|lat|lon|long|ch_?number|company_?number|crn|officer|director)$/i;
const FULL_POSTCODE = /\b[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][ABD-HJLNP-UW-Z]{2}\b/;
const COMPANY_SUFFIX = /\b(Ltd|Limited|PLC|LLP|t\/a)\b/i;
const DASH = /[–—]|\s-\s|&mdash;|&ndash;/;

function keys(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v) => keys(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      keys(v, out);
    }
  }
  return out;
}

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

const isCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;

describe("illegal working mart: no names, addresses or postcodes", () => {
  it("has no field that holds a name, address or postcode", () => {
    const bad = keys(mart).filter((k) => FORBIDDEN_KEY.test(k));
    expect(bad).toEqual([]);
  });

  for (const [label, text] of [
    ["the mart", martText],
    ["the table CSV", csv],
    ["the table text", JSON.stringify({ ...table, rows: undefined })],
    ["the source ledger entry", ledgerText]
  ] as const) {
    it(`carries no full postcode or company name pattern in ${label}`, () => {
      expect(text).not.toMatch(FULL_POSTCODE);
      expect(text).not.toMatch(COMPANY_SUFFIX);
    });
  }

  // Local only: the store is not in the repository, so CI skips this. Where it is on disk,
  // no name the lists print may appear in anything this work writes.
  const store = join(homedir(), "observatory-data/raw/illegal_working_penalties/penalties_all.csv");
  it.skipIf(!existsSync(store))("contains no name or address the lists print", () => {
    const rows = readCsv(store) as Array<Record<string, string>>;
    const haystack = [martText, csv, ledgerText, JSON.stringify({ ...table, rows: undefined })].join("\n").toLowerCase();
    // A list's address is often only a town, and a few names are place names ("White Horse"):
    // those are allowed where they are the name of a council, region or country.
    const geography = loadLocalRouteLatest().areas.flatMap((a) => [a.areaName, a.regionName, a.countryName]).join("|").toLowerCase();
    const needles = new Set<string>();
    for (const row of rows) {
      for (const field of [row.liable_party, row.business_name, row.address]) {
        const t = (field ?? "").trim().toLowerCase().replace(/,$/, "");
        const allPlaces = t.split(",").every((part) => geography.includes(part.trim()));
        if (t.length >= 10 && !allPlaces) needles.add(t);
      }
    }
    const found = [...needles].filter((needle) => haystack.includes(needle)).length;
    expect(found, "names or addresses from the lists found in the output (not printed here)").toBe(0);
  }, 60_000);
});

describe("illegal working mart: shape and agreement", () => {
  const routeCodes = new Set(loadLocalRouteLatest().areas.map((a) => a.areaCode));

  it("is labelled enforcement_context, a known scope label", () => {
    expect(mart.scope).toBe("enforcement_context");
    expect(SCOPE_LABEL_IDS).toContain(mart.scope);
    for (const source of ledger) expect(SCOPE_LABEL_IDS, source.name).toContain(source.scope);
  });

  it("names its sources with publisher, title, period and edition", () => {
    expect(mart.source.publisher).toBe("Home Office");
    expect(mart.source.title).toMatch(/Illegal working civil penalties/);
    expect(mart.source.collectionUrl).toMatch(/^https:\/\/www\.gov\.uk\//);
    expect(mart.source.latestList.periodEnd).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mart.source.store.built).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mart.source.store.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(mart.source.postcodeDirectory.edition).toMatch(/^\w+ \d{4}$/);
  });

  it("uses only council codes in the Home Office local authority table", () => {
    for (const area of mart.areas) expect(routeCodes.has(area.areaCode), area.areaCode).toBe(true);
    expect(new Set(mart.areas.map((a: { areaCode: string }) => a.areaCode)).size).toBe(mart.areas.length);
  });

  it("holds counts that are non-negative integers and values that are non-negative", () => {
    for (const area of mart.areas) {
      expect(isCount(area.named) && isCount(area.latestFourQuarters.named) && isCount(area.valueBlank)).toBe(true);
      expect(area.value).toBeGreaterThanOrEqual(0);
      for (const y of area.byYear) expect(isCount(y.named) && y.named > 0 && y.value >= 0).toBe(true);
      expect(area.byYear.reduce((s: number, y: { named: number }) => s + y.named, 0)).toBe(area.named);
      expect(area.latestFourQuarters.named).toBeLessThanOrEqual(area.named);
    }
    for (const y of mart.national) {
      for (const k of ["lists", "named", "placed", "valueBlank"]) expect(isCount(y[k]), `${y.year} ${k}`).toBe(true);
      for (const v of Object.values(y.unplaced)) expect(isCount(v)).toBe(true);
    }
    for (const u of mart.unplaced) expect(isCount(u.count) && isCount(u.valueBlank)).toBe(true);
  });

  it("adds up: council rows plus the unplaced equal the national table, year by year and in all", () => {
    const sum = (list: number[]) => list.reduce((s, v) => s + v, 0);
    for (const y of mart.national) {
      const councils = sum(mart.areas.flatMap((a: any) => a.byYear.filter((b: any) => b.year === y.year).map((b: any) => b.named)));
      expect(councils, String(y.year)).toBe(y.placed);
      expect(y.placed + sum(Object.values(y.unplaced) as number[]), String(y.year)).toBe(y.named);
    }
    const placed = sum(mart.areas.map((a: any) => a.named));
    const unplaced = sum(mart.unplaced.map((u: any) => u.count));
    expect(placed).toBe(mart.totals.placed);
    expect(placed + unplaced).toBe(mart.totals.named);
    expect(sum(mart.national.map((y: any) => y.named))).toBe(mart.totals.named);
    expect(sum(mart.areas.map((a: any) => a.latestFourQuarters.named))).toBe(mart.latestFourQuarters.placed);
    const value = sum(mart.areas.map((a: any) => a.value));
    expect(Math.abs(value - mart.totals.placedValue)).toBeLessThan(0.01);
    expect(mart.totals.councilsWithAny).toBe(mart.areas.length);
  });

  it("covers four quarterly lists in the latest four quarters", () => {
    expect(mart.latestFourQuarters.lists.length).toBe(4);
    expect(mart.latestFourQuarters.to).toBe(mart.source.latestList.periodEnd);
  });

  it("puts every council in the table, with the mart's counts", () => {
    expect(table.rows.length).toBe(routeCodes.size);
    const byCode = new Map(mart.areas.map((a: any) => [a.areaCode, a]));
    for (const row of table.rows) {
      const a: any = byCode.get(row.areaCode);
      expect(row.cells.named).toBe(a ? a.named : 0);
      expect(row.cells.latest).toBe(a ? a.latestFourQuarters.named : 0);
    }
  });

  it("uses no dashes, and says nothing about asylum seekers or penalties issued in the table's own words", () => {
    expect(martText).not.toMatch(DASH);
    const words = [table.answer, ...table.counts, ...table.excludes, ...table.notes, ...(table.limits ?? []), ...table.columns.map((c) => `${c.label} ${c.counts}`)].join(" ");
    expect(words).not.toMatch(DASH);
    expect(words).not.toMatch(/asylum/i);
    expect(words).not.toMatch(/penalties issued/i);
    expect(table.title).toMatch(/^Named illegal working penalties by council/);
  });
});

describe("illegal working mart: who is named", () => {
  const KINDS = ["company", "individual", "noPartyPrinted", "otherBody"];
  const sum = (list: number[]) => list.reduce((s, v) => s + v, 0);
  const levels: Array<[string, any]> = [
    ["all lists", mart.totals],
    ["latest four quarters", mart.latestFourQuarters],
    ...mart.areas.map((a: any) => [a.areaCode, a] as [string, any])
  ];

  it("splits every count by kind of liable party, and the kinds add up to the count", () => {
    for (const [label, level] of [...levels, ...mart.national.map((y: any) => [String(y.year), y] as [string, any])]) {
      expect(Object.keys(level.byKind), label).toEqual(KINDS);
      for (const kind of KINDS) {
        expect(isCount(level.byKind[kind].named), `${label} ${kind}`).toBe(true);
        expect(level.byKind[kind].value, `${label} ${kind}`).toBeGreaterThanOrEqual(0);
      }
      expect(sum(KINDS.map((k) => level.byKind[k].named)), label).toBe(level.named);
      expect(Math.abs(sum(KINDS.map((k) => level.byKind[k].value)) - level.value), label).toBeLessThan(0.01);
    }
    for (const kind of KINDS) {
      expect(sum(mart.national.map((y: any) => y.byKind[kind].named)), kind).toBe(mart.totals.byKind[kind].named);
    }
  });

  it("counts distinct companies only among certain matches, and never more companies than penalties", () => {
    for (const [label, level] of levels) {
      const c = level.companies;
      for (const v of [c.penalties, c.matchedPenalties, c.distinctCompanies, c.companiesNamedMoreThanOnce, c.penaltiesOnThoseCompanies, ...Object.values(c.penaltiesNotMatched)]) {
        expect(isCount(v), label).toBe(true);
      }
      expect(c.penalties, label).toBe(level.byKind.company.named);
      expect(c.matchedPenalties + sum(Object.values(c.penaltiesNotMatched) as number[]), label).toBe(c.penalties);
      expect(c.distinctCompanies, label).toBeLessThanOrEqual(c.matchedPenalties);
      expect(c.companiesNamedMoreThanOnce, label).toBeLessThanOrEqual(c.distinctCompanies);
      expect(c.penaltiesOnThoseCompanies, label).toBeGreaterThanOrEqual(2 * c.companiesNamedMoreThanOnce);
      // Every matched penalty is either a company's only one or one of a repeat company's.
      expect(c.matchedPenalties - c.penaltiesOnThoseCompanies, label).toBe(c.distinctCompanies - c.companiesNamedMoreThanOnce);
    }
  });

  it("does not let council company counts stand in for the total", () => {
    // A company penalised in two councils is counted in each, so the councils can only match or exceed
    // the companies among placed penalties, and the placed can never exceed the total.
    expect(sum(mart.areas.map((a: any) => a.companies.matchedPenalties))).toBeLessThanOrEqual(mart.totals.companies.matchedPenalties);
    expect(mart.companiesRule).toMatch(/do not add up to the total/);
  });

  it("says what the company count is, and that there is no count of all distinct employers", () => {
    expect(mart.companiesRule).toMatch(/Companies House number/);
    expect(mart.companiesRule).toMatch(/with certainty/);
    expect(mart.companiesRule).toMatch(/floor/);
    expect(mart.companiesRule).toMatch(/no count of all distinct employers/);
    expect(mart.partyKindRule).toMatch(/not who owns or runs the business/);
    expect(mart.measure).toMatch(/not distinct employers/);
    expect(mart.source.identity.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(mart.source.identity.registerRead).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mart.source.identity.penalties).toBe(mart.totals.named);
    for (const rule of [mart.companiesRule, mart.partyKindRule]) expect(rule).not.toMatch(DASH);
  });

  // Local only, like the name check above: no Companies House number from the private
  // identity file may be a key or a string anywhere in the mart.
  const identityFile = join(homedir(), "tompickup.co.uk/docs/research/sponsor-licences/national/penalty_identity_full_2026-12-13.csv");
  it.skipIf(!existsSync(identityFile))("holds no company number", () => {
    const numbers = new Set((readCsv(identityFile) as Array<Record<string, string>>).map((r) => r.ch_number).filter(Boolean));
    const found = [...keys(mart), ...strings(mart).flatMap((s) => s.split(/[^A-Z0-9]+/))].filter((token) => numbers.has(token)).length;
    expect(found, "company numbers found in the mart (not printed here)").toBe(0);
  });
});

describe("the news piece on written answers 49892 and 49894", () => {
  const text = readFileSync(join(ROOT, "src/content/findings/illegal-working-penalties-not-held-by-council.md"), "utf8").replace(/\s+/g, " ");
  const codes = Object.fromEntries(loadLocalRouteLatest().areas.map((a) => [a.areaName, a.areaCode]));
  const since2024 = (name: string) =>
    (mart.areas.find((a: any) => a.areaCode === codes[name])?.byYear ?? [])
      .filter((y: any) => y.year >= 2024)
      .reduce((s: number, y: any) => s + y.named, 0);

  it("quotes the three council counts the mart gives for list years 2024 onwards", () => {
    const m = text.match(/named (\d+) penalties at an address in Bedford, (\d+) in Central Bedfordshire and (\d+) in Luton/);
    expect(m, "sentence not found").not.toBeNull();
    expect(m!.slice(1).map(Number)).toEqual([since2024("Bedford"), since2024("Central Bedfordshire"), since2024("Luton")]);
  });

  it("carries the mart's placed total as its stat, and no dash", () => {
    expect(text).toContain(`stat_value: "${mart.totals.placed.toLocaleString("en-GB")}"`);
    expect(text).not.toMatch(DASH);
    expect(text).not.toMatch(/asylum seeker/i);
  });
});
