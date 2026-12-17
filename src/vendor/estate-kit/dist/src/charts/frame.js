/**
 * The frame around every chart: title, plot area, source line, and on cards the post card
 * grammar (BRAND-SYSTEM-2026-08-23.md section 5b): the accent rule along the top, the
 * lockup top left, one message, and the footer rule with the domain in the accent on the
 * left and the source, which ends with its edition or date, on the right. Charts draw only
 * inside the plot rectangle this hands them.
 */
import { tokens } from "../../generated/tokens.js";
import { TEMPLATES } from "../output/templates.js";
import { markSvg } from "../output/marks.js";
import { Canvas, drawn, esc, hexPalette, measure, onDesk, setByBrowser, textWidth, wrap } from "./canvas.js";
import { sourceLinesHtml } from "../figures/sources.js";
import { currentFigures } from "../figures/figures.js";
/** True for the page chart, as the pair or one of its drawings. */
export const isInline = (t) => !t || t === "inline" || t === "phone" || t === "desk";
/** Replaces {key} and {key:form} with a figure's display form, so prose never types a number. */
export function fillSlots(text, set) {
    return text.replace(/\{([a-z0-9_.]+)(?::(full|round|short))?\}/gi, (_, key, form) => set.show(key, form ?? "full"));
}
/**
 * Lays out header and footer and hands back the plot rectangle. For inline the plot
 * height is the chart's own need; for a card it is what the fixed canvas leaves.
 */
export function frame(o, caption, plotNeed, thumbForm, figures = []) {
    const key = !o.template || o.template === "inline" ? (o.drawing && o.drawing !== "pair" ? o.drawing : "desk") : o.template;
    const tpl = TEMPLATES[key];
    if (tpl.thumb && !thumbForm)
        throw new Error("this chart has no thumb form: only ZeroBar, Waffle, BillAnatomy and PositionStrip draw the 160 by 64 thumb, beside the set and map thumb kinds");
    const set = currentFigures(o.set);
    const site = o.site ?? "ukdemographics";
    const mode = tpl.card ? { kind: "hex", theme: "dark", site } : withGround(o.mode ?? { kind: "css" }, o.ground);
    // The text width rule applies to a drawing a browser sets, not to a hex render (0.9.1).
    measure.browser = setByBrowser(mode, tpl.card);
    const htmlSource = !tpl.card && !tpl.thumb && mode.kind === "css" && o.sourcePlacement === "html";
    const sourceOutput = htmlSource ? { sourceHtml: o.sourceFormat ? sourceLinesHtml(figures, o.sourceFormat) : esc(caption) } : undefined;
    const title = o.title ? fillSlots(o.title, set) : undefined;
    if (tpl.card && !title)
        throw new Error("a card needs a title: the takeaway sentence");
    const htmlTitle = !tpl.card && !tpl.thumb && mode.kind === "css" && o.titlePlacement === "html" && !!title;
    const pageOutput = sourceOutput || htmlTitle ? { ...sourceOutput, ...(htmlTitle ? { titleHtml: esc(title) } : {}) } : undefined;
    const canvas = new Canvas(mode, tpl.W, tpl.H || 1);
    if (tpl.thumb) {
        // Marks only: no title, no footer, the whole canvas less a hairline pad for the plot.
        canvas.silent = true;
        const plot = { x: tpl.pad, y: tpl.pad, w: tpl.W - tpl.pad * 2, h: tpl.H - tpl.pad * 2 };
        const close = () => {
            if (mode.kind === "hex" || onDesk(mode)) {
                canvas.rect(0, 0, canvas.W, canvas.H, "bg");
                canvas.parts.unshift(canvas.parts.pop());
            }
        };
        return { canvas, tpl, plot, bg: "bg", set, title: undefined, close };
    }
    const bg = "bg";
    const f = tpl.font;
    const innerW = tpl.W - tpl.pad * 2;
    let y = tpl.pad;
    if (tpl.card) {
        canvas.rect(0, 0, tpl.W, tpl.H, bg);
        canvas.rect(0, 0, tpl.W, Math.round(tpl.H * 0.013), "accent-bright", 'data-ek-card="rule"');
        // The lockup: the mark, then the name in the display face, as the brand build draws it.
        const markH = Math.round(f.brand * 1.56);
        const mark = markSvg(site, tpl.pad, y, markH, hexPalette("dark", site).bg);
        if (mark)
            canvas.add(mark);
        canvas.text(tpl.pad + (mark ? markH * 1.26 : 0), y + markH / 2 + f.brand * 0.35, tokens.sites[site].name, { size: f.brand, weight: 600, family: "display", fill: "text", bg, cls: "ek-lockup" });
        y += markH + Math.round(f.brand * 0.9);
    }
    if (title && htmlTitle) {
        // Out of the drawing, still gated: the words, and its contrast as the page draws it.
        canvas.checks.texts.push({ content: title, size: f.title, weight: 600, fill: "text", bg, role: "title", group: "title" });
    }
    else if (title) {
        y = canvas.para(tpl.pad, y, title, innerW, { size: f.title, weight: 600, family: "display", fill: "text", bg, lineHeight: 1.2, role: "title", group: "title" });
        y += tpl.card ? 20 : 16;
    }
    // Cards: the domain takes the left of the footer and the source wraps on the right of it.
    const domain = tokens.sites[site].domain;
    const domainW = tpl.card ? textWidth(domain, f.source, "sans", 600) + f.source * 1.5 : 0;
    const footW = tpl.card ? innerW - domainW : innerW;
    const footLines = wrap(caption, footW, f.source);
    const footPad = tpl.card ? Math.round(f.source * 0.8) : 0;
    const footH = (tpl.card ? footPad + 14 : 18) + footLines.length * f.source * 1.3;
    const plotH = tpl.H ? tpl.H - y - footH - tpl.pad : plotNeed;
    const plot = { x: tpl.pad, y, w: innerW, h: plotH };
    const close = (plotBottom) => {
        let fy = (tpl.H ? tpl.H - tpl.pad - footH : plotBottom) + 14;
        if (tpl.card) {
            canvas.line(tpl.pad, fy, tpl.W - tpl.pad, fy, "border", 2, 'data-ek-card="footer"');
            fy += footPad;
            canvas.text(tpl.pad, fy + f.source, domain, { size: f.source, weight: 600, fill: "accent-bright", bg, cls: "ek-domain" });
            footLines.forEach((l, i) => canvas.text(tpl.W - tpl.pad, fy + f.source + i * f.source * 1.3, l, { size: f.source, fill: "text-muted", bg, anchor: "end", cls: "ek-source" }));
            return;
        }
        const end = htmlSource ? plotBottom : canvas.para(tpl.pad, fy, caption, footW, { size: f.source, fill: "text-muted", bg, lineHeight: 1.3 });
        if (!tpl.H)
            canvas.H = end + tpl.pad;
        // A hex render outside a card has no page behind it, so it paints its own ground;
        // otherwise a dark theme PNG would land transparent and its light text vanish.
        // So does a chart on a desk, so its light text never lands on the paper.
        if (mode.kind === "hex" || onDesk(mode)) {
            canvas.rect(0, 0, canvas.W, canvas.H, bg);
            canvas.parts.unshift(canvas.parts.pop());
        }
    };
    return { canvas, tpl, plot, bg, set, title, close, sourceOutput: pageOutput };
}
/** The paint mode with the chart's ground on it; a ground on the mode itself wins. */
export function withGround(mode, ground) {
    return ground && !mode.ground ? { ...mode, ground } : mode;
}
export const NICE_STEPS = [1, 2, 2.5, 5, 10];
/** A round ceiling at or above max, so the top gridline is a readable number. */
export function niceMax(max) {
    if (max <= 0)
        return 1;
    const mag = 10 ** Math.floor(Math.log10(max));
    for (const s of NICE_STEPS)
        if (s * mag >= max)
            return s * mag;
    return 10 * mag;
}
export const SHARE = "__ekShareGeometry";
/** The geometry sharing a form was asked for, if any. */
export const shareOf = (o) => o[SHARE];
/**
 * The transform that carries the desk projection's shapes onto this drawing's projection.
 * Both are Mercator fitted by scale and offset alone, so the map is one uniform scale.
 */
export function shareTransform(from, to) {
    const k = to.scale() / from.scale;
    const [tx, ty] = to.translate();
    const r = (v) => (Math.round(v * 10000) / 10000).toString();
    return { k, attr: `transform="matrix(${r(k)} 0 0 ${r(k)} ${r(tx - k * from.translate[0])} ${r(ty - k * from.translate[1])})"` };
}
const PAIR_FIELDS = ["alt", "caption", "table", "title", "sourceHtml", "titleHtml"];
/**
 * Wraps a form so that an inline call returns the pair (0.8.0): the form draws itself once
 * at the phone template and once at the desk template, and the two must agree on every word
 * a reader or a screen reader meets outside the picture (alt text, caption, title, source,
 * table) and on the set of values printed inside it (a form whose labels are plates placed
 * where they fit, AreaMap, is held to the words alone). Cards, thumbs, a single drawing and a
 * hex render pass straight through as one drawing.
 */
export function paired(name, draw, how = {}) {
    return (o) => {
        // The measure is set before the form draws, since a form may read a width before frame(),
        // and set back afterwards, so a width read outside a drawing carries the rule.
        measure.browser = setByBrowser(o.mode, !!o.template && o.template !== "inline" && o.template !== "phone" && o.template !== "desk" && o.template !== "thumb");
        try {
            return drawPair(o);
        }
        finally {
            measure.browser = true;
        }
    };
    function drawPair(o) {
        const t = o.template ?? "inline";
        if (o.drawing !== undefined && o.drawing !== "pair" && o.drawing !== "phone" && o.drawing !== "desk")
            throw new Error(`${name}: drawing is "pair", "phone" or "desk"`);
        if (t !== "inline") {
            // The form's own refusal of a template comes first; then a drawing that cannot apply.
            const out = draw(o);
            if (o.drawing !== undefined && o.drawing !== "pair" && o.drawing !== t)
                throw new Error(`${name}: drawing chooses between the inline drawings; the ${t} template is one drawing already`);
            return withCsv(out);
        }
        const which = o.drawing ?? (o.mode?.kind === "hex" ? "desk" : "pair");
        if (which !== "pair")
            return withCsv(draw({ ...o, template: which }));
        let phone, desk, phoneValues, deskValues;
        if (how.share) {
            // Geometry once (0.9.1): the desk drawing defines each shape in its defs and the phone
            // drawing places the same shapes with <use>, through one scale and offset.
            const define = { role: "define" };
            desk = draw({ ...o, template: "desk", drawing: undefined, [SHARE]: define });
            deskValues = new Set(drawn.values);
            if (!define.projection)
                throw new Error(`${name}: the desk drawing defined no shared geometry`);
            phone = draw({ ...o, template: "phone", drawing: undefined, [SHARE]: { role: "use", from: define.projection } });
            phoneValues = new Set(drawn.values);
        }
        else {
            phone = draw({ ...o, template: "phone", drawing: undefined });
            phoneValues = new Set(drawn.values);
            desk = draw({ ...o, template: "desk", drawing: undefined });
            deskValues = new Set(drawn.values);
        }
        for (const f of PAIR_FIELDS)
            if (phone[f] !== desk[f])
                throw new Error(`${name}: the phone and desk drawings disagree on the ${f}`);
        // A form whose phone drawing may print part of the rows (a long compact RankedBars, 0.9.1)
        // is held to a subset: the phone prints nothing the desk does not.
        const missing = [...phoneValues].filter((v) => !deskValues.has(v)).concat(how.subset?.(o) ? [] : [...deskValues].filter((v) => !phoneValues.has(v)));
        if (missing.length && !how.plates)
            throw new Error(`${name}: the phone and desk drawings must print the same figures; only one prints ${missing.join(", ")}`);
        const mark = (svg, k) => svg.replace('class="ek-chart"', `class="ek-chart ek-chart-${k}" data-ek-drawing="${k}"`);
        const svg = `<div class="ek-drawings">${mark(phone.svg, "phone")}${mark(desk.svg, "desk")}</div>`;
        return withCsv({
            ...desk, svg,
            drawings: { phone: { svg: mark(phone.svg, "phone"), width: phone.width, height: phone.height }, desk: { svg: mark(desk.svg, "desk"), width: desk.width, height: desk.height } }
        });
    }
    ;
}
function withCsv(out) {
    return out.table ? { ...out, csv: tableCsv(out.table) } : out;
}
const unescape = (s) => s.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const cell = (s) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/**
 * The table twin as CSV: the header row, every body row, then a blank line and the source
 * line, so a file that leaves the page still names where its figures came from. Built from
 * the twin, never from the drawing, so the file holds exactly the rows the reader can see.
 */
export function tableCsv(table) {
    const rowsOf = (part) => [...part.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => unescape(c[1])));
    const pick = (tag) => table.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1] ?? "";
    const head = rowsOf(pick("thead"));
    const body = rowsOf(pick("tbody"));
    const source = unescape(pick("tfoot"));
    const lines = [...head, ...body].map((r) => r.map(cell).join(","));
    return `${lines.join("\r\n")}\r\n\r\n${cell(source.trim())}\r\n`;
}
