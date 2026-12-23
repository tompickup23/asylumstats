import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/lib/csv-parser.mjs";
import { RO_LINES, RO_MEASURES, financialYear, roundingTolerance } from "../scripts/transform/transform-council-returns.mjs";
import { BasisMixError, COUNCIL_MONEY_BASIS_VALUES, assertSameBasis } from "../src/lib/council-money-basis";
import { SERIES_BASIS, englandReturns, loadCouncilReturns, returnsAreaCode, returnsForArea, seriesForArea, type ReturnsSeries } from "../src/lib/council-returns";

/**
 * The council returns mart (MHCLG Revenue Outturn and budget returns, Department for Education
 * looked after children). Shape and cross-source agreement only: no figure from one edition is
 * pinned, because a return can be revised and a pinned value is a test that fails on correct data.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const martText = read("data/marts/council_returns/council-returns.json");
const mart = JSON.parse(martText);
const loaderText = read("src/lib/council-returns.ts");
const basisText = read("src/lib/council-money-basis.ts");
const manifest = JSON.parse(read("data/raw/council_returns/_manifest.json")) as Array<Record<string, string>>;
const areas = JSON.parse(read("data/marts/uk_routes/local-route-latest.json")).areas as Array<{ areaCode: string }>;
const lookup = JSON.parse(read("src/data/lookups/district-to-utla.json"));
const former = parseCsv(read("data/manual/council-returns-former-codes.csv")) as Array<Record<string, string>>;
const known = parseCsv(read("data/manual/council-returns-known-differences.csv")) as Array<Record<string, string>>;

const SERIES: ReturnsSeries[] = ["outturn_spending", "grants_reported", "budget", "children_looked_after"];
const siteCodes = new Set(areas.map((a) => a.areaCode));
const countyCodes = new Set(Object.values(lookup.districts as Record<string, { countyCode: string }>).map((d) => d.countyCode));
const formerCodes = new Set(former.map((f) => f.area_code));

type AnyFigure = { basis: string; source: string; year: string; [key: string]: unknown };
const allFigures = (): Array<{ series: ReturnsSeries; figure: AnyFigure; areaCode: string }> => [
  ...mart.councils.flatMap((c: Record<string, AnyFigure[]> & { areaCode: string }) =>
    SERIES.flatMap((series) => c[series].map((figure) => ({ series, figure, areaCode: c.areaCode })))
  ),
  ...SERIES.flatMap((series) => mart.england[series].map((figure: AnyFigure) => ({ series, figure, areaCode: "E92000001" })))
];

describe("council returns: basis and provenance", () => {
  it("has council figures in every series and an England row for every series but the Asylum Seekers grant line", () => {
    for (const series of SERIES) {
      expect(mart.councils.some((c: Record<string, unknown[]>) => c[series].length > 0), series).toBe(true);
      expect(mart.england[series].length, series).toBeGreaterThan(0);
    }
    expect(mart.england.grants_reported.every((f: AnyFigure) => f.grant !== "Asylum Seekers")).toBe(true);
  });

  it("every figure carries an allowed basis, its series' basis, and a source id that resolves to a publisher URL", () => {
    for (const { series, figure } of allFigures()) {
      expect(COUNCIL_MONEY_BASIS_VALUES).toContain(figure.basis);
      expect(figure.basis).toBe(SERIES_BASIS[series]);
      expect(mart.series[series].basis).toBe(SERIES_BASIS[series]);
      const source = mart.sources[figure.source];
      expect(source, figure.source).toBeTruthy();
      expect(source.url).toMatch(/^https:\/\/(assets\.publishing\.service\.gov\.uk|www\.gov\.uk|explore-education-statistics\.service\.gov\.uk)\//);
      expect(source.publisher).toMatch(/^(Ministry of Housing, Communities and Local Government|Department for Education)$/);
      expect(source.title.length).toBeGreaterThan(5);
      expect(source.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("every source block matches the fetch manifest, and SOURCE.md names every file's URL and sha256", () => {
    const sourceMd = read("data/canonical/council_returns/SOURCE.md");
    for (const entry of manifest) {
      expect(sourceMd).toContain(entry.sha256);
      expect(sourceMd).toContain(entry.dataSetUrl ?? entry.url);
    }
    for (const source of Object.values(mart.sources) as Array<Record<string, string>>) {
      const held = manifest.find((m) => m.file === source.file);
      expect(held, source.file).toBeTruthy();
      expect(source.sha256).toBe(held!.sha256);
    }
  });

  it("money is in £ thousand and counts are children, as each file states", () => {
    for (const series of ["outturn_spending", "grants_reported", "budget"] as const) expect(mart.series[series].unit).toBe("GBP thousand");
    expect(mart.series.children_looked_after.unit).toBe("children");
    expect(mart.sources.ro_multi_year.unitsStatement).toMatch(/£ thousands/);
    for (const [id, source] of Object.entries(mart.sources) as Array<[string, Record<string, string>]>) {
      if (/^(ro_multi_year|rg_detailed_|ra_budget_)/.test(id) && !id.endsWith("guidance")) expect(source.units, id).toBe("GBP thousand");
    }
  });

  it("quotes each line's guidance definition with its GOV.UK URL and date", () => {
    expect(mart.definitions.map((d: { id: string }) => d.id).sort()).toEqual(["rg_line_541", "rg_line_839", "ro_line_18", "ro_line_26", "ro_line_49"]);
    for (const d of mart.definitions) {
      const line = d.id.split("_").pop();
      expect(d.heading).toMatch(new RegExp(`^Line ${line}\\b`));
      expect(d.text.length).toBeGreaterThan(40);
      expect(d.url).toMatch(/^https:\/\/www\.gov\.uk\/government\/publications\/general-fund-revenue-account-outturn\/.+#line-/);
      expect(d.updated).toMatch(/^\d{4}-\d{2}-\d{2}/);
    }
  });

  it("states the four cautions", () => {
    const ids = mart.cautions.map((c: { id: string }) => c.id);
    for (const id of ["floor", "grant_line_mixes_schemes", "budget_not_outturn", "no_comparison_of_spending_and_grant"]) expect(ids).toContain(id);
  });
});

describe("council returns: rows as published", () => {
  it("a not submitted outturn row is kept with null values, never zero", () => {
    let seen = 0;
    for (const { series, figure } of allFigures()) {
      if (figure.status !== "not_submitted") continue;
      seen += 1;
      if (series === "outturn_spending") {
        expect(figure.totalExpenditure).toBeNull();
        expect(figure.totalIncome).toBeNull();
        expect(figure.netCurrentExpenditure).toBeNull();
      } else expect(figure.amount).toBeNull();
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("a submitted outturn row has a number for every measure", () => {
    for (const { series, figure } of allFigures()) {
      if (series !== "outturn_spending" || figure.status !== "submitted") continue;
      for (const measure of Object.keys(RO_MEASURES)) expect(typeof figure[measure], `${figure.year} ${figure.line} ${measure}`).toBe("number");
    }
  });

  it("line 18 appears only from its first year", () => {
    for (const { series, figure } of allFigures()) {
      if (series === "outturn_spending") expect(figure.year >= RO_LINES[figure.line as keyof typeof RO_LINES].firstYear).toBe(true);
    }
  });

  it("a count the publisher suppressed or marked not applicable keeps its marker and has no number", () => {
    let seen = 0;
    for (const { series, figure } of allFigures()) {
      if (series !== "children_looked_after" && series !== "budget") continue;
      const value = series === "budget" ? figure.amount : figure.count;
      if (value === null) {
        seen += 1;
        expect(typeof figure.marker).toBe("string");
        expect(Object.keys(mart.markers)).toContain(figure.marker);
      } else expect(figure.marker).toBeUndefined();
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("a grant name on more than one line gives no single amount and lists the lines", () => {
    for (const { series, figure } of allFigures()) {
      if (series !== "grants_reported" || figure.note !== "same_name_lines") continue;
      expect(figure.amount).toBeNull();
      expect((figure.lines as number[]).length).toBeGreaterThan(1);
    }
  });
});

describe("council returns: geography", () => {
  it("every council code is a site area, an English county, or a listed former council", () => {
    for (const c of mart.councils) {
      const ok = siteCodes.has(c.areaCode) || countyCodes.has(c.areaCode) || formerCodes.has(c.areaCode);
      expect(ok, `${c.areaCode} ${c.areaName}`).toBe(true);
      expect(Boolean(c.former), c.areaCode).toBe(formerCodes.has(c.areaCode));
    }
  });

  it("every former council names successors that are site areas or other former councils", () => {
    for (const f of former) {
      expect(f.ended).toMatch(/^\d{4}-04-01$/);
      for (const code of f.successor_codes.split(" ")) expect(siteCodes.has(code) || formerCodes.has(code), `${f.area_code} -> ${code}`).toBe(true);
    }
  });

  it("a former council has no outturn row after it ended", () => {
    for (const c of mart.councils.filter((c: { former: unknown }) => c.former)) {
      const endYear = Number(c.former.ended.slice(0, 4));
      for (const f of c.outturn_spending) expect(Number(f.year.slice(0, 4)) < endYear, `${c.areaCode} ${f.year}`).toBe(true);
    }
  });

  it("holds the site's Barnsley and Sheffield codes and the loader accepts either", () => {
    const codes = new Set(mart.councils.map((c: { areaCode: string }) => c.areaCode));
    expect(codes.has("E08000016")).toBe(false);
    expect(codes.has("E08000019")).toBe(false);
    expect(returnsAreaCode("E08000016")).toBe("E08000038");
    expect(returnsForArea("E08000016").entries[0]?.areaCode).toBe("E08000038");
    expect(returnsForArea("E08000039").entries[0]?.areaCode).toBe("E08000039");
  });

  it("a district gets its county's entry labelled viaCounty, after its own", () => {
    const district = Object.keys(lookup.districts).find((code) => siteCodes.has(code) && mart.councils.some((c: { areaCode: string }) => c.areaCode === code))!;
    const { entries, viaCounty } = returnsForArea(district);
    expect(entries[0].areaCode).toBe(district);
    expect(entries[0].viaCounty).toBeNull();
    expect(entries[1].viaCounty?.countyCode).toBe(lookup.districts[district].countyCode);
    expect(viaCounty?.countyCode).toBe(lookup.districts[district].countyCode);
    const children = seriesForArea(district, "children_looked_after");
    expect(children.every((f) => f.viaCounty?.countyCode === lookup.districts[district].countyCode)).toBe(true);
  });
});

describe("council returns: reconciliation", () => {
  const extract = parseCsv(read("data/canonical/council_returns/outturn-lines.csv")) as Array<Record<string, string>>;
  const CLASS: Record<string, string> = { "Unitary Authority": "Unitary Authority", UA: "Unitary Authority", "Shire District": "Shire District", SD: "Shire District", "Met District": "Met District", MD: "Met District", London: "London", LB: "London", "Shire County": "Shire County", SC: "Shire County" };
  const n = (v: string | undefined) => (v === undefined || v === "" ? null : Number(v));

  it("recomputed from the extract: England equals the class rows, and each class row equals its councils, by the documented rule", () => {
    let checks = 0;
    for (const yearEnding of [...new Set(extract.map((r) => r.year_ending))]) {
      const year = financialYear(yearEnding);
      const rows = extract.filter((r) => r.year_ending === yearEnding);
      const england = rows.find((r) => r.LA_class === "Eng")!;
      const classRows = rows.filter((r) => r.status === "total" && r.LA_class !== "Eng" && r.LA_class === r.LA_subclass);
      for (const [lineNo, line] of Object.entries(RO_LINES)) {
        if (year < line.firstYear) continue;
        for (const suffix of Object.values(RO_MEASURES)) {
          const col = `${line.column}_${suffix}`;
          const classSum = classRows.reduce((t, r) => t + (n(r[col]) ?? 0), 0);
          expect(Math.abs(n(england[col])! - classSum), `${year} ${col} England`).toBeLessThanOrEqual(Math.ceil((5 + 2) / 2));
          for (const name of new Set(Object.values(CLASS))) {
            const members = rows.filter((r) => r.status !== "total" && CLASS[r.LA_class] === name);
            const submitted = members.filter((r) => r.status === "submitted");
            const sum = submitted.reduce((t, r) => t + (n(r[col]) ?? 0), 0);
            const classRow = n(classRows.find((r) => CLASS[r.LA_class] === name)?.[col]) ?? 0;
            const within = Math.abs(classRow - sum) <= roundingTolerance(submitted.length);
            const estimate = members.length > submitted.length;
            const listed = known.some((k) => k.series === "outturn_spending" && k.year === year && k.line === lineNo && k.class === name);
            expect(within || estimate || listed, `${year} ${col} ${name}: class ${classRow}, councils ${sum}`).toBe(true);
            checks += 1;
          }
        }
      }
    }
    expect(checks).toBeGreaterThan(100);
  });

  it("the mart's own reconciliation agrees everywhere, and every listed difference is used", () => {
    for (const r of mart.reconciliation) expect(r.verdict, `${r.series} ${r.year} ${r.line} ${r.measure}`).toBe("agrees");
    for (const k of known) {
      const used = mart.reconciliation.some((r: { series: string; year: string; line: string; classes: Array<{ class: string; rule: string }> }) =>
        r.series === k.series && r.year === k.year && r.line === k.line && r.classes.some((c) => c.class === k.class && c.rule === "listed known difference")
      );
      expect(used, `${k.series} ${k.year} ${k.line} ${k.class}`).toBe(true);
    }
  });

  it("the stored England rows are the file's England rows", () => {
    for (const f of mart.england.outturn_spending) {
      const row = extract.find((r) => r.LA_class === "Eng" && financialYear(r.year_ending) === f.year)!;
      const col = RO_LINES[f.line as keyof typeof RO_LINES].column;
      expect(f.netCurrentExpenditure).toBe(n(row[`${col}_net_cur_exp`]));
    }
  });

  it("the Department for Education England figure is the national row in the same file", () => {
    const dfe = parseCsv(read("data/canonical/council_returns/dfe-uasc-looked-after.csv")) as Array<Record<string, string>>;
    for (const f of mart.england.children_looked_after) {
      const national = dfe.filter((r) => r.geographic_level === "National" && r.time_period === f.year);
      expect(national.length).toBe(1);
      expect(f.count).toBe(Number(national[0].children_count));
      const councils = dfe.filter((r) => r.geographic_level === "Local authority" && r.time_period === f.year);
      const sum = councils.reduce((t, r) => t + (/^\d+$/.test(r.children_count) ? Number(r.children_count) : 0), 0);
      expect(sum - f.count).toBeLessThanOrEqual(5);
    }
  });

  it("is of the same order as the grants register for 2022-23 children's and leaving care awards", () => {
    // The register's England schemes for unaccompanied children and care leavers are amounts
    // awarded by the Home Office; the RG "Asylum Seekers" line is what councils say they received,
    // and some councils also put their dispersal grant on it while others report on a different
    // timing. Two different bases, so never equal and never combined: the check is only that both
    // describe money of the same size, which would catch a units slip (pounds against thousands)
    // or a missing year.
    const grants = JSON.parse(read("data/marts/grants_register/council-grants.json"));
    const awarded = grants.national
      .filter((r: { edition: string; group: string; schemeTitle: string }) => r.edition === "2022-23" && ["unaccompanied_children", "leaving_care"].includes(r.group) && /ENGLAND/.test(r.schemeTitle))
      .reduce((t: number, r: { amountAwarded: number }) => t + r.amountAwarded, 0);
    const reportedThousands = mart.councils.reduce((t: number, c: { grants_reported: AnyFigure[] }) =>
      t + c.grants_reported.filter((f) => f.year === "2022-23" && f.grant === "Asylum Seekers").reduce((s, f) => s + ((f.amount as number) ?? 0), 0), 0);
    expect(awarded).toBeGreaterThan(0);
    const ratio = (reportedThousands * 1000) / awarded;
    expect(ratio).toBeGreaterThan(0.8);
    expect(ratio).toBeLessThan(1.25);
  });
});

describe("council returns: bases never mix", () => {
  it("the guard throws on two bases, on none, and on an unknown basis", () => {
    expect(() => assertSameBasis([{ basis: "council_outturn" }, { basis: "awarded" }])).toThrow(BasisMixError);
    expect(() => assertSameBasis([{ basis: "council_outturn" }, { basis: "council_budget" }])).toThrow(BasisMixError);
    expect(() => assertSameBasis([])).toThrow(BasisMixError);
    expect(() => assertSameBasis([{ basis: "paid" }])).toThrow(BasisMixError);
    expect(assertSameBasis([{ basis: "published_count" }, { basis: "published_count" }])).toBe("published_count");
  });

  it("the loader returns one basis per series, for every area and for England", () => {
    for (const c of mart.councils) {
      for (const series of SERIES) {
        const rows = seriesForArea(c.areaCode, series);
        if (rows.length) expect(assertSameBasis(rows)).toBe(SERIES_BASIS[series]);
      }
    }
    for (const series of SERIES) {
      const rows = englandReturns(series);
      if (rows.length) expect(assertSameBasis(rows)).toBe(SERIES_BASIS[series]);
    }
  });

  it("the basis list names the four bases, each with a sentence", () => {
    expect(COUNCIL_MONEY_BASIS_VALUES.sort()).toEqual(["awarded", "council_budget", "council_outturn", "published_count"]);
  });
});

describe("council returns: wording", () => {
  // Verbatim publisher text keeps its own punctuation: source titles and pages, quoted guidance,
  // the councils' own spellings, and the title of a cited document.
  const VERBATIM = new Set(["title", "page", "heading", "text", "sourceNames", "sourceTitle", "unitsStatement", "table"]);
  const strings = (value: unknown, key = ""): Array<[string, string]> => {
    if (typeof value === "string") return [[key, value]];
    if (Array.isArray(value)) return value.flatMap((v) => strings(v, key));
    if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => (VERBATIM.has(k) ? [] : strings(v, k)));
    return [];
  };

  it("no reader-visible string in the mart has a dash character or a spaced hyphen", () => {
    for (const [key, s] of strings(mart)) {
      expect(s, key).not.toMatch(/[\u2012\u2013\u2014\u2015]|&[mn]dash;| - /);
    }
  });

  it("the loader and basis module have no dash character", () => {
    for (const text of [loaderText, basisText]) expect(text).not.toMatch(/[\u2012\u2013\u2014\u2015]|&[mn]dash;/);
  });

  it("nothing in the mart or loader speaks of a shortfall, underfunding or a gap, or takes grant from spending", () => {
    for (const text of [martText, loaderText, basisText]) {
      expect(text).not.toMatch(/shortfall|underfund|\bgap/i);
      expect(text).not.toMatch(/grant\w*\s*-\s*\w*(spend|expenditure)|(spend|expenditure)\w*\s*-\s*\w*grant/i);
    }
  });

  it("never names the internal research tools", () => {
    expect(martText).not.toMatch(/AI DOGE|ECA CRM/i);
  });
});
