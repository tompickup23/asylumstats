/**
 * Typed loader for src/data/live/convictions-nationality.json, the mart behind the convictions by
 * nationality section (scope label justice_context). Built by `npm run ingest:convictions`.
 *
 * Unit throughout: conviction occasions on the Police National Computer, primary offence, by first
 * recorded nationality, England and Wales. Not people and not offences committed. The data hold no
 * immigration status, so nothing read from here may be tied to asylum seekers.
 *
 * Pages do not read this file: they read src/lib/convictions-figures.ts, which records every figure
 * shown once, with its source, basis and checked flag.
 */
import raw from "../data/live/convictions-nationality.json";

export type Basis = "published_statistic" | "derived";
export type Checked = "reproduced_twice" | "single_run";

export interface Valued { value: number; basis: Basis; checked: Checked; note?: string }
export interface Bounded { lower: number; upper: number; basis: Basis; checked: Checked; note?: string }
export type Quantity = Valued | Bounded;
export interface MinMax { min: number; max: number; basis: Basis; checked: Checked }

export interface CountRow {
  offenceKey: string;
  offence: string;
  year: number;
  sourceTable: string;
  total: Valued;
  uk: Valued;
  unknown: Quantity;
  foreignRecorded: Quantity;
}

export interface ShareRow {
  offenceKey: string;
  offence: string;
  period: string;
  sourceTable: string;
  shareLow: Quantity;
  shareRecorded: Quantity;
  shareHigh: Quantity;
  unknownShare: Quantity;
  counts: { total: number; uk: number; unknown: number | null; foreignRecorded: number | null };
}

interface V { value: number; basis: Basis; checked: Checked }
export interface Benchmark {
  offence_key: string;
  offence: string;
  period: string;
  flags: string[];
  observed_share: { low: Bounded; recorded: Bounded; high: Bounded };
  expected_share: { birth: { central: V; low_population: V; high_population: V }; passport: { central: V; low_population: V; high_population: V } };
  ratio_main_model: { min: V; max: V; min_with_poisson: V; max_with_poisson: V };
  ratio_all_sensitivities: { min_with_poisson: V; max_with_poisson: V };
  ratio_birth_central_recorded: V;
  ratio_passport_central_recorded: V;
  verdict_main_model: "above 1" | "below 1" | "straddles 1";
  verdict_all_sensitivities: "above 1" | "below 1" | "straddles 1";
  reading: string;
  breakeven_nonresident_share?: Record<string, { ratio?: V; share_needed?: V } | string>;
}

interface PerHead {
  central: V;
  denominator_bounds_only: { lower: number; upper: number; basis: Basis; checked: Checked };
  full_with_poisson: { lower: number; upper: number; basis: Basis; checked: Checked };
}
export interface TrendSide {
  count_2020_2022: V;
  count_2023_2025: V;
  count_change: V;
  per_head_change_passport: PerHead;
  per_head_change_birth: PerHead;
  per_head_change_full_both_bases: { lower: number; upper: number; basis: Basis; checked: Checked };
}
export interface Trend {
  offence_key: string;
  offence: string;
  comparison: string;
  flags: string[];
  foreign_recorded: TrendSide;
  uk_recorded: TrendSide;
}

/** A usable population basis for one nationality and offence. An unusable basis is never kept. */
export interface BasisEntry {
  /** The Census 2021 category the population is counted on: "country of birth" or "passport". */
  census: string;
  /** The census category itself, as the Office for National Statistics names it. */
  censusCategory: string;
  /** Usual residents of England and Wales in that category on Census Day 2021, all ages. */
  census2021Count: number;
  /**
   * Conviction occasions that age and sex alone would give this population, on the central, low and high
   * population estimates for the pooled years (modelled after Census 2021, not the census count itself).
   */
  expected: { central: number; low: number; high: number };
  passportOverBirthCensus: number | null;
  ratioCentral: number;
  poisson95: [number, number];
  range: [number, number];
}

/** The six public states: the second computation's five, the stress step, and above made symmetric with below. */
export type Verdict =
  | "above"
  | "above on the country of birth measure only"
  | "below"
  | "below on the country of birth measure only"
  | "depends on the population measure"
  | "not distinguishable";

export interface NationalityRecord {
  nationality: string;
  offenceKey: string;
  offence: string;
  period: string;
  sourceTables: string;
  observed: { lower: number; upper: number; central: number };
  birth: BasisEntry | null;
  passport: BasisEntry | null;
  passportStatus: "usable" | "unusable" | "none";
  /** Which side of 1 an unusable passport basis falls on; its number is never published. */
  unusablePassportSide: "above 1" | "below 1" | null;
  /** The state in nationality_public.json, before the stress step. */
  fileVerdict: Verdict;
  verdict: Verdict;
  /** The range shown: the usable range, or the stress-widened range where the stress step applied. */
  range: { min: number; max: number; checked: Checked };
  stressApplied: boolean;
  /** The range the strictest test reaches, calculated once: the usable range widened by the stress figures. */
  strictest: { min: number; max: number; checked: Checked };
  checked: Checked;
  flags: { birthBasisOnly: boolean; passportUnusable: boolean; violence2020To2022Only: boolean; fewerThan100: boolean; nonResidentCaveat: boolean };
}

/** A pair over the threshold with no usable population measure: shown with counts only. */
export interface ExcludedPair {
  nationality: string;
  offenceKey: string;
  observed: { lower: number; upper: number };
  reason: string;
}

export interface ViolenceYear {
  year: number;
  pnc_violence_occasions: V;
  courts_violence_convicted: V;
  pnc_over_courts_violence: V;
  pnc_sexual_occasions: V;
  courts_sexual_convicted: V;
  pnc_over_courts_sexual: V;
}

export interface ProvenanceFact { item: string; text: string; confirmed_on_ico_page: boolean | null }

export interface ConvictionsMart {
  source: {
    publisher: string;
    title: string;
    page: string;
    published: string;
    workbook: { title: string; url: string; sha256: string };
    informationSheet: { title: string; url: string; sha256: string };
    licence: string;
    courts: { publisher: string; title: string; edition: string; publication_date: string; url: string; file_url?: string };
    census: { publisher: string; title: string; edition: string };
  };
  export: { path: string; sha256: string; built: string };
  unit: string;
  foreignRecordedDefinition: string;
  shareDefinitions: { low: string; recorded: string; high: string };
  scope: "justice_context";
  published: CountRow[];
  shares: ShareRow[];
  benchmarks: Benchmark[];
  trends: Trend[];
  nationalities: NationalityRecord[];
  excludedNoBasis: ExcludedPair[];
  /** The grid's rows: nationalities with at least three of the seven offence groups over the threshold. */
  matrixRows: string[];
  nationalityExport: { path: string; sha256: string; built: string; run: string };
  faults: {
    violenceSeries: { rows: ViolenceYear[]; note: string };
    unknownShare: Array<{ offence_key: string; offence: string; year: number; unknown_share: V }>;
    suppression: {
      cells_total: V;
      cells_suppressed: V;
      cells_blank_in_source: V;
      table_a_by_year: Array<{ year: number; cells: number; suppressed: number }>;
      suppressed_cells_forced_10_or_more: V;
      suppressed_cells_forced_zero: V;
      note: string;
    };
    table4C2023Row: { row: string; blank_cells: number; filled_cells: number; columns_in_table_4G_2023: number; status: string; reading: string };
    codeMismatch: { rows: Array<Record<string, unknown>>; note: string };
  };
  provenance: { third_party_copy: boolean; flag: string; facts: ProvenanceFact[]; source: string };
}

export function convictionsMart(): ConvictionsMart {
  return raw as unknown as ConvictionsMart;
}

/** The offence groups as the workbook orders them, with the site's short names. */
export const OFFENCE_GROUPS = [
  { key: "violence", name: "Violence against the person" },
  { key: "sexual", name: "Sexual offences" },
  { key: "robbery", name: "Robbery" },
  { key: "theft", name: "Theft offences" },
  { key: "cda", name: "Criminal damage and arson" },
  { key: "drugs", name: "Drug offences" },
  { key: "weapons", name: "Possession of weapons" }
] as const;

/** Every offence the section publishes results for, in display order. */
export const OFFENCES: Array<{ key: string; name: string; short: string }> = [
  { key: "all7", name: "All seven offence groups", short: "All seven groups" },
  { key: "six", name: "Six groups without violence against the person", short: "Six groups (no violence)" },
  { key: "sexual", name: "Sexual offences", short: "Sexual offences" },
  { key: "20A.2", name: "Sexual assault on a female (code 20A.2)", short: "Sexual assault on a female" },
  { key: "19C", name: "Rape of a female aged 16 or over (code 19C)", short: "Rape of a female 16 or over" },
  { key: "robbery", name: "Robbery", short: "Robbery" },
  { key: "theft", name: "Theft offences", short: "Theft" },
  { key: "cda", name: "Criminal damage and arson", short: "Criminal damage and arson" },
  { key: "drugs", name: "Drug offences", short: "Drug offences" },
  { key: "weapons", name: "Possession of weapons", short: "Possession of weapons" },
  { key: "violence", name: "Violence against the person", short: "Violence" },
  { key: "violence_2020_2022", name: "Violence against the person, 2020 to 2022 only", short: "Violence, 2020 to 2022" }
];

export const offenceName = (key: string): string => {
  const o = OFFENCES.find((x) => x.key === key);
  if (!o) throw new Error(`Unknown offence key ${key}`);
  return o.name;
};
export const offenceShort = (key: string): string => OFFENCES.find((x) => x.key === key)?.short ?? offenceName(key);

/** Offence columns of the nationality grid and table, in display order. */
export const NATIONALITY_OFFENCES = ["sexual", "20A.2", "19C", "robbery", "theft", "cda", "drugs", "weapons", "violence_2020_2022", "six"] as const;
