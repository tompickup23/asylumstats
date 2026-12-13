/**
 * Citations of the Home Office regional and local authority workbook's numbered notes, and
 * the symbols it prints in place of numbers (R758).
 *
 * The notes are renumbered between editions. In December 2026 the site cited Reg_02 notes
 * 26, 28 and 29 for contingency accommodation, subsistence only and unaccompanied children,
 * the June 2026 numbering, while the year ending September 2026 edition it was publishing
 * had moved all three subjects to notes 24 and 25. This test reads the notes from
 * data/marts/uk_routes/regional-la-notes.json, which transform-routes writes from the
 * workbook's own Notes sheet each quarter, and fails when a cited number no longer holds
 * the subject the code says it does, or when a quoted definition is not the workbook's
 * words. It checks subjects and wording, never a figure.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readRegCell, readRegNotes, REG_SYMBOLS } from "../scripts/lib/reg-notes.mjs";

const read = (file: string) => readFileSync(path.resolve(file), "utf8");
const notes = JSON.parse(read("data/marts/uk_routes/regional-la-notes.json"));
const manifest = JSON.parse(read("data/raw/manifests/uk_routes.json"));
const routes = JSON.parse(read("data/marts/uk_routes/local-route-latest.json"));

type List = "table" | "group" | "other";
interface Citation {
  file: string;
  /** Text in the file, after comment markers and line breaks are collapsed to spaces. */
  needle: string;
  list: List;
  /** Each cited note number and a pattern its text must match. */
  notes?: Array<[number, RegExp]>;
  /** Words the file quotes from the workbook, which must be in the first cited note. */
  quote?: string;
  /** For list "group": the immigration group every cited note must belong to. */
  group?: string;
}

const SUPPORT = "Supported Asylum seekers";
const UKRAINE = "Homes for Ukraine";
const AFGHAN = "Afghan Resettlement Programme";
const CONTINGENCY: [number, RegExp] = [24, /Contingency accommodation: This is temporary accommodation \(including hotels\)/];
const SUBSISTENCE: [number, RegExp] = [24, /Subsistence only: Individuals who receive subsistence \(cash\) support but not accommodation/];
const UASC: [number, RegExp] = [25, /do not include unaccompanied asylum seeking children/];
const SECTIONS: [number, RegExp] = [22, /Section 98, Section 95 and Section 4/];
const LOCATION: [number, RegExp] = [23, /address for their subsistence payments or accommodation/];
const STOCK: [number, RegExp] = [11, /measure of stock population/];
const UKR_POSTCODE: [number, RegExp] = [1, /postcode of the sponsor/];
const UKR_DUPLICATES: [number, RegExp] = [2, /duplicate records/];
const UKR_FAMILY: [number, RegExp] = [4, /Ukraine Family Scheme/];
const UKR_SUPER_SPONSOR: [number, RegExp] = [6, /super-sponsor/];
const UKR_SUPER_REG02: [number, RegExp] = [7, /Super sponsor arrivals/];
const UKR_SUPPRESSED: [number, RegExp] = [9, /fewer than 5 people .* suppressed .* represented with \*/];
const NOTE5: [number, RegExp] = [5, /City of London and Isles of Scilly do not include Homes for Ukraine arrivals, due to suppression/];
const POPULATION: Array<[number, RegExp]> = [[6, /England and Wales/], [7, /Scotland/], [8, /Northern Ireland/]];

const CITATIONS: Citation[] = [
  { file: "src/lib/league-tables/support.ts", needle: "(Reg_02 notes sheet, note 24 in the year ending September 2026 edition)", list: "group", group: SUPPORT, notes: [CONTINGENCY] },
  { file: "src/lib/league-tables/support.ts", needle: "(Reg_02 notes 22 and 23)", list: "group", group: SUPPORT, notes: [SECTIONS, LOCATION] },
  { file: "src/lib/league-tables/support.ts", needle: "Department for Education (note 25)", list: "group", group: SUPPORT, notes: [UASC] },
  { file: "src/lib/league-tables/support.ts", needle: "no accommodation (note 24)", list: "group", group: SUPPORT, notes: [SUBSISTENCE] },
  { file: "src/lib/league-tables/support.ts", needle: "dispersal accommodation (Reg_02 note 24)", list: "group", group: SUPPORT, notes: [CONTINGENCY] },
  {
    file: "src/lib/place-landing.ts",
    needle: "(note 24, \"Supported Asylum seekers\", year ending September 2026 edition)",
    list: "group", group: SUPPORT, notes: [CONTINGENCY],
    quote: "Contingency accommodation: This is temporary accommodation (including hotels) used when there is insufficient Initial or Dispersal accommodation available."
  },
  { file: "src/lib/league-tables/fair-share.ts", needle: "(Reg_02, notes 22 and 23)", list: "group", group: SUPPORT, notes: [SECTIONS, LOCATION] },
  {
    file: "src/lib/league-tables/fair-share.ts",
    needle: "ONS for England and Wales (note 6), National Records of Scotland for Scotland (note 7) and NISRA for Northern Ireland (note 8)",
    list: "table", notes: POPULATION
  },
  { file: "src/lib/league-tables/fair-share.ts", needle: "Department for Education (note 25)", list: "group", group: SUPPORT, notes: [UASC] },
  { file: "src/lib/league-tables/fair-share.ts", needle: "no accommodation (note 24)", list: "group", group: SUPPORT, notes: [SUBSISTENCE] },
  { file: "src/lib/place-landing.ts", needle: "last day of the quarter (note 11)", list: "group", group: AFGHAN, notes: [STOCK] },
  { file: "src/lib/place-landing.ts", needle: "Ukraine Family Scheme (notes 1, 4 and 7)", list: "group", group: UKRAINE, notes: [UKR_POSTCODE, UKR_FAMILY, UKR_SUPER_REG02] },
  { file: "src/lib/place-landing.ts", needle: "counts under 5 are suppressed (note 9)", list: "group", group: UKRAINE, notes: [UKR_SUPPRESSED] },
  { file: "src/lib/league-tables/shared.ts", needle: "(Homes for Ukraine note 9)", list: "group", group: UKRAINE, notes: [UKR_SUPPRESSED] },
  { file: "src/lib/league-tables/shared.ts", needle: "table note 5 names as suppressed", list: "table", notes: [NOTE5] },
  { file: "src/lib/league-tables/schemes.ts", needle: "(notes 11 and 22)", list: "group", notes: [STOCK, [22, /as at the end of the period/]] },
  {
    file: "src/lib/league-tables/schemes.ts", needle: "(Homes for Ukraine notes 1, 4 and 7)", list: "group", group: UKRAINE,
    notes: [UKR_POSTCODE, UKR_FAMILY, UKR_SUPER_REG02]
  },
  { file: "src/lib/league-tables/schemes.ts", needle: "The Home Office says itself that it \"is not wholly comparable\"", list: "group", group: UKRAINE, notes: [UKR_POSTCODE], quote: "is not wholly comparable" },
  { file: "src/lib/route-data.ts", needle: "Homes for Ukraine note 9", list: "group", group: UKRAINE, notes: [UKR_SUPPRESSED] },
  { file: "src/lib/area-cost.ts", needle: "accommodationNotes: \"Note 24\"", list: "group", group: SUPPORT, notes: [CONTINGENCY, SUBSISTENCE] },
  { file: "scripts/lib/reg-notes.mjs", needle: "(Homes for Ukraine note 9, \"suppressed for disclosure control purposes and are represented with *. Secondary suppression has also been implemented where needed\")", list: "group", group: UKRAINE, notes: [UKR_SUPPRESSED], quote: "suppressed for disclosure control purposes and are represented with *. Secondary suppression has also been implemented where needed" },
  { file: "scripts/lib/reg-notes.mjs", needle: "(Reg_02, Homes for Ukraine note 9)", list: "group", group: UKRAINE, notes: [UKR_SUPPRESSED] },
  { file: "scripts/lib/reg-notes.mjs", needle: "moved those subjects to notes 24 and 25", list: "group", group: SUPPORT, notes: [CONTINGENCY, UASC] },
  { file: "scripts/transform/transform-routes.mjs", needle: "(table note 5)", list: "table", notes: [NOTE5] },
  { file: "scripts/transform/transform-area-comparisons.mjs", needle: "suppression, Homes for Ukraine note 9)", list: "group", group: UKRAINE, notes: [UKR_SUPPRESSED] },
  {
    file: "scripts/transform/transform-area-comparisons.mjs",
    needle: "notes relating to Homes for Ukraine 1, 2, 4, 6 and 7",
    list: "group", group: UKRAINE, notes: [UKR_POSTCODE, UKR_DUPLICATES, UKR_FAMILY, UKR_SUPER_SPONSOR, UKR_SUPER_REG02]
  },
  {
    file: "scripts/transform/transform-area-comparisons.mjs",
    needle: "Homes for Ukraine notes 1 to 9 are word for word",
    list: "group", group: UKRAINE, notes: [UKR_POSTCODE, UKR_DUPLICATES, UKR_FAMILY, UKR_SUPPRESSED]
  },
  { file: "scripts/transform/transform-area-comparisons.mjs", needle: "per the workbook table notes 6 to 8", list: "table", notes: POPULATION },
  { file: "scripts/transform/transform-area-comparisons.mjs", needle: "(Home Office workbook table notes 6 to 8,", list: "table", notes: POPULATION },
  // HMRC Survey of Personal Incomes table 3.14, not the Home Office workbook.
  { file: "scripts/transform/transform-area-comparisons.mjs", needle: "the state pension (table notes 1 and 4)", list: "other" }
];

/** File text with comment markers and line breaks collapsed, so a needle can span lines. */
const flat = (file: string) => read(file).replace(/\n\s*(\*|\/\/)?\s*/g, " ").replace(/\s+/g, " ");
const noteText = (list: List, n: number) =>
  (list === "table" ? notes.tableNotes : notes.groupNotes).find((x: { number: number }) => x.number === n);

describe("the committed extract of the Notes sheet", () => {
  it("names its publisher, document, edition, file and sha256", () => {
    expect(notes.publisher).toBe("Home Office");
    expect(notes.document).toMatch(/regional and local authority data/);
    expect(notes.edition).toMatch(/^Year ending (March|June|September|December) \d{4}$/);
    expect(notes.releaseDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(notes.sourceUrl).toMatch(/^https:\/\/assets\.publishing\.service\.gov\.uk\/.+\.ods$/);
    expect(notes.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(notes.sheet).toBe("Notes");
  });

  it("is from the same file as the routes manifest, so citations describe the edition the site shows", () => {
    const file = manifest.files.find((f: { sourceId: string }) => f.sourceId === "local_immigration_groups");
    expect(notes.fileName).toBe(file.fileName);
    expect(notes.sha256).toBe(file.fileSha256);
    expect(notes.edition).toBe(file.periodLabel);
  });

  it("numbers both note tables from 1 without gaps, each with text", () => {
    for (const list of [notes.tableNotes, notes.groupNotes]) {
      expect(list.length).toBeGreaterThan(0);
      list.forEach((note: { number: number; text: string }, i: number) => {
        expect(note.number).toBe(i + 1);
        expect(note.text.length).toBeGreaterThan(20);
      });
    }
    for (const note of notes.groupNotes) expect([SUPPORT, UKRAINE, AFGHAN]).toContain(note.group);
  });

  it("matches the raw workbook's Notes sheet when the raw file is on disk (a refresh run)", async () => {
    const raw = path.resolve("data/raw/uk_routes", notes.fileName);
    if (!existsSync(raw)) return;
    const { createHash } = await import("node:crypto");
    expect(createHash("sha256").update(readFileSync(raw)).digest("hex")).toBe(notes.sha256);
    const xlsx = (await import("../scripts/lib/xlsx.mjs")).default;
    const rows = xlsx.utils.sheet_to_json(xlsx.readFile(raw).Sheets.Notes, { header: 1, raw: false, defval: "" });
    const fromRaw = readRegNotes(rows);
    expect(fromRaw.tableNotes).toEqual(notes.tableNotes);
    expect(fromRaw.groupNotes).toEqual(notes.groupNotes);
  });
});

describe("every citation of a numbered note holds the subject it is cited for", () => {
  for (const c of CITATIONS) {
    it(`${c.file}: ${c.needle}`, () => {
      expect(flat(c.file), `the citation is no longer in ${c.file}`).toContain(c.needle);
      if (c.list === "other") return;
      for (const [n, subject] of c.notes ?? []) {
        const note = noteText(c.list, n);
        expect(note, `${c.list} note ${n} does not exist in the ${notes.edition} edition`).toBeDefined();
        expect(note.text, `${c.list} note ${n} (${notes.edition}) is not about ${subject}`).toMatch(subject);
        if (c.group) expect(note.group, `note ${n}`).toBe(c.group);
      }
      if (c.quote) {
        const first = noteText(c.list, c.notes![0][0]);
        expect(first.text.replace(/\s+/g, " "), "the quoted words are not the workbook's own").toContain(c.quote);
        expect(flat(c.file)).toContain(c.quote);
      }
    });
  }

  it("leaves no note number uncited-for in any file that cites this workbook", () => {
    // Any "note N" in a file that mentions the workbook must sit inside a listed citation,
    // so a new citation cannot be added without saying which note and subject it means.
    const roots = ["src/lib", "src/components", "src/pages", "scripts/lib", "scripts/transform"];
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|mjs|astro)$/.test(entry.name)) files.push(full);
      }
    };
    roots.forEach(walk);
    const unlisted: string[] = [];
    for (const file of files) {
      const text = flat(file);
      if (!/Reg_0[12]|regional and local authority|Homes for Ukraine note/i.test(text)) continue;
      const spans = CITATIONS.filter((c) => c.file === file).flatMap((c) => {
        const out: Array<[number, number]> = [];
        for (let at = text.indexOf(c.needle); at !== -1; at = text.indexOf(c.needle, at + 1)) out.push([at, at + c.needle.length]);
        return out;
      });
      for (const m of text.matchAll(/\bnotes? \d+/gi)) {
        if (!spans.some(([a, b]) => m.index! >= a && m.index! < b)) unlisted.push(`${file}: ...${text.slice(Math.max(0, m.index! - 50), m.index! + 20)}...`);
      }
    }
    expect(unlisted, "add each to CITATIONS with the note's subject").toEqual([]);
  });
});

describe("R758: Home Office symbols are never read as zero", () => {
  it("reads numbers, and gives null with a reason for * and -", () => {
    expect(readRegCell(381)).toEqual({ value: 381, reason: null });
    expect(readRegCell("1,296")).toEqual({ value: 1296, reason: null });
    expect(readRegCell("0")).toEqual({ value: 0, reason: null });
    expect(readRegCell("*").value).toBeNull();
    expect(readRegCell("*").reason).toBe(REG_SYMBOLS["*"]);
    expect(readRegCell("-").value).toBeNull();
  });

  it("refuses a symbol it does not know rather than guessing", () => {
    expect(() => readRegCell("[c]")).toThrow(/Unrecognised cell/);
    expect(() => readRegCell("")).toThrow(/Unrecognised cell/);
  });

  it("defines * in the workbook's own terms, from the note it cites", () => {
    const note9 = noteText("group", 9);
    expect(note9.text).toMatch(/represented with \*/);
    expect(REG_SYMBOLS["*"]).toMatch(/fewer than 5 people, or secondary suppression/);
  });

  it("pairs every null Homes for Ukraine count with a reason, and every reason with a null", () => {
    for (const area of routes.areas) {
      const reason = area.notPublished?.homesForUkraineArrivals;
      if (area.homesForUkraineArrivals === null) {
        expect(reason, area.areaCode).toMatch(/Not a zero/);
        expect(area.homesForUkraineRate, area.areaCode).toBeNull();
      }
      if (reason !== undefined) expect(area.homesForUkraineArrivals, area.areaCode).toBeNull();
    }
  });

  it("carries every * in the raw Reg_02 Homes for Ukraine column as null when the raw file is on disk", async () => {
    const raw = path.resolve("data/raw/uk_routes", notes.fileName);
    if (!existsSync(raw)) return;
    const xlsx = (await import("../scripts/lib/xlsx.mjs")).default;
    const rows: string[][] = xlsx.utils.sheet_to_json(xlsx.readFile(raw).Sheets.Reg_02, { header: 1, raw: false, defval: "" });
    const starred = rows.filter((r) => String(r[3]).trim() === "*" && /^[EWSN]\d{8}$/.test(String(r[2]).trim()));
    for (const r of starred) {
      const area = routes.areas.find((a: { areaCode: string }) => a.areaCode === String(r[2]).trim());
      expect(area?.homesForUkraineArrivals, String(r[0])).toBeNull();
    }
  });
});
