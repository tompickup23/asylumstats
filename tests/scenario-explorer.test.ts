import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SHOW_SCENARIO_EXPLORER } from "../src/lib/scenario-explorer";

/** The explorer may only be shown beside a projection its own range contains. */
const read = (file: string) => JSON.parse(readFileSync(join(process.cwd(), "src/data/live", file), "utf8"));
const RECODES: Record<string, string> = { E08000016: "E08000038", E08000019: "E08000039", E08000038: "E08000016", E08000039: "E08000019" };

describe("the projection scenario explorer", () => {
  it.skipIf(!SHOW_SCENARIO_EXPLORER)("contains the published 2051 projection in every area it covers", () => {
    const scenarios = read("scenario-summaries.json").areas as Record<string, Record<string, Record<string, { wbiPct: number }>>>;
    const projections = read("ethnic-projections.json").areas;
    const outside = Object.entries(scenarios).filter(([code, byScenario]) => {
      const published = (projections[code] ?? projections[RECODES[code]])?.projections?.["2051"]?.white_british;
      if (published === undefined) return false;
      const values = Object.values(byScenario).flatMap((s) => (s["2051"] ? [s["2051"].wbiPct] : []));
      return published < Math.min(...values) - 0.05 || published > Math.max(...values) + 0.05;
    });
    expect(outside.map(([code]) => code)).toEqual([]);
  });

  const page = join(process.cwd(), "dist/places/birmingham/index.html");
  it.skipIf(SHOW_SCENARIO_EXPLORER || !existsSync(page))("is absent from the built place page while switched off", () => {
    expect(readFileSync(page, "utf8")).not.toContain("Scenario explorer");
  });
});
