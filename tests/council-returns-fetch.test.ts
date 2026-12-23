import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CHECKED_SHA256, FIRST_RG_YEAR, sniff } from "../scripts/fetch/fetch-council-returns.mjs";
import { guidanceSection, roundingTolerance } from "../scripts/transform/transform-council-returns.mjs";

const manifest = JSON.parse(readFileSync(new URL("../data/raw/council_returns/_manifest.json", import.meta.url), "utf8"));

describe("fetch-council-returns sniff", () => {
  it("knows an OpenDocument spreadsheet, a CSV and JSON by their first bytes", () => {
    const ods = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(26), Buffer.from("mimetypeapplication/vnd.oasis.opendocument.spreadsheet")]);
    expect(sniff(ods)).toBe("ods");
    expect(sniff(Buffer.from("\uFEFFyear_ending,ONS_code,LA_name\n201803,E06000001,Hartlepool\n"))).toBe("csv");
    expect(sniff(Buffer.from('{"document_type":"html_publication"}'))).toBe("json");
  });

  it("refuses a bot check page, a plain ZIP and anything else", () => {
    expect(sniff(Buffer.from("<!DOCTYPE html><html><title>Just a moment...</title>"))).toBe("html");
    expect(sniff(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("word/document.xml")]))).toBe("zip");
    expect(sniff(Buffer.from("plain words with no commas"))).toBe("unknown");
  });

  it("the manifest names every file with its publisher page, URL, size, sha256 and fetch date", () => {
    const ids = manifest.map((m: { id: string }) => m.id);
    for (const id of ["ro_multi_year", "ro_multi_year_guidance", "ro_specific_guidance", "dfe_cla_characteristics"]) expect(ids).toContain(id);
    expect(ids.filter((id: string) => id.startsWith("rg_detailed_")).length).toBeGreaterThanOrEqual(4);
    expect(ids.some((id: string) => id.startsWith("ra_budget_"))).toBe(true);
    for (const m of manifest) {
      expect(m.url).toMatch(/^https:\/\//);
      expect(m.pageUrl).toMatch(/^https:\/\/(www\.gov\.uk|explore-education-statistics\.service\.gov\.uk)\//);
      expect(m.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(m.bytes).toBeGreaterThan(1000);
      expect(m.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    for (const id of manifest.filter((m: { id: string }) => m.id.startsWith("rg_detailed_")).map((m: { edition: string }) => m.edition)) {
      expect(Number(id.slice(0, 4))).toBeGreaterThanOrEqual(FIRST_RG_YEAR);
    }
  });

  it("every hand-checked hash is a sha256", () => {
    for (const hash of Object.values(CHECKED_SHA256)) expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("transform-council-returns helpers", () => {
  it("rounding tolerance grows with the number of figures summed and is never below 2", () => {
    expect(roundingTolerance(1)).toBeGreaterThanOrEqual(2);
    expect(roundingTolerance(300)).toBeGreaterThan(roundingTolerance(30));
    expect(roundingTolerance(300)).toBeLessThan(300 / 2);
  });

  it("reads one guidance section as published, stopping at the next heading", () => {
    const body = '<h3 id="line-26-x">Line 26 Children’s social care – Asylum Seekers</h3><p>Services to <abbr title="x">UASC</abbr>.</p><ul><li>One</li></ul><h3 id="line-27">Line 27</h3><p>Other</p>';
    expect(guidanceSection(body, "line-26-x")).toEqual({ heading: "Line 26 Children’s social care – Asylum Seekers", text: "Services to UASC. One" });
    expect(guidanceSection(body, "missing")).toBeNull();
  });
});
