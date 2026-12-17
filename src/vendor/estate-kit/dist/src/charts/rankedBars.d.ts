import { type ChartOptions, type ChartOutput } from "./frame.js";
export interface RankedBarRow {
    figure: string;
    /** A signed change figure. Its own unit may be percentage points (unit rate). */
    change?: string;
}
export interface RankedBarsOptions extends ChartOptions {
    /** In caller order. One comparable group only; the chart never sorts or selects rows. */
    rows: RankedBarRow[];
    classLabel: string;
    basis: string;
    /** Compact keeps each name, bar, value and change on one measured line. */
    density?: "regular" | "compact";
    /**
     * How many rows a compact chart's phone drawing draws (0.9.1). The phone takes the regular
     * row, about twice the height and bytes of a compact one, so a long compact chart draws its
     * first PHONE_ROWS rows there (24 by default) and says the rest are in the table beneath;
     * the desk drawing, the alt text and the table keep every row. "all" draws every row.
     */
    phoneRows?: number | "all";
}
/** The rows a long compact chart's phone drawing draws unless the caller says otherwise. */
export declare const PHONE_ROWS = 24;
/** RankedBars, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
export declare const rankedBars: (o: RankedBarsOptions) => ChartOutput;
