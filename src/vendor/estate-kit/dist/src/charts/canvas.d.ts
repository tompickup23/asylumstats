/**
 * A small SVG writer that records what it draws, so the QA gates can check every piece of
 * text and every mark against the real palette values.
 *
 * Two paint modes. "css" writes colours as CSS custom properties (style="fill:var(--x)"),
 * so the same inline SVG follows the page between light and dark with no script; the gates
 * then run against both themes of every site. "hex" writes plain hex for one theme, for
 * resvg, which cannot read custom properties.
 */
import { type SiteKey, type SkinKey, type Theme } from "../../generated/tokens.js";
import { type FaceKey } from "../../generated/metrics.js";
import { type Checks, type Colour, type TextRole } from "../qa/gates.js";
/**
 * The ground a chart sits on. "paper" is the page; "desk" is a skin's dark band
 * (tokens.json skins.desk), where the kit's names take the desk's values.
 */
export type Ground = "paper" | "desk";
/**
 * How css mode carries its paint. "style" (the default) writes style="fill:var(--x)" on each
 * element. "class" writes class="ek-fill-x" instead, read by the published sheet
 * src/components/paint.css (`paintCss()`), so a page that serves style-src 'self' and so
 * refuses inline style attributes still paints every token, in both themes and on a desk.
 */
export type CssPaint = "style" | "class";
export type Mode = {
    kind: "css";
    ground?: Ground;
    paint?: CssPaint;
} | {
    kind: "hex";
    theme: Theme;
    site: SiteKey;
    ground?: Ground;
};
/** True when a render carries its paint in classes for the published paint sheet. */
export declare const classPaint: (mode: Mode) => boolean;
/** The class that paints a property from a token: ek-fill-accent, ek-stroke-text-muted. */
export declare const paintClass: (prop: string, token: string) => string;
/** Merges repeated class attributes on one element, so a chart's own class and its paint classes meet. */
export declare function mergeClasses(svg: string): string;
/** True when a render draws on a desk. */
export declare const onDesk: (mode: Mode) => boolean;
export declare const esc: (s: string) => string;
export declare const n2: (v: number) => string;
export type Family = "sans" | "display";
/** The face a family and weight draw in. Display has one weight, 600. */
export declare function faceFor(family: Family, weight: number): FaceKey;
/**
 * Drawn width in user units, measured from the TTF's own advance widths (cmap and hmtx,
 * read into generated/metrics.ts by scripts/build-metrics.mjs). A character outside the
 * table takes the width of the missing glyph, as resvg would draw it. Kerning is ignored,
 * which only ever makes the measure a little wider than the drawing.
 */
export declare function textWidth(s: string, size: number, family?: Family, weight?: number): number;
/**
 * Who sets the text of the drawing being laid out. A browser (css mode, the page chart) may set
 * it wider than the advances, so the rule applies; a hex render (a PNG, a card) is set by resvg
 * from the same TTF advances the estimate reads, so it needs none and is drawn as before 0.9.1.
 * frame() sets this for every drawing from its paint mode; outside a drawing it is true.
 */
export declare const measure: {
    browser: boolean;
};
/** True when a drawing in this mode and template is set by a browser. */
export declare const setByBrowser: (mode: Mode | undefined, card?: boolean) => boolean;
/**
 * The safety rule on every estimated text width (0.9.1): the font's own advances times
 * TEXT_SAFETY, plus TEXT_ALLOWANCE of an em per string. A browser may set a line wider than
 * the advances say. Chromium on Linux, which the CI runner uses, places each glyph on a whole
 * pixel: measured against this estimate, short labels ran up to 7.8% wide (Source Sans 3
 * SemiBold "Area A" at 13 px, 35.3 estimated, 38 drawn) and long lines up to 3.4%; macOS ran
 * at most 0.4% wide. 1.03 and 0.2 em cover every one of 3,927 measures on each platform
 * (three faces, eleven sizes, 119 strings), the stress strings included, at about 7 px on a
 * 150 px label. Every layout decision reads textWidth(), so every one carries the rule; the
 * measures are in tests/catalogue/text-width.spec.ts and docs/CHARTS-TWO-DRAWINGS.md.
 */
export declare const TEXT_SAFETY = 1.03;
/** The per string part of the safety rule, in ems (0.9.1). */
export declare const TEXT_ALLOWANCE = 0.2;
/** The width from the font's own advances, with no safety factor: for measuring the measure. */
export declare function rawTextWidth(s: string, size: number, family?: Family, weight?: number): number;
/**
 * Greedy word wrap to a width. A word wider than the line on its own is broken between
 * characters (0.9.1), so no word runs past the edge it was wrapped to.
 */
export declare function wrap(s: string, maxW: number, size: number, family?: Family, weight?: number): string[];
/** The most lines a category label takes before it is cut (0.9.1). */
export declare const LABEL_LINES = 3;
/** Lines for a label in a template: three in a drawing, one on a card, whose height is fixed. */
export declare const labelLines: (tpl: {
    card: boolean;
}) => 1 | 3;
/**
 * A category label wrapped to a width in at most `maxLines` lines (0.9.1). Past that the last
 * line is cut and ends with an ellipsis; the caller keeps the full text in the mark's title
 * and in the table twin, so a cut label never loses a word for a reader. No form refuses a
 * chart for the length of a label.
 */
export declare function wrapLabel(s: string, maxW: number, size: number, family?: Family, weight?: number, maxLines?: number): string[];
export interface TextOpts {
    size: number;
    weight?: number;
    family?: Family;
    fill: Colour;
    /** The ground the text sits on, for the contrast gate. */
    bg: Colour;
    anchor?: "start" | "middle" | "end";
    baseline?: "auto" | "middle" | "hanging";
    tabular?: boolean;
    cls?: string;
    /**
     * What the text is, for the gates: "title" is checked for ranking and loaded words,
     * "value" must be in the chart's manifest character for character, "scale" labels a
     * scale rather than an area. Plain text needs none.
     */
    role?: TextRole;
    /** Texts sharing a group may touch (the lines of one wrapped block); all others may not. */
    group?: string;
}
/** The values the last finished drawing printed, read by paired() to hold both drawings to the same figures. */
export declare const drawn: {
    values: string[];
};
export declare class Canvas {
    parts: string[];
    checks: Checks;
    mode: Mode;
    W: number;
    H: number;
    /** A thumb draws marks only: text draws nothing, and finish() strips titles and hides the SVG. */
    silent: boolean;
    private paras;
    constructor(mode: Mode, W: number, H: number);
    /** Paint attributes for fill and stroke in the current mode. */
    paint(p: {
        fill?: Colour;
        stroke?: Colour;
    }): string;
    add(svg: string): void;
    rect(x: number, y: number, w: number, h: number, fill: Colour, extra?: string): void;
    line(x1: number, y1: number, x2: number, y2: number, stroke: Colour, width?: number, extra?: string): void;
    text(x: number, y: number, content: string, o: TextOpts): void;
    /** Wrapped text from a top line; returns the y below the last line. */
    para(x: number, y: number, content: string, maxW: number, o: TextOpts & {
        lineHeight?: number;
        maxLines?: number;
    }): number;
    /**
     * Registers display forms the chart took from its figures (or computed from them and
     * says so), so every text drawn with role "value" can be checked against them.
     */
    allow(...shown: string[]): void;
    /** Scale labels the alt text may use without tripping the ranking gate ("lowest", "highest"). */
    scaleLabels(...labels: string[]): void;
    mark(what: string, fill: Colour, against: Colour[]): void;
    /** Registers the box a drawn mark fills, so the gates refuse any text that overlaps it. */
    obstacle(what: string, box: {
        x: number;
        y: number;
        w: number;
        h: number;
    }): void;
    series(what: string, colours: Colour[]): void;
    /** Refuse clipped labels after the frame has its final height. */
    assertTextBounds(): void;
    /** Runs the gates and returns the finished SVG. */
    finish(what: string, label: string, extraAttrs?: string, role?: "img" | "group"): string;
}
/**
 * The colours a hex render paints with: the site's skin palette where the site has a
 * skin. A plain record skin's palette equals its site's, so only a site whose skin holds
 * values of its own (Council Intel's paper and text) paints differently.
 */
export declare function hexPalette(theme: Theme, site: SiteKey, ground?: Ground): Record<string, string>;
/** A skin whose palette differs from its site's: an editorial skin, or a record skin with values of its own. */
export declare function skinAddsGround(key: SkinKey): boolean;
/**
 * The palettes a render must pass: both themes of every site in css mode, one in hex mode,
 * and on a desk both themes of every skin's desk.
 * Css mode also takes both themes of every skin whose palette is not its site's: the
 * editorial skins, and a record skin with its own paper (Council Intel).
 */
export declare function gatePalettes(mode: Mode): {
    name: string;
    pal: Record<string, string>;
}[];
