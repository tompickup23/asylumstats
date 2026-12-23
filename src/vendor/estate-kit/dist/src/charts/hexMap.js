/**
 * HexMap (0.10.0): a hex cartogram from an Open Innovations HexJSON layout (Tom's decision 5 of
 * 17 December 2026; docs/maps/STANDARD.md section 9), every area one hex of the same size, so
 * a small district counts for as much as a large one. Always beside a true map or a table,
 * never alone. Hexes are areas: the same anchors as AreaMap (a link to the table row, not a
 * tab stop, `data-place`), the same keyboard model and pin through the map enhancer.
 *
 * Two kinds:
 * "fixed": a figure per area in classes, fixed from the indicator registry or natural
 *   breaks, on the site's --map ramp, as AreaMap.
 * "forecast" (decision 9): the leading party's colour per seat, never a solid winner: the
 *   lead is shaded in bands (lean, likely, safe) by opacity, and a seat whose lead is under the
 *   first band is drawn in its own class, "Too close to call", whatever party leads it.
 *
 * A hex image carries no boundary credit (decision 6): it draws no boundary. It carries the
 * layout's credit, Open Innovations under the MIT licence, in its caption.
 */
import { tokens, partyColour, partyName } from "../../generated/tokens.js";
import { DASHES } from "../qa/gates.js";
import { captionFor, currentFigures, defineFigures } from "../figures/figures.js";
import { frame, paired, isInline } from "./frame.js";
import { esc, n2 } from "./canvas.js";
import { fisherBreaks, rampSteps, readableBreaks } from "./grammar/geo.js";
import { defineMapIndicators, mapClass } from "./mapIndicators.js";
import { tableTwin } from "./table.js";
import { hexCentres } from "./grammar/geo.js";
import { plural, showBreak } from "./areaMap.js";
const BAND_NAMES = ["Lean", "Likely", "Safe"];
/** Lead bands drawn by opacity: a narrow lead is faint, a wide one strong, none solid: a forecast is never drawn as a result. */
const BAND_OPACITY = [0.35, 0.6, 0.85];
/** A pointy topped hex of radius r about (x, y). */
function hexPath(x, y, r) {
    const pts = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 180) * (60 * i - 30);
        return `${n2(x + r * Math.cos(a))},${n2(y + r * Math.sin(a))}`;
    });
    return `M${pts.join("L")}Z`;
}
function href(value) {
    if (typeof value !== "string" || /[\s\\\u0000-\u001f]/.test(value) || !(/^(\/(?!\/)|#[A-Za-z]|https?:\/\/)/.test(value)))
        throw new Error("every hex needs a safe link: a site path, fragment or HTTP URL");
    return esc(value);
}
function drawHexMap(o) {
    if (o.template && !isInline(o.template))
        throw new Error("HexMap draws the inline template only");
    for (const key of ["title", "description", "layoutCredit", "notDrawn"])
        if (!o[key]?.trim())
            throw new Error(`HexMap needs ${key}`);
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(o.id ?? ""))
        throw new Error("HexMap needs a unique id using letters, digits and underscores or hyphens");
    if (!o.layout?.hexes || !["odd-r", "even-r", "odd-q", "even-q"].includes(o.layout.layout))
        throw new Error("HexMap needs a HexJSON layout");
    const codes = [...(o.codes ?? Object.keys(o.layout.hexes))];
    for (const c of codes)
        if (!o.layout.hexes[c])
            throw new Error(`${c}: not in the hex layout`);
    if (!codes.length)
        throw new Error("HexMap needs hexes to draw");
    const missing = o.missingLabel?.trim() || "No figure";
    const links = o.links ?? {};
    const rowId = (code) => `${o.id}-row-${code}`;
    let cells;
    let labels;
    let method = "";
    let caption;
    let set = o.set;
    let sources;
    let fixed = false;
    let parties = [];
    let bands = [];
    let measureLabel = "Forecast lead";
    const name = (code) => o.layout.hexes[code].n;
    if (o.kind === "fixed") {
        fixed = true;
        const registry = defineMapIndicators(o.registry);
        const declared = registry[o.indicator];
        if (!declared || declared.kind !== "fixed")
            throw new Error("HexMap fixed needs a fixed registry indicator");
        const fs = currentFigures(o.set);
        set = fs;
        for (const code of Object.keys(o.values))
            if (!codes.includes(code))
                throw new Error(`${code}: value has no hex`);
        const keys = codes.map((c) => { if (!o.values[c])
            throw new Error(`${c}: supply a figure record, including for an unknown value`); return o.values[c]; });
        const figs = keys.map((k) => fs.valueRecord(k));
        if (figs.some((f) => f.unit !== declared.unit || f.source.edition !== figs[0].source.edition))
            throw new Error("one map must share its indicator unit and edition");
        const known = figs.map((f) => f.value).filter((v) => v !== null);
        let ind = declared;
        if (o.classes === "natural") {
            const { breaks, moved } = readableBreaks(known, fisherBreaks(known, 5));
            ind = { ...declared, breaks };
            method = `Five classes from Fisher's natural breaks on the ${plural(known.length, "area")} with a figure, rounded to readable numbers${moved ? `; the rounding moved ${moved === 1 ? "one area" : plural(moved, "area")} into the next class` : ""}.`;
        }
        else
            method = "Fixed classes, the same on every map of this measure.";
        labels = Array.from({ length: ind.breaks.length + 1 }, (_, i) => i === 0 ? `Under ${showBreak(ind.breaks[0], ind.unit)}` : i === ind.breaks.length ? `${showBreak(ind.breaks[i - 1], ind.unit)} and over` : `${showBreak(ind.breaks[i - 1], ind.unit)} to under ${showBreak(ind.breaks[i], ind.unit)}`);
        cells = codes.map((code, i) => {
            const cls = mapClass(ind, figs[i].value);
            return { code, name: name(code), cls, shown: cls === null ? missing : fs.show(keys[i]), value: figs[i].value };
        });
        sources = figs;
        measureLabel = ind.label;
        caption = `${captionFor(figs)} ${o.layoutCredit} Not drawn: ${o.notDrawn}`;
    }
    else {
        bands = [...(o.bands ?? [5, 10, 20])];
        if (bands.length !== 3 || bands.some((b, i) => !Number.isFinite(b) || b < 0 || (i > 0 && b <= bands[i - 1])))
            throw new Error("forecast bands are three rising leads in points: too close to call, likely, safe");
        for (const code of Object.keys(o.forecast))
            if (!codes.includes(code))
                throw new Error(`${code}: forecast has no hex`);
        for (const field of ["publisher", "title", "table", "edition"])
            if (!o.source?.[field]?.trim())
                throw new Error(`HexMap source needs ${field}`);
        set = o.set ?? defineFigures({});
        const pts = (m) => `${Number.isInteger(m) ? m : m.toFixed(1)} ${m === 1 ? "point" : "points"}`;
        cells = codes.map((code) => {
            if (!Object.hasOwn(o.forecast, code))
                throw new Error(`${code}: supply a forecast seat or null`);
            const s = o.forecast[code];
            if (s === null)
                return { code, name: name(code), cls: null, shown: missing };
            if (!s.party?.trim() || !Number.isFinite(s.margin) || s.margin < 0)
                throw new Error(`${code}: a forecast seat needs a party and a lead of zero or more points`);
            const p = partyName(s.party);
            if (s.margin < bands[0])
                return { code, name: name(code), cls: 0, shown: `Too close to call: ${p} ahead by ${pts(s.margin)}`, party: s.party };
            const band = s.margin >= bands[2] ? 2 : s.margin >= bands[1] ? 1 : 0;
            return { code, name: name(code), cls: 1, band, party: s.party, shown: `${BAND_NAMES[band]} ${p}: ahead by ${pts(s.margin)}` };
        });
        parties = [...new Set(cells.filter((c) => c.cls === 1).map((c) => c.party))].sort((a, b) => cells.filter((c) => c.party === b && c.cls === 1).length - cells.filter((c) => c.party === a && c.cls === 1).length || a.localeCompare(b));
        labels = ["Too close to call", ...parties.map((p) => partyName(p))];
        method = `Shade: the leading party's lead. Under ${pts(bands[0])}: too close to call, whoever leads. ${pts(bands[0])} to under ${pts(bands[1])}: lean. ${pts(bands[1])} to under ${pts(bands[2])}: likely. ${pts(bands[2])} and over: safe. A forecast, never a result.`;
        sources = [{ source: o.source, fixture: o.fixture }];
        caption = `${captionFor(sources)} ${o.layoutCredit} Not drawn: ${o.notDrawn}`;
    }
    const fr = frame({ ...o, set }, caption, 0, undefined, sources);
    const { canvas, tpl, plot: P, bg } = fr;
    const fs = tpl.font.label;
    let y = canvas.para(P.x, P.y, o.description, P.w, { size: tpl.font.axis, fill: "text-muted", bg }) + 14;
    // The layout fitted to the width: every hex the same size, a hair apart.
    const all = hexCentres(o.layout);
    const pts = codes.map((c) => all[c]);
    const x0 = Math.min(...pts.map((p) => p.x)) - Math.sqrt(3) / 2, x1 = Math.max(...pts.map((p) => p.x)) + Math.sqrt(3) / 2;
    const y0 = Math.min(...pts.map((p) => p.y)) - 1, y1 = Math.max(...pts.map((p) => p.y)) + 1;
    const k = Math.min(P.w / (x1 - x0), (P.w * 1.4) / (y1 - y0));
    const ox = P.x + (P.w - (x1 - x0) * k) / 2;
    const panelH = (y1 - y0) * k;
    const steps = fixed ? rampSteps(labels.length, tokens.map.steps) : [];
    const hatchId = `${o.id}-${tpl.key}-close`;
    const paint = (c) => {
        if (c.cls === null)
            return canvas.paint({ fill: "map-na" });
        if (fixed)
            return canvas.paint({ fill: `map-${steps[c.cls] + 1}` });
        if (c.cls === 0)
            return `fill="url(#${hatchId})"`;
        return `fill="${partyColour(c.party)}" fill-opacity="${BAND_OPACITY[c.band]}"`;
    };
    const areaName = (c) => `${c.name}: ${c.shown}${fixed && c.cls !== null ? `; ${labels[c.cls]}` : ""}`;
    canvas.add(`<title>${esc(fr.title)}</title><desc>${esc(o.description)} Not drawn: ${esc(o.notDrawn)}</desc>`);
    if (!fixed) {
        // Too close to call: the quiet missing ground with a fine hatch in the muted text colour,
        // a class of its own that no party colour can be mistaken for.
        canvas.add(`<defs><pattern id="${hatchId}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" ${canvas.paint({ fill: "map-na" })}/><rect width="1.6" height="6" ${canvas.paint({ fill: "text-muted" })}/></pattern></defs>`);
        canvas.mark("too close to call hatch", "text-muted", [bg]);
    }
    const edge = canvas.paint({ stroke: bg });
    canvas.add(`<g class="ek-map-areas ek-hex">`);
    for (const c of cells) {
        const p = all[c.code];
        const cx = ox + (p.x - x0) * k, cy = y + (p.y - y0) * k;
        const link = href(links[c.code] ?? `#${rowId(c.code)}`);
        canvas.add(`<a href="${link}" role="link" tabindex="-1" aria-label="${esc(areaName(c))}" class="ek-area-link"><path d="${hexPath(cx, cy, k * 0.98)}" ${paint(c)} ${edge} stroke-width="0.75" data-ek-area="${esc(c.code)}" data-place="${esc(c.code)}" data-ek-class="${c.cls ?? "unknown"}"${c.band !== undefined ? ` data-ek-band="${c.band}"` : ""}/></a>`);
    }
    canvas.add("</g>");
    y += panelH + 16;
    // The key.
    const label = measureLabel;
    y = canvas.para(P.x, y, label, P.w, { size: fs, weight: 600, fill: "text", bg }) + 8;
    const sw = 24;
    const counts = labels.map((_, i) => fixed ? cells.filter((c) => c.cls === i).length : i === 0 ? cells.filter((c) => c.cls === 0).length : cells.filter((c) => c.cls === 1 && c.party === parties[i - 1]).length);
    const naCount = cells.filter((c) => c.cls === null).length;
    const word = fixed ? "area" : "seat";
    const keyRows = [
        ...labels.map((l, i) => [fixed ? canvas.paint({ fill: `map-${steps[i] + 1}` }) : i === 0 ? `fill="url(#${hatchId})"` : `fill="${partyColour(parties[i - 1])}"`, `${l} (${plural(counts[i], word)})`]),
        ...(naCount ? [[canvas.paint({ fill: "map-na" }), `${missing} (${plural(naCount, word)})`]] : [])
    ];
    for (const [fill, text] of keyRows) {
        canvas.add(`<rect x="${n2(P.x)}" y="${n2(y)}" width="${sw}" height="${sw}" ${fill} ${canvas.paint({ stroke: "border-strong" })} stroke-width="1"/>`);
        canvas.obstacle(`key swatch ${text}`, { x: P.x, y, w: sw, h: sw });
        const bottom = canvas.para(P.x + sw + 12, y, text, P.w - sw - 12, { size: fs, fill: "text", bg });
        y = Math.max(y + sw, bottom) + 8;
    }
    if (!fixed) {
        // The lead bands, by opacity, on the most common party's colour.
        const swParty = parties[0];
        if (swParty) {
            for (const [b, nm] of BAND_NAMES.entries()) {
                canvas.add(`<rect x="${n2(P.x)}" y="${n2(y)}" width="${sw}" height="${sw}" fill="${partyColour(swParty)}" fill-opacity="${BAND_OPACITY[b]}" ${canvas.paint({ stroke: "border-strong" })} stroke-width="1"/>`);
                canvas.obstacle(`key band ${nm}`, { x: P.x, y, w: sw, h: sw });
                const bottom = canvas.para(P.x + sw + 12, y, `${nm} (${plural(cells.filter((c) => c.cls === 1 && c.band === b).length, "seat")})`, P.w - sw - 12, { size: fs, fill: "text", bg });
                y = Math.max(y + sw, bottom) + 8;
            }
        }
    }
    if (method)
        y = canvas.para(P.x, y + 2, method, P.w, { size: tpl.font.axis, fill: "text-muted", bg }) + 4;
    fr.close(y);
    canvas.allow(...cells.map((c) => c.shown));
    const alt = o.alt ?? `${fr.title}. ${o.description} Every hex is one area of the same size, so the drawing shows how many areas are in each class, not how much land. Every hex links to its row in the table.`;
    if ([alt, caption, method, missing, ...cells.flatMap((c) => [c.name, c.shown]), ...labels].some((s) => DASHES.test(s)))
        throw new Error("dash in HexMap text");
    const svg = canvas.finish("HexMap", alt, `data-ek-hex-map="" data-ek-map="${esc(o.id)}"`, "group");
    const order = fixed ? [...cells].sort((p, q) => (q.value ?? -Infinity) - (p.value ?? -Infinity) || p.name.localeCompare(q.name)) : [...cells].sort((p, q) => p.name.localeCompare(q.name));
    const table = tableTwin({
        caption: fr.title,
        head: fixed ? ["Area", label, "Class"] : ["Seat", "Forecast"],
        rows: order.map((c) => fixed ? [c.name, c.shown, c.cls === null ? missing : labels[c.cls]] : [c.name, c.shown]),
        rowLinks: order.some((c) => links[c.code]) ? order.map((c) => links[c.code] ?? `#${rowId(c.code)}`) : undefined,
        rowIds: order.map((c) => rowId(c.code)),
        rowPlaces: order.map((c) => c.code),
        source: caption,
        numeric: false
    });
    return { ...fr.sourceOutput, svg, table, alt, caption, title: fr.title, width: canvas.W, height: canvas.H };
}
/** HexMap, drawn as the inline pair unless one drawing is asked for. */
export const hexMap = paired("HexMap", drawHexMap);
