/**
 * The frame around every chart: title, plot area, source line, and on cards the post card
 * grammar (BRAND-SYSTEM-2026-08-23.md section 5b): the accent rule along the top, the
 * lockup top left, one message, and the footer rule with the domain in the accent on the
 * left and the source, which ends with its edition or date, on the right. Charts draw only
 * inside the plot rectangle this hands them.
 */
import { type SiteKey } from "../../generated/tokens.js";
import { type DrawingKey, type Template, type TemplateKey } from "../output/templates.js";
import { Canvas, type Ground, type Mode } from "./canvas.js";
import { type Figure, type FigureSet } from "../figures/figures.js";
export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}
export interface ChartOptions {
    /** The figure set. Falls back to the one registered with useFigures(). */
    set?: FigureSet;
    /** Inline source position. Defaults to drawing. Hex renders and cards always keep it inside. */
    sourcePlacement?: "drawing" | "html";
    /**
     * Inline title position (0.6.4). Defaults to drawing. With "html" the title leaves the
     * drawing and comes back as `titleHtml`, which ChartFigure prints as the figure's caption,
     * so a page can set it under its own section heading. The title is still gated for
     * ranking and loaded words and still leads the alt text. Cards, thumbs and hex renders
     * always keep it inside.
     */
    titlePlacement?: "drawing" | "html";
    /** Linked HTML citation format. Requires id, publicationDate and URL on each source. */
    sourceFormat?: "full" | "short";
    /**
     * The surface. "inline", the default, is the page chart; "og", "portrait" and "thumb" are
     * cards and the task card thumbnail. "phone" and "desk" draw one of the inline pair alone.
     */
    template?: TemplateKey;
    /**
     * Which inline drawings to return (0.8.0). "pair", the default in css mode, writes the phone
     * drawing and the desk drawing into one wrapper and the page shows one by a container
     * query (docs/CHARTS-TWO-DRAWINGS.md). "phone" or "desk" returns that drawing alone, as a
     * bare SVG, for a caller that needs one picture: a PNG, an email, a regex over the markup.
     * A hex render (a PNG) draws the desk drawing unless it asks for another.
     */
    drawing?: "pair" | DrawingKey;
    /** Paint mode for inline output. Cards are always hex on the dark ground. */
    mode?: Mode;
    site?: SiteKey;
    /**
     * The ground the chart sits on: the page ("paper", the default) or a skin's dark band
     * ("desk"). On a desk the chart paints its own ground and is gated against the desk's
     * values; a card keeps its own dark ground and ignores it.
     */
    ground?: Ground;
    /** The takeaway sentence. Required on cards. May hold {key} or {key:form} figure slots. */
    title?: string;
    /** Story bearing alt text: chart type, data and takeaway. Generated if absent. */
    alt?: string;
}
/** True for the page chart, as the pair or one of its drawings. */
export declare const isInline: (t?: TemplateKey) => t is "desk" | "inline" | "phone" | undefined;
/** One drawing of a pair. */
export interface Drawing {
    svg: string;
    width: number;
    height: number;
}
export interface ChartOutput {
    /**
     * The markup to insert. For the inline pair (the default) a div.ek-drawings holding the
     * phone SVG then the desk SVG; for a single drawing, a card or a thumb, one SVG.
     */
    svg: string;
    /** The two drawings apart, when svg is the pair. width and height are then the desk's. */
    drawings?: Record<DrawingKey, Drawing>;
    /** The chart's own rows as CSV, from the table twin, the source line last (0.8.0). */
    csv?: string;
    /** A source line beside the SVG when sourcePlacement is html. */
    sourceHtml?: string;
    /** The title, escaped, for the figure's caption when titlePlacement is html (0.6.4). */
    titleHtml?: string;
    /** The table twin as HTML, the accessible view of the same figures. */
    table: string;
    alt: string;
    caption: string;
    title?: string;
    width: number;
    height: number;
}
/** Replaces {key} and {key:form} with a figure's display form, so prose never types a number. */
export declare function fillSlots(text: string, set: FigureSet): string;
export interface Framed {
    canvas: Canvas;
    /** What leaves the drawing for the page: the source line, the title, or both. */
    sourceOutput?: {
        sourceHtml?: string;
        titleHtml?: string;
    };
    tpl: Template;
    plot: Rect;
    /** The ground token text sits on. */
    bg: string;
    set: FigureSet;
    title?: string;
    /** Call once the chart is drawn: adds the footer and, for inline, sets the final height. */
    close: (plotBottom: number) => void;
}
/**
 * Lays out header and footer and hands back the plot rectangle. For inline the plot
 * height is the chart's own need; for a card it is what the fixed canvas leaves.
 */
export declare function frame(o: ChartOptions, caption: string, plotNeed: number, thumbForm?: string, figures?: Pick<Figure, "source" | "fixture">[]): Framed;
/** The paint mode with the chart's ground on it; a ground on the mode itself wins. */
export declare function withGround(mode: Mode, ground?: Ground): Mode;
export declare const NICE_STEPS: number[];
/** A round ceiling at or above max, so the top gridline is a readable number. */
export declare function niceMax(max: number): number;
/**
 * How a map's pair writes its shapes once (0.9.1). Passed by paired() under the SHARE key,
 * never by a caller. The desk drawing ("define") writes each area's path once, in its defs,
 * with no paint of its own, and records its projection; the phone drawing ("use") places
 * those paths with <use> inside one transform from the desk's projection to its own, and
 * paints them itself, so nothing it shows depends on paint inside the hidden desk drawing.
 */
export type ShareGeometry = {
    role: "define";
    projection?: {
        scale: number;
        translate: [number, number];
    };
} | {
    role: "use";
    from: {
        scale: number;
        translate: [number, number];
    };
};
export declare const SHARE = "__ekShareGeometry";
/** The geometry sharing a form was asked for, if any. */
export declare const shareOf: (o: object) => ShareGeometry | undefined;
/**
 * The transform that carries the desk projection's shapes onto this drawing's projection.
 * Both are Mercator fitted by scale and offset alone, so the map is one uniform scale.
 */
export declare function shareTransform(from: {
    scale: number;
    translate: [number, number];
}, to: {
    scale: () => number;
    translate: () => [number, number];
}): {
    k: number;
    attr: string;
};
/**
 * Wraps a form so that an inline call returns the pair (0.8.0): the form draws itself once
 * at the phone template and once at the desk template, and the two must agree on every word
 * a reader or a screen reader meets outside the picture (alt text, caption, title, source,
 * table) and on the set of values printed inside it (a form whose labels are plates placed
 * where they fit, AreaMap, is held to the words alone). Cards, thumbs, a single drawing and a
 * hex render pass straight through as one drawing.
 */
export declare function paired<O extends ChartOptions>(name: string, draw: (o: O) => ChartOutput, how?: {
    plates?: boolean;
    share?: boolean;
    subset?: (o: O) => boolean;
}): (o: O) => ChartOutput;
/**
 * The table twin as CSV: the header row, every body row, then a blank line and the source
 * line, so a file that leaves the page still names where its figures came from. Built from
 * the twin, never from the drawing, so the file holds exactly the rows the reader can see.
 */
export declare function tableCsv(table: string): string;
