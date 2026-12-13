/**
 * The Home Office regional and local authority workbook (Reg_01, Reg_02): its symbols and
 * its Notes sheet.
 *
 * SYMBOLS. Reg_02 prints "*" where Homes for Ukraine arrivals in a council were fewer than
 * 5, or were suppressed to protect another cell (Homes for Ukraine note 9, "suppressed for
 * disclosure control purposes and are represented with *. Secondary suppression has also
 * been implemented where needed"). It prints "-" where there is no value, as in the
 * population of the "Unknown" row. Neither is a zero. Before R758 the routes transform
 * read both as 0, so City of London and the Isles of Scilly were published as having had
 * no Homes for Ukraine arrivals.
 *
 * NOTES. Pages cite the workbook's notes by number, and the numbers move between editions
 * (the June 2026 numbering 26, 28 and 29 was cited after the September 2026 edition had
 * moved those subjects to notes 24 and 25). The transform writes the Notes sheet to
 * data/marts/uk_routes/regional-la-notes.json each quarter, with the file's sha256, and
 * tests/reg-notes.test.ts checks every citation in the code against it.
 */

/** What each Home Office symbol means, in the workbook's terms. */
export const REG_SYMBOLS = {
  "*": "Suppressed by the Home Office for disclosure control: fewer than 5 people, or secondary suppression to protect another cell (Reg_02, Homes for Ukraine note 9). Not a zero.",
  "-": "No value printed by the Home Office in this cell. Not a zero."
};

/**
 * A Reg_01 or Reg_02 count cell: the number, or null with the reason it is not a number.
 * Anything that is neither a number nor a known symbol throws, so a new symbol stops the
 * refresh instead of becoming a zero.
 */
export function readRegCell(raw) {
  if (typeof raw === "number") return { value: raw, reason: null };
  const text = String(raw ?? "").trim();
  if (text in REG_SYMBOLS) return { value: null, reason: REG_SYMBOLS[text], symbol: text };
  const parsed = Number(text.replace(/,/g, ""));
  if (text !== "" && Number.isFinite(parsed)) return { value: parsed, reason: null };
  throw new Error(
    `Unrecognised cell "${text}" in the regional and local authority workbook. Read its Notes ` +
      "sheet for the symbol and add it to REG_SYMBOLS in scripts/lib/reg-notes.mjs; it must not be read as 0."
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
