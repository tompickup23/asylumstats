import { inOrder, placings } from "./rank.js";
import { slug } from "./format.js";
/** The English regions read with "the" ("the North West", "the East of England"); every other name stands alone. */
const THE = new Set(["North East", "North West", "East Midlands", "West Midlands", "South East", "South West", "East of England", "East"]);
export const withArticle = (v) => (THE.has(v) ? `the ${v}` : v);
export function scopesFor(data, decls, key = data.rankBy) {
    const out = [];
    const base = data.path;
    for (const d of decls) {
        if (d.kind === "all") {
            out.push({ id: "all", kind: "all", path: base, name: "", phrase: "", rows: data.rows, ranksWithin: true });
        }
        else if (d.kind === "group") {
            const seg = d.segment ?? d.key;
            const values = [...new Set(data.rows.map((r) => r.groups?.[d.key]).filter((v) => !!v))].sort((a, b) => a.localeCompare(b, "en-GB"));
            for (const v of values) {
                if (d.only && !d.only.includes(v))
                    continue;
                const rows = data.rows.filter((r) => r.groups?.[d.key] === v);
                if (rows.length < (d.min ?? 2))
                    continue;
                const unit = d.units?.[v];
                if (d.units && !unit)
                    throw new Error(`group "${d.key}" gives units but none for "${v}"`);
                out.push({ id: `${seg}/${slug(v)}`, kind: "group", path: `${base}${seg}/${slug(v)}/`, name: v, phrase: unit ? "" : `in ${withArticle(v)}`, rows, ranksWithin: true, key: d.key, ...(unit ? { unit } : {}) });
            }
        }
        else if (d.kind === "peers") {
            const seg = d.segment ?? "peers";
            for (const s of d.sets) {
                const rows = data.rows.filter((r) => s.ids.includes(r.id));
                const missing = s.ids.filter((id) => !rows.some((r) => r.id === id));
                if (missing.length)
                    throw new Error(`peer set "${s.id}" names rows the league does not hold: ${missing.join(", ")}`);
                out.push({ id: `${seg}/${slug(s.id)}`, kind: "peers", path: `${base}${seg}/${slug(s.id)}/`, name: s.name, phrase: s.name, rows, ranksWithin: true, source: s.source });
            }
        }
        else if (d.kind === "near") {
            const seg = d.segment ?? "near";
            const p = placings(data, data.rows, key);
            const order = inOrder(data, data.rows, key, "best", p).filter((r) => p.get(r.id).rank !== null);
            const slugs = new Map();
            for (const r of data.rows)
                slugs.set(slug(r.name), (slugs.get(slug(r.name)) ?? 0) + 1);
            order.forEach((r, i) => {
                const s = slugs.get(slug(r.name)) > 1 ? `${slug(r.name)}-${slug(r.id)}` : slug(r.name);
                const rows = order.slice(Math.max(0, i - d.n), i + d.n + 1);
                out.push({ id: `${seg}/${s}`, kind: "near", path: `${base}${seg}/${s}/`, name: r.name, phrase: `ranked either side of ${r.name}`, rows, ranksWithin: false, focus: r.id });
            });
        }
    }
    const ids = new Set();
    for (const s of out) {
        if (ids.has(s.id))
            throw new Error(`two scopes share the address ${s.path}`);
        ids.add(s.id);
    }
    return out;
}
/** The scope's rows ranked: within the scope, or among the parent league for a near window. */
export function scopePlacings(data, scope, key = data.rankBy) {
    return placings(data, scope.ranksWithin ? scope.rows : data.rows, key);
}
