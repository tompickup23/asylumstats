/** Types for reg-notes.mjs, which the site imports (src/lib/reg-notes.ts). */
export interface RegNote { number: number; text: string; group?: string; tables: string }
export interface RegNotesExtract { edition?: string; tableNotes: RegNote[]; groupNotes: RegNote[] }
export interface RegNoteSubjectSpec { list: "table" | "group"; group?: string; pattern: RegExp }
export declare const REG_NOTE_SUBJECTS: {
  supportSections: RegNoteSubjectSpec;
  supportLocation: RegNoteSubjectSpec;
  accommodationTypes: RegNoteSubjectSpec;
  unaccompaniedChildren: RegNoteSubjectSpec;
  stock: RegNoteSubjectSpec;
  ukrainePostcode: RegNoteSubjectSpec;
  ukraineDuplicates: RegNoteSubjectSpec;
  ukraineFamilyScheme: RegNoteSubjectSpec;
  ukraineSuperSponsor: RegNoteSubjectSpec;
  ukraineSuperSponsorReg02: RegNoteSubjectSpec;
  ukraineSuppressed: RegNoteSubjectSpec;
  cityAndScillySuppressed: RegNoteSubjectSpec;
  populationEnglandWales: RegNoteSubjectSpec;
  populationScotland: RegNoteSubjectSpec;
  populationNorthernIreland: RegNoteSubjectSpec;
};
export type RegNoteSubjectKey = keyof typeof REG_NOTE_SUBJECTS;
export declare function regNoteNumber(notes: RegNotesExtract, subject: RegNoteSubjectKey): number;
export declare function regNoteCitation(notes: RegNotesExtract, ...subjects: RegNoteSubjectKey[]): string;
export declare function regSymbols(notes: RegNotesExtract): Record<"*" | "-", string>;
export declare function readRegCell(raw: unknown, symbols: Record<string, string>): { value: number | null; reason: string | null; symbol?: string };
export declare function readRegNotes(rows: unknown[]): { tableNotes: RegNote[]; groupNotes: RegNote[] };
