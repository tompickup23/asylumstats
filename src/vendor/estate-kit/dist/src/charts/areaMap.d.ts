import { type Source } from "../figures/figures.js";
import { type ChartOptions, type ChartOutput } from "./frame.js";
import { type AreaFeature } from "./grammar/geo.js";
import { type FixedMapIndicator, type MapIndicatorRegistry } from "./mapIndicators.js";
/** Shetland Islands, moved into a frame east of the Moray Firth on a UK map (STANDARD.md section 4). */
export declare const SHETLAND = "S12000027";
interface AreaMapBase extends ChartOptions {
    /** Unique on the page, for pattern, row and inset ids. */
    id: string;
    title: string;
    description: string;
    areas: AreaFeature[];
    /**
     * Where each area links. An area with no link here goes to its row in the table below the
     * map (`#<id>-row-<code>`), the standard's anchor; pass `{}` to send every area to its row.
     */
    links?: Record<string, string>;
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
    /**
     * Retired in 0.10.0: the map's ramp is the site's own on the page surface (--map-1 to
     * --map-7), so "estate" and "accent" draw alike. Kept so a 0.9 call still type checks.
     */
    ramp?: "estate" | "accent";
    /**
     * How a fixed indicator's classes are cut (0.10.0; Tom's decision 3). "fixed" (the default)
     * takes the registry's breaks, the same on every map that shares them: anything compared
     * across pages, editions or years. "natural" takes Fisher's natural breaks in five classes
     * on the areas with a figure, rounded to readable numbers: a map alone. The key's method
     * line says which, and how many areas the rounding moved.
     */
    classes?: "fixed" | "natural";
    /** What the key calls an area with no figure (0.10.0). Default "No figure". */
    missingLabel?: string;
    /**
     * A second, larger drawing of some areas below the map (0.10.0): London on a UK map, with
     * each area's value where it fits. `codes` picks the areas from `areas`; `areas` gives finer
     * geometry for them (the registry's london tier). Every inset area must be on the map.
     */
    inset?: {
        label: string;
        codes?: readonly string[];
        areas?: AreaFeature[];
    };
    /** Move Shetland into a framed box east of the Moray Firth. Default: on when it is drawn on the grid. */
    moveShetland?: boolean;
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
export declare const plural: (n: number, one: string, many?: string) => string;
/** The printed form of a break, to the places it was given with. */
export declare function showBreak(v: number, unit: FixedMapIndicator["unit"]): string;
/** AreaMap, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
export declare const areaMap: (o: AreaMapOptions) => ChartOutput;
export {};
