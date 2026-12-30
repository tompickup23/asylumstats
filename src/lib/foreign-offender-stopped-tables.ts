/**
 * The foreign national offender tables the Home Office no longer updates, scope enforcement_context.
 * Built by scripts/transform/transform-stopped-offender-tables.mjs, which refuses to run once one starts again.
 *
 * Copy rules (CLAUDE.md, "Foreign offender findings"): FNO_08 (2022) is never compared with FNO_08a, which
 * counts a wider group; releases are not people; no success rate, nationality or link to asylum seekers.
 */
import { defineFigures, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import mart from "../data/live/foreign-offender-stopped-tables.json";
import { formatLongDate } from "./headline-figures";

export const stoppedMart = mart;
const int = (n: number) => new Intl.NumberFormat("en-GB").format(n);

const BAND_WORDS: Record<string, string> = {
  "0 - 6 months": "Up to 6 months",
  "6 - 12 months": "6 to 12 months",
  "12 - 24 months": "1 to 2 years",
  "24-60 months": "2 to 5 years",
  "More than 60 months": "More than 5 years",
  ACRO: "Not timed: includes overseas convictions",
  "Data Quality Issues": "Not timed: data problems"
};
const REASON_WORDS: Record<string, string> = {
  "Immigration Judge grants bail": "A judge granted bail",
  "Home Office grants bail": "The Home Office granted bail",
  "Immigration Judge allows FNO’s appeal against deportation": "A judge allowed an appeal against deportation",
  "Released at the end of the prison sentence": "Released at the end of the prison sentence",
  "Mental Health Discharge": "Mental health discharge"
};
const QUARTER_END: Record<string, string> = { Q1: "March", Q2: "June", Q3: "September", Q4: "December" };
const quarterEnd = (q: string) => `${QUARTER_END[q.slice(5)]} ${q.slice(0, 4)}`;

/** Longest first, untimed last. */
const bands = [...mart.timeSinceSentence.bands.slice(0, 5)].reverse().concat(mart.timeSinceSentence.bands.slice(5));

export const stoppedRows = () => mart.tables.map((t) => ({ table: t.table, shows: t.shows, last: quarterEnd(t.last) }));
export const releaseRows = () =>
  [...mart.releaseReasons.reasons].sort((a, b) => b.releases - a.releases).map((r) => ({ name: REASON_WORDS[r.label], releases: int(r.releases) }));
export const stoppedSummary = () => ({ people: int(mart.timeSinceSentence.people), releases: int(mart.releaseReasons.releases), published: formatLongDate(mart.source.published) });
export const bandKeys = bands.map((b) => `since.${b.label}`);

export function sinceSentenceFigures(): FigureSet {
  const source = {
    publisher: mart.source.publisher,
    title: mart.source.title,
    table: `table ${mart.timeSinceSentence.table}`,
    edition: `published ${formatLongDate(mart.source.published)}`,
    url: mart.source.landing,
    publicationDate: mart.source.published
  };
  return defineFigures(Object.fromEntries(bands.map((b) => [`since.${b.label}`, {
    kind: "value", unit: "count", dp: 0, value: b.people, name: BAND_WORDS[b.label],
    label: `Foreign national offenders subject to deportation action living in the community, UK, 30 September 2022, time since sentence ended: ${BAND_WORDS[b.label].toLowerCase()}`,
    display: { full: int(b.people), round: int(b.people), short: int(b.people) }, source
  }])));
}
