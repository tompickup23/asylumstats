import { describe, expect, it } from "vitest";
import { EDITIONS, sniff } from "../scripts/fetch/fetch-grants-register.mjs";

describe("fetch-grants-register sniff", () => {
  it("knows an OpenDocument spreadsheet by its first entry", () => {
    const head = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(26), Buffer.from("mimetypeapplication/vnd.oasis.opendocument.spreadsheet")]);
    expect(sniff(head)).toBe("ods");
  });

  it("refuses a plain ZIP, a bot check page and anything else", () => {
    expect(sniff(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("word/document.xml")]))).toBe("zip");
    expect(sniff(Buffer.from("<!DOCTYPE html><html><title>Just a moment...</title>"))).toBe("html");
    expect(sniff(Buffer.from("Identifier,Title\n"))).toBe("unknown");
  });

  it("names a GOV.UK statistics page and a checked hash for every edition", () => {
    for (const edition of EDITIONS) {
      expect(edition.slug).toMatch(/^government-grants-statistics-\d{4}-to-\d{4}$/);
      expect(edition.expectedSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
