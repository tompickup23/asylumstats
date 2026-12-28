/**
 * The six recorded nationalities with a page of their own under /convictions-by-nationality/
 * (Tom, 28 December 2026). A pilot, chosen to include results above, below and not distinguishable
 * from the benchmark, so the set is not a list of high counts. Every sentence with a figure in it is
 * built from src/lib/convictions-figures.ts.
 *
 * Wording: "crime statistics" is allowed in a page title and its heading only. Everywhere else a count
 * is "conviction occasions", and every "above" carries the usual residents caveat (VERDICT_SENTENCE).
 * Single codes (20A.2, 19C) stay in the full table; a page says they are there and links to them.
 */
import { defineFigures, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import { offenceShort, type NationalityRecord } from "./convictions-data";
import {
  GRID_OFFENCES, NATIONALITY_SOURCE, VERDICT_ORDER, VERDICT_SENTENCE, expectedText, nationalityRecord, nationalityRecords, observedText
} from "./convictions-figures";
import { nationalityPagePath, NATIONALITY_PAGES } from "./convictions-section";

const int = (n: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(n);
const list = (items: string[]) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
/** The seven offence groups in workbook order: never an order of size. */
const GROUPS = GRID_OFFENCES.filter((k) => k !== "six");
/** Offence names inside a sentence: lower case, with the violence period spelled out. */
const inSentence = (k: string) => (k === "violence_2020_2022" ? "violence (2020 to 2022 only)" : offenceShort(k).toLowerCase());

export interface NationalityPage {
  slug: string;
  name: string;
  demonym: string;
  path: string;
  title: string;
  description: string;
  answer: string;
  results: string[];
  records: NationalityRecord[];
  codesInFullTable: number;
}

export function nationalityPages(): NationalityPage[] {
  return NATIONALITY_PAGES.map(({ slug, name, demonym }) => {
    const six = nationalityRecord(name, "six");
    if (!six || six.checked !== "reproduced_twice") throw new Error(`${name}: the six group result must be reproduced twice to lead`);
    if (!six.birth) throw new Error(`${name}: no country of birth measure`);
    const records = GROUPS.map((k) => nationalityRecord(name, k)).filter((r) => r !== undefined);
    const expected = six.passport
      ? `${int(six.birth.expected.central)} on the country of birth measure, or ${int(six.passport.expected.central)} on the passport measure`
      : `${int(six.birth.expected.central)} on the country of birth measure`;
    return {
      slug, name, demonym,
      path: nationalityPagePath(slug),
      title: `${demonym} crime statistics: convictions, 2020 to 2025`,
      description: `${observedText(six)} conviction occasions in six offence groups under ${demonym} nationality, England and Wales, 2020 to 2025, against age and sex.`,
      answer:
        `In six offence groups without violence, ${observedText(six)} conviction occasions in England and Wales were recorded under ${demonym} nationality in 2020 to 2025. ` +
        `Age and sex alone would give about ${expected}. The result is ${VERDICT_SENTENCE[six.verdict]}.`,
      results: VERDICT_ORDER.flatMap((v) => {
        const of = records.filter((r) => r.verdict === v).map((r) => inSentence(r.offenceKey));
        if (!of.length) return [];
        const s = list(of);
        return [`${s.charAt(0).toUpperCase()}${s.slice(1)}: ${VERDICT_SENTENCE[v]}.`];
      }),
      records,
      codesInFullTable: nationalityRecords().filter((r) => r.nationality === name && /^\d/.test(r.offenceKey)).length
    };
  });
}

/** Groups drawn in the chart: a result calculated once stays in the table, marked. */
export const charted = (page: NationalityPage) => page.records.filter((r) => r.checked === "reproduced_twice");
export const chartKeys = (page: NationalityPage) => charted(page).flatMap((r) => [`${r.offenceKey}.recorded`, `${r.offenceKey}.expected`]);

/** Recorded and expected occasions side by side, both in occasions, each named. */
export function nationalityFigures(page: NationalityPage): FigureSet {
  const data: Record<string, unknown> = {};
  for (const r of charted(page)) {
    const value = (kind: string, v: number, text: string) => ({
      kind: "value", unit: "count", dp: 0, value: v,
      name: `${offenceShort(r.offenceKey)}: ${kind}`,
      label: `${offenceShort(r.offenceKey)}, ${page.demonym} nationality: conviction occasions ${kind === "recorded" ? "recorded" : "expected from age and sex"}`,
      display: { full: text, round: text, short: text },
      source: NATIONALITY_SOURCE
    });
    // Where suppressed cells feed the pool the bar is drawn at the low end and the words give the range.
    data[`${r.offenceKey}.recorded`] = value("recorded", r.observed.lower, observedText(r));
    data[`${r.offenceKey}.expected`] = value("expected", Math.round(r.birth!.expected.central), expectedText(r).central);
  }
  return defineFigures(data);
}
