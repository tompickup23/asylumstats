/**
 * Council, county and region landing pages: the opening sentence, the question headings,
 * the hotels answer, the cite line and the per-council CSV.
 *
 * Shape and agreement only. Every expected value is read from the same mart the pages
 * read, so nothing here is pinned to one Home Office release.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadLocalRouteLatest } from "../src/lib/route-data";
import { loadHotelEntityLedger } from "../src/lib/hotel-data";
import { getCounties } from "../src/lib/county-directory";
import { getPlaceDirectory } from "../src/lib/place-directory";
import { slugifyAreaName } from "../src/lib/site";
import { formatFindingDate } from "../src/lib/finding-dates";
import { formatRatePer10k } from "../src/lib/rate-format";
import { parseCsvGrid } from "../scripts/lib/csv-parser.mjs";
import {
  commonAreaName, descriptionWidth, titleWidth, descriptionFits, placesIndexDescription, placesIndexTitle, titleFits
} from "../src/lib/serp";
import {
  afghanAnswer, hotelsAnswer, placeAnswerSentence, ukraineAnswer, HOTELS_CAVEAT
} from "../src/lib/place-landing";
import { buildPlaceQuestions } from "../src/lib/place-questions";
import { buildPlaceCsv, PLACE_CSV_COLUMNS, placeCsvPath } from "../src/lib/datasets";

const latest = loadLocalRouteLatest();
const areas = latest.areas;
const snapshot = latest.snapshotDate;
const when = formatFindingDate(snapshot);
const fmt = (v: number) => v.toLocaleString("en-GB");
const DASHES = /[–—]| - /;

const questionsFor = (area: (typeof areas)[number]) =>
  buildPlaceQuestions({ ...area, rank: 1, areaCount: areas.length, ratePercentile: 50, primeProviderName: null, snapshotDate: snapshot });

describe("the opening sentence", () => {
  it("names the common place, the mart's count and the date on every council", () => {
    for (const area of areas) {
      const sentence = placeAnswerSentence(area, snapshot);
      const place = commonAreaName(area.areaName);
      expect(sentence, area.areaName).toContain(`in ${place}`);
      expect(sentence, area.areaName).toMatch(new RegExp(`^At ${when}, `));
      expect(sentence.endsWith("."), area.areaName).toBe(true);
      if (area.supportedAsylum === 0) expect(sentence).toContain("nobody was on asylum support");
      else expect(sentence, area.areaName).toContain(`${fmt(area.supportedAsylum)} ${area.supportedAsylum === 1 ? "person was" : "people were"} on asylum support`);
      if ((area.supportedAsylumRate ?? 0) > 0) expect(sentence).toContain(`${formatRatePer10k(area.supportedAsylumRate)} per 10,000 residents`);
    }
  });

  it("reads correctly for one person and for nobody", () => {
    const base = { areaName: "Testshire", supportedAsylumRate: 0.1, contingencyAccommodation: 0 };
    expect(placeAnswerSentence({ ...base, supportedAsylum: 1 }, snapshot)).toContain("1 person was on asylum support in Testshire");
    expect(placeAnswerSentence({ ...base, supportedAsylum: 0, supportedAsylumRate: 0 }, snapshot))
      .toBe(`At ${when}, nobody was on asylum support in Testshire, according to the Home Office.`);
    expect(hotelsAnswer(1, snapshot, "Testshire")).toContain("1 person on asylum support in Testshire was in contingency accommodation");
    expect(afghanAnswer(1, snapshot, "Testshire")).toContain("1 person from the Afghan Resettlement Programme was living");
    expect(ukraineAnswer(0, snapshot, "Testshire")).toContain("fewer than 5");
  });

  it("shows Folkestone and Hythe, not its pre-2018 name, wherever the record still says Shepway", () => {
    expect(commonAreaName("Shepway")).toBe("Folkestone and Hythe");
  });
});

describe("question headings on council pages", () => {
  const ledgerSiteNames = loadHotelEntityLedger().sites.map((site) => site.siteName).filter(Boolean);

  it("ask every question with the common name, and no heading carries a dash", () => {
    for (const area of areas) {
      const items = questionsFor(area);
      const place = commonAreaName(area.areaName);
      for (const id of ["how-many", "hotels", "housed", "share", "afghan", "ukraine"]) {
        const item = items.find((q) => q.id === id);
        expect(item, `${area.areaName} ${id}`).toBeTruthy();
        expect(item!.question).toContain(place);
        expect(item!.question).not.toMatch(DASHES);
        expect(item!.answer).not.toMatch(DASHES);
      }
    }
  });

  it("answer the hotels question with the contingency count first and the caveat second", () => {
    for (const area of areas) {
      const answer = questionsFor(area).find((q) => q.id === "hotels")!.answer;
      expect(answer, area.areaName).toMatch(new RegExp(`^At ${when}, `));
      expect(answer).not.toMatch(/^The Home Office does not say/);
      if (area.contingencyAccommodation === 0) expect(answer).toContain("nobody on asylum support");
      else expect(answer, area.areaName).toContain(`${fmt(area.contingencyAccommodation)} ${area.contingencyAccommodation === 1 ? "person" : "people"} on asylum support`);
      expect(answer.indexOf(HOTELS_CAVEAT)).toBeGreaterThan(0);
      for (const name of ledgerSiteNames) expect(answer).not.toContain(name);
    }
  });

  it("keep the Afghan population and the Ukrainian arrivals as two different figures", () => {
    for (const area of areas) {
      const items = questionsFor(area);
      const afghan = items.find((q) => q.id === "afghan")!.answer;
      const ukraine = items.find((q) => q.id === "ukraine")!.answer;
      if (area.afghanProgrammePopulation > 0) expect(afghan).toContain(fmt(area.afghanProgrammePopulation));
      const arrivals = area.homesForUkraineArrivals;
      if (arrivals !== null && arrivals > 0) expect(ukraine).toContain(fmt(arrivals));
      // R758: a suppressed count is said to be not published, never given as a number.
      if (arrivals === null) {
        expect(ukraine).toMatch(/does not publish a Homes for Ukraine figure/);
        expect(ukraine).toMatch(/not a zero/);
      }
      expect(afghan).toContain("not everyone resettled");
      expect(ukraine).toContain("not of who lives there");
      const combined = fmt(area.afghanProgrammePopulation + (arrivals ?? 0));
      if (area.afghanProgrammePopulation > 0 && arrivals !== null && arrivals > 0) {
        expect(afghan + ukraine).not.toContain(` ${combined} `);
      }
    }
  });
});

describe("the per-council CSV", () => {
  it("has one row per measure, each equal to the area record, with its date and source", () => {
    for (const area of areas) {
      const [header, ...rows] = parseCsvGrid(buildPlaceCsv(area)).filter((r: string[]) => r.length > 1);
      expect(header).toEqual([...PLACE_CSV_COLUMNS]);
      const value = (measure: string) => rows.find((r: string[]) => r[2] === measure)?.[3];
      expect(value("supported_asylum")).toBe(String(area.supportedAsylum));
      expect(value("contingency_accommodation")).toBe(String(area.contingencyAccommodation));
      expect(value("subsistence_only")).toBe(String(area.subsistenceOnly));
      expect(value("afghan_resettlement_programme")).toBe(String(area.afghanProgrammePopulation));
      // R758: a suppressed count is a blank cell, never 0 or "null".
      expect(value("homes_for_ukraine_arrivals")).toBe(area.homesForUkraineArrivals === null ? "" : String(area.homesForUkraineArrivals));
      for (const row of rows) {
        expect(row[0]).toBe(area.areaCode);
        expect(row[5]).toBe(area.snapshotDate);
        expect(row[8]).toMatch(/^https:\/\//);
      }
    }
  });
});

describe("county and region sums", () => {
  it("sum contingency accommodation across the member councils", () => {
    for (const county of getCounties()) {
      expect(county.contingencyAccommodation).toBe(county.areas.reduce((t, a) => t + a.contingencyAccommodation, 0));
    }
    for (const region of getPlaceDirectory().regions) {
      expect(region.contingencyAccommodation).toBe(region.areas.reduce((t, row) => t + row.area.contingencyAccommodation, 0));
    }
  });
});

describe("the /places/ index", () => {
  it("asks the question in its title and stays inside the pixel budgets", () => {
    const title = placesIndexTitle(areas.length);
    expect(title).toMatch(/how many asylum seekers in my area/i);
    // Shipped without the brand suffix (brandTitle={false}), as the place pages are.
    expect(titleFits(title), `${titleWidth(title)}px`).toBe(true);
    const description = placesIndexDescription(areas.length, when);
    expect(descriptionFits(description), `${descriptionWidth(description)}px: ${description}`).toBe(true);
  });
});

const DIST = resolve(import.meta.dirname ?? __dirname, "../dist");
const built = existsSync(join(DIST, "places"));
const text = (html: string) =>
  html.replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const headings = (html: string) => [...html.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => text(m[2]));

describe.skipIf(!built)("built council pages", () => {
  it("open with the heading and the same count as the mart, and carry the questions, cite line and CSV", () => {
    let read = 0;
    for (const area of areas) {
      const slug = slugifyAreaName(area.areaName);
      const file = join(DIST, "places", slug, "index.html");
      if (!existsSync(file)) continue;
      const html = readFileSync(file, "utf8");
      const place = commonAreaName(area.areaName);
      const h1 = text(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "");
      expect(h1, slug).toBe(`Asylum seekers in ${place}`);
      const first = text(/<p class="release-change"[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "");
      expect(first.startsWith(placeAnswerSentence(area, snapshot)), slug).toBe(true);
      const hs = headings(html);
      expect(hs, slug).toContain(`Are there asylum hotels in ${place}?`);
      expect(hs.some((h) => h.includes("Afghan"))).toBe(true);
      expect(hs.some((h) => h.includes("Ukraine"))).toBe(true);
      expect(hs).toContain("How to cite this page");
      for (const h of hs) expect(h, slug).not.toMatch(DASHES);
      expect(html).toContain(`href="${placeCsvPath(slug)}"`);
      expect(html).toContain("Download these figures (CSV)");
      expect(existsSync(join(DIST, placeCsvPath(slug)))).toBe(true);
      expect(html).toContain(`"contentUrl":"https://asylumstats.co.uk${placeCsvPath(slug)}"`);
      read += 1;
    }
    expect(read).toBe(areas.length);
  });

  it("serve a CSV per council that equals the mart row", () => {
    for (const area of areas.slice(0, 40)) {
      const csv = readFileSync(join(DIST, placeCsvPath(slugifyAreaName(area.areaName))), "utf8");
      expect(csv).toBe(buildPlaceCsv(area));
    }
  });
});

describe.skipIf(!built)("built county and region pages", () => {
  // The describe body runs even when the suite is skipped, so a missing dist must not throw here.
  const pagesIn = (dir: string) =>
    existsSync(dir) ? readdirSync(dir).map((d) => join(dir, d, "index.html")).filter((file) => existsSync(file)) : [];
  const pages = [...pagesIn(join(DIST, "places", "counties")), ...pagesIn(join(DIST, "places", "regions"))];

  it("answer first, ask the hotels, Afghan and Ukraine questions, and hold a real table", () => {
    let read = 0;
    for (const file of pages) {
      const html = readFileSync(file, "utf8");
      if (!html.includes('class="place-answer"')) continue;
      const hs = headings(html);
      expect(hs.some((h) => /^Are there asylum hotels in /.test(h)), file).toBe(true);
      expect(hs.some((h) => h.includes("Afghan")), file).toBe(true);
      expect(hs.some((h) => h.includes("Ukraine")), file).toBe(true);
      for (const h of hs) expect(h, file).not.toMatch(DASHES);
      const table = /<table class="group-q-table"[\s\S]*?<\/table>/.exec(html)?.[0] ?? "";
      expect(table, file).toContain("<caption");
      expect(table).toContain("<thead");
      expect(table).toContain('scope="col"');
      expect(table).toContain('scope="row"');
      const head = /<section class="page-head(?: [^"]*)?"[^>]*>([\s\S]*?)<\/section>/.exec(html)?.[1] ?? "";
      const answerAt = head.indexOf('class="place-answer"');
      expect(answerAt, file).toBeGreaterThan(head.indexOf("<h1"));
      const meta = head.search(/<time|data-freshness|class="data-freshness/);
      if (meta >= 0) expect(answerAt, file).toBeLessThan(meta);
      read += 1;
    }
    expect(read).toBeGreaterThan(40);
  });
});
