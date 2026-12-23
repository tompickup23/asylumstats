/** Whole extent map from the UK Elections choropleth, using LocatorMap's layout.
 * Native links replace the donor's scripted navigation.
 *
 * 0.10.0, the maps standard (docs/maps/STANDARD.md; Tom's decisions of 17 December 2026):
 * British National Grid (geometry from the boundary registry in grid metres is drawn as it
 * is; longitude and latitude are projected onto the grid); the map sits on the page surface,
 * its fills the --map-1 to --map-7 ramp of the site in each scheme; natural breaks for a map
 * alone (`classes: "natural"`), the registry's fixed breaks for maps compared; missing data
 * one quiet fill with a counted chip; every area an anchor to its table row (or its page),
 * not a tab stop, carrying `data-place`; Shetland moved into a frame; a London inset.
 */
import { tokens } from "../../generated/tokens.js";
import { DASHES } from "../qa/gates.js";
import { captionFor, currentFigures, defineFigures, formatValue } from "../figures/figures.js";
import { frame, paired, isInline, shareOf, shareTransform } from "./frame.js";
import { esc, n2, textWidth } from "./canvas.js";
import { bbox, fisherBreaks, isGrid, pole, prepare, rampSteps, readableBreaks, relativePath, shift } from "./grammar/geo.js";
import { gridProjection } from "./grammar/gridProjection.js";
import { placePlates } from "./grammar/plates.js";
import { defineMapIndicators, mapClass } from "./mapIndicators.js";
import { tableTwin } from "./table.js";
import { geoPath } from "d3-geo";
/** Shetland Islands, moved into a frame east of the Moray Firth on a UK map (STANDARD.md section 4). */
export const SHETLAND = "S12000027";
const SHETLAND_MOVE = [25000, -205000];
const PATTERNS = ["horizontal lines", "vertical lines", "rising lines", "falling lines", "dots", "rings", "grid", "crosses"];
const strokes = ["M0 4H8", "M4 0V8", "M-2 2L2 -2M0 8L8 0M6 10L10 6", "M-2 6L2 10M0 0L8 8M6 -2L10 2", "", "", "M0 4H8M4 0V8", "M2 2L6 6M6 2L2 6"];
function href(value) {
    if (typeof value !== "string" || /[\s\\\u0000-\u001f]/.test(value) || !(/^(\/(?!\/)|#[A-Za-z]|https?:\/\/)/.test(value)))
        throw new Error("every area needs a safe link: a site path, fragment or HTTP URL");
    return esc(value);
}
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
/** The printed form of a break, to the places it was given with. */
export function showBreak(v, unit) {
    const [mantissa, exponent = "0"] = String(v).split("e");
    const dp = Math.max(0, (mantissa.split(".")[1]?.length ?? 0) - Number(exponent));
    if (dp > 20)
        throw new Error("a map break needs more precision than its key can print");
    return formatValue(v, unit, dp);
}
function drawAreaMap(o) {
    if (o.template && !isInline(o.template))
        throw new Error("AreaMap draws the inline template only");
    for (const key of ["title", "description", "boundaryCredit", "notDrawn"])
        if (!o[key]?.trim())
            throw new Error(`AreaMap needs ${key}`);
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(o.id ?? ""))
        throw new Error("AreaMap needs a unique id using letters, digits and underscores or hyphens");
    if (!o.areas?.length)
        throw new Error("AreaMap needs geometry");
    const registry = defineMapIndicators(o.registry);
    if (o.ramp && o.ramp !== "estate" && o.ramp !== "accent")
        throw new Error(`a map ramp is "estate" or "accent", not "${o.ramp}"`);
    if (o.ramp === "accent" && o.modeData !== "fixed")
        throw new Error("an accent ramp shades fixed classes; categories take the series");
    const declared = registry[o.indicator];
    if (!declared || declared.kind !== o.modeData)
        throw new Error("select a registry indicator matching modeData");
    if (o.classes && o.classes !== "fixed" && o.classes !== "natural")
        throw new Error(`AreaMap classes are "fixed" or "natural", not "${o.classes}"`);
    if (o.classes === "natural" && declared.kind !== "fixed")
        throw new Error("natural breaks cut a fixed indicator's figures; categories keep their classes");
    const codes = o.areas.map(a => a.properties.code);
    if (new Set(codes).size !== codes.length || codes.some(c => !c?.trim()))
        throw new Error("each area needs a unique code");
    const inputs = o.modeData === "fixed" ? o.values : o.categories;
    for (const code of Object.keys(inputs))
        if (!codes.includes(code))
            throw new Error(`${code}: value has no input geometry`);
    const set = o.modeData === "categorical" ? o.set ?? defineFigures({}) : currentFigures(o.set);
    const keys = o.modeData === "fixed" ? codes.map(code => {
        if (!o.values[code])
            throw new Error(`${code}: supply a figure record, including for an unknown value`);
        return o.values[code];
    }) : [];
    const figures = keys.map(k => set.valueRecord(k));
    if (declared.kind === "fixed" && figures.some(f => f.unit !== declared.unit || f.source.edition !== figures[0].source.edition))
        throw new Error("one map must share its indicator unit and edition");
    const sources = o.modeData === "fixed" ? figures : [{ source: o.source, fixture: o.fixture }];
    for (const { source } of sources)
        for (const field of ["publisher", "title", "table", "edition"])
            if (!source?.[field]?.trim())
                throw new Error(`AreaMap source needs ${field}`);
    // Classes: the registry's, or natural breaks on this map's own figures (0.10.0).
    const known = figures.map(f => f.value).filter((v) => v !== null);
    let ind = declared;
    let method;
    if (declared.kind === "fixed" && o.classes === "natural") {
        const raw = fisherBreaks(known, 5);
        const { breaks, moved } = readableBreaks(known, raw);
        ind = { ...declared, breaks };
        method = `Five classes from Fisher's natural breaks on the ${plural(known.length, "area")} with a figure, rounded to readable numbers${moved ? `; the rounding moved ${moved === 1 ? "one area" : plural(moved, "area")} into the next class` : ""}.`;
    }
    else
        method = declared.kind === "fixed" ? "Fixed classes, the same on every map of this measure." : "";
    const caption = `${captionFor(sources)} ${o.boundaryCredit} Not drawn: ${o.notDrawn}`;
    const fr = frame({ ...o, set }, caption, 0, undefined, sources);
    const { canvas, tpl, plot: P, bg } = fr;
    const fs = tpl.font.label;
    let y = canvas.para(P.x, P.y, o.description, P.w, { size: tpl.font.axis, fill: "text-muted", bg }) + 14;
    // British National Grid (decision 1). Shetland moves into a frame on a grid UK map.
    const grid = isGrid(o.areas);
    const moveShetland = o.moveShetland ?? (grid && codes.includes(SHETLAND));
    if (moveShetland && !grid)
        throw new Error("Shetland moves on a map in grid metres; pass the registry's geometry");
    const areas = prepare(o.areas).map(a => (moveShetland && a.properties.code === SHETLAND ? shift(a, ...SHETLAND_MOVE) : a));
    const [bx0, by0, bx1, by1] = grid ? bbox(areas) : [0, 0, 10, 9];
    // A tall country is fitted into a panel at most 1.25 times as tall as wide, centred.
    const aspect = grid ? Math.min(1.25, Math.max(0.5, (by1 - by0) / (bx1 - bx0))) : 0.9;
    const panel = { x: P.x, y, w: P.w, h: P.w * aspect };
    const projection = gridProjection(areas, [[panel.x + 12, panel.y + 12], [panel.x + panel.w - 12, panel.y + panel.h - 12]]);
    // Paths to one decimal place (STANDARD.md section 3.2): a tenth of a unit is under a pixel.
    const path = geoPath(projection).digits(1);
    // Geometry once (0.9.1): in the pair the desk drawing defines each area's path in its defs
    // and records its projection; the phone drawing places the same paths through one transform.
    const share = shareOf(o);
    if (share?.role === "define")
        share.projection = { scale: projection.scale(), translate: projection.translate() };
    const placed = share?.role === "use" ? shareTransform(share.from, projection) : undefined;
    const geoId = (i) => `${o.id}-geo-${i}`;
    const fixed = ind.kind === "fixed";
    const labels = ind.kind === "categorical" ? ind.categories.map(c => c.label) : Array.from({ length: ind.breaks.length + 1 }, (_, i) => i === 0 ? `Under ${showBreak(ind.breaks[0], ind.unit)}` : i === ind.breaks.length ? `${showBreak(ind.breaks[i - 1], ind.unit)} and over` : `${showBreak(ind.breaks[i - 1], ind.unit)} to under ${showBreak(ind.breaks[i], ind.unit)}`);
    const missing = o.missingLabel?.trim() || "No figure";
    const links = o.links ?? {};
    const rowId = (code) => `${o.id}-row-${code}`;
    const rows = areas.map((a, i) => {
        const code = a.properties.code;
        if (!a.properties.name?.trim())
            throw new Error(`${code}: area needs a name`);
        if (o.modeData === "categorical" && !Object.hasOwn(o.categories, code))
            throw new Error(`${code}: supply a category or null`);
        const value = o.modeData === "fixed" ? figures[i].value : o.categories[code];
        const cls = mapClass(ind, value);
        // An area with no figure reads as the key's missing chip, not as a bare "Unknown".
        const shown = cls === null ? missing : o.modeData === "fixed" ? set.show(keys[i]) : labels[cls];
        const link = href(links[code] ?? `#${rowId(code)}`);
        const raw = path(a);
        if (!raw || /NaN|Infinity/.test(raw) || !(path.area(a) > 0))
            throw new Error(`${code}: geometry cannot be drawn`);
        return { a, code, cls, shown, link, d: relativePath(raw) };
    });
    canvas.allow(...rows.map(r => r.shown));
    const counts = labels.map((_, i) => rows.filter(r => r.cls === i).length);
    const naCount = rows.filter(r => r.cls === null).length;
    const patternId = (i) => `${o.id}-${tpl.key}-pattern-${i}`;
    // Fixed classes are ordered: the site's ramp on the page surface (--map-1 to --map-7, light
    // to dark on paper and dark to light on the dark page), where lightness carries the order.
    // Categorical classes are unordered: the four gated series, each with its own pattern so no
    // class rests on colour alone. Missing data is one quiet fill in both, never a stripe.
    const steps = fixed ? rampSteps(labels.length, tokens.map.steps) : [];
    const fillAttr = (cls, geo = "") => cls === null ? canvas.paint({ fill: "map-na" }) : fixed ? canvas.paint({ fill: `map-${steps[cls] + 1}` }) : `fill="url(#${patternId(cls)}${geo})"`;
    const variants = [["", ""], ...(placed ? [["-geo", `scale(${n2(1 / placed.k)}) `]] : [])];
    canvas.add("<defs>");
    if (!fixed) {
        const colourTokens = [...new Set(labels.map((_, i) => `series-${i % 4 + 1}`))];
        canvas.series("map classes", colourTokens);
        for (const c of colourTokens)
            canvas.mark(`map fill and pattern ${c}`, c, [bg]);
        // Patterns paint in the user space of the shape that uses them, so the phone's placed
        // shapes, drawn at the desk's scale and shrunk by the transform, take their own copy.
        for (const [suffix, scale] of variants)
            for (const i of labels.map((_, i) => i)) {
                canvas.add(`<pattern id="${patternId(i)}${suffix}" width="8" height="8" patternUnits="userSpaceOnUse"${scale ? ` patternTransform="${scale.trim()}"` : ""}><rect width="8" height="8" ${canvas.paint({ fill: `series-${i % 4 + 1}` })}/>`);
                if (i === 4)
                    canvas.add(`<circle cx="4" cy="4" r="1.5" ${canvas.paint({ fill: bg })}/>`);
                else if (i === 5)
                    canvas.add(`<circle cx="4" cy="4" r="2.5" fill="none" ${canvas.paint({ stroke: bg })} stroke-width="1.2"/>`);
                else
                    canvas.add(`<path d="${strokes[i]}" ${canvas.paint({ stroke: bg })} stroke-width="1.3" fill="none"/>`);
                canvas.add("</pattern>");
            }
    }
    // The shared shapes carry no paint: each drawing paints its own <use>. A non scaling stroke
    // keeps the boundary line the same width in the phone drawing as in the desk drawing.
    if (share?.role === "define")
        rows.forEach((r, i) => canvas.add(`<path id="${geoId(i)}" d="${r.d}" vector-effect="non-scaling-stroke"/>`));
    canvas.add("</defs>");
    canvas.add(`<title>${esc(fr.title)}</title><desc>${esc(o.description)} Not drawn: ${esc(o.notDrawn)}</desc>`);
    // Areas part with a line of the page surface, so neighbours of one class stay apart.
    const edge = canvas.paint({ stroke: bg });
    const areaName = (r) => `${r.a.properties.name}: ${r.shown}${r.cls === null || !fixed ? "" : `; ${labels[r.cls]}`}`;
    // Each area is a link to its row (or page), never a tab stop: the table carries the keyboard
    // route without script, and the map enhancer makes the whole map one stop with it.
    const anchor = (r, inner) => `<a href="${r.link}" role="link" tabindex="-1" aria-label="${esc(areaName(r))}" class="ek-area-link">${inner}</a>`;
    canvas.add(`<g class="ek-map-areas">`);
    if (placed)
        canvas.add(`<g ${placed.attr}>`);
    for (const [i, r] of rows.entries()) {
        const shape = share ? `use href="#${geoId(i)}" ${fillAttr(r.cls, placed ? "-geo" : "")}` : `path d="${r.d}" ${fillAttr(r.cls)}`;
        const tag = share ? "use" : "path";
        canvas.add(anchor(r, `<${shape} ${edge} stroke-width="1" stroke-linejoin="round" data-ek-area="${esc(r.code)}" data-place="${esc(r.code)}" data-ek-class="${r.cls ?? "unknown"}"/>`));
    }
    if (placed)
        canvas.add("</g>");
    canvas.add("</g>");
    // Shetland's frame and its words: the reader is told it is not where it is drawn. The words
    // sit in the sea above the frame, and no plate may cover them.
    let keepClear;
    if (moveShetland) {
        const s = rows.find(r => r.code === SHETLAND);
        const [[sx0, sy0], [sx1, sy1]] = path.bounds(s.a);
        const pad = 5, words = "Shetland, moved";
        const fx = sx0 - pad, fy = sy0 - pad, fw = sx1 - sx0 + 2 * pad, fh = sy1 - sy0 + 2 * pad;
        canvas.add(`<rect x="${n2(fx)}" y="${n2(fy)}" width="${n2(fw)}" height="${n2(fh)}" fill="none" ${canvas.paint({ stroke: "text-muted" })} stroke-width="1" aria-hidden="true" data-ek-frame="shetland"/>`);
        canvas.mark("Shetland frame", "text-muted", [bg]);
        const tw = textWidth(words, tpl.font.axis);
        const tx = Math.min(Math.max(fx + fw - tw, P.x), P.x + P.w - tw);
        const ty = Math.max(fy - 4, panel.y + tpl.font.axis);
        canvas.text(tx, ty, words, { size: tpl.font.axis, fill: "text-muted", bg });
        keepClear = { x: Math.min(tx, fx) - 4, y: ty - tpl.font.axis - 4, w: Math.max(tx + tw, fx + fw) - Math.min(tx, fx) + 8, h: fy + fh - ty + tpl.font.axis + 8 };
    }
    // Plates on the page surface, where they fit. Grounded plates deliberately overlay geography,
    // as in LocatorMap; only key swatches are obstacles.
    const candidates = rows.map(r => {
        const p = pole(r.a, projection, panel);
        const name = r.a.properties.name;
        const w = Math.max(textWidth(name, fs, "sans", 600), textWidth(r.shown, tpl.font.value)) + 16;
        const h = fs + tpl.font.value + 24;
        const clear = (x, y) => !keepClear || x > keepClear.x + keepClear.w || x + w < keepClear.x || y > keepClear.y + keepClear.h || y + h < keepClear.y;
        // A plate names a figure: an area with none is told by its fill and the key.
        return { item: r, w, h, anchor: p, r: p.r, eligible: r.cls !== null && p.r > Math.min(w, h) * 0.3, fits: (x, y) => p.inside(x + w / 2, y + h / 2) && clear(x, y) };
    });
    const layout = o.plates === false ? { placed: [], unplaced: [] } : placePlates(candidates, { panel, gap: 6, inset: 6 });
    for (const p of layout.placed) {
        canvas.add(`<g pointer-events="none" aria-hidden="true" data-ek-plate="${esc(p.item.code)}">`);
        canvas.add(`<rect x="${n2(p.x)}" y="${n2(p.y)}" width="${n2(p.w)}" height="${n2(p.h)}" rx="3" ${canvas.paint({ fill: bg, stroke: "border-strong" })} stroke-width="1"/>`);
        canvas.text(p.x + 8, p.y + fs + 4, p.item.a.properties.name, { size: fs, weight: 600, fill: "text", bg });
        canvas.text(p.x + 8, p.y + fs + tpl.font.value + 12, p.item.shown, { size: tpl.font.value, fill: "text", bg, role: "value" });
        canvas.add("</g>");
    }
    y += panel.h + 16;
    // The inset (0.10.0): its areas larger, each with its value where a small plate fits.
    let insetUnplaced = 0;
    if (o.inset) {
        const want = o.inset.codes ?? o.inset.areas?.map(a => a.properties.code);
        if (!o.inset.label?.trim() || !want?.length)
            throw new Error("an AreaMap inset needs a label and its codes or areas");
        const src = o.inset.areas ? prepare(o.inset.areas) : areas.filter(a => want.includes(a.properties.code));
        for (const a of src)
            if (!codes.includes(a.properties.code))
                throw new Error(`${a.properties.code}: an inset area must be on the map`);
        y = canvas.para(P.x, y, o.inset.label, P.w, { size: fs, weight: 600, fill: "text", bg }) + 8;
        const [ix0, iy0, ix1, iy1] = isGrid(src) ? bbox(src) : [0, 0, 4, 3];
        const ip = { x: P.x, y, w: P.w, h: Math.min(P.w * 0.75, P.w * ((iy1 - iy0) / (ix1 - ix0))) };
        const iproj = gridProjection(src, [[ip.x + 6, ip.y + 6], [ip.x + ip.w - 6, ip.y + ip.h - 6]]);
        const ipath = geoPath(iproj).digits(1);
        const byCode = new Map(rows.map(r => [r.code, r]));
        canvas.add(`<g class="ek-map-inset" data-ek-inset="${esc(o.id)}">`);
        const boxes = [];
        const labelsAt = [];
        for (const a of src) {
            const r = byCode.get(a.properties.code);
            const raw = ipath(a);
            if (!raw || /NaN|Infinity/.test(raw))
                throw new Error(`${r.code}: inset geometry cannot be drawn`);
            const d = relativePath(raw);
            canvas.add(anchor(r, `<path d="${d}" ${fillAttr(r.cls)} ${edge} stroke-width="1" stroke-linejoin="round" data-ek-area="${esc(r.code)}" data-place="${esc(r.code)}" data-ek-class="${r.cls ?? "unknown"}"/>`));
            if (r.cls === null)
                continue;
            const p = pole(a, iproj, ip);
            const size = tpl.font.axis, w = textWidth(r.shown, size) + 6, h = size + 4;
            const box = { x: p.x - w / 2, y: p.y - h / 2, w, h };
            if (p.r < h * 0.45 || boxes.some(q => box.x < q.x + q.w + 2 && box.x + box.w + 2 > q.x && box.y < q.y + q.h + 2 && box.y + box.h + 2 > q.y)) {
                insetUnplaced++;
                continue;
            }
            boxes.push(box);
            labelsAt.push({ r, ...box });
        }
        canvas.add("</g>");
        for (const l of labelsAt) {
            canvas.add(`<g pointer-events="none" aria-hidden="true" data-ek-inset-value="${esc(l.r.code)}"><rect x="${n2(l.x)}" y="${n2(l.y)}" width="${n2(l.w)}" height="${n2(l.h)}" rx="2" ${canvas.paint({ fill: bg })}/>`);
            canvas.text(l.x + 3, l.y + 2 + tpl.font.axis * 0.82, l.r.shown, { size: tpl.font.axis, fill: "text", bg, role: "value", tabular: true });
            canvas.add("</g>");
        }
        y += ip.h + 16;
    }
    // The key: the measure, a swatch per class with its count, the missing chip with its count,
    // and the method line.
    y = canvas.para(P.x, y, ind.label, P.w, { size: fs, weight: 600, fill: "text", bg }) + 8;
    const sw = 28;
    const keyRows = [...labels.map((l, i) => [i, `${l} (${plural(counts[i], "area")})`]), ...(naCount ? [[null, `${missing} (${plural(naCount, "area")})`]] : [])];
    for (const [cls, label] of keyRows) {
        // Swatches carry a thin edge, so the lightest step still shows as a square on paper.
        canvas.add(`<rect x="${n2(P.x)}" y="${n2(y)}" width="${sw}" height="${sw}" ${fillAttr(cls)} ${canvas.paint({ stroke: "border-strong" })} stroke-width="1"/>`);
        canvas.obstacle(`key swatch ${label}`, { x: P.x, y, w: sw, h: sw });
        const named = fixed || cls === null ? label : `${label} (${PATTERNS[cls]})`;
        const bottom = canvas.para(P.x + sw + 12, y, named, P.w - sw - 12, { size: fs, fill: "text", bg });
        y = Math.max(y + sw, bottom) + 8;
    }
    if (method)
        y = canvas.para(P.x, y + 2, method, P.w, { size: tpl.font.axis, fill: "text-muted", bg }) + 4;
    if (layout.unplaced.length || insetUnplaced)
        y = canvas.para(P.x, y + 4, "Some area labels do not fit on the map. Every area is named in its link and in the table below.", P.w, { size: tpl.font.axis, fill: "text-muted", bg });
    fr.close(y);
    canvas.assertTextBounds();
    if (fr.sourceOutput?.sourceHtml !== undefined && o.sourceFormat)
        fr.sourceOutput.sourceHtml += ` ${esc(o.boundaryCredit)} Not drawn: ${esc(o.notDrawn)}`;
    const alt = o.alt ?? `${fr.title}. ${o.description} Not drawn: ${o.notDrawn} Every area links to its row in the table, which gives every area and class.`;
    if ([alt, caption, method, missing, o.inset?.label ?? "", ...rows.flatMap(r => [r.a.properties.name, r.shown]), ...labels].some(s => DASHES.test(s)))
        throw new Error("dash in AreaMap text");
    const svg = canvas.finish("AreaMap", alt, `data-ek-area-map="" data-ek-map="${esc(o.id)}"`, "group");
    // The table, ordered by value for a fixed map (highest first, missing last), each row with
    // the id an area links to and the place code the map and a league share.
    const order = fixed ? [...rows].sort((p, q) => (figures[rows.indexOf(q)].value ?? -Infinity) - (figures[rows.indexOf(p)].value ?? -Infinity) || p.a.properties.name.localeCompare(q.a.properties.name)) : rows;
    const table = tableTwin({
        caption: fr.title,
        head: ["Area", ind.label, ...(fixed ? ["Class"] : [])],
        rows: order.map(r => [r.a.properties.name, r.shown, ...(fixed ? [r.cls === null ? missing : labels[r.cls]] : [])]),
        rowLinks: order.some(r => links[r.code]) ? order.map(r => links[r.code] ?? `#${rowId(r.code)}`) : undefined,
        rowIds: order.map(r => rowId(r.code)),
        rowPlaces: order.map(r => r.code),
        source: caption,
        numeric: false
    });
    return { ...fr.sourceOutput, svg, table, alt, caption, title: fr.title, width: canvas.W, height: canvas.H };
}
/** AreaMap, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
// Plates are placed where they fit, so the phone drawing may set fewer of them; every value
// is still in both drawings, in each area link's name, and in the table.
// The pair writes each area's shape once (0.9.1): the desk drawing defines it, both place it.
export const areaMap = paired("AreaMap", drawAreaMap, { plates: true, share: true });
