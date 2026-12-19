/**
 * Citations of the Notes sheet of the Home Office regional and local authority workbook
 * (Reg_01, Reg_02), by subject.
 *
 * The Home Office renumbers these notes between editions, and in December 2026 renumbered
 * them within one (the year ending September 2026 file was republished with group notes 13
 * to 25 moved to 14 to 26). So no page types a note number. Copy names a subject from
 * REG_NOTE_SUBJECTS (scripts/lib/reg-notes.mjs), and the number comes from the extract the
 * routes transform writes from the workbook each quarter. A subject that matches no note,
 * or more than one, throws, and the build stops.
 */
import notes from "../data/live/regional-la-notes.json";
import { regNoteCitation, regNoteNumber, REG_NOTE_SUBJECTS } from "../../scripts/lib/reg-notes.mjs";

export type RegNoteSubject = keyof typeof REG_NOTE_SUBJECTS;

/** The number the note on this subject has in the edition the site shows. */
export const regNote = (subject: RegNoteSubject): number => regNoteNumber(notes, subject);

/** "note 25", "notes 23 and 24": the notes on these subjects, in the order given. */
export const regNotes = (...subjects: RegNoteSubject[]): string => regNoteCitation(notes, ...subjects);

/** The edition the numbers belong to, e.g. "Year ending September 2026". */
export const REG_NOTES_EDITION: string = notes.edition;
