/**
 * Foreign national offenders living in the community: the typed loader and the Estate Kit
 * figure record for the mart built by scripts/transform/transform-enforcement.mjs from tables
 * FNO_08a and FNO_08.
 *
 * Scope `enforcement_context` (Tom, 24 December 2026): one UK series, drawn on /routes/ by
 * src/components/routes/FnoCommunity.astro and, since 29 December 2026 (Tom), in one finding by
 * src/components/foreign-offenders/FoCommunityChart.astro. Nothing else reads it.
 *
 *  - UK total only. No place, nationality or offence split exists.
 *  - People counted at each quarter end: not offences, not releases and not a flow.
 *  - The data hold no asylum or immigration route information, so no sentence may link these
 *    counts to asylum seekers, and nothing sets them beside a nationality.
 *  - "Trying to remove", never "facing deportation": note 1 says non-criteria cases are ones
 *    where deportation cannot be pursued, and the table does not split the two.
 *  - Two series with different definitions, never joined, drawn as one line or subtracted:
 *    `enforcementAction` (FNO_08a, criteria and non-criteria cases, from 2022 Q4) and
 *    `deportationAction` (FNO_08, criteria cases only, 2012 Q1 to 2022 Q3). Only FNO_08a is drawn.
 *  - Notes 12 and 13 go with any use of FNO_08a: the law on who is counted changed in 2026, and
 *    the calculation changed in 2026 Q1 for the whole table. No per cent change is published.
 */
import { defineFigures, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import { formatFindingDate } from "./finding-dates";
import mart from "../data/live/fno-community.json";

export interface FnoNote {
  number: number;
  paragraphs: Array<{ text: string; items?: string[] }>;
}

export interface FnoSeries {
  source: {
    publisher: string;
    title: string;
    table: "FNO_08" | "FNO_08a";
    tableTitle: string;
    column: string;
    edition: string;
    published: string;
    sourceUrl: string;
    landing: string;
    file: string;
    sha256: string;
    basis: "published_statistic";
    notes: FnoNote[];
  };
  quarters: Array<{ quarter: string; periodEnd: string; people: number; cell: string }>;
}

export interface FnoCommunityMart {
  scope: "enforcement_context";
  scopeNote: string;
  seriesRule: string;
  enforcementAction: FnoSeries;
  deportationAction: FnoSeries;
}

export function loadFnoCommunity(): FnoCommunityMart {
  return mart as unknown as FnoCommunityMart;
}

/** "the end of September 2026" from a quarter end date. */
export const quarterEndWords = (iso: string) => `the end of ${formatFindingDate(iso).replace(/^\d{1,2} /, "")}`;

/** The first and last quarter of FNO_08a and the words that go with them. Nothing is typed. */
export function fnoCommunitySummary() {
  const { quarters, source } = loadFnoCommunity().enforcementAction;
  const first = quarters[0];
  const last = quarters.at(-1)!;
  const note = (n: number) => source.notes.find((x) => x.number === n)?.paragraphs.map((p) => p.text).join(" ") ?? "";
  return { first, last, source, quarters: quarters.length, sentencingNote: note(12), calculationNote: note(13) };
}

/** SI 2026/217, regulations 2 and 3: the date section 45 of the Sentencing Act 2026 came into force, and its limit. */
export const SUSPENDED_SENTENCE_START = "The wider duty to deport has applied since 22 March 2026, for people convicted from that date.";

/** The edition the figures typed into the finding foreign-offenders-living-in-the-community come from. */
export const FNO_FINDING = { edition: "Immigration Enforcement data: July to September 2026", published: "2026-11-26" };

/**
 * What the finding's chart says once the refresh holds a later edition than its text. The text is dated,
 * so it stays true; a failing test instead would park the whole quarterly data refresh (refresh-data.yml).
 */
export function findingEditionNotice(source: { title: string; published: string } = loadFnoCommunity().enforcementAction.source): string | null {
  if (source.title === FNO_FINDING.edition) return null;
  return `The figures in this article's text are as published on ${formatFindingDate(FNO_FINDING.published)}. The chart shows the Home Office's later edition, published ${formatFindingDate(source.published)}, which may revise earlier quarters.`;
}

export const FNO_SERIES_KEY = "fnoCommunity";

let figures: FigureSet | undefined;
export function fnoCommunityFigures(): FigureSet {
  if (figures) return figures;
  const { quarters, source } = loadFnoCommunity().enforcementAction;
  const cite = {
    publisher: source.publisher,
    title: source.title,
    table: `table ${source.table}`,
    edition: `published ${formatFindingDate(source.published)}`,
    url: source.landing,
    publicationDate: source.published
  };
  figures = defineFigures({
    [FNO_SERIES_KEY]: {
      kind: "series",
      axis: "time",
      label: "Foreign national offenders subject to enforcement action and living in the community, UK, at each quarter end",
      name: "UK",
      unit: "count",
      points: quarters.map((q) => ({ label: q.periodEnd, value: q.people })),
      source: cite
    }
  });
  return figures;
}
