/**
 * The Home Office regional and local authority workbook (Reg_01, Reg_02): its symbols and
 * its Notes sheet.
 *
 * SYMBOLS. Reg_02 prints "*" where Homes for Ukraine arrivals in a council were fewer than
 * 5, or were suppressed to protect another cell (the Homes for Ukraine note on disclosure
 * control: "suppressed for disclosure control purposes and are represented with *.
 * Secondary suppression has also been implemented where needed"). It prints "-" where
 * there is no value, as in the population of the "Unknown" row. Neither is a zero. Before
 * R758 the routes transform read both as 0, so City of London and the Isles of Scilly
 * were published as having had no Homes for Ukraine arrivals.
 *
 * NOTES. The Home Office renumbers the notes between editions, and once within an edition:
 * the year ending September 2026 file was republished in December 2026 with its group
 * notes from 13 onwards moved up by one, leaving no note 13. So no page types a note
 * number. Each citation names a subject in REG_NOTE_SUBJECTS below, and regNoteNumber()
 * finds the one note on that subject in data/marts/uk_routes/regional-la-notes.json, which
 * the transform writes from the workbook's Notes sheet each quarter with the file's sha256.
 * A subject that matches no note, or more than one, stops the build.
 */

const SUPPORT = "Supported Asylum seekers";
const UKRAINE = "Homes for Ukraine";
const AFGHAN = "Afghan Resettlement Programme";

/**
 * Every note the site cites, by subject: which of the two note tables it is in, the
 * immigration group (group notes only) and a pattern only that note's text matches.
 */
export const REG_NOTE_SUBJECTS = {
  /** Sections 98, 95 and 4; a count at the end of the period. */
  supportSections: { list: "group", group: SUPPORT, pattern: /Section 98, Section 95 and Section 4/ },
  /** Where a person on support is counted: the subsistence or accommodation address. */
  supportLocation: { list: "group", group: SUPPORT, pattern: /address for their subsistence payments or accommodation/ },
  /** The accommodation types, contingency (hotels) and subsistence only among them. */
  accommodationTypes: { list: "group", group: SUPPORT, pattern: /Contingency accommodation: This is temporary accommodation \(including hotels\)/ },
  /** Unaccompanied asylum seeking children are left out. */
  unaccompaniedChildren: { list: "group", group: SUPPORT, pattern: /do not include unaccompanied asylum seeking children/ },
  /** The figures are a stock on the extract date. */
  stock: { list: "group", group: AFGHAN, pattern: /measure of stock population/ },
  ukrainePostcode: { list: "group", group: UKRAINE, pattern: /postcode of the sponsor/ },
  ukraineDuplicates: { list: "group", group: UKRAINE, pattern: /duplicate records/ },
  ukraineFamilyScheme: { list: "group", group: UKRAINE, pattern: /Ukraine Family Scheme/ },
  ukraineSuperSponsor: { list: "group", group: UKRAINE, pattern: /super-sponsor/ },
  ukraineSuperSponsorReg02: { list: "group", group: UKRAINE, pattern: /Super sponsor arrivals/ },
  ukraineSuppressed: { list: "group", group: UKRAINE, pattern: /fewer than 5 people .* suppressed .* represented with \*/ },
  /** City of London and the Isles of Scilly carry no Homes for Ukraine arrivals. */
  cityAndScillySuppressed: { list: "table", pattern: /City of London and Isles of Scilly do not include Homes for Ukraine arrivals, due to suppression/ },
  populationEnglandWales: { list: "table", pattern: /population estimates for England and Wales/ },
  populationScotland: { list: "table", pattern: /population estimates for Scotland/ },
  populationNorthernIreland: { list: "table", pattern: /population estimates for Northern Ireland/ }
};

/**
 * The number of the one note on a subject, from an extract shaped like readRegNotes()
 * returns. Throws when no note or more than one note matches, so a renumbered or reworded
 * Notes sheet stops the build instead of publishing a wrong citation.
 */
export function regNoteNumber(notes, subject) {
  const spec = REG_NOTE_SUBJECTS[subject];
  if (!spec) throw new Error(`Unknown Reg notes subject "${subject}". Add it to REG_NOTE_SUBJECTS.`);
  const list = spec.list === "table" ? notes.tableNotes : notes.groupNotes;
  const found = list.filter((note) => (!spec.group || note.group === spec.group) && spec.pattern.test(note.text));
  if (found.length !== 1) {
    throw new Error(
      `Reg notes subject "${subject}" matches ${found.length} ${spec.list} notes in ${notes.edition ?? "this extract"} ` +
        `(${found.map((note) => note.number).join(", ") || "none"}). Read the workbook's Notes sheet and fix the pattern in REG_NOTE_SUBJECTS.`
    );
  }
  return found[0].number;
}

/** "note 25", "notes 23 and 24", "notes 1, 4 and 7": subjects in the order given. */
export function regNoteCitation(notes, ...subjects) {
  const numbers = subjects.map((subject) => regNoteNumber(notes, subject));
  if (numbers.length === 1) return `note ${numbers[0]}`;
  return `notes ${numbers.slice(0, -1).join(", ")} and ${numbers.at(-1)}`;
}

/**
 * What each Home Office symbol means, in the workbook's terms, citing the note by the
 * number it has in the given extract.
 */
export function regSymbols(notes) {
  return {
    "*": `Suppressed by the Home Office for disclosure control: fewer than 5 people, or secondary suppression to protect another cell (Reg_02, Homes for Ukraine ${regNoteCitation(notes, "ukraineSuppressed")}). Not a zero.`,
    "-": "No value printed by the Home Office in this cell. Not a zero."
  };
}

/**
 * A Reg_01 or Reg_02 count cell: the number, or null with the reason it is not a number.
 * Anything that is neither a number nor a known symbol throws, so a new symbol stops the
 * refresh instead of becoming a zero.
 */
export function readRegCell(raw, symbols) {
  if (typeof raw === "number") return { value: raw, reason: null };
  const text = String(raw ?? "").trim();
  if (text in symbols) return { value: null, reason: symbols[text], symbol: text };
  const parsed = Number(text.replace(/,/g, ""));
  if (text !== "" && Number.isFinite(parsed)) return { value: parsed, reason: null };
  throw new Error(
    `Unrecognised cell "${text}" in the regional and local authority workbook. Read its Notes ` +
      "sheet for the symbol and add it to regSymbols() in scripts/lib/reg-notes.mjs; it must not be read as 0."
  );
}

/**
 * The two tables on the Notes sheet: table notes ("Note number", "Note text", "Table") and
 * notes relating to immigration groups ("Note number", "Note text", "Immigration Group",
 * "Table"). Text is kept exactly as printed, trailing spaces trimmed.
 */
export function readRegNotes(rows) {
  const headerRows = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => String(row[0]).trim() === "Note number");
  if (headerRows.length !== 2) {
    throw new Error(`Expected 2 note tables on the Notes sheet, found ${headerRows.length}.`);
  }
  const readTable = (start, withGroup) => {
    const notes = [];
    for (const row of rows.slice(start + 1)) {
      const number = Number(row[0]);
      if (!Number.isInteger(number) || String(row[0]).trim() === "") break;
      const note = { number, text: String(row[1]).trim() };
      if (withGroup) note.group = String(row[2]).trim();
      note.tables = String(withGroup ? row[3] : row[2]).trim();
      notes.push(note);
    }
    return notes;
  };
  return {
    tableNotes: readTable(headerRows[0].index, false),
    groupNotes: readTable(headerRows[1].index, true)
  };
}
