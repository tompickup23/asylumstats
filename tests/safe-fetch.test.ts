import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { curlTarget, safeFileName, safeUrl } from "../scripts/lib/safe-fetch.mjs";

const RAW = new URL("../data/raw/council_returns", import.meta.url).pathname;

describe("safe fetch guards", () => {
  it("accepts https on the publisher hosts only", () => {
    expect(safeUrl("https://assets.publishing.service.gov.uk/media/x/RG.ods")).toBe("https://assets.publishing.service.gov.uk/media/x/RG.ods");
    for (const bad of ["http://www.gov.uk/x", "file:///etc/passwd", "https://evil.example/x.csv", "https://www.gov.uk.evil.example/x", "-o/tmp/x", "https://user:pw@www.gov.uk/x", "https://www.gov.uk:8443/x"]) {
      expect(() => safeUrl(bad), bad).toThrow();
    }
  });

  it("accepts a plain data file name and nothing that leaves the raw folder", () => {
    expect(safeFileName("RG_2022-23_Other_Grants_July.ods", RAW)).toBe("RG_2022-23_Other_Grants_July.ods");
    expect(safeFileName("grants-register-2024-25.ods", RAW)).toBe("grants-register-2024-25.ods");
    for (const bad of ["../package.json", "..%2Fx.csv", "/etc/passwd", "a/b.csv", ".hidden.csv", "x.sh", "", "x..csv"]) {
      expect(() => safeFileName(bad, RAW), bad).toThrow();
    }
  });

  it("puts the URL after --url with the https only options", () => {
    const args = curlTarget("https://www.gov.uk/api/content/x", "/tmp/out.part");
    expect(args.slice(-2)).toEqual(["--url", "https://www.gov.uk/api/content/x"]);
    for (const option of ["--proto", "=https", "--proto-redir", "--globoff"]) expect(args).toContain(option);
    expect(() => curlTarget("http://www.gov.uk/x")).toThrow();
  });

  it("is the one copy both fetch scripts use", () => {
    for (const script of ["scripts/fetch/fetch-council-returns.mjs", "scripts/fetch/fetch-grants-register.mjs"]) {
      const source = readFileSync(new URL(`../${script}`, import.meta.url), "utf8");
      expect(source, script).toMatch(/from "\.\.\/lib\/safe-fetch\.mjs"/);
      expect(source, script).not.toMatch(/function safeUrl|function safeFileName/);
      // Every execFileSync("curl", ...) call ends its arguments with curlTarget(...).
      const calls = source.match(/execFileSync\(\s*"curl",[\s\S]*?\]/g) ?? [];
      expect(calls.length, script).toBeGreaterThan(0);
      for (const call of calls) expect(call, script).toMatch(/\.\.\.(curlTarget\(url\)|args)\]/);
    }
  });
});
