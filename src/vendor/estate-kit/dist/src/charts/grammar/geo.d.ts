/** Shared map geometry from LocatorMap, after the UK Elections ring winding fix. */
type Ring = number[][];
export interface AreaFeature {
    type: "Feature";
    properties: {
        code: string;
        name: string;
    };
    geometry: {
        type: "Polygon";
        coordinates: Ring[];
    } | {
        type: "MultiPolygon";
        coordinates: Ring[][];
    };
}
export declare function rewind(f: AreaFeature): AreaFeature;
/**
 * The pole of inaccessibility of an area as drawn: the point inside the area, and inside
 * the panel, furthest from either edge, found by a refining grid search on the projected
 * rings (after UKD layout.ts geoPole, which searches in lon/lat; here the panel cut is part
 * of the edge, since a plate must sit inside the panel).
 */
type Pt = [number, number];
export declare function pole(a: AreaFeature, proj: (p: Pt) => Pt | null, P: {
    x: number;
    y: number;
    w: number;
    h: number;
}): {
    x: number;
    y: number;
    r: number;
    inside: (x: number, y: number) => boolean;
    bounds: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
};
/** A TopoJSON topology as the registry writes it: quantised, delta encoded arcs. */
export interface Topology {
    type: "Topology";
    transform?: {
        scale: [number, number];
        translate: [number, number];
    };
    arcs: [number, number][][];
    objects: Record<string, {
        type: "GeometryCollection";
        geometries: {
            type: "Polygon" | "MultiPolygon";
            arcs: number[][] | number[][][];
            properties: {
                code: string;
                name: string;
            } & Record<string, unknown>;
        }[];
    }>;
}
/** Decodes one object of a topology into features (after the prototype's lib/geo.mjs). */
export declare function topoFeatures(topo: Topology, object?: string): AreaFeature[];
/** True when features are in projected metres (the registry's British National Grid), not longitude and latitude. */
export declare function isGrid(features: AreaFeature[]): boolean;
/** The bounding box of features in their own coordinates: [x0, y0, x1, y1]. */
export declare function bbox(features: AreaFeature[]): [number, number, number, number];
/** Moves a feature by dx, dy in its own coordinates: Shetland's framed box east of the Moray Firth. */
export declare function shift(f: AreaFeature, dx: number, dy: number): AreaFeature;
/** Rings are rewound for d3-geo's spherical paths only: planar grid geometry is drawn as it is. */
export declare const prepare: (features: AreaFeature[]) => AreaFeature[];
/**
 * Fisher's exact natural breaks (the problem Jenks's method approximates), by dynamic
 * programming over the sorted values. Returns k minus 1 inner breaks, each the lowest value
 * of its upper class, so a value at a break belongs to the class above, as the registry's
 * fixed breaks do. docs/maps/STANDARD.md section 5, rule 2.
 */
export declare function fisherBreaks(values: readonly number[], k: number): number[];
/** The class of a value: how many breaks it is at or above. Null stays null, its own class. */
export declare function classify(value: number | null, breaks: readonly number[]): number | null;
/**
 * Natural breaks rounded to readable numbers (STANDARD.md section 5, rule 3): under 20 to the
 * nearest 0.5, 20 and over to the nearest 5, taking the largest readable value at or below the
 * raw break that still sits above the value below it, else the nearest. Returns the breaks and
 * how many values the rounding moved to another class, which the key's method line states.
 */
export declare function readableBreaks(values: readonly number[], raw: readonly number[]): {
    breaks: number[];
    moved: number;
};
/** The ramp steps a number of classes takes from the seven, spread so both ends always show. */
export declare function rampSteps(classes: number, steps?: number): number[];
/** A HexJSON layout (Open Innovations' format): offset coordinates per code. */
export interface HexLayout {
    layout: "odd-r" | "even-r" | "odd-q" | "even-q";
    hexes: Record<string, {
        n: string;
        q: number;
        r: number;
        region?: string;
    }>;
}
/**
 * The centre of each hex in a layout, in hex units: a pointy topped hex (rows, "-r" layouts)
 * is √3 wide and 2 tall, its rows 1.5 apart, every odd (or even) row shifted half a hex.
 * y grows downward, with Open Innovations' r rising northward. Flat topped ("-q") layouts are
 * the same turned a quarter.
 */
export declare function hexCentres(h: HexLayout): Record<string, {
    x: number;
    y: number;
}>;
/**
 * A d3 path of M, L and Z commands rewritten with relative steps to one decimal place
 * (0.10.0): the same shape, rounded on the absolute grid so no error builds along a ring,
 * at about two thirds of the bytes. Moves stay absolute, so every ring starts where d3 put it.
 */
export declare function relativePath(d: string): string;
export {};
