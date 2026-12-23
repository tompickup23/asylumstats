import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/lib/csv-parser.mjs";
import { COUNCIL_MONEY_BASES, combinable, isCouncilMoneyBasis } from "../src/lib/council-money-basis";
import { SERIES_BASIS, loadCouncilReturns, returnsAreaCode, returnsForArea, returnsSource, type ReturnsSeries } from "../src/lib/council-returns";

/**
 * The council returns mart (MHCLG Revenue Outturn, RG, RA and the Department for Education
 * children looked after file). Shape and cross-source agreement only: no figure from one
 * edition is pinned, because MHCLG revises its multi-year file twice a year and a pinned
 * value is a test that fails on correct data.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const mart = JSON.parse(read("data/marts/council_returns/council-returns.json"));
const manifest = JSON.parse(read("data/raw/council_returns/_manifest.json")) as Array<Record<string, string>>;
const areas = JSON.parse(read("data/marts/uk_routes/local-route-latest.json")).areas as Array<{ areaCode: string }>;
const lookup = JSON.parse(read("src/data/lookups/district-to-utla.json"));
const abolished = parseCsv(read("data/canonical/council_returns/abolished-councils.csv")) as Array<Record<string, string>>;
const outturnCsv = parseCsv(read("data/canonical/council_returns/outturn-lines.csv")) as Array<Record<string, string>>;
const dfeCsv = parseCsv(read("data/canonical/council_returns/dfe-uasc-looked-after.csv")) as Array<Record<string, string>>;
const raCsv = parseCsv(read("data/canonical/council_returns/ra-2026-27-lines.csv")) as Array<Record<string, string>>;

const SERIES: ReturnsSeries[] = ["outturn_spending", "grants_reported", "budget", "children_looked_after"];
const knownCodes = new Set([
  ...areas.map((a) => a.areaCode),
  ...Object.values(lookup.districts as Record<string, { countyCode: string }>).map((d) => d.countyCode)
]);
const abolishedCodes = new Map(abolished.map((a) => [a.ONS_code, a]));
const yearLabel = (yearEnding: string) => `${Number(yearEnding.slice(0, 4)) - 1}-${yearEnding.slice(2, 4)}`;
const n = (value: string) => (value.trim() === "" ? null : Number(value));
const CLASS = { SD: "Shire District", MD: "Met District" } as Record<string, string>;

describe("council returns: provenance", () => {
  it("has rows in every series and the England block", () => {
    for (const series of SERIES) {
      expect(mart[series].length, series).toBeGreaterThan(0);
      expect(mart.england[series].length, series).toBeGreaterThan(0);
    }
  });

  it("every figure carries its series' basis, from the shared list, and a source id that resolves to a GOV.UK or explore-education-statistics file", () => {
    for (const series of SERIES) {
      expect(mart.series[series].basis).toBe(SERIES_BASIS[series]);
      for (const row of [...mart[series], ...mart.england[series]]) {
        expect(row.basis, series).toBe(SERIES_BASIS[series]);
        expect(isCouncilMoneyBasis(row.basis)).toBe(true);
        const source = mart.sources[row.source];
        expect(source, `${series} ${row.source}`).toBeDefined();
        expect(source.url).toMatch(/^https:\/\/(www\.gov\.uk|assets\.publishing\.service\.gov\.uk|explore-education-statistics\.service\.gov\.uk)\//);
        expect(source.publisher).toMatch(/^(Ministry of Housing, Communities and Local Government|Department for Education)$/);
        for (const key of ["title", "edition", "table", "licence", "sha256"]) expect(source[key], `${row.source}.${key}`).toBeTruthy();
      }
    }
  });

  it("every source's hash and URL are the ones in the tracked manifest, and SOURCE.md lists them", () => {
    const sourceMd = read("data/canonical/council_returns/SOURCE.md");
    const byId = new Map(manifest.map((m) => [m.id, m]));
    for (const [id, source] of Object.entries(mart.sources) as Array<[string, Record<string, string>]>) {
      const held = byId.get(id);
      expect(held, id).toBeDefined();
      expect(source.sha256).toBe(held!.sha256);
      expect(sourceMd).toContain(held!.url);
      expect(sourceMd).toContain(held!.sha256);
    }
  });

  it("every definition is quoted from the specific guidance notes, with its URL and date", () => {
    const guidance = mart.sources["ro-specific-guidance"];
    expect(guidance.url).toMatch(/^https:\/\/www\.gov\.uk\/government\/publications\/general-fund-revenue-account-outturn\//);
    const lines = mart.definitions.map((d: { form: string; line: string }) => `${d.form} ${d.line}`);
    for (const wanted of ["RO3 18", "RO3 26", "RO3 49", "RG 839", "RG 541", "RO3 16", "RO3 17"]) expect(lines).toContain(wanted);
    for (const d of mart.definitions) {
      expect(d.source).toBe("ro-specific-guidance");
      expect(d.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(d.quote.length).toBeGreaterThan(20);
    }
  });
});

describe("council returns: units and statuses", () => {
  it("money is in £ thousand as the publisher states, counts are children", () => {
    expect(mart.unitStatement).toMatch(/£ thousands/);
    for (const series of ["outturn_spending", "grants_reported", "budget"] as const) expect(mart.series[series].unit).toBe("GBP thousand");
    expect(mart.series.children_looked_after.unit).toBe("children");
  });

  it("a return not submitted has null figures, never zero", () => {
    let seen = 0;
    for (const row of mart.outturn_spending.filter((r: { status: string }) => r.status === "not submitted")) {
      seen += 1;
      for (const value of Object.values(row.lines)) expect(value).toBeNull();
    }
    for (const row of [...mart.grants_reported, ...mart.budget].filter((r: { status: string }) => r.status === "not submitted")) {
      seen += 1;
      expect(row.amount ?? row.lines ?? null).toBeNull();
    }
    expect(seen).toBeGreaterThan(0);
    for (const ns of mart.notSubmitted) expect(knownCodes.has(ns.areaCode) || abolishedCodes.has(ns.areaCode)).toBe(true);
  });

  it("a submitted return has a number for every measure of every line it carries", () => {
    for (const row of mart.outturn_spending.filter((r: { status: string }) => r.status === "submitted")) {
      for (const value of Object.values(row.lines) as Array<Record<string, number>>) {
        for (const k of ["exp", "inc", "net"]) expect(typeof value[k]).toBe("number");
      }
    }
  });

  it("a withheld count keeps the publisher's marker and has no number", () => {
    for (const row of mart.children_looked_after) {
      if (row.count === null) expect(row.marker).toMatch(/^[a-z]+$/);
      else expect(row.marker).toBeUndefined();
    }
  });

  it("where a council's sheet has the pre-filled name twice, the line is null and both rows are kept as published", () => {
    for (const row of mart.grants_reported.filter((r: { note?: string }) => r.note === "two-rows")) {
      expect(row.amount).toBeNull();
      expect(row.rowsAsPublished.length).toBeGreaterThan(1);
    }
  });
});

describe("council returns: codes", () => {
  it("every area code is a site area, an English county, or a council the publisher records as abolished", () => {
    for (const series of SERIES) {
      for (const row of mart[series]) expect(knownCodes.has(row.areaCode) || abolishedCodes.has(row.areaCode), `${series} ${row.areaCode}`).toBe(true);
    }
    for (const code of Object.keys(mart.councils)) expect(knownCodes.has(code) || abolishedCodes.has(code), code).toBe(true);
  });

  it("an abolished council is never given a year after its last, so nothing is back-cast onto a successor", () => {
    for (const row of mart.outturn_spending) {
      const gone = abolishedCodes.get(row.areaCode);
      if (gone) expect(row.year <= gone.last_year, `${row.areaCode} ${row.year}`).toBe(true);
    }
    for (const a of abolished) {
      expect(a.publisher_note.length, a.ONS_code).toBeGreaterThan(10);
      expect(knownCodes.has(a.ONS_code), `${a.ONS_code} is abolished and a site area`).toBe(false);
    }
  });

  it("holds the site's Barnsley and Sheffield codes, never the other pair", () => {
    for (const series of SERIES) {
      const codes = new Set(mart[series].map((r: { areaCode: string }) => r.areaCode));
      expect(codes.has("E08000016")).toBe(false);
      expect(codes.has("E08000019")).toBe(false);
    }
  });

  it("one row per council, year and line in each series", () => {
    const keyOf: Record<ReturnsSeries, (r: Record<string, string>) => string> = {
      outturn_spending: (r) => `${r.areaCode}|${r.year}`,
      grants_reported: (r) => `${r.areaCode}|${r.year}|${r.line}`,
      budget: (r) => `${r.areaCode}|${r.year}`,
      children_looked_after: (r) => `${r.areaCode}|${r.year}`
    };
    for (const series of SERIES) {
      const keys = mart[series].map(keyOf[series]);
      expect(new Set(keys).size, series).toBe(keys.length);
    }
  });
});

describe("council returns: reconciliation by the documented rule", () => {
  // The rule is in mart.reconciliationRule and transform-council-returns.mjs (reconcileOutturn).
  // The file has one total row per class and one for England, so councils are never summed to
  // make England: England is checked against the class totals, each class total against its councils.
  const LINES = { "18": "RO3_csclkdasy", "26": "RO3_cscasy", "49": "RO3_ascsclasy" } as Record<string, string>;
  const years = [...new Set(outturnCsv.map((r) => r.year_ending))];

  it("England equals the sum of the class total rows within one £ thousand per class", () => {
    for (const year of years) {
      const rows = outturnCsv.filter((r) => r.year_ending === year && r.status === "total");
      const england = rows.find((r) => r.LA_class === "Eng")!;
      const classes = rows.filter((r) => r.LA_class !== "Eng");
      for (const [line, prefix] of Object.entries(LINES)) {
        for (const suffix of ["tot_exp", "tot_inc", "net_cur_exp"]) {
          const col = `${prefix}_${suffix}`;
          if (n(england[col]) === null) continue;
          const sum = classes.reduce((s, r) => s + (n(r[col]) ?? 0), 0);
          expect(Math.abs(n(england[col])! - sum), `${line} ${col} ${year}`).toBeLessThanOrEqual(classes.length);
        }
      }
    }
  });

  it("each class total equals its councils within rounding, unless the publisher grossed it up or noted an uplift that year", () => {
    for (const year of years) {
      const rows = outturnCsv.filter((r) => r.year_ending === year);
      for (const total of rows.filter((r) => r.status === "total" && r.LA_class !== "Eng")) {
        const members = rows.filter((r) => r.status !== "total" && (CLASS[r.LA_class] ?? r.LA_class) === total.LA_class);
        for (const [line, prefix] of Object.entries(LINES)) {
          for (const suffix of ["tot_exp", "tot_inc", "net_cur_exp"]) {
            const col = `${prefix}_${suffix}`;
            if (n(total[col]) === null) continue;
            const diff = n(total[col])! - members.reduce((s, r) => s + (n(r[col]) ?? 0), 0);
            if (Math.abs(diff) <= 5) continue;
            const grossed = members.some((r) => r.status === "not submitted");
            const uplifted = mart.uplifts.some(
              (u: { year: string; lines: string; classes: string[] }) =>
                u.year === yearLabel(year) && u.classes.includes(total.LA_class) && Number(line) >= Number(u.lines.split(" to ")[0]) && Number(line) <= Number(u.lines.split(" to ")[1])
            );
            expect(grossed || uplifted, `${col} ${year} ${total.LA_class} differs by ${diff}`).toBe(true);
          }
        }
      }
    }
  });

  it("the mart's council rows are the extract's rows", () => {
    for (const row of mart.outturn_spending) {
      const fileRows = outturnCsv.filter((r) => r.year_ending.startsWith(`20${row.year.slice(5)}`) && yearLabel(r.year_ending) === row.year && returnsAreaCode(r.ONS_code) === row.areaCode && r.status !== "total");
      expect(fileRows.length, `${row.areaCode} ${row.year}`).toBe(1);
      for (const [line, value] of Object.entries(row.lines) as Array<[string, Record<string, number> | null]>) {
        if (!value) continue;
        expect(value.net).toBe(n(fileRows[0][`${LINES[line]}_net_cur_exp`]));
      }
    }
  });

  it("the England rows in the mart are the published England rows", () => {
    for (const row of mart.england.outturn_spending) {
      const eng = outturnCsv.find((r) => r.LA_class === "Eng" && yearLabel(r.year_ending) === row.year)!;
      for (const [line, value] of Object.entries(row.lines) as Array<[string, Record<string, number>]>) {
        expect(value.net).toBe(n(eng[`${LINES[line]}_net_cur_exp`]));
      }
    }
    const raEngland = raCsv.find((r) => r.E_code === "Eng")!;
    expect(mart.england.budget[0].lines["326"]).toBe(n(raEngland.line_326));
    expect(mart.england.budget[0].lines["349"]).toBe(n(raEngland.line_349));
  });

  it("Department for Education: England is the national row, and councils never exceed it beyond its rounding", () => {
    for (const row of mart.england.children_looked_after) {
      const national = dfeCsv.filter((r) => r.time_period === row.year && r.geographic_level === "National");
      expect(national.length).toBe(1);
      expect(row.count).toBe(Number(national[0].children_count));
      const councils = mart.children_looked_after.filter((r: { year: string }) => r.year === row.year);
      const sum = councils.reduce((s: number, r: { count: number | null }) => s + (r.count ?? 0), 0);
      const suppressed = councils.filter((r: { marker?: string }) => r.marker === "c").length;
      expect(sum).toBeLessThanOrEqual(row.count + 5);
      if (suppressed === 0) expect(row.count - sum).toBeLessThanOrEqual(5);
    }
  });
});

describe("council returns: one source checked against another", () => {
  it("2022-23 England: the register's children's and leaving care awards and the councils' Asylum Seekers grant line are of the same order", () => {
    // Not an equality, and never to be made one. The register records what the Home Office
    // awarded under two named schemes, on the funding agreement; line 839 is what councils
    // recorded receiving, in their own accounts, and some put their dispersal grant there too.
    // Different bases, different coverage, so they agree only roughly. A ratio outside 0.8 to
    // 1.25 means one side has been read wrongly, not that money is missing.
    const register = JSON.parse(read("data/marts/grants_register/council-grants.json"));
    const awarded = register.national
      .filter((r: { edition: string; group: string; schemeTitle: string }) => r.edition === "2022-23" && ["unaccompanied_children", "leaving_care"].includes(r.group) && /ENGLAND/.test(r.schemeTitle))
      .reduce((s: number, r: { amountAwarded: number }) => s + r.amountAwarded, 0);
    const reported = mart.grants_reported
      .filter((r: { year: string; line: string }) => r.year === "2022-23" && r.line === "839")
      .reduce((s: number, r: { amount: number | null }) => s + (r.amount ?? 0), 0) * 1000;
    expect(awarded).toBeGreaterThan(0);
    expect(reported).toBeGreaterThan(0);
    const ratio = reported / awarded;
    expect(ratio).toBeGreaterThan(0.8);
    expect(ratio).toBeLessThan(1.25);
  });
});

describe("council returns loader", () => {
  it("a district gets its own rows and its county's, the county's labelled, and no row mixes bases", () => {
    const district = Object.entries(mart.councils).find(([code, c]) => (c as { tier: string }).tier === "district" && lookup.districts[code])![0];
    const result = returnsForArea(district);
    expect(result.viaCounty?.countyCode).toBe(lookup.districts[district].countyCode);
    for (const series of SERIES) {
      // A district files its own outturn and budget returns; children looked after are counted by the county alone.
      if (series === "children_looked_after") expect(result[series].every((r) => r.viaCounty !== null)).toBe(true);
      else expect(result[series].some((r) => r.viaCounty === null)).toBe(true);
      expect(result[series].some((r) => r.viaCounty !== null)).toBe(true);
      for (const row of result[series]) {
        expect(row.basis).toBe(SERIES_BASIS[series]);
        if (row.viaCounty) expect(row.areaCode).toBe(result.viaCounty?.countyCode);
        else expect(row.areaCode).toBe(district);
      }
      expect(() => combinable(result[series].map((r) => ({ basis: r.basis, series })))).not.toThrow();
    }
  });

  it("a unitary council gets no county rows", () => {
    const unitary = Object.entries(mart.councils).find(([, c]) => (c as { tier: string }).tier === "unitary")![0];
    const result = returnsForArea(unitary);
    expect(result.viaCounty).toBeNull();
    for (const series of SERIES) expect(result[series].every((r) => r.viaCounty === null)).toBe(true);
  });

  it("Barnsley and Sheffield are found under either code", () => {
    expect(returnsAreaCode("E08000016")).toBe("E08000038");
    expect(returnsAreaCode("E08000019")).toBe("E08000039");
    expect(returnsForArea("E08000016")).toEqual(returnsForArea("E08000038"));
    expect(returnsForArea("E08000019").outturn_spending.length).toBeGreaterThan(0);
  });

  it("names its sources and refuses an unknown one", () => {
    expect(returnsSource("ro-multi-year").publisher).toMatch(/Housing, Communities/);
    expect(() => returnsSource("nope")).toThrow();
    expect(loadCouncilReturns().councils).toEqual(mart.councils);
  });
});

describe("council money bases", () => {
  it("lists the five bases with a sentence each", () => {
    expect(Object.keys(COUNCIL_MONEY_BASES).sort()).toEqual(["awarded", "council_budget", "council_outturn", "published_count", "published_transaction"]);
    for (const text of Object.values(COUNCIL_MONEY_BASES)) expect(text.length).toBeGreaterThan(40);
  });

  it("refuses to combine two bases, two series, or an unknown basis", () => {
    expect(combinable([{ basis: "awarded" }, { basis: "awarded" }])).toBe("awarded");
    expect(() => combinable([{ basis: "awarded" }, { basis: "council_outturn" }])).toThrow(/different bases/);
    expect(() => combinable([{ basis: "council_outturn", series: "outturn_spending" }, { basis: "council_outturn", series: "grants_reported" }])).toThrow(/different series/);
    expect(() => combinable([{ basis: "awarded" }, { basis: "published_transaction" }])).toThrow(/different bases/);
    expect(() => combinable([{ basis: "published_transaction" }, { basis: "council_outturn" }])).toThrow(/different bases/);
    expect(() => combinable([{ basis: "audited_account" }])).toThrow(/unknown basis/);
    expect(() => combinable([])).toThrow();
  });
});

describe("council returns: words", () => {
  // Verbatim official text keeps its own punctuation; everything the site writes follows house style.
  const VERBATIM = new Set(["quote", "officialLabel", "heading", "title", "page", "publisherNote", "markerFootnote", "grossingNote", "unitStatement", "edition", "name", "table"]);
  const strings: Array<{ key: string; value: string }> = [];
  const walk = (value: unknown, key: string) => {
    if (typeof value === "string") strings.push({ key, value });
    else if (Array.isArray(value)) value.forEach((v) => walk(v, key));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, k);
  };
  walk(mart, "");
  const loader = read("src/lib/council-returns.ts");
  const basisModule = read("src/lib/council-money-basis.ts");

  it("no dash in any string the site wrote", () => {
    for (const { key, value } of strings) {
      if (VERBATIM.has(key)) continue;
      expect(value, key).not.toMatch(/[\u2013\u2014]| - |&[nm]dash;/);
    }
    for (const text of [loader, basisModule]) expect(text).not.toMatch(/[\u2013\u2014]|&[nm]dash;/);
  });

  it("no string in the mart or loader speaks of a shortfall, underfunding or a gap", () => {
    const text = [JSON.stringify(mart), loader, basisModule].join("\n");
    expect(text).not.toMatch(/shortfall|underfund|under-fund|gap/i);
  });

  it("the loader never subtracts a grant from spending, and the mart holds no such figure", () => {
    expect(loader).not.toMatch(/(amount|grant\w*|net|exp)\s*-\s*(amount|grant\w*|net|exp|inc)\b/i);
    expect(loader).not.toMatch(/\.reduce\(/);
    const keys = new Set<string>();
    const walkKeys = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(walkKeys);
      else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) (keys.add(k), walkKeys(v));
    };
    walkKeys(mart);
    for (const key of keys) expect(key).not.toMatch(/deficit|surplus|balance|difference|uncovered|unfunded|minus|excess/i);
  });

  it("the cautions say the four things the brief requires", () => {
    const text = mart.cautions.join(" ");
    expect(text).toMatch(/floor/);
    expect(text).toMatch(/Fostering and residential placements/);
    expect(text).toMatch(/mixes schemes/);
    expect(text).toMatch(/Budget is not outturn/);
    expect(text).toMatch(/spent more or less than it was paid/);
  });

  it("never mentions the internal research tools", () => {
    const text = [JSON.stringify(mart), read("data/canonical/council_returns/SOURCE.md"), loader].join("\n");
    expect(text).not.toMatch(/ai[\s-]*doge|aidoge|eca crm/i);
  });
});
