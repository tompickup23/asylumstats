import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  REFUSAL_MAX_AGE_DAYS,
  REFUSED_EXIT_CODE,
  botCheckTitle,
  refusalStatus,
  refusalVerdict
} from "../scripts/lib/fetch-refusal.mjs";

/**
 * A host that answers 403 or 429 is up and has turned the runner away. The regional
 * sources fetch treats that as a skip while a recent fetch is on record, and as a
 * failure once it is not. These check the rule, and that the refresh workflow still
 * reads the exit code the fetch uses for a skip.
 */
describe("fetch refusal rule", () => {
  it("reads 403 and 429 from curl -f as a refusal", () => {
    expect(refusalStatus({ stderr: "curl: (22) The requested URL returned error: 403\n" })).toBe(403);
    expect(refusalStatus({ message: "Command failed\ncurl: (22) The requested URL returned error: 429" })).toBe(429);
  });

  it("does not read a dead or broken host as a refusal", () => {
    expect(refusalStatus({ stderr: "curl: (22) The requested URL returned error: 404" })).toBeNull();
    expect(refusalStatus({ stderr: "curl: (22) The requested URL returned error: 500" })).toBeNull();
    expect(refusalStatus({ stderr: "curl: (28) Operation timed out after 90000 milliseconds" })).toBeNull();
    expect(refusalStatus({ stderr: "curl: (6) Could not resolve host: example.invalid" })).toBeNull();
    expect(refusalStatus(undefined)).toBeNull();
  });

  it("skips while the last good fetch is inside the limit, and fails after it", () => {
    const now = new Date("2026-12-12T12:00:00Z");
    const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

    expect(refusalVerdict({ lastFetchedAt: daysAgo(1), now })).toEqual({ skip: true, ageDays: 1 });
    expect(refusalVerdict({ lastFetchedAt: daysAgo(REFUSAL_MAX_AGE_DAYS), now }).skip).toBe(true);
    expect(refusalVerdict({ lastFetchedAt: daysAgo(REFUSAL_MAX_AGE_DAYS + 1), now }).skip).toBe(false);
  });

  it("never skips when no earlier fetch is on record", () => {
    const now = new Date("2026-12-12T12:00:00Z");
    expect(refusalVerdict({ lastFetchedAt: undefined, now })).toEqual({ skip: false, ageDays: null });
    expect(refusalVerdict({ lastFetchedAt: "not a date", now })).toEqual({ skip: false, ageDays: null });
  });

  it("the refresh workflow reads the same exit code the fetch uses", () => {
    const workflow = fs.readFileSync(".github/workflows/refresh-data.yml", "utf8");
    expect(workflow).toContain(`if [ "$code" -eq ${REFUSED_EXIT_CODE} ]; then`);
    expect(workflow).toContain("node scripts/fetch/fetch-regional-sources.mjs");
  });

  it("the fetch script parses", () => {
    const result = spawnSync(process.execPath, ["--check", "scripts/fetch/fetch-regional-sources.mjs"]);
    expect(result.status).toBe(0);
  });

  it("reads a bot check page as a refusal, whatever status carried it", () => {
    // The page www.nemp.org.uk served the refresh runner on 19 December 2026, with a 200.
    expect(botCheckTitle("<html><head><title>One moment, please...</title></head><body></body></html>")).toBe(
      "One moment, please..."
    );
    expect(botCheckTitle("<title>\n  Just a moment...\n</title>")).toBe("Just a moment...");
    expect(botCheckTitle('<TITLE lang="en">Attention Required! | Cloudflare</TITLE>')).toContain("Attention Required");
  });

  it("does not read a real page as a bot check", () => {
    expect(botCheckTitle("<title>Data - North East Migration Partnership</title>")).toBeNull();
    // Only the title counts: a real page may mention a bot check in its body.
    expect(botCheckTitle("<title>Statistics</title><p>One moment, please...</p>")).toBeNull();
    expect(botCheckTitle("<p>no title at all</p>")).toBeNull();
    expect(botCheckTitle(undefined)).toBeNull();
  });

  it("the fetch checks each saved page before the manifest is written", () => {
    const source = fs.readFileSync("scripts/fetch/fetch-regional-sources.mjs", "utf8");
    const check = source.indexOf("botCheckTitle(readFileSync(");
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(source.indexOf("stopRefused(pageRefusals)"));
    expect(source.indexOf("stopRefused(pageRefusals)")).toBeLessThan(source.indexOf("const manifest = {"));
  });
});

/**
 * The transform refuses a partner list shorter than the one held. That refusal has to
 * come before any write: on 19 December 2026 it came after, and the canonical list was
 * left at 8 assets while the live file the site reads kept 12.
 */
describe("regional partner list", () => {
  it("is refused before anything is written", () => {
    const source = fs.readFileSync("scripts/transform/transform-regional-sources.mjs", "utf8");
    const guard = source.indexOf("REFUSING to write a shorter partner list");
    const writes = [...source.matchAll(/^write(?:Json|Ndjson)\(/gm)].map((match) => match.index ?? -1);
    expect(guard).toBeGreaterThan(-1);
    expect(writes.length).toBeGreaterThan(5);
    expect(Math.min(...writes)).toBeGreaterThan(guard);
    // The held files are cleared only once the transform is past every refusal.
    expect(source.indexOf("\nensureCleanDir(canonicalDir);")).toBeGreaterThan(guard);
  });
});
