/**
 * A league table lists every council in one Home Office table, one row each, built at
 * build time from the routes mart (Home Office, Immigration system statistics, regional
 * and local authority data, table Reg_02). Every string a reader sees is generated from
 * the data, so the answer sentence, the title and the order all move with each release
 * without anyone editing prose.
 *
 * The shape is the contract LeagueTable.astro draws, and is kept narrow so the component
 * can be swapped for the Estate Kit's later: rows arrive already ranked and in their
 * default order, a value the publisher did not print is null (drawn "Not published",
 * never zero), and the source (publisher, title, table, edition) is required.
 */

/**
 * "share" is a percentage computed here; "proportion" is a published 0 to 1 value, drawn as
 * a percentage; "ratio" is one computed value over another, drawn to two decimal places;
 * "currency" is whole pounds. A value published in £ thousand is converted to pounds once,
 * in the table builder, and the column's `published` says what the publisher printed.
 */
export type ColumnKind = "count" | "rate" | "share" | "proportion" | "ratio" | "rank" | "text" | "currency";

/**
 * The basis rule from CLAUDE.md: a value the publisher printed is "published"; one this
 * site computes is "derived", and names the columns or figures it was computed from.
 */
export type ColumnBasis = { basis: "published" } | { basis: "derived"; from: string };

export interface LeagueColumn {
  key: string;
  /** Full heading: the CSV header, and the table heading when there is no `short`. */
  label: string;
  /** A shorter heading for the table, cards and sort menu, when `label` is long. */
  short?: string;
  /** A muted second line under the heading (a period, a unit). */
  sub?: string;
  /** What the column counts, in a sentence: shown under the table and in the CSV notes. */
  counts: string;
  kind: ColumnKind;
  /** Draw a thin bar from zero inside the cell. One column per table at most. */
  bar?: boolean;
  /** What a null in this column means, when it is not "the publisher did not print it". */
  nullLabel?: string;
  /** Hidden in the phone card layout, to keep a row to a few lines. */
  secondary?: boolean;
  /** Decimal places for a "share" column; one when not given. */
  decimals?: number;
  /** Published or derived, and from what; shown under the table when given. */
  basis?: ColumnBasis;
  /**
   * For a "currency" column: the unit the publisher printed, when it is not whole pounds
   * ("£ thousand"). Shown in the column's note and the CSV header.
   */
  published?: string;
  /** In the CSV only, not drawn in the table (earlier editions of the same measure). */
  csvOnly?: boolean;
}

export type CellValue = number | string | null;

export interface LeagueRow {
  areaCode: string;
  /** The statutory name, as the Home Office table prints it. */
  areaName: string;
  /** The name people type (commonAreaName). */
  displayName: string;
  /**
   * The council's place page. Null for a council the site has no page for (a county
   * council in a two-tier area): the row is drawn unlinked and labelled by `rowKind`.
   */
  href: string | null;
  /** "county": a county council's own row, drawn unlinked with the words "county council". */
  rowKind?: "county";
  /**
   * Why a cell is empty, where the reason is more exact than the column's: "Not submitted",
   * "Two rows in the return", "See county council row". Drawn in place of the value and
   * written to the CSV notes column; the CSV value stays blank.
   */
  reasons?: Record<string, string>;
  regionName: string;
  countryName: string;
  cells: Record<string, CellValue>;
}

export interface LeagueSource {
  publisher: string;
  title: string;
  table: string;
  edition: string;
  /** The file the figures were read from. */
  url: string;
  /** The GOV.UK page of the release. */
  releasePage: string;
  /** ISO date the release was published. */
  published: string | null;
  /** ISO date the figures describe. */
  asAt: string;
  /**
   * The whole source sentence, for a table not read from one Home Office workbook (the
   * illegal working lists). When given it replaces the "table <table>, as at" line.
   */
  line?: string;
  /** The link text for `url` in the notes, when it is not a Home Office file. */
  urlLabel?: string;
  /** The structured data node the Dataset is based on, when it is not Reg_02. */
  datasetNode?: Record<string, unknown>;
  /** ISO date or range for the Dataset's temporalCoverage, when not asAt. */
  temporalCoverage?: string;
}

/** The source of columns that do not come from the table's own source (deprivation, for one). */
export interface ColumnSource {
  id: string;
  /** The column keys it covers. */
  columns: string[];
  publisher: string;
  title: string;
  table: string;
  url: string;
  releasePage: string;
  published: string;
  /** ISO date the same edition was reissued, where it was. */
  reissued?: string;
  licence: string;
  /** The caption and CSV sentence. */
  line: string;
}

/** A per-head rank shown beside the counts, with the floor below which it is not given. */
export interface RateRank {
  /** The column holding the rate. */
  rateKey: string;
  /** The column holding the rank. */
  rankKey: string;
  populationFloor: number;
  /** Councils in the table under the floor: listed, not ranked. */
  excluded: number;
}

export interface LeagueTable {
  slug: string;
  /** The h1. */
  title: string;
  /** Under 600px at 20px Arial, without the brand suffix. */
  seoTitle: string;
  /** Under 920px at 14px Arial. */
  seoDescription: string;
  /** Two or three sentences, the first answering the search on its own. */
  answer: string;
  /** The headline figure for the hub card and the social card. */
  figure: string;
  figureLabel: string;
  /** One line for the hub card. */
  summary: string;
  columns: LeagueColumn[];
  /** Already in default order. */
  rows: LeagueRow[];
  defaultSort: { key: string; direction: "ascending" | "descending" };
  rateRank?: RateRank;
  source: LeagueSource;
  /** Sources of columns from other publications, each named in the caption, notes and CSV. */
  columnSources?: ColumnSource[];
  /** Paragraphs on what the table counts. */
  counts: string[];
  /** Paragraphs on what it does not count. */
  excludes: string[];
  /** Notes on ranks, ties and nulls. */
  notes: string[];
  /**
   * What the table is not, shown above the table itself, for figures whose limits a reader
   * must see before the numbers (the illegal working lists).
   */
  limits?: string[];
  /**
   * The next-release line. Left out, the routes release date is used; null means no
   * scheduled release is known for this table's source.
   */
  nextRelease?: string | null;
  /**
   * Cautions drawn directly under the table, before the notes, each with the words it
   * quotes and where they come from (the floor rule and the mixed grant line).
   */
  cautions?: Array<{ text: string; quote?: string; cite: string; url: string }>;
  /** What "Not published" means in this table, when the publisher is not the Home Office. */
  nullMeaning?: string;
  /** What a blank CSV cell means, for the download line. */
  csvBlank?: string;
  /** A section this table belongs to, linked from the table's related list. */
  hub?: { href: string; label: string; text: string };
  /** The number of rows the ItemList in structured data names. */
  topCount: number;
  related: string[];
  /** The table as a file, or null where the table offers no download (the council money tables). */
  csvPath: string | null;
  /** Set only on an area view of a table (src/lib/league-tables/views.ts). */
  view?: ViewMeta;
}

/** A region, nation or ceremonial county whose councils a view keeps. */
export interface ViewArea {
  kind: "region" | "nation" | "county";
  /** As people write it: "North West", "Lancashire", "West Midlands county". */
  name: string;
  /** For prose: "the North West", "Lancashire". */
  inName: string;
  slug: string;
  /** The site's own page for the area, where there is one. */
  placePath: string | null;
}

/** A sum over a count column, for the area and for the whole UK table. */
export interface ViewTotal {
  key: string;
  label: string;
  area: number;
  uk: number;
}

/**
 * What a view adds to its parent table, and nothing more: the area, its totals, and the UK
 * figures for reference. Rows keep their UK ranks and identical cells.
 */
export interface ViewMeta {
  parentSlug: string;
  parentTitle: string;
  area: ViewArea;
  councils: number;
  ukCouncils: number;
  totals: ViewTotal[];
  /**
   * People per 10,000 residents across the councils, the area's count over its summed
   * population and the UK's likewise: derived, from the count column and the population
   * Reg_02 prints. Asylum tables only.
   */
  rate?: { key: string; label: string; area: number | null; uk: number | null };
}
