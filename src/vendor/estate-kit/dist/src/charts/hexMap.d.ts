import { type Source } from "../figures/figures.js";
import { type ChartOptions, type ChartOutput } from "./frame.js";
import { type MapIndicatorRegistry } from "./mapIndicators.js";
import { type HexLayout } from "./grammar/geo.js";
interface HexMapBase extends ChartOptions {
    /** Unique on the page, for row and pattern ids. */
    id: string;
    title: string;
    description: string;
    /** The HexJSON layout, as the registry ships it (boundaries/hex/). */
    layout: HexLayout;
    /** The layout's credit, printed in the caption: "Hex layout: Open Innovations and collaborators, MIT licence." */
    layoutCredit: string;
    /** Areas of the layout that are not drawn, and what the measure does not show. */
    notDrawn: string;
    /** Codes of the layout to draw; all of them by default. */
    codes?: readonly string[];
    /** Where each hex links; a hex with none links to its table row, as AreaMap. */
    links?: Record<string, string>;
    /** What the key calls a hex with no figure. Default "No figure". */
    missingLabel?: string;
}
export interface ForecastSeat {
    /** The party leading the forecast, as the party map names it. */
    party: string;
    /** The lead over the second party, in percentage points. */
    margin: number;
}
export type HexMapOptions = HexMapBase & ({
    kind: "fixed";
    values: Record<string, string>;
    registry: MapIndicatorRegistry;
    indicator: string;
    classes?: "fixed" | "natural";
    forecast?: never;
    source?: never;
} | {
    kind: "forecast";
    forecast: Record<string, ForecastSeat | null>;
    /**
     * The lead in points where each band starts, rising: the first is the "too close to
     * call" line, under which a seat is drawn in that class; then lean, likely and safe.
     * Default [5, 10, 20].
     */
    bands?: readonly number[];
    source: Source;
    fixture?: boolean;
    values?: never;
    registry?: never;
    indicator?: never;
    classes?: never;
});
/** HexMap, drawn as the inline pair unless one drawing is asked for. */
export declare const hexMap: (o: HexMapOptions) => ChartOutput;
export {};
