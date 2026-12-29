/**
 * Returns of foreign national offenders from the UK by offence group and sentence length (Home Office
 * table Ret_02d), scope enforcement_context. Built by scripts/transform/transform-foreign-offender-returns.mjs.
 *
 * Copy rules (CLAUDE.md, "Foreign offender findings"): the unit is a return, enforced, voluntary or at port,
 * never a removal or deportation; no nationality; no sentence about asylum seekers except that the
 * table does not count them; never set against the count living in the community as a rate or a difference.
 */
import { defineFigures, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import mart from "../data/live/foreign-offender-returns.json";
import { formatLongDate } from "./headline-figures";

export const returnsMart = mart;
const int = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const share = (n: number) => `${((n / mart.total.returns) * 100).toFixed(1)}%`;

/** Sentence bands as the page groups them: positions in `sentenceBands`. */
const GROUPS = { underOne: [0, 1], oneToFour: [2, 3], fourOrMore: [4, 5, 6], unknown: [7] } as const;
const grouped = (line: { bySentence: number[] }) =>
  Object.fromEntries(Object.entries(GROUPS).map(([k, at]) => [k, sum(at.map((i) => line.bySentence[i]))])) as Record<keyof typeof GROUPS, number>;

export const returnsSummary = () => ({ returns: int(mart.total.returns), period: mart.period, source: mart.source });
export const sentenceTotals = () => grouped(mart.total);
export const returnRows = () => mart.offences.map((o) => ({ name: o.name, returns: int(o.returns), share: share(o.returns) }));
export const sentenceRows = () =>
  [...mart.offences, { name: "All offences", ...mart.total }].map((o) => {
    const g = grouped(o);
    return { name: o.name, underOne: int(g.underOne), oneToFour: int(g.oneToFour), fourOrMore: int(g.fourOrMore), unknown: int(g.unknown), returns: int(o.returns) };
  });

const CHART_ROWS = 10;
export const offenceKeys = mart.offences.slice(0, CHART_ROWS).map((o) => `returns.${o.name}`);

export function returnFigures(): FigureSet {
  const source = {
    publisher: mart.source.publisher,
    title: mart.source.title,
    table: `table ${mart.source.table}`,
    edition: `published ${formatLongDate(mart.source.published)}`,
    url: mart.source.landing,
    publicationDate: mart.source.published
  };
  return defineFigures(Object.fromEntries(mart.offences.map((o) => [`returns.${o.name}`, {
    kind: "value", unit: "count", dp: 0, value: o.returns, name: o.name,
    label: `Returns of foreign national offenders from the UK, ${mart.period}, ${o.name.toLowerCase()}`,
    display: { full: int(o.returns), round: int(o.returns), short: int(o.returns) }, source
  }])));
}
