import { type SiteKey, type SkinKey } from "../../generated/tokens.js";
import { type ChartOptions, type ChartOutput } from "./frame.js";
export type { AreaFeature } from "./grammar/geo.js";
import { type AreaFeature } from "./grammar/geo.js";
export interface LocatorMapOptions extends ChartOptions {
    /** The areas to draw: the focus and its neighbours, with their codes and names. */
    areas: AreaFeature[];
    /** The code of the place the map is about. */
    focus: string;
    /**
     * Names the map's ids (its shapes, stripe and clip), so two locator maps of the same focus
     * can share a page (0.9.1). Letters, digits, underscores and hyphens. Defaults to the focus
     * code; LocatorMap.astro passes its own id.
     */
    id?: string;
    /**
     * Area code to a value figure key. An area without a key takes the quiet fill of no figure.
     * Optional (0.10.1): with no values the map is a plain locator, "where is this": no classes,
     * no key of ranges, no figure set needed; the place in a strong step of the site's ramp, its
     * neighbours in the lightest, each named on a plate, and a table of the areas' names.
     */
    values?: Record<string, string>;
    /** Class breaks, ascending: 3 to 6 of them, giving 4 to 7 classes. Required with values. */
    breaks?: number[];
    /**
     * Areas drawn around the map so the panel is filled to its edges (0.10.1): the neighbours a
     * site's own list leaves out, which would otherwise leave a jagged gap at the panel's edge.
     * Each is a quiet fill with no name, no value, no plate and no link; none is in the table,
     * the key, the alt text or the reading order, and the map keeps its one tab stop rule. Only
     * those that reach the panel are drawn, so a site may pass a whole tier; an area also in
     * `areas` is left out. The same coordinates as `areas` (grid metres, or longitude and latitude).
     */
    context?: AreaFeature[];
    /** The boundary licence line, printed with the source. Required. */
    boundaryCredit: string;
    /**
     * The same map's values in its other editions or years, area code to figure key. Plates
     * are sized for the widest value across all of them, so a site that renders one map per
     * year, passing the others here, gets one layout for every year and nothing moves.
     */
    lockAcross?: Record<string, string>[];
    /**
     * Where a neighbour that fits nowhere on the map is named: "list" (the default) in a
     * line under the key; "gutter" on a plate at the panel's edge with a leader line to its
     * area, the leaders never crossing, and in the line under the key only if no gutter has room.
     */
    neighbourLabels?: "list" | "gutter";
    /**
     * Which sequential ramp shades the classes: "estate" (the default, the UK Demographics
     * ramp) or "accent", the ramp derived from the accent of `site`, which must have one
     * (0.6.4: UK Council Tax and UK Councils). Both are drawn on the estate ground.
     */
    ramp?: MapRamp;
}
export type MapRamp = "estate" | "accent";
/** The skin whose accent ramp a map draws, or none for the estate ramp. Throws for an accent ramp a site does not have. */
export declare function rampSite(ramp: MapRamp | undefined, site: SiteKey | undefined): SkinKey | undefined;
/**
 * The ramp steps for a number of classes, spread across the seven so the ends always show.
 * With a site whose skin carries an accent ramp (0.6.4: UK Council Tax and UK Councils),
 * the steps come from that ramp; with any other site, or none, from the estate ramp.
 */
export declare function rampFor(classes: number, site?: SkinKey): string[];
/**
 * A path at whole units, thinned for quiet fill: within each ring a point closer than `step`
 * units (by the larger of its two moves) to the last point kept is dropped, and a ring left
 * with under three points is dropped whole.
 */
export declare function wholeUnits(d: string, step?: number): string;
/** LocatorMap, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
export declare const locatorMap: (o: LocatorMapOptions) => ChartOutput;
