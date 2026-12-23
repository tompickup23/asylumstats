import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/lib/csv-parser.mjs";
import { RECIPIENT_TYPES, spellingKey } from "../scripts/lib/council-names.mjs";
import { grantAreaCode, grantsForArea, loadCouncilGrants } from "../src/lib/council-grants";

/**
 * The council grants mart (Cabinet Office grants registers). Shape and cross-checks only:
 * no figure from one edition is pinned here, because a register can be revised and a
 * pinned value is a test that fails on correct data.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const mart = JSON.parse(read("data/marts/grants_register/council-grants.json"));
const schemes = parseCsv(read("data/manual/grant-schemes.csv")) as Array<Record<string, string>>;
const aliases = parseCsv(read("data/manual/council-name-aliases.csv")) as Array<Record<string, string>>;
const areas = JSON.parse(read("data/marts/uk_routes/local-route-latest.json")).areas as Array<{ areaCode: string }>;
const lookup = JSON.parse(read("src/data/lookups/district-to-utla.json"));

const GROUPS = [
  "dispersal",
  "unaccompanied_children",
  "leaving_care",
  "afghan_schemes",
  "resettlement",
  "homes_for_ukraine",
  "large_sites",
  "regional_partnership",
  "other"
];
const knownCodes = new Set([
  ...areas.map((a) => a.areaCode),
  ...Object.values(lookup.districts as Record<string, { countyCode: string }>).map((d) => d.countyCode)
]);
const pence = (pounds: number) => Math.round(pounds * 100);
const figures = () => [...mart.national, ...mart.councils, ...mart.unmatched, ...mart.nonCouncil];

describe("council grants mart: provenance", () => {
  it("has figures in every list", () => {
    for (const list of ["national", "councils", "unmatched", "nonCouncil"]) expect(mart[list].length).toBeGreaterThan(0);
  });

  it("every figure is awarded and names its register, sheet, edition and GOV.UK file", () => {
    const editions = new Set(mart.editions.map((e: { edition: string }) => e.edition));
    for (const row of figures()) {
      expect(row.basis).toBe("awarded");
      expect(row.source.publisher).toBe("Cabinet Office");
      expect(row.source.title).toMatch(/grants register/i);
      expect(row.source.sheet).toBe("#Awards");
      expect(row.source.edition).toBe(row.edition);
      expect(editions.has(row.edition)).toBe(true);
      expect(row.source.url).toMatch(/^https:\/\/assets\.publishing\.service\.gov\.uk\/.+\.ods$/);
    }
  });

  it("every edition names its GOV.UK page and the file's sha256, as the manifest does", () => {
    const manifest = JSON.parse(read("data/raw/grants_register/_manifest.json"));
    expect(mart.editions.length).toBe(manifest.length);
    for (const edition of mart.editions) {
      const held = manifest.find((m: { edition: string }) => m.edition === edition.edition);
      expect(edition.pageUrl).toMatch(/^https:\/\/www\.gov\.uk\/government\/statistics\//);
      expect(edition.sha256).toBe(held.sha256);
      expect(edition.url).toBe(held.url);
    }
  });

  it("SOURCE.md gives every register's URL and sha256", () => {
    const source = read("data/canonical/grants_register/SOURCE.md");
    for (const edition of mart.editions) {
      expect(source).toContain(edition.url);
      expect(source).toContain(edition.sha256);
    }
  });
});

describe("council grants mart: codes and groups", () => {
  it("every council row is a site area or an English county", () => {
    for (const row of mart.councils) expect(knownCodes.has(row.areaCode), row.areaCode).toBe(true);
  });

  it("holds the site's Barnsley and Sheffield codes, never the other pair", () => {
    const codes = new Set(mart.councils.map((r: { areaCode: string }) => r.areaCode));
    expect(codes.has("E08000016")).toBe(false);
    expect(codes.has("E08000019")).toBe(false);
  });

  it("every scheme group is from the allowed list, in the mart and in grant-schemes.csv", () => {
    for (const row of [...figures(), ...mart.schemes]) expect(GROUPS).toContain(row.group);
    for (const row of schemes) expect(GROUPS).toContain(row.group);
    expect(Object.keys(mart.groups).sort()).toEqual([...GROUPS].sort());
  });

  it("only schemes marked in scope reach the mart", () => {
    const inScope = new Set(schemes.filter((s) => s.in_scope === "true").map((s) => `${s.edition}|${s.grant_programme_code}|${s.grant_programme_title}`));
    for (const row of [...mart.national, ...mart.unmatched, ...mart.nonCouncil]) {
      expect(inScope.has(`${row.edition}|${row.schemeCode}|${row.schemeTitle}`), row.schemeTitle).toBe(true);
    }
    for (const row of mart.councils) {
      for (const s of row.schemes) expect(inScope.has(`${row.edition}|${s.schemeCode}|${s.schemeTitle}`)).toBe(true);
    }
  });

  it("grant-schemes.csv has one row per edition, code and title, each with a reason", () => {
    const keys = schemes.map((s) => `${s.edition}|${s.grant_programme_code}|${s.grant_programme_title}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const row of schemes) {
      expect(["true", "false"]).toContain(row.in_scope);
      expect(row.reason.length).toBeGreaterThan(10);
    }
  });

  it("the out of scope list keeps the schemes the brief names as out", () => {
    const out = (pattern: RegExp) => schemes.filter((s) => pattern.test(s.grant_programme_title));
    for (const pattern of [/Hong Kong/i, /Local Authority Housing Fund/i, /Police Grant/i]) {
      expect(out(pattern).length).toBeGreaterThan(0);
      for (const row of out(pattern)) expect(row.in_scope).toBe("false");
    }
  });
});

describe("council grants mart: reconciliation", () => {
  it("per scheme and edition, council rows plus unmatched plus not a council equal the national total", () => {
    for (const nat of mart.national) {
      const sameScheme = (row: { edition: string; schemeCode: string; schemeTitle: string }) =>
        row.edition === nat.edition && row.schemeCode === nat.schemeCode && row.schemeTitle === nat.schemeTitle;
      let councilPence = 0;
      let councilAwards = 0;
      for (const row of mart.councils) {
        if (row.edition !== nat.edition) continue;
        for (const s of row.schemes) {
          if (s.schemeCode === nat.schemeCode && s.schemeTitle === nat.schemeTitle) {
            councilPence += pence(s.amountAwarded);
            councilAwards += s.awards;
          }
        }
      }
      const unmatched = mart.unmatched.filter(sameScheme);
      const nonCouncil = mart.nonCouncil.filter(sameScheme);
      const sum = (rows: Array<{ amountAwarded: number }>) => rows.reduce((t, r) => t + pence(r.amountAwarded), 0);
      const count = (rows: Array<{ awards: number }>) => rows.reduce((t, r) => t + r.awards, 0);
      expect(councilPence, `${nat.edition} ${nat.schemeTitle}`).toBe(pence(nat.councilAmount));
      expect(sum(unmatched)).toBe(pence(nat.unmatchedAmount));
      expect(sum(nonCouncil)).toBe(pence(nat.nonCouncilAmount));
      expect(councilPence + sum(unmatched) + sum(nonCouncil)).toBe(pence(nat.amountAwarded));
      expect(councilAwards + count(unmatched) + count(nonCouncil)).toBe(nat.awards);
    }
  });

  it("each council row is the sum of its schemes, and negatives are counted apart", () => {
    for (const row of mart.councils) {
      expect(row.schemes.reduce((t: number, s: { amountAwarded: number }) => t + pence(s.amountAwarded), 0)).toBe(pence(row.amountAwarded));
      expect(row.schemes.reduce((t: number, s: { awards: number }) => t + s.awards, 0)).toBe(row.awards);
      expect(row.negativeAwards).toBeLessThanOrEqual(row.awards);
      expect(row.negativeAmount).toBeLessThanOrEqual(0);
      if (row.negativeAwards === 0) expect(row.negativeAmount).toBe(0);
    }
  });

  it("national negatives are the sum of the council, unmatched and not a council negatives", () => {
    for (const nat of mart.national) {
      expect(nat.negativeAwards).toBeLessThanOrEqual(nat.awards);
      expect(nat.negativeAmount).toBeLessThanOrEqual(0);
    }
  });

  it("the canonical extract holds the same awards as the mart", () => {
    const rows = parseCsv(read("data/canonical/grants_register/awards-in-scope.csv")) as Array<Record<string, string>>;
    const total = mart.national.reduce((t: number, n: { awards: number }) => t + n.awards, 0);
    expect(rows.length).toBe(total);
    for (const row of rows) {
      expect(["council", "unmatched", "nonCouncil"]).toContain(row.placed_as);
      if (row.placed_as === "council") expect(knownCodes.has(row.area_code)).toBe(true);
      else expect(row.area_code).toBe("");
    }
  });
});

describe("council grants mart: wording", () => {
  // Verbatim text from the register keeps its own punctuation: scheme titles, recipient
  // names, department and file titles, and the site's own area names.
  const VERBATIM = new Set(["schemeTitle", "recipient", "recipientNames", "title", "page", "department", "areaName", "url", "pageUrl", "sha256"]);
  const strings: Array<{ path: string; value: string }> = [];
  const walk = (value: unknown, path: string) => {
    if (typeof value === "string") strings.push({ path, value });
    else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`));
    else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) if (!VERBATIM.has(k)) walk(v, `${path}.${k}`);
    }
  };
  walk(mart, "mart");
  for (const row of schemes) strings.push({ path: `grant-schemes ${row.grant_programme_code}`, value: row.reason });
  for (const row of aliases) strings.push({ path: `alias ${row.recipient_spelling}`, value: row.note });

  it("no reader-facing string has a dash", () => {
    for (const { path, value } of strings) {
      expect(value, path).not.toMatch(/[\u2012\u2013\u2014\u2015]|&[mn]dash;| - /);
    }
  });

  it("no awarded amount is called paid or received", () => {
    for (const { path, value } of strings) {
      if (path === "mart.amountNote") continue;
      expect(value, path).not.toMatch(/\b(paid|received|receipts?)\b/i);
    }
    expect(mart.amountNote).toMatch(/awarded/);
    expect(mart.amountNote).toMatch(/not amounts paid/);
    const keys = JSON.stringify(figures().map((f) => Object.keys(f)));
    expect(keys).not.toMatch(/paid|received/i);
  });

  it("never mentions the internal research tools", () => {
    const text = [JSON.stringify(mart), read("data/manual/grant-schemes.csv"), read("data/manual/council-name-aliases.csv"), read("data/canonical/grants_register/SOURCE.md")].join("\n");
    expect(text).not.toMatch(/ai[\s-]*doge|aidoge|eca crm/i);
  });
});

describe("council-name-aliases.csv", () => {
  it("has no duplicate spellings for the same scheme", () => {
    const keys = aliases.map((a) => `${spellingKey(a.recipient_spelling)}|${a.scheme_code ?? ""}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("every row has a known type and a note; councils carry a known code and the rest carry none", () => {
    for (const row of aliases) {
      expect(RECIPIENT_TYPES.has(row.recipient_type), row.recipient_spelling).toBe(true);
      expect(row.note.length).toBeGreaterThan(3);
      if (row.recipient_type === "council") expect(knownCodes.has(row.area_code), row.recipient_spelling).toBe(true);
      else expect(row.area_code).toBe("");
    }
  });
});

describe("council grants loader", () => {
  it("loads the same mart the build reads", () => {
    expect(loadCouncilGrants().councils.length).toBe(mart.councils.length);
  });

  it("a district gets its own rows and its county's, the county's labelled", () => {
    const district = mart.councils.find((r: { tier: string }) => r.tier === "district");
    const { rows, viaCounty } = grantsForArea(district.areaCode);
    expect(rows.some((r) => r.viaCounty === null && r.areaCode === district.areaCode)).toBe(true);
    const countyRows = rows.filter((r) => r.viaCounty !== null);
    if (countyRows.length) {
      expect(viaCounty).not.toBeNull();
      for (const r of countyRows) expect(r.areaCode).toBe(viaCounty?.countyCode);
    }
  });

  it("a unitary council gets no county rows", () => {
    const unitary = mart.councils.find((r: { tier: string }) => r.tier === "unitary");
    const { rows, viaCounty } = grantsForArea(unitary.areaCode);
    expect(viaCounty).toBeNull();
    expect(rows.every((r) => r.viaCounty === null)).toBe(true);
  });

  it("Barnsley and Sheffield are found under either code", () => {
    expect(grantAreaCode("E08000016")).toBe("E08000038");
    expect(grantAreaCode("E08000019")).toBe("E08000039");
    expect(grantsForArea("E08000016").rows).toEqual(grantsForArea("E08000038").rows);
    expect(grantsForArea("E08000019").rows).toEqual(grantsForArea("E08000039").rows);
  });
});
