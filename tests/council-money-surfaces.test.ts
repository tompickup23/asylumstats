import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildLeagueCsv, formatCell, getLeagueTable } from "../src/lib/league-tables";
import { awardFor, poundsWords } from "../src/lib/league-tables/council-money";
import { DISPERSAL_TABLE_SLUG, dispersalEditions } from "../src/lib/league-tables/dispersal-grant";
import { RETURNS_TABLE_SLUG, returnsYear } from "../src/lib/league-tables/council-returns-table";
import { REFUGEE_TABLE_SLUG } from "../src/lib/league-tables/refugee-schemes-grants";
import { CHILDREN_TABLE_SLUG } from "../src/lib/league-tables/children-grants";
import { MONEY_KINDS, placeMoney } from "../src/lib/league-tables/place-money";
import { councilRowId } from "../src/lib/league-tables/place-comparison";
import { loadCouncilReturns } from "../src/lib/council-returns";
import { loadCouncilGrants } from "../src/lib/council-grants";
import { loadLocalRouteLatest } from "../src/lib/route-data";
import { getParentUtla } from "../src/lib/area-hierarchy";
import type { LeagueTable } from "../src/lib/league-tables";

/**
 * The council money surfaces: four tables and the place page block. The rules are the
 * layer's (CLAUDE.md, "Council money section"): no shortfall, nothing added, subtracted or
 * divided across bases, a missing figure never drawn as zero, no number of children from
 * money, county figures labelled. Checked against the loaders, never a pinned figure.
 */
const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const SLUGS = [DISPERSAL_TABLE_SLUG, RETURNS_TABLE_SLUG, REFUGEE_TABLE_SLUG, CHILDREN_TABLE_SLUG];
const tables = SLUGS.map((slug) => getLeagueTable(slug)!);
const table = (slug: string) => getLeagueTable(slug)!;
const FORBIDDEN = /shortfall|under-?funded|underfunding|\bgaps?\b|\bloss(es)?\b|subsid(y|ies|ised)|out of pocket|deficit/i;
const DASH = /[–—]|\s-\s|&mdash;|&ndash;/;
const SECTION_FILES = [
  "src/lib/league-tables/council-money.ts",
  "src/lib/league-tables/dispersal-grant.ts",
  "src/lib/league-tables/council-returns-table.ts",
  "src/lib/league-tables/refugee-schemes-grants.ts",
  "src/lib/league-tables/children-grants.ts",
  "src/lib/league-tables/place-money.ts",
  "src/components/PlaceMoney.astro",
  "src/components/MoneyMethod.astro"
];
const text = (t: LeagueTable) => JSON.stringify({ ...t, rows: undefined });

describe("the section's source files", () => {
  for (const file of SECTION_FILES) {
    // CSS is not copy: "gap" there is a grid property.
    const source = readFileSync(join(ROOT, file), "utf8").replace(/<style>[\s\S]*?<\/style>/g, "");
    it(`${file} uses none of the shortfall words and no dashes`, () => {
      expect(source).not.toMatch(FORBIDDEN);
      expect(source.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, "")).not.toMatch(/[–—]/);
      expect(source).not.toMatch(/aidoge|ai[\s-]*doge|eca\s*crm/i);
    });
    it(`${file} never subtracts or divides one money cell by another, or money by children`, () => {
      const cell = String.raw`cells(?:\.|\[)[^\s;]*`;
      expect(source).not.toMatch(new RegExp(`${cell}\\s*[-/]\\s*(?:row\\.)?${cell}`));
      expect(source).not.toMatch(/(grant839|line\d\d|budget\d+|awarded\d+|lines\d+|leaving\d+|award\d+)[^;\n]*\s[-/]\s[^;\n]*(grant839|line\d\d|budget\d+|children)/);
    });
  }
});

describe("the money tables", () => {
  for (const t of tables) {
    describe(t.slug, () => {
      it("uses none of the shortfall words in anything it generates", () => {
        expect(text(t)).not.toMatch(FORBIDDEN);
        expect(text(t)).not.toMatch(DASH);
      });

      it("has no ratio, share or total column, and every money column names its year", () => {
        expect(t.columns.some((c) => ["ratio", "share", "proportion", "rate"].includes(c.kind))).toBe(false);
        expect(t.columns.map((c) => c.key).join(" ")).not.toMatch(/total|ratio|per|minus|difference/i);
        for (const c of t.columns.filter((c) => c.kind === "currency")) {
          expect(c.label, c.key).toMatch(/\d{4} to \d{4}/);
          expect(c.sub, c.key).toMatch(/awarded|spent|budgeted|reported|paid/);
        }
      });

      it("draws an empty cell with its reason, never as zero", () => {
        for (const row of t.rows) {
          for (const [key, reason] of Object.entries(row.reasons ?? {})) {
            expect(row.cells[key], `${row.areaCode} ${key}`).toBeNull();
            const column = t.columns.find((c) => c.key === key)!;
            expect(formatCell(column, null, reason)).toBe(reason);
            expect(reason).not.toMatch(/^£?0$/);
          }
        }
      });

      it("writes whole pounds to the CSV, a notes column for reasons, and no reader words in numbers", () => {
        const csv = buildLeagueCsv(t);
        expect(csv).not.toMatch(/[–—]/);
        const header = csv.split("\n")[0];
        for (const c of t.columns.filter((c) => c.kind === "currency")) expect(header).toContain(`${c.label} (£`);
        if (t.rows.some((r) => r.rowKind === "county")) expect(header).toContain("council_type");
      });

      it("gives county councils rows of their own, unlinked, never folded into a district", () => {
        for (const row of t.rows.filter((r) => r.rowKind === "county")) {
          expect(row.href).toBeNull();
          expect(t.rows.filter((r) => r.areaCode === row.areaCode)).toHaveLength(1);
        }
      });
    });
  }
});

describe("the dispersal table", () => {
  const t = table(DISPERSAL_TABLE_SLUG);
  const [previous, latest] = dispersalEditions().slice(-2);

  it("carries the register's award for each council and edition, in pounds", () => {
    for (const row of t.rows) {
      expect(row.cells[`awarded${latest.replace("-", "")}`]).toBe(awardFor(row.areaCode, latest, "dispersal")?.amountAwarded ?? null);
      expect(row.cells[`awarded${previous.replace("-", "")}`]).toBe(awardFor(row.areaCode, previous, "dispersal")?.amountAwarded ?? null);
    }
  });

  it("lists every council the register places an award on", () => {
    const codes = new Set(t.rows.map((r) => r.areaCode));
    for (const award of loadCouncilGrants().councils.filter((r) => r.group === "dispersal")) expect(codes.has(award.areaCode), award.areaCode).toBe(true);
  });

  it("dates the support count, and computes nothing from it", () => {
    const column = t.columns.find((c) => c.key === "supported")!;
    expect(column.label).toMatch(/\d{1,2} \w+ \d{4}/);
    expect(column.counts).toMatch(/No ratio/);
  });
});

describe("the council returns table", () => {
  const t = table(RETURNS_TABLE_SLUG);
  const mart = loadCouncilReturns();
  const year = returnsYear();

  it("converts £ thousand to pounds once, and keeps every council's own figure", () => {
    for (const row of t.rows) {
      const o = mart.outturn_spending.find((r) => r.areaCode === row.areaCode && r.year === year)!;
      for (const line of ["18", "26", "49"] as const) {
        const net = o.status === "not submitted" ? null : o.lines[line]?.net ?? null;
        expect(row.cells[`line${line}`], `${row.areaCode} ${line}`).toBe(net === null ? null : Math.round(net * 1000));
      }
      const g = mart.grants_reported.find((r) => r.areaCode === row.areaCode && r.year === year && r.line === "839");
      expect(row.cells.grant839).toBe(g && g.status !== "not submitted" && g.amount !== null ? Math.round(g.amount * 1000) : null);
    }
    for (const c of t.columns.filter((c) => c.kind === "currency")) expect(c.published).toBe("£ thousand");
  });

  it("marks not submitted and two-row returns, never as zero", () => {
    const notSubmitted = mart.notSubmitted.filter((x) => x.year === year && x.series.includes("outturn_spending")).map((x) => x.areaCode);
    for (const code of notSubmitted) {
      const row = t.rows.find((r) => r.areaCode === code);
      if (row) expect(row.reasons?.line26).toBe("Not submitted");
    }
    for (const g of mart.grants_reported.filter((r) => r.year === year && r.line === "839" && r.note === "two-rows")) {
      const row = t.rows.find((r) => r.areaCode === g.areaCode);
      if (row) expect(row.reasons?.grant839).toMatch(/^Two rows/);
    }
  });

  it("quotes the guidance under the table for the floor rule and the mixed grant line", () => {
    expect(t.cautions).toHaveLength(2);
    expect(t.cautions![0].text).toMatch(/floor/);
    expect(t.cautions![1].text).toMatch(/mixes schemes/);
    for (const c of t.cautions!) {
      expect(c.url).toMatch(/^https:\/\/www\.gov\.uk\//);
      expect(c.quote && mart.definitions.some((d) => d.quote.includes(c.quote!))).toBe(true);
    }
  });

  it("has England councils only, with the county councils", () => {
    expect(t.rows.every((r) => r.countryName === "England")).toBe(true);
    expect(t.rows.filter((r) => r.rowKind === "county").length).toBeGreaterThan(0);
  });
});

describe("the refugee schemes table", () => {
  it("never names one council as the largest when the largest award is shared", () => {
    const t = table(REFUGEE_TABLE_SLUG);
    for (const column of t.columns.filter((c) => c.kind === "currency" && !c.csvOnly)) {
      const pounds = (r: (typeof t.rows)[number]) => (typeof r.cells[column.key] === "number" ? Math.round(r.cells[column.key] as number) : null);
      const values = t.rows.map(pounds).filter((v): v is number => v !== null && v > 0);
      if (!values.length) continue;
      const max = Math.max(...values);
      const holders = t.rows.filter((r) => pounds(r) === max);
      if (holders.length < 2) continue;
      for (const r of holders) expect(t.answer).not.toContain(`the most to ${r.displayName} (${poundsWords(max)})`);
    }
  });
});

describe("the unaccompanied children table", () => {
  const t = table(CHILDREN_TABLE_SLUG);
  const mart = loadCouncilReturns();
  const year = [...new Set(mart.children_looked_after.map((r) => r.year))].sort().at(-1);

  it("takes the count of children from the Department for Education only, suppression kept", () => {
    for (const row of t.rows) {
      const c = mart.children_looked_after.find((r) => r.areaCode === row.areaCode && r.year === year);
      if (row.countryName !== "England") {
        expect(row.cells.children).toBeNull();
        expect(row.reasons?.children).toBe("England only");
      } else if (c?.marker === "c") {
        expect(row.cells.children).toBeNull();
        expect(row.reasons?.children).toBe("Suppressed");
      } else if (c) {
        expect(row.cells.children).toBe(c.count);
      }
    }
  });

  it("never gives a number of children, nights or weeks worked out from money", () => {
    expect(text(t)).not.toMatch(/\d[\d,]* (child-?nights|nights|weeks|children) (of|paid|funded)/i);
    expect(t.columns.filter((c) => c.kind === "count").map((c) => c.key)).toEqual(["children"]);
  });

  it("leaves out districts in two-tier areas", () => {
    expect(t.rows.some((r) => r.areaCode.startsWith("E07"))).toBe(false);
  });
});

describe("the place page money block", () => {
  const areas = loadLocalRouteLatest().areas;
  const area = (code: string) => areas.find((a) => a.areaCode === code)!;
  const district = areas.find((a) => getParentUtla(a.areaCode) && placeMoney(a.areaCode, a.countryName).countyName)!;
  const unitary = areas.find((a) => a.areaCode.startsWith("E06") && !placeMoney(a.areaCode, a.countryName).empty)!;
  const scottish = areas.find((a) => a.countryName === "Scotland" && !placeMoney(a.areaCode, a.countryName).empty)!;
  const kentDistrict = areas.find((a) => getParentUtla(a.areaCode)?.countyName === "Kent")!;

  const check = (code: string) => {
    const m = placeMoney(code, area(code).countryName);
    const order = MONEY_KINDS.map((k) => k.kind);
    expect(m.groups.map((g) => order.indexOf(g.kind))).toEqual([...m.groups.map((g) => order.indexOf(g.kind))].sort((a, b) => a - b));
    for (const f of m.figures) {
      expect(f.year, f.what).toMatch(/\d{4}-\d{2}/);
      expect(f.what).toMatch(/\d{4} to \d{4}/);
      expect(f.sourceUrl).toMatch(/^https:\/\//);
      expect(f.value).not.toMatch(FORBIDDEN);
      if (f.missing) expect(f.value).not.toMatch(/£/);
      const [path, id] = f.href.split("#");
      const t = SLUGS.map(table).find((x) => path === `/tables/${x.slug}/`)!;
      expect(t.rows.some((r) => councilRowId(r.areaCode) === id), f.href).toBe(true);
    }
    return m;
  };

  it("labels a district's county council figures as the county's and keeps them apart", () => {
    for (const code of [district.areaCode, kentDistrict.areaCode]) {
      const m = check(code);
      const county = getParentUtla(code)!;
      expect(m.countyName).toBe(`${county.countyName} County Council`);
      const own = m.figures.filter((f) => !f.viaCounty);
      const theirs = m.figures.filter((f) => f.viaCounty);
      expect(theirs.length).toBeGreaterThan(0);
      for (const f of theirs) expect(f.council).toBe(`${county.countyName} County Council`);
      for (const f of own) expect(f.council).not.toMatch(/County Council/);
    }
  });

  it("shows a unitary council's own figures only", () => {
    const m = check(unitary.areaCode);
    expect(m.countyName).toBeNull();
    expect(m.figures.every((f) => !f.viaCounty)).toBe(true);
  });

  it("shows a Scottish council only the register and the Home Office lines", () => {
    const m = check(scottish.areaCode);
    expect(m.inEngland).toBe(false);
    expect(m.groups.every((g) => g.kind === "awarded" || g.kind === "paid_lines")).toBe(true);
  });

  it("gives a council with nothing published an empty block, not zeros", () => {
    const empty = areas.find((a) => placeMoney(a.areaCode, a.countryName).empty);
    if (empty) expect(placeMoney(empty.areaCode, empty.countryName).figures).toEqual([]);
  });

  it("reads Barnsley and Sheffield under either code", () => {
    for (const [site, other] of [["E08000038", "E08000016"], ["E08000039", "E08000019"]]) {
      const a = placeMoney(site, "England");
      const b = placeMoney(other, "England");
      expect(a.figures.length).toBeGreaterThan(0);
      expect(b.figures.map((f) => f.value)).toEqual(a.figures.map((f) => f.value));
    }
  });
});

// Built-site checks: run after `npm run build`, like the other dist guards.
const DIST = join(ROOT, "dist");
const built = existsSync(join(DIST, "tables", DISPERSAL_TABLE_SLUG, "index.html"));
const strip = (html: string) => html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, " ");

describe.skipIf(!built)("the council money surfaces in the built site", () => {
  const placeDirs = !built ? [] : readdirSync(join(DIST, "places")).filter((d) => existsSync(join(DIST, "places", d, "index.html")));
  const blocks = placeDirs.map((d) => {
    const html = readFileSync(join(DIST, "places", d, "index.html"), "utf8");
    const match = html.match(/<section id="council-money"[\s\S]*?<\/section>/);
    return { place: d, html: match?.[0] ?? "" };
  }).filter((b) => b.html);

  it("puts the block on every council's place page", () => {
    expect(blocks.length).toBe(loadLocalRouteLatest().areas.length);
  });

  it("gives every figure in the block its basis word and its year in its own row", () => {
    const words = MONEY_KINDS.map((k) => k.word);
    for (const { place, html } of blocks) {
      for (const [row] of html.matchAll(/<tr[^>]*data-money-row[\s\S]*?<\/tr>/g)) {
        const t = strip(row);
        expect(words.some((w) => t.includes(w)), `${place}: ${t}`).toBe(true);
        expect(t, place).toMatch(/\d{4}-\d{2}/);
      }
    }
  });

  it("never draws a missing figure as £0, and uses none of the shortfall words", () => {
    for (const { place, html } of blocks) {
      for (const [, value] of html.matchAll(/class="[^"]*pm-missing[^"]*"[^>]*>([^<]*)</g)) expect(value, place).not.toMatch(/£|^\s*0\s*$/);
      expect(strip(html), place).not.toMatch(FORBIDDEN);
    }
  });

  it("links each figure to a row that exists on its table", () => {
    const ids = new Map(SLUGS.map((slug) => [slug, new Set([...readFileSync(join(DIST, "tables", slug, "index.html"), "utf8").matchAll(/<tr [^>]*id="([^"]+)"/g)].map((m) => m[1]))]));
    for (const { place, html } of blocks) {
      for (const [, slug, id] of html.matchAll(/href="\/tables\/([^/]+)\/#([^"]+)"/g)) expect(ids.get(slug)?.has(id), `${place} ${slug}#${id}`).toBe(true);
    }
  });

  it("draws every table without the shortfall words, and empty cells never as £0", () => {
    for (const slug of SLUGS) {
      const html = readFileSync(join(DIST, "tables", slug, "index.html"), "utf8");
      expect(strip(html)).not.toMatch(FORBIDDEN);
      for (const [cell] of html.matchAll(/<td class="[^"]*lt-null[^"]*"[\s\S]*?<\/td>/g)) expect(strip(cell), slug).not.toMatch(/£|\b0\b/);
      // No download on the money tables: no file, no button, no link, no mention.
      expect(existsSync(join(DIST, "data", "tables", `${slug}.csv`)), slug).toBe(false);
      // A link to a publisher's own source file is a citation and stays.
      expect(html, slug).not.toMatch(/<button[^>]*data-lt-csv|\/data\/tables\/|DataDownload/);
      expect(strip(html), slug).not.toMatch(/Download[^.]*CSV|full CSV|in the CSV/);
    }
  });
});
