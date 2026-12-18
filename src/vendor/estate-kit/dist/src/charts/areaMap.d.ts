import { type Source } from "../figures/figures.js";
import { type ChartOptions, type ChartOutput } from "./frame.js";
import { type AreaFeature } from "./grammar/geo.js";
import { type MapIndicatorRegistry } from "./mapIndicators.js";
import { type MapRamp } from "./locatorMap.js";
interface AreaMapBase extends ChartOptions {
    /** Unique on the page, for pattern ids. */
    id: string;
    title: string;
    description: string;
    areas: AreaFeature[];
    links: Record<string, string>;
    registry: MapIndicatorRegistry;
    indicator: string;
    boundaryCredit: string;
    /** State geographic exclusions and what the measure does not show. */
    notDrawn: string;
    /**
     * Plates name an area and its value over the map where one fits. True by default. A
     * categorical map whose key already names every class can pass false: plates are opaque,
     * and on a whole country map only the largest areas take one.
     */
    plates?: boolean;
    /** Fixed classes only: the estate ramp (the default) or the accent ramp of `site` (0.6.4). */
    ramp?: MapRamp;
}
export type AreaMapOptions = AreaMapBase & ({
    modeData: "fixed";
    values: Record<string, string>;
    categories?: never;
    source?: never;
    fixture?: never;
} | {
    modeData: "categorical";
    categories: Record<string, string | null>;
    source: Source;
    fixture?: boolean;
    values?: never;
});
/** AreaMap, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
export declare const areaMap: (o: AreaMapOptions) => ChartOutput;
export {};
