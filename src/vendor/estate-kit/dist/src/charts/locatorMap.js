/**
 * LocatorMap: a place and its neighbours, each shaded by a rate in fixed classes, the
 * place outlined, the values printed on plates. Lifted from the UK Demographics map system
 * (ukdemographics src/lib/map/): the estate ground behind every map in every theme, the
 * sequential ramp, hatched areas with no figure so they never read as the lowest class,
 * the focus outline in the text colour over a ground gap, Mercator fitted to the place
 * with its neighbours cut at the panel edge, plates at each area's pole of inaccessibility
 * placed without collisions (the place first, then the largest), every neighbour without a
 * plate named with its value under the key, and rings rewound for d3-geo's spherical paths.
 *
 * The kit ships no boundaries. A site passes its own features with their licence line,
 * which is printed with the source (ONS boundaries carry an OS Crown copyright notice).
 *
 * Rules from clawd .claude/rules/dataviz.md: rates, never counts; 5 plus or minus 2
 * classes; a quantity ramp is one hue ordered by lightness. Classes are fixed by the
 * caller's breaks, so a colour means the same value on every map that shares them.
 */
import { geoPath } from "d3-geo";
import { skin, tokens, SKIN_KEYS } from "../../generated/tokens.js";
import { esc, n2, textWidth, wrapLabel } from "./canvas.js";
import { frame, paired, shareOf, shareTransform } from "./frame.js";
import { gutterLabels, leaderAnchor, lockedWidth, placePlates, polylineObstacles, segmentHitsBox, segmentsCross } from "./grammar/index.js";
import { tableTwin } from "./table.js";
import { currentFigures, defineFigures, formatValue } from "../figures/figures.js";
import { isGrid, pole, prepare, rampSteps } from "./grammar/geo.js";
import { gridProjection } from "./grammar/gridProjection.js";
/** The skin whose accent ramp a map draws, or none for the estate ramp. Throws for an accent ramp a site does not have. */
export function rampSite(ramp, site) {
    if (!ramp || ramp === "estate")
        return undefined;
    if (ramp !== "accent")
        throw new Error(`a map ramp is "estate" or "accent", not "${ramp}"`);
    if (!site)
        throw new Error('ramp "accent" needs the site whose accent ramp it draws');
    if (!SKIN_KEYS.includes(site) || !skin(site).ramp)
        throw new Error(`${site} has no accent ramp`);
    return site;
}
const R = tokens.ramp;
const RATE_UNITS = new Set(["percent", "rate", "index", "gbp", "pence"]);
/**
 * The ramp steps for a number of classes, spread across the seven so the ends always show.
 * With a site whose skin carries an accent ramp (0.6.4: UK Council Tax and UK Councils),
 * the steps come from that ramp; with any other site, or none, from the estate ramp.
 */
export function rampFor(classes, site) {
    const all = (site ? skin(site).ramp?.sequential : undefined) ?? R.sequential;
    if (classes < 4 || classes > all.length)
        throw new Error(`a map takes 4 to ${all.length} classes, not ${classes}`);
    return Array.from({ length: classes }, (_, i) => all[Math.round((i * (all.length - 1)) / (classes - 1))]);
}
/**
 * A path at whole units, thinned for quiet fill: within each ring a point closer than `step`
 * units (by the larger of its two moves) to the last point kept is dropped, and a ring left
 * with under three points is dropped whole.
 */
export function wholeUnits(d, step = 1) {
    return d.split(/(?=M)/).map((ring) => {
        const pts = [...ring.matchAll(/(-?\d+),(-?\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
        const kept = [];
        for (const p of pts) {
            const q = kept[kept.length - 1];
            if (!q || Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) >= step)
                kept.push(p);
        }
        return kept.length < 3 ? "" : `M${kept.map((p) => `${p[0]},${p[1]}`).join("L")}Z`;
    }).join("");
}
/** The figure set a plain locator reads its title slots from: the one passed or registered, else an empty one. */
function plainSet(explicit) {
    try {
        return currentFigures(explicit);
    }
    catch {
        return defineFigures({});
    }
}
function drawLocatorMap(o) {
    const values = o.values ?? {};
    // A plain locator (0.10.1): no values, so no classes and no figure set required.
    const plainMap = Object.keys(values).length === 0;
    const set = plainMap ? plainSet(o.set) : currentFigures(o.set);
    if (!o.boundaryCredit)
        throw new Error("a map needs the boundary licence line in boundaryCredit");
    // British National Grid (0.10.0, Tom's decision 1): grid metres as given, longitude and
    // latitude projected onto the grid; rings are rewound only for d3's spherical paths.
    const areas = prepare(o.areas);
    const focus = areas.find((a) => a.properties.code === o.focus);
    if (!focus)
        throw new Error(`${o.focus}: the focus is not among the areas`);
    if (!plainMap && !o.breaks)
        throw new Error("a map with values needs its class breaks");
    const breaks = plainMap ? [] : o.breaks;
    if (breaks.some((b, i) => i > 0 && b <= breaks[i - 1]))
        throw new Error("breaks must rise");
    const ramp = plainMap ? [] : rampFor(breaks.length + 1, rampSite(o.ramp, o.site));
    const keys = Object.values(values);
    const figs = Object.fromEntries(Object.entries(values).map(([code, k]) => [code, set.value(k)]));
    const unit = figs[o.focus]?.unit ?? Object.values(figs)[0]?.unit;
    for (const [code, f] of Object.entries(figs)) {
        if (!RATE_UNITS.has(f.unit))
            throw new Error(`${values[code]}: a map shades rates, never counts; this figure is a ${f.unit}`);
        if (f.unit !== unit)
            throw new Error(`${values[code]}: every area on one map must share a unit`);
        if (!areas.some((a) => a.properties.code === code))
            throw new Error(`${values[code]}: area ${code} is not among the areas`);
    }
    // Context areas (0.10.1): the same coordinates as the areas, none of the areas themselves.
    const drawnCodes = new Set(areas.map((a) => a.properties.code));
    const contextAll = o.context?.length ? prepare(o.context.filter((a) => !drawnCodes.has(a.properties.code))) : [];
    if (contextAll.length && isGrid(contextAll) !== isGrid(areas))
        throw new Error("context areas must share the areas' coordinates: grid metres, or longitude and latitude");
    const classOf = (v) => breaks.filter((b) => v >= b).length;
    for (const other of o.lockAcross ?? [])
        for (const [code, k] of Object.entries(other)) {
            const f = set.value(k);
            if (f.unit !== unit)
                throw new Error(`${k}: every edition a map is locked across must share its unit`);
            if (!areas.some((a) => a.properties.code === code))
                throw new Error(`${k}: area ${code} is not among the areas`);
        }
    const caption = plainMap ? o.boundaryCredit : `${set.caption(keys)} ${o.boundaryCredit}`;
    const fr = frame({ ...o, set }, caption, 0, undefined, keys.map(k => set.get(k)));
    const { canvas, tpl, bg } = fr;
    const font = tpl.font;
    const fmt = (v) => formatValue(v, unit ?? "rate", Number.isInteger(v) ? 0 : 1);
    const labels = ramp.map((_, i) => (i === 0 ? `under ${fmt(breaks[0])}` : i === ramp.length - 1 ? `${fmt(breaks[i - 1])} and over` : `${fmt(breaks[i - 1])} to under ${fmt(breaks[i])}`));
    const hasNa = !plainMap && areas.some((a) => !figs[a.properties.code]);
    const keyRows = ramp.length + (hasNa ? 1 : 0) + 1;
    // The key goes beside the map on a wide card and below it otherwise, in two columns on
    // a portrait card. Its rows are compact: a swatch and its range.
    const beside = tpl.card && tpl.keyBeside;
    const rowH = font.label * 1.35, sw = font.label * 0.85;
    const keyCols = tpl.card ? 2 : 1;
    // A plain locator's key is the place's own row alone, with no heading.
    const keyH = (plainMap ? 0 : font.axis + 10) + Math.ceil(keyRows / keyCols) * rowH;
    const keyW = beside ? Math.min(460, fr.plot.w * 0.42) : 0;
    // Room under the key for the neighbours that get no plate: a line or two of names.
    const restH = font.label * 1.3 * 2 + 12;
    const P = {
        x: fr.plot.x, y: fr.plot.y,
        w: fr.plot.w - (keyW ? keyW + 24 : 0),
        h: tpl.H ? fr.plot.h - (beside ? 0 : keyH + 20 + restH) : Math.round(fr.plot.w * 0.8)
    };
    // Where the map sits (0.10.0, Tom's decision 2): an inline drawing on the page surface, its
    // classes the site's --map-1 to --map-7 in each scheme; a card keeps the estate ground band,
    // as UKD draws every map, with the ramp drawn for it. The projection fits the place itself
    // with a margin, as UKD's focus frames do, so a large neighbour cannot shrink it to a
    // corner; neighbours run to the panel edge and are cut there.
    const surface = !tpl.card;
    const steps = plainMap ? [] : rampSteps(ramp.length, tokens.map.steps);
    // A plain locator's two fills: the place in a strong step of the site's ramp, a neighbour in
    // the lightest. Context areas take a fill quieter than no figure: bg-subtle on the page, the
    // ramp's context tone on a card's ground.
    const seq = R.sequential;
    const pal = surface
        ? { fill: (cls) => canvas.paint({ fill: cls === null ? "map-na" : `map-${steps[cls] + 1}` }), edge: canvas.paint({ stroke: bg }), ground: bg, ink: "text", muted: "text-muted",
            plain: (isFocus) => canvas.paint({ fill: isFocus ? "map-5" : "map-1" }), context: canvas.paint({ fill: "bg-subtle" }) }
        : { fill: (cls) => `fill="${cls === null ? R.na : ramp[cls]}"`, edge: `stroke="${R.ground}"`, ground: R.ground, ink: R.ink, muted: R.muted,
            plain: (isFocus) => `fill="${isFocus ? seq[5] : seq[1]}"`, context: `fill="${R.context}"` };
    const paintFill = (c) => (c.startsWith("#") ? `fill="${c}"` : canvas.paint({ fill: c }));
    const paintStroke = (c) => (c.startsWith("#") ? `stroke="${c}"` : canvas.paint({ stroke: c }));
    if (!surface)
        canvas.rect(P.x, P.y, P.w, P.h, R.ground, `rx="${tokens.radius["radius-sm"].replace("px", "")}"`);
    // Plate sizes depend on text only, so they are known before the projection. Locked
    // across editions: a plate is as wide as the widest value it holds in any of them.
    const valueOf = (code) => (plainMap ? "" : figs[code] ? set.show(values[code]) : "no figure");
    const valuesIn = (code) => [valueOf(code), ...(o.lockAcross ?? []).map((m) => (m[code] ? set.show(m[code]) : "no figure"))];
    const plate = (a) => {
        const code = a.properties.code, isFocus = code === o.focus;
        const ns = isFocus ? font.label : font.axis, vs = isFocus ? font.value : font.label;
        const nameFamily = isFocus ? "display" : "sans";
        const pad = Math.round(ns * 0.4);
        const w = Math.max(textWidth(a.properties.name, ns, nameFamily, 600), plainMap ? 0 : lockedWidth(valuesIn(code), (s) => textWidth(s, vs, "sans", 600))) + 2 * pad;
        // A plain locator's plate holds the name alone.
        const h = plainMap ? ns + pad * 2 : ns + vs + pad * 2 + 4;
        return { a, code, isFocus, ns, vs, nameFamily, pad, w, h };
    };
    const gap = 6;
    /** The projection, the plates and any gutter labels for a map fitted inside M. Draws nothing. */
    const layoutIn = (M, sides) => {
        // All the areas fill the panel, unless that leaves the place under a third of it either
        // way; then the projection fits the place with UKD's margins and the neighbours are cut.
        const pad = Math.max(12, M.w * 0.03);
        let proj = gridProjection(areas, [[M.x + pad, M.y + pad], [M.x + M.w - pad, M.y + M.h - pad]]);
        const [[fx0, fy0], [fx1, fy1]] = geoPath(proj).bounds(focus);
        if ((fx1 - fx0) / M.w < 1 / 3 && (fy1 - fy0) / M.h < 1 / 3) {
            const inset = tpl.key === "inline" ? [0.2, 0.17] : [0.26, 0.2];
            proj = gridProjection(areas, [[M.x + M.w * inset[0], M.y + M.h * inset[1]], [M.x + M.w * (1 - inset[0]), M.y + M.h * (1 - inset[1])]], focus);
        }
        const cands = areas.map((a) => ({ ...plate(a), pole: pole(a, proj, P) }));
        cands.sort((p, q) => Number(q.isFocus) - Number(p.isFocus) || q.pole.r - p.pole.r);
        const { placed, unplaced: missed } = placePlates(cands.map((c) => ({
            item: c, w: c.w, h: c.h, anchor: { x: c.pole.x, y: c.pole.y }, r: c.pole.r,
            eligible: c.isFocus || c.pole.r >= Math.min(c.w, c.h) * 0.3,
            always: c.isFocus,
            // A plate may cross a boundary, never leave its own area: its centre stays inside.
            fits: (x, y) => c.pole.inside(x + c.w / 2, y + c.h / 2)
        })), { panel: M, gap, inset: 6 });
        const gutter = [];
        if (sides && missed.length) {
            // Each neighbour with no plate goes to the gutter on its side, its leader starting on
            // a part of its area no plate covers. A leader may cross areas, never a plate or
            // another leader: a label whose leader would is named under the key instead.
            const covered = (x, y) => placed.some((q) => x + 6 > q.x && x < q.x + q.w + 6 && y + 6 > q.y && y < q.y + q.h + 6);
            const items = missed.map((c) => ({ item: c, w: c.w, h: c.h, anchor: leaderAnchor({ x: c.pole.x, y: c.pole.y }, c.pole.bounds, c.pole.inside, covered) }));
            const laid = gutterLabels(items, { panel: P, gap, minY: P.y + 6, maxY: P.y + P.h - 6, inset: 8, only: sides === 1 ? "R" : undefined });
            const boxes = placed.map((q) => ({ x: q.x, y: q.y, w: q.w, h: q.h }));
            const hit = (b) => b.x < P.x + 6 || b.y < P.y + 6 || b.x + b.w > P.x + P.w - 6 || b.y + b.h > P.y + P.h - 6 ||
                boxes.some((q) => b.x < q.x + q.w + gap && b.x + b.w + gap > q.x && b.y < q.y + q.h + gap && b.y + b.h + gap > q.y);
            for (const g of laid) {
                const box = { x: g.x - g.w / 2, y: g.y - g.h / 2, w: g.w, h: g.h };
                const a = g.anchor, b = { x: g.side === "L" ? box.x + box.w : box.x, y: g.y };
                if (hit(box) || boxes.some((q) => segmentHitsBox(a, b, q, 2)) || gutter.some((l) => segmentsCross(a, b, l.a, l.b)))
                    continue;
                boxes.push(box);
                gutter.push({ item: g.item, side: g.side, box, a, b });
            }
        }
        const inGutter = new Set(gutter.map((g) => g.item.code));
        return { proj, placed, gutter, unplaced: missed.map((c) => c.code).filter((code) => !inGutter.has(code)) };
    };
    // Gutter mode keeps a gutter either side for the labels, as UKD's group maps do, and fits
    // the map between them; where two would leave the map under half the panel, one gutter
    // on the right. It is used only when it names more areas on the map than the plain
    // layout, which is otherwise drawn exactly as without the option.
    const plain = layoutIn(P, 0);
    let L = plain;
    if (o.neighbourLabels === "gutter" && plain.unplaced.length) {
        // As wide as the widest plate that missed the map, and a margin either side.
        const gutterW = Math.max(0, ...areas.filter((a) => plain.unplaced.includes(a.properties.code)).map((a) => plate(a).w)) + 16;
        const sides = P.w - 2 * gutterW >= P.w * 0.5 ? 2 : P.w - gutterW >= P.w * 0.5 ? 1 : 0;
        if (sides) {
            const M = sides === 2 ? { x: P.x + gutterW, y: P.y, w: P.w - 2 * gutterW, h: P.h } : { x: P.x, y: P.y, w: P.w - gutterW, h: P.h };
            const withGutters = layoutIn(M, sides);
            if (withGutters.unplaced.length < plain.unplaced.length)
                L = withGutters;
        }
    }
    const path = geoPath(L.proj).digits(1);
    if (o.id !== undefined && !/^[A-Za-z][A-Za-z0-9_-]*$/.test(o.id))
        throw new Error("a LocatorMap id uses letters, digits, underscores and hyphens, starting with a letter");
    const idKey = esc(o.id ?? o.focus);
    const clipId = `ek-clip-${idKey}-${tpl.key}`;
    // Geometry once (0.9.1), as AreaMap: the pair's desk drawing defines each area's path once
    // and both drawings place it with <use>, the phone through one transform.
    const share = shareOf(o);
    if (share?.role === "define")
        share.projection = { scale: L.proj.scale(), translate: L.proj.translate() };
    const placedAt = share?.role === "use" ? shareTransform(share.from, L.proj) : undefined;
    const geoId = (i) => `ek-geo-${idKey}-${i}`;
    // The context areas (0.10.1), drawn by each drawing for itself: only those that reach its
    // panel, each clipped to the panel and written in whole units, since they are quiet fill
    // behind the map. Not shared across the pair: clipped, two small copies weigh less than one
    // whole one (UK Council Tax's Buckinghamshire page drew 185 whole shapes, 75,619 bytes gzip).
    let contextPaths = [];
    if (contextAll.length) {
        const box = [[P.x - 2, P.y - 2], [P.x + P.w + 2, P.y + P.h + 2]];
        const bounds = geoPath(L.proj);
        const near = contextAll.filter((a) => {
            const [[x0, y0], [x1, y1]] = bounds.bounds(a);
            return x1 >= box[0][0] && x0 <= box[1][0] && y1 >= box[0][1] && y0 <= box[1][1];
        });
        L.proj.clipExtent(box);
        const clipped = geoPath(L.proj).digits(0);
        // Points closer than about a 144th of the panel's width are dropped: 5 units on the desk
        // drawing, 2 on the phone's, too small to see in a quiet fill.
        const step = Math.max(4, Math.round(P.w / 96));
        contextPaths = near.map((a) => ({ code: a.properties.code, d: wholeUnits(clipped(a) ?? "", step) })).filter((c) => c.d);
        L.proj.clipExtent(null);
    }
    canvas.mark("focus outline", pal.ink, [pal.ground]);
    // An area with no figure is one quiet fill (0.10.0), never a stripe: the standard keeps a
    // hatch for a second variable only.
    const shared = share?.role === "define"
        ? areas.map((a, i) => `<path id="${geoId(i)}" d="${path(a) ?? ""}" vector-effect="non-scaling-stroke"/>`).join("")
        : "";
    canvas.add(`<defs><clipPath id="${clipId}"><rect x="${n2(P.x)}" y="${n2(P.y)}" width="${n2(P.w)}" height="${n2(P.h)}" rx="${tokens.radius["radius-sm"].replace("px", "")}"/></clipPath>${shared}</defs>`);
    canvas.add(`<g class="ek-map" clip-path="url(#${clipId})">`);
    // Context first, under the areas, in this drawing's own units: one group, hidden from
    // assistive technology, no titles.
    if (contextPaths.length) {
        canvas.add(`<g class="ek-context" aria-hidden="true" ${pal.context} ${pal.edge} stroke-width="2" stroke-linejoin="round">`);
        for (const c of contextPaths)
            canvas.add(`<path d="${c.d}" data-ek-context="${esc(c.code)}"/>`);
        canvas.add(`</g>`);
    }
    if (placedAt)
        canvas.add(`<g ${placedAt.attr}>`);
    for (const [i, a] of areas.entries()) {
        const code = a.properties.code;
        const f = figs[code];
        const shape = share ? `use href="#${geoId(i)}"` : `path d="${path(a) ?? ""}"`;
        const fill = plainMap ? pal.plain(code === o.focus) : pal.fill(f ? classOf(f.value) : null);
        const data = plainMap ? "" : f ? ` data-ek-class="${classOf(f.value)}"` : ' data-ek-na=""';
        const name = plainMap ? a.properties.name : `${a.properties.name}: ${f ? set.show(values[code]) : "no figure"}`;
        canvas.add(`<${shape} ${fill} ${pal.edge} stroke-width="2" stroke-linejoin="round" data-ek-area="${esc(code)}"${data}><title>${esc(name)}</title></${share ? "use" : "path"}>`);
    }
    const fi = areas.indexOf(focus);
    const outline = share ? `use href="#${geoId(fi)}"` : `path d="${path(focus) ?? ""}"`;
    canvas.add(`<${outline} fill="none" ${pal.edge} stroke-width="7" stroke-linejoin="round"/><${outline} fill="none" ${paintStroke(pal.ink)} stroke-width="3.5" stroke-linejoin="round" data-ek-focus="${esc(o.focus)}"/>`);
    if (placedAt)
        canvas.add(`</g>`);
    canvas.add(`</g>`);
    const drawPlate = (c, x, y, extra = "") => {
        canvas.add(`<rect x="${n2(x)}" y="${n2(y)}" width="${n2(c.w)}" height="${n2(c.h)}" rx="4" ${paintFill(pal.ground)} fill-opacity="0.92"${c.isFocus ? ` ${paintStroke(pal.ink)} stroke-width="1.5"` : ""} data-ek-plate="${esc(c.code)}"${extra}/>`);
        canvas.text(x + c.pad, y + c.pad + c.ns * 0.85, c.a.properties.name, { size: c.ns, weight: 600, family: c.nameFamily, fill: pal.ink, bg: pal.ground });
        if (!plainMap)
            canvas.text(x + c.pad, y + c.pad + 4 + c.ns + c.vs * 0.85, valueOf(c.code), { size: c.vs, weight: 600, fill: c.isFocus ? pal.ink : pal.muted, bg: pal.ground, tabular: true });
    };
    for (const p of L.placed)
        drawPlate(p.item, p.x, p.y);
    if (L.gutter.length)
        canvas.mark("gutter leader", pal.muted, [pal.ground]);
    for (const g of L.gutter) {
        // The leader registers its segment, so no text may sit across it.
        polylineObstacles(canvas, `the leader for ${g.item.a.properties.name}`, [g.a, g.b], 1.25);
        canvas.add(`<g class="ek-gutter" data-ek-side="${g.side}"><line x1="${n2(g.a.x)}" y1="${n2(g.a.y)}" x2="${n2(g.b.x)}" y2="${n2(g.b.y)}" ${paintStroke(pal.muted)} stroke-width="1.25" data-ek-leader="${esc(g.item.code)}"/><circle cx="${n2(g.a.x)}" cy="${n2(g.a.y)}" r="2.5" ${paintFill(pal.ink)}/>`);
        drawPlate(g.item, g.box.x, g.box.y, ` data-ek-gutter="${g.side}"`);
        canvas.add(`</g>`);
    }
    const unplaced = L.unplaced;
    // The key: one swatch per class with its range, then no figure, then the place.
    const keyX0 = beside ? P.x + P.w + 24 : P.x;
    const keyY0 = beside ? P.y : P.y + P.h + 20;
    const colW = (beside ? keyW : fr.plot.w) / keyCols;
    // Swatches carry a thin edge, so the darkest class still shows as a square on a dark page.
    const edge = ` ${canvas.paint({ stroke: "border-strong" })} stroke-width="1"`;
    const firstFig = figs[o.focus] ?? Object.values(figs)[0];
    // Key words stay on one line, cut with an ellipsis if longer (0.9.1); the table keeps every word.
    const oneLine = (s, w, size, weight = 400) => wrapLabel(s, w, size, "sans", weight, 1)[0] ?? "";
    if (!plainMap)
        canvas.text(keyX0, keyY0 + font.axis, oneLine((firstFig?.name ?? firstFig?.label ?? "").trim(), beside ? keyW : fr.plot.w, font.axis, 600), { size: font.axis, weight: 600, fill: "text-muted", bg });
    const rowsIn = [
        ...ramp.map((_, i) => [pal.fill(i), labels[i], edge]).reverse(),
        ...(hasNa ? [[pal.fill(null), "No figure", edge]] : []),
        [plainMap ? pal.plain(true) : 'fill="none"', focus.properties.name, ` ${canvas.paint({ stroke: "text" })} stroke-width="2.5"`]
    ];
    const perCol = Math.ceil(rowsIn.length / keyCols);
    rowsIn.forEach(([fill, text, stroke], i) => {
        const kx = keyX0 + Math.floor(i / perCol) * colW, ky = keyY0 + (plainMap ? 0 : font.axis + 10) + (i % perCol) * rowH;
        canvas.add(`<rect x="${n2(kx)}" y="${n2(ky + (rowH - sw) / 2)}" width="${n2(sw)}" height="${n2(sw)}" rx="2" ${fill}${stroke}/>`);
        canvas.obstacle(`the key swatch for ${text}`, { x: kx, y: ky + (rowH - sw) / 2, w: sw, h: sw });
        canvas.text(kx + sw + 10, ky + rowH / 2, oneLine(text, colW - sw - 14, font.label), { size: font.label, fill: "text", bg, baseline: "middle" });
    });
    let ky = keyY0 + keyH;
    // Neighbours with no plate, by name and value, so none is left unnamed.
    const rest = unplaced.map((c) => areas.find((a) => a.properties.code === c)).sort((p, q) => p.properties.name.localeCompare(q.properties.name));
    if (rest.length) {
        const line = `Not labelled on the map: ${rest.map((a) => (plainMap ? a.properties.name : `${a.properties.name} ${figs[a.properties.code] ? valueOf(a.properties.code) : "(no figure)"}`)).join(", ")}.`;
        ky = canvas.para(keyX0, ky + 6, line, beside ? keyW : fr.plot.w, { size: font.label, fill: "text-muted", bg, lineHeight: 1.3, cls: "ek-unlabelled" });
    }
    if (tpl.H && ky > fr.plot.y + fr.plot.h + 4)
        throw new Error(`${o.focus}/${tpl.key}: the key and the unlabelled neighbours run past the map's space`);
    fr.close(Math.max(P.y + P.h, ky));
    const fv = figs[o.focus];
    const alt = o.alt ?? (plainMap
        ? `Map of ${focus.properties.name} and ${areas.length - 1} neighbouring areas, showing where it is.${fr.title ? " " + fr.title : ""}`
        : `Map of ${focus.properties.name} and ${areas.length - 1} neighbouring areas, shaded by ${(fv?.label ?? "the figure").toLowerCase()} in ${ramp.length} classes. ${focus.properties.name}: ${fv ? set.show(values[o.focus]) : "no figure"}.${fr.title ? " " + fr.title : ""}`);
    const svg = canvas.finish(`LocatorMap ${o.focus} ${tpl.key}`, alt);
    const named = (a) => a.properties.name + (a.properties.code === o.focus ? " (this place)" : "");
    // A plain locator's table names the place first, then its neighbours A to Z.
    const rows = plainMap
        ? [focus, ...areas.filter((a) => a !== focus).sort((p, q) => p.properties.name.localeCompare(q.properties.name))].map((a) => [named(a)])
        : areas
            .map((a) => ({ a, f: figs[a.properties.code] }))
            .sort((p, q) => (q.f?.value ?? -Infinity) - (p.f?.value ?? -Infinity))
            .map(({ a, f }) => [named(a), f ? set.show(values[a.properties.code]) : "no figure"]);
    const table = tableTwin({ caption: fr.title ?? (plainMap ? `Where ${focus.properties.name} is` : fv?.label ?? "Map"), head: plainMap ? ["Area"] : ["Area", fv?.name ?? "Figure"], rows, source: caption });
    if (fr.sourceOutput?.sourceHtml !== undefined && o.sourceFormat)
        fr.sourceOutput.sourceHtml += ` ${esc(o.boundaryCredit)}`;
    return { ...fr.sourceOutput, svg, table, alt, caption, title: fr.title, width: canvas.W, height: canvas.H };
}
/** LocatorMap, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
// The pair writes each area's shape once (0.9.1): the desk drawing defines it, both place it.
export const locatorMap = paired("LocatorMap", drawLocatorMap, { share: true });
