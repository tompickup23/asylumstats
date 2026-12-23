/** Ordered rows lifted from UK Elections PartyBars, on the kit's SVG grammar. */
import { DASHES } from "../qa/gates.js";
import { annotate } from "./grammar/annotation.js";
import { currentFigures } from "../figures/figures.js";
import { frame, paired, isInline } from "./frame.js";
import { esc, textWidth, wrapLabel, LABEL_LINES } from "./canvas.js";
import { openBar, zeroDomain, zeroScale } from "./grammar/index.js";
import { tableTwin } from "./table.js";
/** The rows a long compact chart's phone drawing draws unless the caller says otherwise. */
export const PHONE_ROWS = 24;
function drawRankedBars(o) {
    if (o.template && !isInline(o.template))
        throw new Error("RankedBars draws the inline template only");
    if (o.density !== undefined && o.density !== "regular" && o.density !== "compact")
        throw new Error("RankedBars density must be regular or compact");
    const set = currentFigures(o.set);
    if (!o.rows?.length)
        throw new Error("RankedBars needs rows in caller order");
    if (!o.classLabel?.trim() || !o.basis?.trim())
        throw new Error("RankedBars needs a classLabel and basis for one comparable group");
    if (new Set(o.rows.map(r => r.figure)).size !== o.rows.length)
        throw new Error("each row must appear once");
    if (o.phoneRows !== undefined && o.phoneRows !== "all" && !(Number.isInteger(o.phoneRows) && o.phoneRows > 0))
        throw new Error("RankedBars phoneRows is a whole number above zero, or all");
    const rows = o.rows.map(r => ({ ...r, f: set.valueRecord(r.figure), c: r.change ? set.valueRecord(r.change) : undefined }));
    const first = rows[0].f;
    for (const r of rows) {
        if (r.f.unit !== first.unit || r.f.source.edition !== first.source.edition)
            throw new Error("compare only one unit and edition in a group");
        if (r.c && r.c.source.edition !== first.source.edition)
            throw new Error("change figures must describe the same edition");
    }
    const changes = rows.flatMap(r => r.c ? [r.c] : []);
    if (changes.some(c => c.unit !== changes[0].unit))
        throw new Error("change figures must share one unit");
    const keys = o.rows.flatMap(r => [r.figure, ...(r.change ? [r.change] : [])]);
    for (const key of keys)
        if (!set.get(key).source.table?.trim())
            throw new Error(`${key}: RankedBars source needs table`);
    const caption = set.caption(keys);
    const fr = frame({ ...o, set }, caption, 0, undefined, keys.map(k => set.get(k)));
    const { canvas, tpl, bg, plot: P } = fr;
    const size = tpl.font.label;
    let y = canvas.para(P.x, P.y, `${o.classLabel}. Basis: ${o.basis}`, P.w, { size: tpl.font.axis, fill: "text-muted", bg }) + 14;
    const changeText = (r) => !r.c ? "" : r.c.value === null ? "Change unknown" : `${r.c.value > 0 ? "Rise" : r.c.value < 0 ? "Fall" : "No change"}: ${set.show(r.change)} (${r.c.label})`;
    const shown = rows.map(r => set.show(r.figure));
    canvas.allow(...shown, ...rows.filter(r => r.change).map(r => set.show(r.change)));
    // Compact rows set name, bar, value and change on one line, four columns a phone cannot
    // hold at a readable size. The phone drawing takes the regular row instead (0.8.0): name
    // and value above the bar, the change beneath it, one column of annotation.
    if (o.density === "compact" && !tpl.narrow) {
        const gap = 12, valueSize = size, rowHeight = size * 1.6, h = size * 0.55;
        const sharedChangeLabel = changes.length && changes.every(c => c.label === changes[0].label) ? changes[0].label : undefined;
        if (sharedChangeLabel)
            y = canvas.para(P.x, y, `Change: ${sharedChangeLabel}`, P.w, { size: tpl.font.axis, fill: "text-muted", bg }) + 10;
        const pieces = rows.map(r => {
            if (!r.c)
                return [];
            const direction = r.c.value === null ? "Change unknown" : r.c.value > 0 ? "Rise:" : r.c.value < 0 ? "Fall:" : "No change:";
            return [{ text: direction, size: tpl.font.axis, fill: "text-muted" }, ...(r.c.value === null ? [] : [
                    { text: set.show(r.change), size: tpl.font.axis, fill: "text-muted", role: "value", tabular: true },
                    ...(!sharedChangeLabel ? [{ text: `(${r.c.label})`, size: tpl.font.axis, fill: "text-muted" }] : [])
                ])];
        });
        const valueW = Math.max(...shown.map(s => textWidth(s, valueSize, "sans", 600)));
        // The change column ends at the drawing's edge. A browser may set text wider than the
        // font's advances say; the shared measure carries that allowance for every form (0.9.1),
        // so this column no longer adds its own 4%.
        const changeW = Math.max(0, ...pieces.map(ps => ps.reduce((w, p) => w + textWidth(p.text, p.size), Math.max(0, ps.length - 1) * 6)));
        const changeX = P.x + P.w - changeW;
        const valueX = changeX - (changes.length ? gap : 0);
        // Keep a visible plot even with long names. Never shrink text. A name wider than the
        // room left wraps onto a second and third line, and is cut with an ellipsis past that
        // (0.9.1); the bar's title and the table keep every word. Only values and changes too
        // wide to leave a name column at all still refuse the chart.
        const minBarW = size * 3;
        const labelLimit = P.w - valueW - changeW - gap * (changes.length ? 3 : 2) - minBarW;
        if (labelLimit < size * 4) {
            const widest = rows[shown.indexOf(shown.reduce((a, b) => (textWidth(b, valueSize, "sans", 600) > textWidth(a, valueSize, "sans", 600) ? b : a)))];
            throw new Error(`RankedBars compact value for "${widest.f.name ?? widest.f.label}" leaves no room for a name column; use the regular density`);
        }
        const nameLines = rows.map(r => wrapLabel(r.f.name ?? r.f.label, labelLimit, size));
        const nameWidths = nameLines.map(ls => Math.max(...ls.map(l => textWidth(l, size))));
        const barX = P.x + Math.max(...nameWidths) + gap;
        const barW = valueX - valueW - gap - barX;
        const scale = zeroScale(zeroDomain(rows.flatMap(r => r.f.value === null ? [] : [r.f.value])), barX, barW, "right");
        canvas.mark("bars", "series-1", [bg]);
        for (const [i, r] of rows.entries()) {
            const name = r.f.name ?? r.f.label, baseline = y + size, barY = baseline - size * 0.29 - h / 2;
            canvas.add(`<g data-ek-row="${esc(r.figure)}" data-ek-zero="${scale.zero}">`);
            nameLines[i].forEach((l, j) => canvas.text(P.x, baseline + j * size * 1.25, l, { size, fill: "text", bg, group: `name-${i}` }));
            canvas.text(valueX, baseline, shown[i], { size: valueSize, weight: 600, fill: "text", bg, anchor: "end", role: "value", tabular: true });
            if (r.f.value === null) {
                canvas.rect(barX, barY, h, h, "none", `${canvas.paint({ stroke: "text-muted" })} stroke-width="1.5" data-ek-unknown=""`);
                canvas.line(barX, barY, barX + h, barY + h, "text-muted", 1.5);
                canvas.line(barX + h, barY, barX, barY + h, "text-muted", 1.5);
                canvas.obstacle("unknown marker", { x: barX, y: barY, w: h, h });
                canvas.mark("unknown marker", "text-muted", [bg]);
            }
            else {
                const length = scale.extent(r.f.value);
                openBar(canvas, { orientation: "horizontal", base: scale.zero, end: scale.zero + Math.sign(r.f.value) * length, length, cross: barY, thickness: h, r: 0, fill: "series-1", title: `${name}: ${shown[i]}`, what: `bar for ${name}` });
                canvas.add("</g>");
                canvas.line(scale.zero, barY - 2, scale.zero, barY + h + 2, "text-muted", 1);
                canvas.obstacle("zero tick", { x: scale.zero - 0.5, y: barY - 2, w: 1, h: h + 4 });
            }
            if (r.c)
                annotate(canvas, { pieces: pieces[i], gap: 6, x: changeX, y: baseline, within: { min: changeX, max: P.x + P.w }, bg });
            canvas.add("</g>");
            y += rowHeight + (nameLines[i].length - 1) * size * 1.25;
        }
    }
    else {
        // A long compact chart's phone drawing draws its first rows and points to the table for
        // the rest (0.9.1): 164 regular rows were a phone screen 8,000 units tall and added 17 KB
        // gzip to the pair.
        const limit = o.density === "compact" && tpl.narrow && o.phoneRows !== "all" ? o.phoneRows ?? PHONE_ROWS : Infinity;
        const rest = Math.max(0, rows.length - limit);
        // Names and numbers sit above the bar. Measure the remaining label column before wrapping.
        const valueW = Math.max(...shown.map(s => textWidth(s, tpl.font.value, "sans", 600)));
        const labelW = P.w - valueW - 24;
        if (labelW < size * 5) {
            const widest = rows[shown.indexOf(shown.reduce((a, b) => (textWidth(b, tpl.font.value, "sans", 600) > textWidth(a, tpl.font.value, "sans", 600) ? b : a)))];
            throw new Error(`RankedBars value for "${widest.f.name ?? widest.f.label}" leaves no room for its label`);
        }
        const scale = zeroScale(zeroDomain(rows.flatMap(r => r.f.value === null ? [] : [r.f.value])), P.x, P.w, "right");
        canvas.mark("bars", "series-1", [bg]);
        for (const [i, r] of rows.entries()) {
            if (i >= limit)
                break;
            const name = r.f.name ?? r.f.label;
            const labelEnd = canvas.para(P.x, y, name, labelW, { size, fill: "text", bg, maxLines: LABEL_LINES });
            canvas.text(P.x + P.w, y + tpl.font.value, shown[i], { size: tpl.font.value, weight: 600, fill: "text", bg, anchor: "end", role: "value", tabular: true });
            y = Math.max(labelEnd, y + tpl.font.value * 1.25) + 8;
            const h = size * 0.55;
            canvas.add(`<g data-ek-row="${esc(r.figure)}" data-ek-zero="${scale.zero}">`);
            if (r.f.value === null) {
                // A crossed box is a missing observation, deliberately unrelated to the value scale.
                canvas.rect(P.x, y, h, h, "none", `${canvas.paint({ stroke: "text-muted" })} stroke-width="1.5" data-ek-unknown=""`);
                canvas.line(P.x, y, P.x + h, y + h, "text-muted", 1.5);
                canvas.line(P.x + h, y, P.x, y + h, "text-muted", 1.5);
                canvas.obstacle("unknown marker", { x: P.x, y, w: h, h });
                canvas.mark("unknown marker", "text-muted", [bg]);
            }
            else {
                const length = scale.extent(r.f.value);
                openBar(canvas, { orientation: "horizontal", base: scale.zero, end: scale.zero + Math.sign(r.f.value) * length, length, cross: y, thickness: h, r: 0, fill: "series-1", title: `${name}: ${shown[i]}`, what: `bar for ${name}` });
                canvas.add("</g>");
                canvas.line(scale.zero, y - 2, scale.zero, y + h + 2, "text-muted", 1);
                canvas.obstacle("zero tick", { x: scale.zero - 0.5, y: y - 2, w: 1, h: h + 4 });
            }
            canvas.add("</g>");
            y += h + 10;
            if (r.c) {
                // Direction in words survives greyscale, colour vision differences and text extraction.
                const direction = r.c.value === null ? "Change unknown" : r.c.value > 0 ? "Rise:" : r.c.value < 0 ? "Fall:" : "No change:";
                const pieces = [{ text: direction, size: tpl.font.axis, fill: "text-muted" }, ...(r.c.value === null ? [] : [{ text: set.show(r.change), size: tpl.font.axis, fill: "text-muted", role: "value", tabular: true }, { text: `(${r.c.label})`, size: tpl.font.axis, fill: "text-muted" }])];
                if (pieces.reduce((sum, p) => sum + textWidth(p.text, p.size), 6 * (pieces.length - 1)) > P.w)
                    throw new Error("change marker exceeds the plot width");
                annotate(canvas, { pieces, gap: 6, x: P.x, y: y + tpl.font.axis, within: { min: P.x, max: P.x + P.w }, bg });
                y += tpl.font.axis * 1.3 + 5;
            }
            y += 12;
        }
        if (rest)
            y = canvas.para(P.x, y, `The other ${rest} rows are in the table beneath, with every row in order.`, P.w, { size: tpl.font.axis, fill: "text-muted", bg }) + 8;
    }
    const tableRows = rows.map((r, i) => [r.f.name ?? r.f.label, shown[i], ...(changes.length ? [changeText(r) || "Not supplied"] : [])]);
    if (tpl.H && y > P.y + P.h)
        throw new Error("RankedBars rows exceed this template; use inline or fewer rows");
    fr.close(y);
    canvas.assertTextBounds();
    const alt = o.alt ?? `Bars from zero for ${o.classLabel}, in the supplied order. ${o.basis}. ${tableRows.map(r => r.join(": ")).join("; ")}.`;
    if ([alt, caption, ...tableRows.flat()].some(s => DASHES.test(s)))
        throw new Error("dash in RankedBars text");
    const svg = canvas.finish("RankedBars", alt);
    const table = tableTwin({ caption: fr.title ?? `${o.classLabel}: ${o.basis}`, head: ["Area or service", first.label, ...(changes.length ? ["Change"] : [])], rows: tableRows, source: caption });
    return { ...fr.sourceOutput, svg, table, alt, caption, title: fr.title, width: canvas.W, height: canvas.H };
}
/** RankedBars, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
// A long compact chart's phone drawing prints its first rows only, so its values are a part of the desk's.
export const rankedBars = paired("RankedBars", drawRankedBars, {
    subset: (o) => o.density === "compact" && o.phoneRows !== "all" && o.rows.length > (o.phoneRows ?? PHONE_ROWS)
});
