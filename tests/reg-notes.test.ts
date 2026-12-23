/**
 * Citations of the Home Office regional and local authority workbook's numbered notes, and
 * the symbols it prints in place of numbers (R758).
 *
 * The notes are renumbered between editions, and once within one. In December 2026 the
 * site cited Reg_02 notes 26, 28 and 29, the June 2026 numbering, while the September 2026
 * edition it was publishing had moved those subjects to notes 24 and 25. Then, between 15
 * and 17 December 2026, the Home Office republished the September 2026 file with group
 * notes 13 to 25 moved up to 14 to 26, word for word otherwise, leaving no note 13. Four
 * scheduled refreshes failed on the typed numbers.
 *
 * So no page types a note number. Copy names a subject from REG_NOTE_SUBJECTS
 * (scripts/lib/reg-notes.mjs) and reads its number from data/marts/uk_routes/
 * regional-la-notes.json, which transform-routes writes from the workbook's own Notes
 * sheet. This test checks that every subject resolves to exactly one note, that rendered
 * copy carries that note's number, that quoted definitions are the workbook's words, and
 * that no file citing the workbook types a note number. It checks subjects and wording,
 * never a figure and never a particular number.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  readRegCell, readRegNotes, regNoteCitation, regNoteNumber, regSymbols, REG_NOTE_SUBJECTS
} from "../scripts/lib/reg-notes.mjs";
import { asylumHotelsByCouncil, asylumSeekersByCouncil } from "../src/lib/league-tables/support";
import { asylumSupportShareByCouncil } from "../src/lib/league-tables/fair-share";
import { AREA_COST_SOURCES } from "../src/lib/area-cost";

const read = (file: string) => readFileSync(path.resolve(file), "utf8");
const notes = JSON.parse(read("data/marts/uk_routes/regional-la-notes.json"));
const manifest = JSON.parse(read("data/raw/manifests/uk_routes.json"));
const routes = JSON.parse(read("data/marts/uk_routes/local-route-latest.json"));
const comparisons = JSON.parse(read("data/marts/area_comparisons/area-comparisons.json"));

type Subject = keyof typeof REG_NOTE_SUBJECTS;
const SUBJECTS = Object.keys(REG_NOTE_SUBJECTS) as Subject[];
const SUPPORT = "Supported Asylum seekers";
const UKRAINE = "Homes for Ukraine";
const AFGHAN = "Afghan Resettlement Programme";
const num = (subject: Subject) => regNoteNumber(notes, subject);
const cite = (...subjects: Subject[]) => regNoteCitation(notes, ...subjects);
const noteOn = (subject: Subject) => {
  const spec = REG_NOTE_SUBJECTS[subject];
  return (spec.list === "table" ? notes.tableNotes : notes.groupNotes).find((x: { number: number }) => x.number === num(subject));
};

/** File text with comment markers and line breaks collapsed, so a phrase can span lines. */
const flat = (file: string) => read(file).replace(/\n\s*(\*|\/\/)?\s*/g, " ").replace(/\s+/g, " ");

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
    expect(notes.sourceUrl).toBe(file.sourceUrl);
    expect(notes.edition).toBe(file.periodLabel);
  });

  it("numbers both note tables upwards from 1 with no repeats, each with text", () => {
    // Gaps are allowed because the source has them: the year ending September 2026 file as
    // republished in December 2026 runs its group notes 12, 14, 15 with no note 13. The
    // check against the raw file below proves that any gap is the sheet's own, not a row
    // the extractor dropped.
    for (const list of [notes.tableNotes, notes.groupNotes]) {
      expect(list.length).toBeGreaterThan(0);
      expect(list[0].number).toBe(1);
      list.forEach((note: { number: number; text: string }, i: number) => {
        expect(Number.isInteger(note.number)).toBe(true);
        if (i > 0) expect(note.number).toBeGreaterThan(list[i - 1].number);
        expect(note.text.length).toBeGreaterThan(20);
      });
    }
    for (const note of notes.groupNotes) expect([SUPPORT, UKRAINE, AFGHAN]).toContain(note.group);
  });

  it("keeps a numbering gap as printed rather than closing it or stopping at it", () => {
    const rows = [
      ["Note number", "Note text", "Table"], [1, "A table note long enough to count.", "Reg_01"], [""],
      ["Note number", "Note text", "Immigration Group", "Table"],
      [12, "A group note before the gap, long enough.", AFGHAN, "Reg_02"],
      [14, "A group note after the gap, long enough.", SUPPORT, "Reg_02"]
    ];
    expect(readRegNotes(rows).groupNotes.map((n: { number: number }) => n.number)).toEqual([12, 14]);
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

describe("every cited subject resolves to exactly one note", () => {
  for (const subject of SUBJECTS) {
    it(subject, () => {
      const spec = REG_NOTE_SUBJECTS[subject];
      const list = spec.list === "table" ? notes.tableNotes : notes.groupNotes;
      const matches = list.filter((n: { group?: string; text: string }) => (!spec.group || n.group === spec.group) && spec.pattern.test(n.text));
      expect(matches.map((n: { number: number }) => n.number), `${subject} in ${notes.edition}`).toHaveLength(1);
      expect(num(subject)).toBe(matches[0].number);
    });
  }

  it("throws on an unknown subject, and on a subject that matches no note or more than one", () => {
    expect(() => regNoteNumber(notes, "noSuchSubject" as Subject)).toThrow(/Unknown Reg notes subject/);
    const none = { ...notes, groupNotes: notes.groupNotes.filter((n: { number: number }) => n.number !== num("unaccompaniedChildren")) };
    expect(() => regNoteNumber(none, "unaccompaniedChildren")).toThrow(/matches 0 group notes/);
    const twice = { ...notes, groupNotes: [...notes.groupNotes, { ...noteOn("unaccompaniedChildren"), number: 99 }] };
    expect(() => regNoteNumber(twice, "unaccompaniedChildren")).toThrow(/matches 2 group notes/);
  });

  it("writes one note as 'note N' and several as 'notes N, M and P', in the order given", () => {
    expect(cite("unaccompaniedChildren")).toBe(`note ${num("unaccompaniedChildren")}`);
    expect(cite("supportSections", "supportLocation")).toBe(`notes ${num("supportSections")} and ${num("supportLocation")}`);
    expect(cite("ukrainePostcode", "ukraineFamilyScheme", "ukraineSuperSponsorReg02"))
      .toBe(`notes ${num("ukrainePostcode")}, ${num("ukraineFamilyScheme")} and ${num("ukraineSuperSponsorReg02")}`);
  });
});

describe("rendered copy carries the number the cited note has in the edition shown", () => {
  const text = (value: unknown) => JSON.stringify(value);

  it("the asylum support table", () => {
    const t = text(asylumSeekersByCouncil());
    expect(t).toContain(`(Reg_02 ${cite("supportSections", "supportLocation")})`);
    expect(t).toContain(`Department for Education (${cite("unaccompaniedChildren")})`);
    expect(t).toContain(`no accommodation (${cite("accommodationTypes")})`);
  });

  it("the contingency accommodation table", () => {
    expect(text(asylumHotelsByCouncil())).toContain(`dispersal accommodation (Reg_02 ${cite("accommodationTypes")})`);
  });

  it("the share against population table", () => {
    const t = text(asylumSupportShareByCouncil());
    expect(t).toContain(`(Reg_02, ${cite("supportSections", "supportLocation")})`);
    expect(t).toContain(`England and Wales (table ${cite("populationEnglandWales")})`);
    expect(t).toContain(`Scotland for Scotland (table ${cite("populationScotland")})`);
    expect(t).toContain(`Northern Ireland (table ${cite("populationNorthernIreland")})`);
    expect(t).toContain(`Department for Education (${cite("unaccompaniedChildren")})`);
    expect(t).toContain(`no accommodation (${cite("accommodationTypes")})`);
  });

  it("the area cost data drawer", () => {
    expect(AREA_COST_SOURCES.counts.accommodationNotes).toBe(`Supported Asylum seekers ${cite("accommodationTypes")}`);
  });

  it("the comparisons mart", () => {
    const t = text(comparisons);
    const population = cite("populationEnglandWales", "populationScotland", "populationNorthernIreland");
    expect(t).toContain(`per the workbook table ${population}`);
    expect(t).toContain(`Home Office workbook table ${population}`);
    expect(t).toContain(`notes relating to Homes for Ukraine (${cite("ukrainePostcode", "ukraineDuplicates", "ukraineFamilyScheme", "ukraineSuperSponsor", "ukraineSuperSponsorReg02")})`);
  });

  it("the reason a suppressed Homes for Ukraine count is not published", () => {
    const reasons = routes.areas.map((a: { notPublished?: { homesForUkraineArrivals?: string } }) => a.notPublished?.homesForUkraineArrivals).filter(Boolean);
    expect(reasons.length).toBeGreaterThan(0);
    for (const reason of reasons) expect(reason).toBe(regSymbols(notes)["*"]);
    expect(regSymbols(notes)["*"]).toContain(`(Reg_02, Homes for Ukraine ${cite("ukraineSuppressed")})`);
  });
});

describe("quoted definitions are the workbook's own words", () => {
  const QUOTES: Array<{ file: string; subject: Subject; quote: string }> = [
    {
      file: "src/lib/place-landing.ts", subject: "accommodationTypes",
      quote: "Contingency accommodation: This is temporary accommodation (including hotels) used when there is insufficient Initial or Dispersal accommodation available."
    },
    {
      file: "scripts/lib/reg-notes.mjs", subject: "ukraineSuppressed",
      quote: "suppressed for disclosure control purposes and are represented with *. Secondary suppression has also been implemented where needed"
    },
    { file: "src/lib/league-tables/schemes.ts", subject: "ukrainePostcode", quote: "is not wholly comparable" }
  ];
  for (const { file, subject, quote } of QUOTES) {
    it(`${file}: ${quote.slice(0, 50)}`, () => {
      expect(flat(file)).toContain(quote);
      expect(noteOn(subject).text.replace(/\s+/g, " ")).toContain(quote);
    });
  }
});

describe("no file that cites the workbook types a note number", () => {
  it("finds no 'note N' in workbook copy or comments", () => {
    // Another publisher's notes, cited in a file that also cites the workbook.
    const OTHER = ["the state pension (table notes 1 and 4)"];
    // The lookup itself, whose comments describe the renumbering and its own output.
    const HELPERS = ["src/lib/reg-notes.ts", "scripts/lib/reg-notes.mjs"];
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
    const typed: string[] = [];
    for (const file of files.filter((f) => !HELPERS.includes(f))) {
      let text = flat(file);
      if (!/Reg_0[12]|regional and local authority|Homes for Ukraine note/i.test(text)) continue;
      for (const phrase of OTHER) text = text.split(phrase).join("");
      for (const m of text.matchAll(/\bnotes? \d+/gi)) typed.push(`${file}: ...${text.slice(Math.max(0, m.index! - 50), m.index! + 20)}...`);
    }
    expect(typed, "cite by subject through src/lib/reg-notes.ts or regNoteCitation()").toEqual([]);
  });
});

describe("R758: Home Office symbols are never read as zero", () => {
  const symbols = regSymbols(notes);

  it("reads numbers, and gives null with a reason for * and -", () => {
    expect(readRegCell(381, symbols)).toEqual({ value: 381, reason: null });
    expect(readRegCell("1,296", symbols)).toEqual({ value: 1296, reason: null });
    expect(readRegCell("0", symbols)).toEqual({ value: 0, reason: null });
    expect(readRegCell("*", symbols).value).toBeNull();
    expect(readRegCell("*", symbols).reason).toBe(symbols["*"]);
    expect(readRegCell("-", symbols).value).toBeNull();
  });

  it("refuses a symbol it does not know rather than guessing", () => {
    expect(() => readRegCell("[c]", symbols)).toThrow(/Unrecognised cell/);
    expect(() => readRegCell("", symbols)).toThrow(/Unrecognised cell/);
  });

  it("defines * in the workbook's own terms, from the note it cites", () => {
    expect(noteOn("ukraineSuppressed").text).toMatch(/represented with \*/);
    expect(symbols["*"]).toMatch(/fewer than 5 people, or secondary suppression/);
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
