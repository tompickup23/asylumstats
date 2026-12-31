import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import mart from "../src/data/live/grant-rates-nationality.json";
import manifest from "../data/raw/manifests/uk_routes.json";
import { grantRateSource, latestYearRange, nationalityName, pooledRange, ratePct } from "../src/lib/grant-rates";
import { fmtInt, formatLongDate, initialGrantRate } from "../src/lib/headline-figures";
import { descriptionWidth, titleWidth, DESCRIPTION_LIMIT_PX, TITLE_LIMIT_PX } from "../src/lib/serp";

/**
 * The grant rate by nationality finding and the /national/ block, held to one mart and the mart to
 * the Home Office's summary table. No release figure is typed here: after a rebuild on a new
 * edition the mart checks still pass, and the prose checks name each sentence to bring into line.
 */
const { summary, thresholds, minDecisions, latestYear, pooledPeriod, outcomeAnalysis, reconciliation, source } = mart;
const pct = (d: { grants: number; refusals: number }) => (d.grants / (d.grants + d.refusals)) * 100;
const row = (name: string) => mart.table.find((r) => nationalityName(r.nationality).replace(/ \(Burma\)$/, "") === name)!;
const sum = (rows: Array<{ grants: number; refusals: number }>, key: "grants" | "refusals") => rows.reduce((n, r) => n + r[key], 0);

describe("the grant rate mart", () => {
  it("gives the total rate the Home Office prints in Asy_00b", () => {
    expect(reconciliation.table).toBe("Asy_00b");
    expect(reconciliation.nationalitiesChecked).toBeGreaterThanOrEqual(10);
    expect(latestYear.grantRatePct).toBe(reconciliation.grantRatePct);
    expect(latestYear.quarters).toHaveLength(4);
  });

  // The refresh job moves the dashboard to a new release before a person rebuilds this mart, and
  // a release can revise earlier quarters, so the two are compared only on the same release.
  it.skipIf(source.published !== manifest.releaseDate)("agrees with initialGrantRate() on the same release", () => {
    const rate = initialGrantRate()!;
    expect([latestYear.grants, latestYear.refusals, latestYear.grantRatePct]).toEqual([rate.grants, rate.refusals, rate.pct]);
  });

  it("adds up: listed, too few and not a nationality never exceed the total", () => {
    for (const key of ["grants", "refusals"] as const) {
      const listed = sum(mart.table, key) + sum(mart.tooFewInLatestYear, key) + sum(mart.notNationalities, key);
      expect(listed).toBeLessThanOrEqual(latestYear[key]);
      expect(listed / latestYear[key]).toBeGreaterThan(0.95);
    }
  });

  it("computes every rate, order, threshold and flag from its own counts", () => {
    for (const r of [...mart.table, latestYear, pooledPeriod, ...mart.table.map((t) => t.pooled)]) {
      expect(r.decisions).toBe(r.grants + r.refusals);
      expect(Math.abs(r.grantRatePct - pct(r))).toBeLessThan(0.0501);
    }
    const rates = mart.table.map(pct);
    expect(rates).toEqual([...rates].sort((a, b) => b - a));
    expect(Math.min(...mart.table.map((r) => r.decisions))).toBeGreaterThanOrEqual(minDecisions);
    for (const r of mart.tooFewInLatestYear) expect(r.decisions).toBeLessThan(minDecisions);
    expect(summary).toEqual({
      nationalities: mart.table.length,
      highGrantRateNationalities: rates.filter((r) => r >= thresholds.highPct).length,
      lowGrantRateNationalities: rates.filter((r) => r < thresholds.lowPct).length,
      noGrantNationalities: mart.table.filter((r) => r.grants === 0).length
    });
    for (const r of mart.table) expect(r.sharplyDifferent, r.nationality).toBe(Math.abs(pct(r) - pct(r.pooled)) >= thresholds.sharpPoints);
  });

  it("lists no entry that is not a nationality and guesses at nobody's reasons", () => {
    const labels = mart.notNationalities.map((r) => r.label);
    for (const r of [...mart.table, ...mart.tooFewInLatestYear, ...outcomeAnalysis.rows]) expect(labels).not.toContain(r.nationality);
    for (const file of ["src/data/live/grant-rates-nationality.json", "scripts/model/extract_grant_rates.mjs", "src/lib/grant-rates.ts", "src/components/NationalGrantRates.astro", "src/components/GrantRateTable.astro"]) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/genuine|economic migra|true ?grant|real protection/i);
    }
  });

  it("sets each latest outcome beside the same table's initial rate", () => {
    for (const r of [...outcomeAnalysis.rows, outcomeAnalysis.total]) {
      expect(Math.abs(r.changePoints - (pct(r.latest) - pct(r.initial)))).toBeLessThan(0.0501);
    }
    expect(outcomeAnalysis.rows.filter((r) => pct(r.latest) > pct(r.initial))).toHaveLength(outcomeAnalysis.nationalitiesThatRise);
  });
});

describe("the grant rate by nationality finding", () => {
  const file = readFileSync("src/content/findings/grant-rate-league-table.md", "utf8");
  const [, front, body] = file.split(/^---$/m);
  const field = (name: string) => new RegExp(`^${name}: "(.*)"$`, "m").exec(front)![1];
  const text = body.split("\n").filter((l) => !l.startsWith(">")).join("\n").replace(/\*\*/g, "");
  const WORDS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  const word = (n: number) => WORDS[n] ?? String(n);
  const year = latestYear.label.replace("year ending ", "year to ");
  const { nationalities, highGrantRateNationalities: high, lowGrantRateNationalities: low } = summary;
  const { highPct, lowPct } = thresholds;

  it("states the mart's counts in the headline, the tile, the summary and the search snippet", () => {
    expect(field("headline")).toBe(`Asylum grant rates by nationality, ${year}: ${word(high)} at ${highPct}% or more, ${low} under ${lowPct}%`);
    expect(field("stat_value")).toBe(String(nationalities));
    expect(field("stat_label")).toBe(`Nationalities with ${minDecisions} or more initial asylum decisions, ${latestYear.label}`);
    expect(field("source_label")).toBe(grantRateSource.line);
    expect(field("source_url")).toBe(grantRateSource.url);
    for (const part of [`In the ${latestYear.label}, ${ratePct(latestYear.grantRatePct)} of main applicants`, `Of ${nationalities} nationalities with ${minDecisions} or more`, `${high} had ${highPct}% or more granted and ${low} had under ${lowPct}% granted`]) {
      expect(field("summary")).toContain(part);
    }
    expect(field("seo_title")).toBe(`Asylum grant rate by nationality, ${year}`);
    expect(field("seo_description")).toContain(`${nationalities} nationalities, ${year}: ${high} at ${highPct}% or more, ${low} under ${lowPct}%`);
    expect(titleWidth(field("seo_title"))).toBeLessThanOrEqual(TITLE_LIMIT_PX);
    expect(descriptionWidth(field("seo_description"))).toBeLessThanOrEqual(DESCRIPTION_LIMIT_PX);
  });

  it("states the mart's totals", () => {
    for (const part of [
      `In the ${latestYear.label}, the Home Office granted or refused ${fmtInt(latestYear.decisions)} main applicants at initial decision: ${fmtInt(latestYear.grants)} grants and ${fmtInt(latestYear.refusals)} refusals, a grant rate of ${ratePct(latestYear.grantRatePct)}`,
      `There were ${nationalities} nationalities with ${minDecisions} or more`,
      `The last column is the rate for ${pooledRange}`,
      `Another ${mart.tooFewInLatestYear.length} nationalities had ${minDecisions} or more decisions since 2020 but fewer than ${minDecisions}`,
      `the ${reconciliation.nationalitiesChecked} nationalities with the most claims and for everyone, and all ${reconciliation.nationalitiesChecked + 1} match`,
      `who claimed from ${outcomeAnalysis.claimYears}, ${ratePct(outcomeAnalysis.total.initial.grantRatePct)} of those granted or refused were granted at initial decision and ${ratePct(outcomeAnalysis.total.latest.grantRatePct)} at latest outcome, as at ${outcomeAnalysis.asAt}`,
      `${source.edition}, published ${formatLongDate(source.published)}: tables`
    ]) expect(text).toContain(part);
  });

  it("lists every nationality at the top, and names those with no grants and India from the counts", () => {
    const listed = /% or more granted, (\d+) nationalities: (.+)\./.exec(text)!;
    expect(Number(listed[1])).toBe(high);
    expect(listed[2].split(", ")).toEqual(mart.table.slice(0, high).map((r) => `${nationalityName(r.nationality).replace(/ \(Burma\)$/, "")} (${ratePct(r.grantRatePct)})`));
    expect(text).toContain(`Under ${lowPct}% granted, ${low} nationalities.`);
    const none = /(\w+) had no grants: ([^.]+)\./.exec(text)!;
    expect(none[1].toLowerCase()).toBe(word(summary.noGrantNationalities));
    expect(none[2].replace("the United", "United").split(/, | and /).sort()).toEqual(mart.table.filter((r) => r.grants === 0).map((r) => r.nationality).sort());
    const india = row("India");
    expect(text).toContain(`India had ${fmtInt(india.grants)} grants and ${fmtInt(india.refusals)} refusals, a rate of ${ratePct(india.grantRatePct)}`);
  });

  it("names every nationality whose latest year is far from its pooled rate, and no other", () => {
    const sharp = mart.table.filter((r) => r.sharplyDifferent);
    const bullets = [...text.matchAll(/^- (.+): ([\d.]+%), against ([\d.]+%) since 2020$/gm)].map((m) => m.slice(1).join("|")).sort();
    expect(bullets).toEqual(sharp.map((r) => [nationalityName(r.nationality), ratePct(r.grantRatePct), ratePct(r.pooled.grantRatePct)].join("|")).sort());
    expect(text).toContain(`For ${sharp.length} nationalities the latest year is ${thresholds.sharpPoints} percentage points or more away`);
    expect(text).toContain(`All ${sharp.length} are lower.`);
    expect(sharp.every((r) => pct(r) < pct(r.pooled))).toBe(true);
    const few = mart.tooFewInLatestYear.find((r) => r.nationality === "El Salvador")!;
    expect(text).toContain(`${ratePct(few.pooled.grantRatePct)} of ${fmtInt(few.pooled.decisions)} decisions were grants since 2020, but it had only ${few.decisions} decisions`);
  });

  it("types no percentage the checks above do not cover", () => {
    const known = new Set([
      ...mart.table.flatMap((r) => [r.grantRatePct, r.pooled.grantRatePct]), latestYear.grantRatePct,
      ...mart.tooFewInLatestYear.map((r) => r.pooled.grantRatePct),
      outcomeAnalysis.total.initial.grantRatePct, outcomeAnalysis.total.latest.grantRatePct
    ].map(ratePct));
    for (const [figure] of text.matchAll(/\d+\.\d+%/g)) expect(known.has(figure), figure).toBe(true);
  });

  const page = (path: string) => join("dist", path, "index.html");
  const rendered = (html: string) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").replace(/ ([,.)])/g, "$1").replace(/\( /g, "(");

  it.skipIf(!existsSync(page("findings/grant-rate-league-table")))("draws every nationality in the table, with no download", () => {
    const html = readFileSync(page("findings/grant-rate-league-table"), "utf8");
    const table = /<div[^>]*id="every-nationality"[\s\S]*?<\/table>/.exec(html)![0];
    const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => rendered(m[1].replace(/<\/t[hd]>/g, "|")).replace(/\s*\|\s*/g, "|").trim());
    expect(rows).toHaveLength(mart.table.length + 2);
    for (const r of mart.table) {
      expect(rows).toContain(`${[nationalityName(r.nationality), ratePct(r.grantRatePct), fmtInt(r.grants), fmtInt(r.refusals), ratePct(r.pooled.grantRatePct)].join("|")}|`);
    }
    expect(rendered(table)).toContain(grantRateSource.line);
    expect(html).not.toMatch(/href="[^"]*grant-rate[^"]*\.csv"/);
  });

  it.skipIf(!existsSync(page("national")))("agrees with the /national/ block", () => {
    const html = readFileSync(page("national"), "utf8");
    const block = rendered(/<section id="national-grant-rates"[\s\S]*?<\/section>/.exec(html)![0]);
    expect(block).toContain(`Of ${nationalities} nationalities with ${minDecisions} or more such decisions, ${high} had ${highPct}% or more granted and ${low} had under ${lowPct}% granted`);
    expect(block).toContain(`In the ${latestYear.label}, ${ratePct(latestYear.grantRatePct)} of main applicants`);
    expect(block).toContain(latestYearRange);
    expect(block).toContain(grantRateSource.line);
    const shown = [...block.matchAll(/(\d+(?:\.\d)?%) \((\d+(?:\.\d)?%)\)/g)];
    expect(shown.length).toBe(16);
    for (const [, now, then] of shown) {
      expect(mart.table.some((r) => ratePct(r.grantRatePct) === now && ratePct(r.pooled.grantRatePct) === then), `${now} (${then})`).toBe(true);
    }
    expect(block).not.toMatch(/overturned on appeal|dependants together/);
  });
});
