import { type ChartOptions, type ChartOutput } from "./frame.js";
export interface ZeroBarOptions extends ChartOptions {
    /** A series figure key. */
    figure: string;
    orientation?: "vertical" | "horizontal";
    /** The label of one point to draw in the accent, the rest in the neutral. */
    highlight?: string;
    /** Draw values either side of zero, the zero line inside the plot. */
    diverging?: boolean;
}
/** ZeroBar, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
export declare const zeroBar: (o: ZeroBarOptions) => ChartOutput;
