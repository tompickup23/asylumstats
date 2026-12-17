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
}
/** RankedBars, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
export declare const rankedBars: (o: RankedBarsOptions) => ChartOutput;
