/**
 * An explainer answers one question people search for, on figures that update themselves.
 *
 * The shape is fixed because the page is: a question as the h1, a 40 to 60 word answer
 * that leads with the number (the part a search engine lifts), the figure's date and
 * source, a chart, what the figure does and does not include, related questions, and the
 * areas behind the national number. Every string is built from the data at build time, so
 * a refresh moves the answer without anyone editing prose.
 */
import type { KEPT_APART } from "../kept-apart";
import type { QuotedItem } from "../official-figures";

export type ExplainerTopic = "numbers" | "accommodation" | "arrivals" | "decisions" | "afterGrant" | "asylumCrime" | "work" | "crime";

export const TOPIC_LABELS: Record<ExplainerTopic, string> = {
  numbers: "How many",
  accommodation: "Hotels, support and cost",
  arrivals: "Arrivals",
  decisions: "Decisions and appeals",
  afterGrant: "After a grant",
  asylumCrime: "Asylum seeker crime",
  work: "Work and illegal working",
  crime: "Convictions and nationality"
};

/** Topic order on the hubs: the questions with the most search interest first. */
export const TOPIC_ORDER: ExplainerTopic[] = ["numbers", "accommodation", "arrivals", "decisions", "afterGrant", "asylumCrime", "work", "crime"];

/** The landing page of a topic that has one, linked beside the topic's heading on /explained/. */
export const TOPIC_SECTION: Partial<Record<ExplainerTopic, keyof typeof KEPT_APART>> = {
  asylumCrime: "asylum-crime",
  work: "illegal-working",
  crime: "convictions"
};

export interface ExplainerSource {
  label: string;
  url: string;
}

/** A chart on an explainer, drawn by TrendChart. */
export interface ExplainerChart {
  title: string;
  description: string;
  points: Array<{ label: string; value: number }>;
  valueSuffix?: string;
  source: string;
  sourceUrl: string;
  /** The same measure on the same dates in another period, drawn dashed beside points. */
  comparison?: { label: string; points: Array<{ label: string; value: number }> };
  /** Names points in the legend when there is a comparison. */
  seriesLabel?: string;
  /** A running total: no peak annotation, and a marker on the last point only. */
  runningTotal?: boolean;
}

/** A table of the series behind a chart, for readers who want the numbers themselves. */
export interface ExplainerTable {
  title: string;
  caption: string;
  columns: string[];
  rows: string[][];
  source: string;
  sourceUrl: string;
}

export interface Explainer {
  slug: string;
  topic: ExplainerTopic;
  /** The h1, phrased as the search. */
  question: string;
  /** Under 600px at 20px Arial. Leads with the query, ends with the figure and its date. */
  seoTitle: string;
  /** Under 920px at 14px Arial. */
  seoDescription: string;
  /** The live figure on the hub card and the social card. */
  figure: string;
  figureLabel: string;
  /** 40 to 60 words. The first sentence answers the question on its own. */
  answer: string;
  /** ISO date the figure describes. */
  asAt: string;
  /** Where the source dates the figure by month or period rather than a day ("April 2026"). */
  asAtLabel?: string;
  /** ISO date the source was published. Drives sitemap lastmod and dateModified. */
  published: string;
  /** ISO date the next edition is due, where the publisher states one. */
  nextUpdate?: { date: string; label: string };
  sources: ExplainerSource[];
  /**
   * Who the publisher's count includes and leaves out, in its own words, shown beside the
   * figure. Every item is quoted, never reworded, with the day the words were read.
   */
  scope?: {
    publisher: string;
    includes: QuotedItem[];
    excludes: QuotedItem[];
    note?: string;
    source: string;
    url: string;
    read: string;
  };
  keyFigures?: Array<{ label: string; value: string; note?: string }>;
  /**
   * Drawn straight under the answer: the question as asked, such as this year so far
   * against last year to the same date. `chart` gives the longer view below it.
   */
  answerChart?: ExplainerChart;
  /**
   * The ways people type the same question ("per month", "this week", "in 2026"), each a
   * heading with a one-sentence answer, drawn straight under the answer block. Every
   * figure in them is computed from the same data as the answer, never typed.
   */
  leadQuestions?: Array<{ question: string; answer: string }>;
  chart?: ExplainerChart;
  /** Further charts below the main one, such as a long annual series. */
  moreCharts?: ExplainerChart[];
  table?: ExplainerTable;
  /** Paragraphs on what the figure counts and what it leaves out. */
  basis: string[];
  questions: Array<{ question: string; answer: string }>;
  areas?: {
    title: string;
    note: string;
    rows: Array<{ name: string; href: string; value: string; detail?: string }>;
  };
  relatedFindings: string[];
  relatedExplainers: string[];
  relatedPages: Array<{ href: string; label: string }>;
}
