// d3-geo is spherical: exterior rings clockwise in lon/lat, holes anticlockwise
// (ukdemographics src/lib/map/geo.ts, after ukelections src/lib/geoRewind.ts).
function clockwise(ring) {
    let a = 0;
    for (let i = 0; i < ring.length; i++) {
        const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
        a += x1 * y2 - x2 * y1;
    }
    return a < 0;
}
const rewindRings = (rings) => rings.map((r, i) => (clockwise(r) === (i === 0) ? r : [...r].reverse()));
export function rewind(f) {
    const g = f.geometry;
    return { ...f, geometry: g.type === "Polygon" ? { type: "Polygon", coordinates: rewindRings(g.coordinates) } : { type: "MultiPolygon", coordinates: g.coordinates.map(rewindRings) } };
}
export function pole(a, proj, P) {
    const polys = a.geometry.type === "Polygon" ? [a.geometry.coordinates] : a.geometry.coordinates;
    const rings = polys.flat().map((r) => r.map((c) => proj(c)));
    const inside = (x, y) => {
        let c = false;
        for (const r of rings)
            for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
                const [xi, yi] = r[i], [xj, yj] = r[j];
                if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
                    c = !c;
            }
        return c;
    };
    const edge = (x, y) => {
        let m = Math.min(x - P.x, P.x + P.w - x, y - P.y, P.y + P.h - y);
        for (const r of rings)
            for (let i = 0; i < r.length - 1; i++) {
                const [ax, ay] = r[i], [bx, by] = r[i + 1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
                const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
                m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy));
            }
        return m;
    };
    const pts = rings.flat();
    const bx0 = Math.min(...pts.map((p) => p[0])), by0 = Math.min(...pts.map((p) => p[1]));
    const bounds = { x: bx0, y: by0, w: Math.max(...pts.map((p) => p[0])) - bx0, h: Math.max(...pts.map((p) => p[1])) - by0 };
    let [x0, x1] = [Math.max(P.x, Math.min(...pts.map((p) => p[0]))), Math.min(P.x + P.w, Math.max(...pts.map((p) => p[0])))];
    let [y0, y1] = [Math.max(P.y, Math.min(...pts.map((p) => p[1]))), Math.min(P.y + P.h, Math.max(...pts.map((p) => p[1])))];
    let best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: 0 };
    if (x1 <= x0 || y1 <= y0)
        return { ...best, inside, bounds };
    for (let pass = 0; pass < 4; pass++) {
        const step = Math.max(x1 - x0, y1 - y0) / 36;
        for (let x = x0; x <= x1; x += step)
            for (let y = y0; y <= y1; y += step) {
                if (!inside(x, y))
                    continue;
                const r = edge(x, y);
                if (r > best.r)
                    best = { x, y, r };
            }
        const sp = step * 2;
        [x0, x1, y0, y1] = [best.x - sp, best.x + sp, best.y - sp, best.y + sp];
    }
    return { ...best, inside, bounds };
}
/** Decodes one object of a topology into features (after the prototype's lib/geo.mjs). */
export function topoFeatures(topo, object = "areas") {
    const { scale = [1, 1], translate = [0, 0] } = topo.transform ?? {};
    const arcs = topo.arcs.map((arc) => {
        let x = 0, y = 0;
        return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; });
    });
    const ring = (ids) => {
        const pts = [];
        for (const id of ids) {
            const a = id < 0 ? [...arcs[~id]].reverse() : arcs[id];
            pts.push(...(pts.length ? a.slice(1) : a));
        }
        return pts;
    };
    const obj = topo.objects[object];
    if (!obj)
        throw new Error(`the topology has no object "${object}"`);
    return obj.geometries.map((g) => ({
        type: "Feature",
        properties: { code: g.properties.code, name: g.properties.name },
        geometry: g.type === "Polygon"
            ? { type: "Polygon", coordinates: g.arcs.map(ring) }
            : { type: "MultiPolygon", coordinates: g.arcs.map((p) => p.map(ring)) }
    }));
}
const coordsOf = (f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat(2);
/** True when features are in projected metres (the registry's British National Grid), not longitude and latitude. */
export function isGrid(features) {
    for (const f of features)
        for (const [x, y] of coordsOf(f))
            if (Math.abs(x) > 360 || Math.abs(y) > 90)
                return true;
    return false;
}
/** The bounding box of features in their own coordinates: [x0, y0, x1, y1]. */
export function bbox(features) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const f of features)
        for (const [x, y] of coordsOf(f)) {
            x0 = Math.min(x0, x);
            y0 = Math.min(y0, y);
            x1 = Math.max(x1, x);
            y1 = Math.max(y1, y);
        }
    return [x0, y0, x1, y1];
}
/** Moves a feature by dx, dy in its own coordinates: Shetland's framed box east of the Moray Firth. */
export function shift(f, dx, dy) {
    const mv = (r) => r.map(([x, y]) => [x + dx, y + dy]);
    const g = f.geometry;
    return { ...f, geometry: g.type === "Polygon" ? { type: "Polygon", coordinates: g.coordinates.map(mv) } : { type: "MultiPolygon", coordinates: g.coordinates.map((p) => p.map(mv)) } };
}
/** Rings are rewound for d3-geo's spherical paths only: planar grid geometry is drawn as it is. */
export const prepare = (features) => (isGrid(features) ? features : features.map(rewind));
/**
 * Fisher's exact natural breaks (the problem Jenks's method approximates), by dynamic
 * programming over the sorted values. Returns k minus 1 inner breaks, each the lowest value
 * of its upper class, so a value at a break belongs to the class above, as the registry's
 * fixed breaks do. docs/maps/STANDARD.md section 5, rule 2.
 */
export function fisherBreaks(values, k) {
    if (!Number.isInteger(k) || k < 2)
        throw new Error("natural breaks need two or more classes");
    if (values.some((v) => !Number.isFinite(v)))
        throw new Error("natural breaks need finite values");
    const v = [...values].sort((a, b) => a - b), n = v.length;
    const distinct = [...new Set(v)];
    if (distinct.length < k)
        throw new Error(`${k} classes need at least ${k} distinct values; these have ${distinct.length}`);
    const pre = [0], pre2 = [0];
    for (const x of v) {
        pre.push(pre[pre.length - 1] + x);
        pre2.push(pre2[pre2.length - 1] + x * x);
    }
    const ssd = (i, j) => { const s = pre[j + 1] - pre[i], s2 = pre2[j + 1] - pre2[i]; return s2 - (s * s) / (j - i + 1); };
    const cost = Array.from({ length: k }, () => new Array(n).fill(Infinity));
    const from = Array.from({ length: k }, () => new Array(n).fill(0));
    for (let j = 0; j < n; j++)
        cost[0][j] = ssd(0, j);
    // A class may not start inside a run of equal values: a break between two equal values
    // could not be stated as "under b" and "b and over".
    for (let c = 1; c < k; c++)
        for (let j = c; j < n; j++)
            for (let i = c; i <= j; i++) {
                if (v[i] === v[i - 1])
                    continue;
                const t = cost[c - 1][i - 1] + ssd(i, j);
                if (t < cost[c][j]) {
                    cost[c][j] = t;
                    from[c][j] = i;
                }
            }
    const starts = [];
    for (let c = k - 1, j = n - 1; c > 0; c--) {
        const i = from[c][j];
        starts.unshift(v[i]);
        j = i - 1;
    }
    return starts;
}
/** The class of a value: how many breaks it is at or above. Null stays null, its own class. */
export function classify(value, breaks) {
    return value === null ? null : breaks.filter((b) => value >= b).length;
}
/**
 * Natural breaks rounded to readable numbers (STANDARD.md section 5, rule 3): under 20 to the
 * nearest 0.5, 20 and over to the nearest 5, taking the largest readable value at or below the
 * raw break that still sits above the value below it, else the nearest. Returns the breaks and
 * how many values the rounding moved to another class, which the key's method line states.
 */
export function readableBreaks(values, raw) {
    const v = [...values].sort((a, b) => a - b);
    const step = (b) => (Math.abs(b) < 20 ? 0.5 : 5);
    const breaks = raw.map((b) => {
        const below = v.filter((x) => x < b);
        const under = below.length ? below[below.length - 1] : -Infinity;
        const s = step(b), hi = Math.floor((b + 1e-9) / s) * s;
        return +(hi > under ? hi : Math.round(b / s) * s).toFixed(2);
    });
    for (let i = 1; i < breaks.length; i++)
        if (breaks[i] <= breaks[i - 1])
            throw new Error("readable rounding joined two breaks; use fewer classes");
    const moved = v.filter((x) => classify(x, breaks) !== classify(x, raw)).length;
    return { breaks, moved };
}
/** The ramp steps a number of classes takes from the seven, spread so both ends always show. */
export function rampSteps(classes, steps = 7) {
    if (classes < 2 || classes > steps)
        throw new Error(`a map takes 2 to ${steps} classes, not ${classes}`);
    return Array.from({ length: classes }, (_, i) => Math.round((i * (steps - 1)) / (classes - 1)));
}
/**
 * The centre of each hex in a layout, in hex units: a pointy topped hex (rows, "-r" layouts)
 * is √3 wide and 2 tall, its rows 1.5 apart, every odd (or even) row shifted half a hex.
 * y grows downward, with Open Innovations' r rising northward. Flat topped ("-q") layouts are
 * the same turned a quarter.
 */
export function hexCentres(h) {
    const out = {};
    const W = Math.sqrt(3);
    for (const [code, { q, r }] of Object.entries(h.hexes)) {
        if (h.layout === "odd-r" || h.layout === "even-r") {
            const shift = (Math.abs(r) % 2 === 1) === (h.layout === "odd-r") ? W / 2 : 0;
            out[code] = { x: q * W + shift, y: -r * 1.5 };
        }
        else {
            const shift = (Math.abs(q) % 2 === 1) === (h.layout === "odd-q") ? W / 2 : 0;
            out[code] = { x: q * 1.5, y: -(r * W + shift) };
        }
    }
    return out;
}
/**
 * A d3 path of M, L and Z commands rewritten with relative steps to one decimal place
 * (0.10.0): the same shape, rounded on the absolute grid so no error builds along a ring,
 * at about two thirds of the bytes. Moves stay absolute, so every ring starts where d3 put it.
 */
export function relativePath(d) {
    const out = [];
    const num = (v) => { const s = (Math.round(v * 10) / 10).toString(); return s.replace(/^(-?)0\./, "$1."); };
    const join = (vals) => vals.map(num).reduce((acc, s, i) => acc + (i && !s.startsWith("-") ? " " : "") + s, "");
    let cx = 0, cy = 0, last = "";
    for (const [, cmd, args] of d.matchAll(/([MLZ])([^MLZ]*)/gi)) {
        const nums = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
        if (cmd === "Z" || cmd === "z") {
            out.push("z");
            last = "z";
            continue;
        }
        for (let i = 0; i < nums.length; i += 2) {
            const x = Math.round(nums[i] * 10) / 10, y = Math.round(nums[i + 1] * 10) / 10;
            if (cmd === "M" && i === 0) {
                out.push(`M${join([x, y])}`);
                last = "M";
            }
            else {
                const dx = x - cx, dy = y - cy;
                if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) {
                    cx = x;
                    cy = y;
                    continue;
                }
                const pair = join([dx, dy]);
                out.push(last === "l" ? (pair.startsWith("-") ? pair : ` ${pair}`) : `l${pair}`);
                last = "l";
            }
            cx = x;
            cy = y;
        }
    }
    return out.join("");
}
