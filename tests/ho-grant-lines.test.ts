import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/lib/csv-parser.mjs";
import {
  buildGrantLines,
  GROUPS,
  loadReferenceTable,
  parseGrantTransaction,
  rateFit
} from "../scripts/lib/ho-grant-lines.mjs";
import { combinable } from "../src/lib/council-money-basis";
import { grantLinesAreaCode, grantLinesForArea, loadHomeOfficeGrantLines } from "../src/lib/home-office-grants";

/**
 * Home Office grant lines by scheme reference. Shape and cross-source agreement only: no
 * figure from one month's file is pinned, because the next file moves every total.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const mart = JSON.parse(read("data/marts/ho_spend/ho-grant-lines.json"));
const extract = parseCsv(read("data/canonical/ho_spend_grants/grant-lines.csv")) as Array<Record<string, string>>;
const referenceRows = parseCsv(read("data/manual/grant-references.csv")) as Array<Record<string, string>>;
const outOfScopeRows = parseCsv(read("data/manual/grant-references-out-of-scope.csv")) as Array<Record<string, string>>;
const references = loadReferenceTable(
  new URL("../data/manual/grant-references.csv", import.meta.url).pathname,
  new URL("../data/manual/grant-references-out-of-scope.csv", import.meta.url).pathname
);
const areas = JSON.parse(read("data/marts/uk_routes/local-route-latest.json")).areas as Array<{ areaCode: string }>;
const lookup = JSON.parse(read("src/data/lookups/district-to-utla.json"));
const siteCodes = new Set<string>([
  ...areas.map((a) => a.areaCode),
  ...Object.values(lookup.districts as Record<string, { countyCode: string }>).map((d) => d.countyCode)
]);
const pence = (n: number) => Math.round(n * 100);

describe("transaction number parser", () => {
  it("reads every part of a well formed number", () => {
    expect(parseGrantTransaction("1406976-FY26-27_2026-09-28_474_4355196-59313-128128-9-2026")).toEqual({
      batch: "1406976",
      yearTag: "2026-27",
      transactionDate: "2026-09-28",
      reference: "474",
      id: "4355196",
      payeeId: "59313",
      amountToken: "128128",
      month: 9,
      year: 2026
    });
  });

  it("returns null for anything else", () => {
    for (const bad of [
      "",
      null,
      undefined,
      "1286562-20038135-113026-6555-8-2026",
      "1418194-186797/4809000469-243944-3617855-8-2026",
      "1406976-FY26-28_2026-09-28_474_4355196-59313-128128-9-2026",
      "1406976-FY99-01_2026-09-28_474_4355196-59313-128128-9-2026",
      "1406976-FY26-27_2026-02-30_474_4355196-59313-128128-9-2026",
      "1406976-FY26-27_2026-09-28_474_4355196-59313-128128-13-2026",
      "1406976-FY26-27_2026-09-28_47_4355196-59313-128128-9-2026",
      "1406976-FY26-27_2026-09-28_ABC_4355196-59313-128128-9-2026",
      "1406976-FY26-27_2026-09-28_474_4355196-59313-128128-9-2026-x",
      "1406976-FY26-27_2026-09-28_474_4355196-59313-9-2026"
    ]) {
      expect(parseGrantTransaction(bad), String(bad)).toBeNull();
    }
    expect(parseGrantTransaction("1406976-FY99-00_2026-09-28_474_4355196-59313-128128-9-2026")?.yearTag).toBe("2099-00");
  });
});

describe("rate fit", () => {
  const nightly = { rate_gbp: "143", rate_basis: "nightly", incentives_gbp: "10000;5000" };
  const weekly = { rate_gbp: "270", rate_basis: "weekly", incentives_gbp: "" };
  it("classifies without counting", () => {
    expect(rateFit(143 * 91, nightly)).toBe("exact");
    expect(rateFit(30000, nightly)).toBe("incentive");
    expect(rateFit(77500, nightly)).toBe("neither");
    expect(rateFit((270 / 7) * 1017, weekly)).toBe("exact");
    expect(rateFit(Math.round((270 / 7) * 19352 * 100) / 100 - 0.1, weekly)).toBe("exact");
    expect(rateFit(1000, weekly)).toBe("neither");
  });
});

describe("reference table", () => {
  it("has one row per reference and year, in a known group", () => {
    const keys = referenceRows.map((r) => `${r.reference}|${r.financial_year}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const r of referenceRows) expect(GROUPS, r.reference).toContain(r.scheme_group);
  });

  it("gives a URL and the printed words for every scheme read in an instruction, and a reason for every inferred one", () => {
    for (const r of referenceRows) {
      if (r.inferred === "false") {
        expect(r.url, r.reference).toMatch(/^https:\/\/(assets\.publishing\.service\.gov\.uk|web\.archive\.org\/web\/\d+id_\/https:\/\/assets\.publishing\.service\.gov\.uk)\//);
        expect(r.url_kind === "govuk" || r.url_kind === "internet_archive_of_govuk").toBe(true);
        expect(r.url_kind === "internet_archive_of_govuk").toBe(r.url.startsWith("https://web.archive.org/"));
        expect(r.printed_label.length, r.reference).toBeGreaterThan(5);
        expect(r.printed_number, r.reference).toMatch(new RegExp(`${r.reference}|\\d{3}-\\d{3}`));
        expect(r.instruction_title.length).toBeGreaterThan(10);
        if (r.printed_number.includes("-")) {
          const [low, high] = r.printed_number.split("-").map(Number);
          expect(Number(r.reference)).toBeGreaterThanOrEqual(low);
          expect(Number(r.reference)).toBeLessThanOrEqual(high);
        }
      } else {
        expect(r.inferred).toBe("true");
        expect(r.inferred_reason.length, r.reference).toBeGreaterThan(30);
      }
      if (r.rate_gbp) expect(r.rate_paragraph && r.rate_words, r.reference).toBeTruthy();
    }
  });

  it("keeps in scope and out of scope apart, each with a reason", () => {
    for (const row of outOfScopeRows) {
      expect(row.reason.length).toBeGreaterThan(30);
      if (row.kind === "reference") expect(references.byReference.has(row.value)).toBe(false);
    }
  });
});

describe("grant lines mart", () => {
  it("is on one basis and every figure names its sources", () => {
    expect(mart.basis).toBe("published_transaction");
    let figures = 0;
    const walk = (node: unknown) => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node || typeof node !== "object") return;
      const o = node as Record<string, unknown>;
      if ("amountGbp" in o && "basis" in o) {
        figures += 1;
        expect(o.basis).toBe("published_transaction");
        if ("sources" in o) {
          expect((o.sources as string[]).length).toBeGreaterThan(0);
          for (const id of o.sources as string[]) expect(mart.sources[id], id).toBeTruthy();
        }
      } else if ("amountGbp" in o && !("lines" in o && Object.keys(o).length === 2)) {
        throw new Error(`figure without a basis: ${JSON.stringify(o).slice(0, 120)}`);
      }
      Object.values(o).forEach(walk);
    };
    walk(mart);
    expect(figures).toBeGreaterThan(0);
    for (const source of Object.values(mart.sources) as Array<{ url: string; title: string }>) {
      expect(source.url).toMatch(/^https:\/\/assets\.publishing\.service\.gov\.uk\//);
      expect(source.title).toMatch(/^Home Office: /);
    }
    expect(() => combinable([{ basis: "published_transaction" }, { basis: "awarded" }])).toThrow();
  });

  it("puts every line's reference in the reference table", () => {
    const known = new Set(referenceRows.map((r) => r.reference));
    for (const line of extract) expect(known.has(line.reference), line.reference).toBe(true);
    for (const r of mart.national.byReference) expect(known.has(r.reference)).toBe(true);
  });

  it("reconciles inside the mart and with the extract", () => {
    const extractByRef = new Map<string, number>();
    for (const line of extract) extractByRef.set(line.reference, (extractByRef.get(line.reference) ?? 0) + pence(Number(line.amount_gbp)));
    let all = 0;
    for (const r of mart.national.byReference) {
      const total = pence(r.amountGbp);
      all += total;
      expect(pence(r.council.amountGbp) + pence(r.nonCouncil.amountGbp) + pence(r.unmatched.amountGbp), r.reference).toBe(total);
      expect(r.council.lines + r.nonCouncil.lines + r.unmatched.lines).toBe(r.lines);
      expect(Object.values(r.yearTags as Record<string, { amountGbp: number }>).reduce((t, y) => t + pence(y.amountGbp), 0)).toBe(total);
      expect(extractByRef.get(r.reference), r.reference).toBe(total);
      const councilRows = mart.councils.filter((c: { references: string[] }) => c.references.length === 1 && c.references[0] === r.reference);
      expect(councilRows.reduce((t: number, c: { amountGbp: number }) => t + pence(c.amountGbp), 0)).toBeLessThanOrEqual(total);
    }
    expect(mart.national.byMonth.reduce((t: number, m: { amountGbp: number }) => t + pence(m.amountGbp), 0)).toBe(all);
    expect(mart.national.byMonth.reduce((t: number, m: { lines: number }) => t + m.lines, 0)).toBe(extract.length);
    for (const group of GROUPS) {
      const byRef = mart.national.byReference.filter((r: { group: string }) => r.group === group).reduce((t: number, r: { council: { amountGbp: number } }) => t + pence(r.council.amountGbp), 0);
      const rows = mart.councils.filter((c: { group: string }) => c.group === group).reduce((t: number, c: { amountGbp: number }) => t + pence(c.amountGbp), 0);
      expect(rows, group).toBe(byRef);
    }
  });

  it("places councils only on site areas or counties, and never a regional partnership", () => {
    for (const c of mart.councils) expect(siteCodes.has(c.areaCode), c.areaCode).toBe(true);
    for (const line of extract) {
      if (line.area_code) expect(siteCodes.has(line.area_code), line.area_code).toBe(true);
      if (line.scheme_group === "regional_partnership") expect(line.area_code).toBe("");
      expect(line.recipient_type === "council").toBe(Boolean(line.area_code));
    }
    expect(mart.councils.some((c: { group: string }) => c.group === "regional_partnership")).toBe(false);
    for (const u of mart.unmatched) expect(u.reason.length).toBeGreaterThan(5);
  });

  it("states coverage and the under £25,000 rule", () => {
    expect(mart.coverage.firstMonth <= mart.coverage.lastMonth).toBe(true);
    expect(mart.coverage.threshold).toMatch(/under £25,000 are not published/);
    expect(mart.coverage.history).toMatch(/2010.*2018/);
    expect(mart.notPublishedCaution).toMatch(/Not published is not unpaid/);
  });

  it("stores the rate fit as counts of lines only", () => {
    for (const f of mart.rateFit) {
      expect(Object.keys(f).sort()).toEqual(["exactMultiple", "financialYear", "group", "incentive", "incentiveTest", "key", "lines", "neither", "test"]);
      expect(f.exactMultiple + f.incentive + f.neither).toBe(f.lines);
    }
  });
});

describe("grant lines words", () => {
  // Verbatim official text keeps its own punctuation: payee and expense area as published, titles, URLs.
  const VERBATIM = new Set(["payee", "title", "publication", "url", "pageUrl", "value"]);
  const strings: Array<{ key: string; value: string }> = [];
  const keys: string[] = [];
  const collect = (node: unknown, key = "") => {
    if (typeof node === "string") strings.push({ key, value: node });
    else if (Array.isArray(node)) node.forEach((item) => collect(item, key));
    else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        keys.push(k);
        collect(v, k);
      }
    }
  };
  collect(mart);
  const loaderSource = read("src/lib/home-office-grants.ts");
  const libSource = read("scripts/lib/ho-grant-lines.mjs");

  it("uses no dash characters outside verbatim text", () => {
    for (const { key, value } of strings) {
      if (VERBATIM.has(key)) continue;
      expect(value, key).not.toMatch(/[\u2013\u2014]| - /);
    }
    for (const row of referenceRows) {
      for (const [k, v] of Object.entries(row)) {
        if (["instruction_title", "instruction_heading", "printed_label", "rate_words", "url", "page_url"].includes(k)) continue;
        expect(v, k).not.toMatch(/[\u2013\u2014]| - /);
      }
    }
    for (const row of outOfScopeRows) expect(row.reason).not.toMatch(/[\u2013\u2014]| - /);
    for (const source of [loaderSource, libSource]) {
      for (const literal of source.match(/"[^"\n]{20,}"/g) ?? []) expect(literal).not.toMatch(/[\u2013\u2014]| - /);
    }
  });

  it("names or implies no count of children, nights, weeks or people", () => {
    const COUNT_KEY = /child|night|week|people|person|implied|days?$|head/i;
    for (const k of keys) {
      if (/^\d{4}-\d{2}$/.test(k)) continue;
      expect(k).not.toMatch(COUNT_KEY);
    }
    for (const column of Object.keys(extract[0] ?? {})) expect(column).not.toMatch(COUNT_KEY);
    const COUNT_WORDS = /\b\d[\d,.]*\s+(children|child|nights?|weeks?|people|persons?|days?|care leavers?)\b|\b(number|count) of (children|nights|weeks|people|days|care leavers)\b|\bimplied\b|\bequivalent to\b/i;
    for (const { key, value } of strings) expect(value, key).not.toMatch(COUNT_WORDS);
    for (const source of [loaderSource, libSource]) {
      expect(source).not.toMatch(/\b(childNights|careLeaverDays|impliedChildren|implied[A-Z]\w*|nightsPaid|weeksPaid)\b/);
    }
  });
});

describe("grant lines loader", () => {
  it("returns nothing, not zero, for an area with no published line, with the caution", () => {
    const withLines = new Set(loadHomeOfficeGrantLines().councils.map((c) => c.areaCode));
    const none = areas.map((a) => a.areaCode).find((code) => {
      if (withLines.has(code)) return false;
      const county = lookup.districts[code]?.countyCode;
      return !county || !withLines.has(county);
    });
    expect(none).toBeTruthy();
    const result = grantLinesForArea(none as string);
    expect(result.schemes).toEqual([]);
    expect(result.viaCounty).toBeNull();
    expect(result.notPublishedCaution).toMatch(/Not published is not unpaid/);
    expect(result.cautions.length).toBeGreaterThan(3);
  });

  it("adds the county's lines to a district, labelled and kept apart, and sums inside one basis", () => {
    const district = Object.keys(lookup.districts).find((code) =>
      loadHomeOfficeGrantLines().councils.some((c) => c.areaCode === lookup.districts[code].countyCode)
    ) as string;
    const result = grantLinesForArea(district);
    expect(result.viaCounty?.countyCode).toBe(lookup.districts[district].countyCode);
    for (const scheme of result.schemes) {
      expect(scheme.basis).toBe("published_transaction");
      const rows = loadHomeOfficeGrantLines().councils.filter((c) => c.areaCode === scheme.areaCode && c.group === scheme.group);
      expect(pence(scheme.amountGbp)).toBe(rows.reduce((t, c) => t + pence(c.amountGbp), 0));
      expect(Object.keys(scheme.yearTags).sort()).toEqual(rows.map((c) => c.yearTag).sort());
      if (scheme.areaCode !== result.areaCode) expect(scheme.viaCounty).not.toBeNull();
    }
  });

  it("accepts either Barnsley or Sheffield code", () => {
    expect(grantLinesAreaCode("E08000019")).toBe("E08000039");
    expect(grantLinesForArea("E08000019").schemes).toEqual(grantLinesForArea("E08000039").schemes);
  });
});

describe("build refusals", () => {
  const manifest = [{ file: "f.csv", title: "Home Office: October 2026", url: "https://assets.publishing.service.gov.uk/media/x/f.csv", publication: "p" }];
  const matcher = {
    match: (name: string) =>
      /MIDDLESBROUGH/.test(name)
        ? { areaCode: "E06000002", areaName: "Middlesbrough", recipientType: "council", method: "normaliser", note: "" }
        : { areaCode: null, areaName: null, recipientType: null, method: "none", note: "" }
  };
  const parseDate = (raw: string) => {
    const m = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null;
  };
  const row = (over: Record<string, unknown>) => ({
    file: "f.csv",
    date: "05/10/2026",
    expenseType: "GRANT",
    expenseArea: "UKAG -UK Asylum Group",
    supplier: "MIDDLESBROUGH BOROUGH COUNCIL 1 (G)",
    txn: "1406976-FY26-27_2026-10-01_375_4355196-59313-50000-10-2026",
    amount: 500,
    ...over
  });
  type Built = { lines: Array<Record<string, unknown>>; problems: string[]; mart: { outOfScope: Array<{ lines: number }>; coverage: { firstMonth: string | null; monthsWithoutLines: string[] } } };
  const run = (rows: Array<Record<string, unknown>>) => buildGrantLines({ rows, parseDate, manifest, references, matcher }) as unknown as Built;

  it("never places a regional partnership grant on its host council", () => {
    const { lines, problems } = run([row({})]);
    expect(problems).toEqual([]);
    expect(lines[0].placement).toBe("nonCouncil");
    expect(lines[0].areaCode).toBeNull();
  });

  it("refuses an unparseable number or an unknown reference under a watched area", () => {
    expect(run([row({ txn: "1286562-20038135-113026-6555-8-2026" })]).problems.length).toBe(1);
    expect(run([row({ txn: "1406976-FY26-27_2026-10-01_999_4355196-59313-50000-10-2026" })]).problems[0]).toMatch(/reference 999/);
    expect(run([row({ expenseArea: "ICS - Immigration and Citizenship Service", txn: "bad" })]).problems.length).toBe(1);
  });

  it("ignores other areas, earlier months and listed areas, and copes with no lines at all", () => {
    expect(run([row({ expenseArea: "PSG - Public Safety Group", txn: "bad" })]).lines).toEqual([]);
    expect(run([row({ date: "05/07/2026", txn: "bad" })]).problems).toEqual([]);
    const listed = run([row({ expenseArea: "UKIE - Immigration Enforcement", txn: "bad" })]);
    expect(listed.problems).toEqual([]);
    expect(listed.mart.outOfScope[0].lines).toBe(1);
    const empty = run([]);
    expect(empty.problems).toEqual([]);
    expect(empty.mart.coverage.firstMonth).toBeNull();
    expect(empty.mart.coverage.monthsWithoutLines).toEqual(["2026-10"]);
  });
});
