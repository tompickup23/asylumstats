import { describe, expect, it } from "vitest";
import { EXPECTED_SHA256, sniff } from "../scripts/fetch/fetch-council-returns.mjs";
import { guidanceBlock, htmlLines } from "../scripts/transform/transform-council-returns.mjs";

describe("fetch-council-returns sniff", () => {
  it("knows an OpenDocument spreadsheet, a CSV header and JSON", () => {
    const ods = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(26), Buffer.from("mimetypeapplication/vnd.oasis.opendocument.spreadsheet")]);
    expect(sniff(ods)).toBe("ods");
    expect(sniff(Buffer.from("\uFEFFyear_ending,ONS_code,LA_LGF_code,LA_name,status\n201803,E92000001"))).toBe("csv");
    expect(sniff(Buffer.from("time_period,time_identifier,geographic_level,country_code\n"))).toBe("csv");
    expect(sniff(Buffer.from('{"title":"x"}'))).toBe("json");
  });

  it("refuses a plain ZIP, a bot check page and anything else", () => {
    expect(sniff(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("word/document.xml")]))).toBe("zip");
    expect(sniff(Buffer.from("<!DOCTYPE html><html><title>Just a moment...</title>"))).toBe("html");
    expect(sniff(Buffer.from("Page not found"))).toBe("unknown");
  });

  it("holds a 64 character hash for every expected file", () => {
    for (const { sha256, how } of Object.values(EXPECTED_SHA256)) {
      expect(sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(["checked", "recorded"]).toContain(how);
    }
  });
});

describe("guidance extraction", () => {
  const html =
    "<h2>RO3: Social care and public health</h2><h4>Line 18 - Children looked after</h4><p>Include <abbr title='x'>UASC</abbr> costs.</p>" +
    "<p>Line 18 corresponds to line 3.1.1.</p><h4>Line 19 Other</h4><p>Other text.</p><h2>RO4: Housing</h2><h4>Line 18 Housing</h4>";

  it("reads the block under a line heading in its own form's section, inline markup dropped", () => {
    const lines = htmlLines(html);
    expect(guidanceBlock(lines, "RO3:", "RO4:", "18")).toEqual(["Line 18 - Children looked after", "Include UASC costs.", "Line 18 corresponds to line 3.1.1."]);
    expect(guidanceBlock(lines, "RO3:", "RO4:", "1")).toBeNull();
  });
});
