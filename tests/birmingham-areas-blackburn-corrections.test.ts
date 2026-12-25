import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import rawProjections from "../src/data/live/ethnic-projections.json";
import iod from "../data/canonical/mhclg_iod/iod2025-lad-imd.json";
import { distinctAreaCodes } from "../src/lib/ethnic-projections";

/**
 * The corrections of 25 December 2026 to the Birmingham, 87 councils and Blackburn pieces.
 *
 * The model projects 2031, 2041, 2051 and 2061. These pieces gave years in between, read
 * off straight lines, called Census 2021 shares today's, and set model v8.0's test scores
 * beside model v8.1's projections. Each check ties the corrected text to the data file, so
 * a re-run passes if the prose moves with it, and a withdrawn claim fails if it comes back.
 * Dated notices are left out of the scan: a retraction has to be able to quote what it
 * retracts.
 */
const areas = rawProjections.areas as Record<string, any>;
const YEARS = [2031, 2041, 2051, 2061];
const CODES = { birmingham: "E08000025", blackburn: "E06000008", pendle: "E07000122", preston: "E07000123", burnley: "E07000117" };

const page = (slug: string) => {
  const md = readFileSync(join(process.cwd(), "src/content/findings", `${slug}.md`), "utf8");
  return { md, text: md.replace(/^>.*$/gm, "").replace(/\*\*/g, "").replace(/\s+/g, " ") };
};
const birmingham = page("birmingham-demographic-transformation");
const count = page("86-areas-minority-wbi-2051");
const blackburn = page("blackburn-minority-wb-2027");
const pages = Object.entries({ birmingham, count, blackburn });

const oneDp = (n: number) => (Math.round(n * 10 + 1e-9) / 10).toFixed(1);
const ofTotal = (groups: Record<string, number>, key: string) =>
  (100 * groups[key]) / Object.values(groups).reduce((a, b) => a + b, 0);
/** 2021 is the published Census table, TS021, worked from its counts; later years are the model's. */
const share = (code: string, year: number): number =>
  year === 2021 ? ofTotal(areas[code].current.groups_absolute, "white_british") : areas[code].projections[year].white_british;
/** The two model years between which a council's White British share falls below half. */
const decade = (code: string) => {
  const years = [2021, ...YEARS];
  const i = years.findIndex((y) => share(code, y) < 50);
  return `between ${years[i - 1]} and ${years[i]}`;
};

describe("a crossing is given as a decade, because the model projects every tenth year", () => {
  it("states each council's own decade", () => {
    for (const name of ["Pendle", "Preston", "Burnley"] as const) {
      const code = CODES[name.toLowerCase() as "pendle" | "preston" | "burnley"];
      expect(blackburn.text).toContain(
        `${name}. ${oneDp(share(code, 2021))}% White British (2021). Projected to fall below 50% ${decade(code)}.`
      );
    }
    const first = decade(CODES.blackburn);
    expect(decade(CODES.preston)).toBe(decade(CODES.pendle));
    expect(blackburn.md).toContain(
      `headline: "Blackburn projected to fall below half White British ${first}, Pendle and Preston ${decade(CODES.pendle)}"`
    );
    expect(blackburn.md).toContain(`stat_value: "${first.replace("between ", "").replace("and", "to")}"`);
    expect(birmingham.text).toContain(`Blackburn with Darwen is projected to fall below half ${first}.`);
    const muslim = areas[CODES.birmingham].religion;
    expect(muslim["2041"].Muslim).toBeLessThan(50);
    expect(muslim["2051"].Muslim).toBeGreaterThan(50);
    expect(birmingham.text).toContain("the Muslim share passes half between 2041 and 2051");
  });

  it("names no later year that the model does not project", () => {
    for (const [name, { md, text }] of pages) {
      const written = Number(/^corrected: "(\d{4})/m.exec(md)![1]);
      const later = [...text.matchAll(/\b20\d\d\b/g)].map((m) => Number(m[0])).filter((y) => y > written);
      expect(later.length, name).toBeGreaterThan(0);
      expect(later.filter((y) => !YEARS.includes(y)), name).toEqual([]);
      expect(text, name).not.toMatch(/\b(early|mid|middle|late)\b[^.]{0,8}20\d0s/i);
    }
  });

  it("prints the ranges the projection file holds", () => {
    const range = (code: string, year: number) => {
      const { low, high } = areas[code].ranges.years[year].white_british;
      return `${oneDp(low)}% to ${oneDp(high)}%`;
    };
    expect(blackburn.text).toContain(`a range of ${range(CODES.blackburn, 2031)}, below half throughout`);
    expect(blackburn.text).toContain(`The range for 2041, ${range(CODES.preston, 2041)}, includes half`);
  });
});

describe("the 87 councils", () => {
  const withheld = distinctAreaCodes().filter((c) => areas[c].withheldYears?.includes(2051));
  const kept = distinctAreaCodes().filter((c) => !withheld.includes(c));
  const names = withheld.map((c) => areas[c].areaName).sort();
  const list = `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

  it("works the ten largest falls from the Census counts, not from rounded shares", () => {
    const rows = kept
      .map((c) => ({ name: areas[c].areaName, from: share(c, 2021), to: share(c, 2051) }))
      .filter((r) => r.from >= 50 && r.to < 50)
      .sort((a, b) => a.to - a.from - (b.to - b.from))
      .slice(0, 10)
      .map((r) => `| ${r.name} | ${oneDp(r.from)}% | ${oneDp(r.to)}% | ${oneDp(r.to - r.from)}pp |`);
    expect(count.md.split("\n").filter((line) => /pp \|$/.test(line))).toEqual(rows);
  });

  it("says where the withheld councils are counted and where they are not", () => {
    const by2041 = distinctAreaCodes().filter((c) => share(c, 2041) < 50 && !areas[c].withheldYears?.includes(2041));
    const by2051 = kept.filter((c) => share(c, 2051) < 50);
    const people = kept.reduce((sum, c) => sum + areas[c].current.total_population, 0);
    const mean = (year: number) =>
      oneDp(kept.reduce((sum, c) => sum + share(c, year) * areas[c].current.total_population, 0) / people);
    expect(count.text).toContain(
      `The ${by2041.length} includes ${list}, whose 2051 figures are withheld and left out of the ${by2051.length}; ` +
        `without them it is ${by2041.filter((c) => !withheld.includes(c)).length}.`
    );
    expect(count.text).toContain(
      `This includes ${list}, whose own 2051 figures are withheld; without them it is ${mean(2051)}%, from ${mean(2021)}% in 2021.`
    );
  });
});

describe("what the 87 councils piece rests on", () => {
  it("counts the withheld councils among those already below half, and says so", () => {
    const below = distinctAreaCodes().filter((c) => share(c, 2021) < 50);
    const withheld = below.filter((c) => areas[c].withheldYears?.includes(2051));
    expect(withheld).toHaveLength(4);
    expect(count.text).toContain(`Already below 50% in 2021 (${below.length} areas, including the four left out of the 87)`);
  });

  it("separates the councils counted directly from those fitted to other Census tables", () => {
    const fitted = /They are (.+?)\. Census 2011/.exec(rawProjections.methodology)![1].match(/[EW]\d{8}/g)!;
    const all = distinctAreaCodes().length;
    expect(fitted).toContain("E09000001");
    expect(count.text).toContain(
      `direct observations for ${all - fitted.length} councils, and bases fitted to Census tables RM032 and TS009 for the ` +
        `${fitted.length} it suppresses, the City of London among them. The 2021 shares are from table TS021.`
    );
  });
});

describe("a cause or a comparison with no source does not come back", () => {
  it.each(pages)("%s", (_name, { text }) => {
    for (const claim of [
      /white flight/i,
      /dying faster/i,
      /selective out-migration/i,
      /higher cohort change ratios/i,
      /concentration points/i,
      /same industry|same trajectory|dynamics are identical/i,
      /African countries dominate/i,
    ]) {
      expect(text).not.toMatch(claim);
    }
  });

  it("says the religion figures are a trend carried forward, not the model's", () => {
    const muslim = areas[CODES.birmingham].religion;
    expect(birmingham.text).toContain("The Hamilton-Perry model does not project religion.");
    const [, in2041, in2051] = /It puts Muslim at ([\d.]+)% in 2041 and ([\d.]+)% in 2051/.exec(birmingham.text)!;
    // The file holds 53.55 for 2051 and the page prints 53.5, as UK Demographics does.
    expect(Math.abs(Number(in2041) - muslim["2041"].Muslim)).toBeLessThan(0.051);
    expect(Math.abs(Number(in2051) - muslim["2051"].Muslim)).toBeLessThan(0.051);
  });
});

describe("Birmingham is not first", () => {
  it("names three councils already below half in 2011, when Birmingham was not", () => {
    const [leicester, luton, slough, city] = ["E06000016", "E06000032", "E06000039", CODES.birmingham].map((c) =>
      ofTotal(areas[c].baseline.groups_absolute, "white_british")
    );
    for (const other of [leicester, luton, slough]) expect(other).toBeLessThan(50);
    expect(city).toBeGreaterThan(50);
    expect(birmingham.text).toContain(
      `(${oneDp(leicester)}%, ${oneDp(luton)}% and ${oneDp(slough)}%; ONS, KS201EW), when Birmingham was at ${oneDp(city)}%`
    );
  });

  it("gives pupils as a share of those whose ethnicity is recorded", () => {
    const m = /White British pupils are ([\d.]+)% of the city's pupils whose ethnicity is recorded in (\d{4}\/\d\d)/.exec(birmingham.text)!;
    const school = areas[CODES.birmingham].schoolEthnicity;
    if (school.year === m[2]) expect(Number(m[1])).toBe(school.groups["White British"]);
  });
});

describe("what the pieces say about the model and the towns", () => {
  /** This site's validation file is still the v8.0 edition, so v8.1's scores are held to each other. */
  it("gives one set of v8.1 test scores, London apart, and calls it a best case", () => {
    const score = (re: RegExp) => Number(re.exec(count.text)![1]);
    const all = score(/by (\d\.\d\d) percentage points on average across all 318 councils/);
    const london = score(/(\d\.\d\d) points on average across the 33 boroughs/);
    const rest = score(/councils outside London it missed by (\d\.\d\d) points/);
    expect(Math.abs((33 * london + 285 * rest) / 318 - all)).toBeLessThan(0.011);
    for (const { text } of [birmingham, blackburn]) {
      expect(text).toMatch(new RegExp(`missed the White British share by ${rest.toFixed(2)} (percentage )?points on average`));
    }
    for (const [name, { text }] of pages) {
      expect(text, name).toContain("held each council to its actual 2021 population, so it is a best case");
    }
  });

  it("counts the ethnic groups the Census dataset holds, leaving out its empty category", () => {
    const groups = Object.keys(areas[CODES.birmingham].current.groups_absolute_detail).length;
    for (const { text } of [birmingham, count]) expect(text).toContain(`${groups} ethnic groups`);
  });

  it("quotes the towns' deprivation ranks from the 2025 indices", () => {
    const ranks = /Burnley ranks (\d+)rd of (\d+) councils, Blackburn with Darwen (\d+)th, Pendle (\d+)th and Preston (\d+)th/
      .exec(blackburn.md.replace(/\n> /g, " "))!.slice(1).map(Number);
    const rank = (code: string) => iod.councils.find((c) => c.code === code)!.values.rankOfAverageScore;
    expect(ranks).toEqual([rank(CODES.burnley), iod.councils.length, rank(CODES.blackburn), rank(CODES.pendle), rank(CODES.preston)]);
  });

  it("lets no withdrawn claim back in outside a dated notice", () => {
    const banned: Array<[RegExp, string]> = [
      [/White British (majority )?today/i, "a Census 2021 share called today's"],
      [/Birmingham just gets there first|It is the preview/i, "Birmingham first"],
      [/every cohort/i, "each cohort less White British than the last"],
      [/ratios from the two censuses|capture the fertility gap/i, "child-woman ratios as a fertility gap"],
      [/school roll/i, "the pupil share over the whole roll"],
      [/same deprivation/i, "one level of deprivation in four towns"],
      [/recomputed 13 August 2026/i, "the 87 dated to the August run"],
      [/close to unbiased/i, "one bias for London and the rest"]
    ];
    const found = pages.flatMap(([name, { text }]) => banned.filter(([re]) => re.test(text)).map(([, what]) => `${name}: ${what}`));
    expect(found).toEqual([]);
    for (const [name, { md }] of pages) {
      expect(md.split("> **Correction, 25 December 2026.**").length - 1, name).toBe(1);
    }
  });
});
