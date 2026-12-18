import { isMeasure } from "./types.js";
export const num = (c) => (typeof c === "number" && Number.isFinite(c) ? c : null);
export function column(data, key) {
    const c = data.columns.find((x) => x.key === key);
    if (!c)
        throw new Error(`league: no column "${key}"`);
    return c;
}
export const measures = (data) => data.columns.filter((c) => isMeasure(c.kind));
/** The words for a null cell: the row's reason code through the column's reasons, else "Not published". */
export function nullText(col, row) {
    const code = row.why?.[col.key];
    if (code && col.nullReasons?.[code])
        return col.nullReasons[code];
    if (code && !col.nullReasons)
        return code;
    return "Not published";
}
const collator = new Intl.Collator("en-GB", { sensitivity: "base", numeric: true });
export const byName = (a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** Why a row is not ranked on a column, or undefined when it is. */
function unrankedWhy(col, row, cells) {
    const v = num(cells[col.key]);
    if (v === null)
        return nullText(col, row);
    if (col.rankFloor) {
        const of = num(cells[col.rankFloor.of]);
        if (of === null || of < col.rankFloor.min)
            return col.rankFloor.reason;
    }
    return undefined;
}
/**
 * Competition ranks of `rows` on one measure. `rows` is the league or one scope of it: a
 * rank is always among the rows given, which is what makes a scope its own league.
 */
export function placings(data, rows, key, edition = "now") {
    const col = column(data, key);
    if (!isMeasure(col.kind))
        throw new Error(`league: "${key}" is a ${col.kind} column and cannot be ranked`);
    const sign = col.better === "lower" ? 1 : -1;
    const out = new Map();
    const vals = [];
    for (const r of rows) {
        const cells = edition === "now" ? r.cells : r.prev;
        if (!cells) {
            out.set(r.id, { rank: null, level: 0, why: "Not in the previous edition" });
            continue;
        }
        const why = unrankedWhy(col, r, cells);
        if (why)
            out.set(r.id, { rank: null, level: 0, why });
        else
            vals.push({ id: r.id, v: num(cells[col.key]) });
    }
    vals.sort((a, b) => sign * (a.v - b.v));
    for (let i = 0; i < vals.length;) {
        let j = i;
        while (j < vals.length && vals[j].v === vals[i].v)
            j++;
        for (let k = i; k < j; k++)
            out.set(vals[k].id, { rank: i + 1, level: j - i - 1 });
        i = j;
    }
    return out;
}
/** How many rows are ranked on a measure. */
export const rankedCount = (p) => { let n = 0; for (const x of p.values())
    if (x.rank !== null)
        n++; return n; };
/**
 * Rows in league order on a measure: ranked rows by rank then name, then unranked rows by
 * name. `dir` "worst" reverses the ranked part only, so unranked rows stay last both ways.
 */
export function inOrder(data, rows, key, dir = "best", p = placings(data, rows, key)) {
    const ranked = rows.filter((r) => p.get(r.id).rank !== null);
    const rest = rows.filter((r) => p.get(r.id).rank === null).sort(byName);
    const s = dir === "best" ? 1 : -1;
    ranked.sort((a, b) => s * (p.get(a.id).rank - p.get(b.id).rank) || byName(a, b));
    return [...ranked, ...rest];
}
/**
 * Places moved since the previous edition, on one measure, among the same rows: positive is
 * up the league. Null when the league has no previous edition, the row was not in it, or it
 * is not ranked in either. Never implied: a league without `previous` gets no movement.
 */
export function movement(data, rows, key, now = placings(data, rows, key)) {
    const out = new Map();
    if (!data.previous) {
        for (const r of rows)
            out.set(r.id, null);
        return out;
    }
    const before = placings(data, rows.filter((r) => r.prev), key, "prev");
    for (const r of rows) {
        const a = now.get(r.id)?.rank ?? null, b = before.get(r.id)?.rank ?? null;
        out.set(r.id, a === null || b === null ? null : b - a);
    }
    return out;
}
/**
 * The rows of the first `n` places, ties included: when two rows share tenth place both are
 * in the top ten, so a "top 10" may hold eleven rows and says so. From the other end with
 * "worst", where a block of tied rows also counts whole.
 */
export function firstPlaces(data, rows, key, n, dir = "best") {
    const p = placings(data, rows, key);
    const total = rankedCount(p);
    const ordered = inOrder(data, rows, key, dir, p).filter((r) => p.get(r.id).rank !== null);
    if (dir === "best")
        return ordered.filter((r) => p.get(r.id).rank <= n);
    return ordered.filter((r) => {
        const pl = p.get(r.id);
        const fromEnd = total - (pl.rank + pl.level) + 1;
        return fromEnd <= n;
    });
}
/** The checks a build runs. Throws with every problem. */
export function assertLeague(data) {
    const errs = [];
    const ids = new Set();
    for (const r of data.rows) {
        if (ids.has(r.id))
            errs.push(`two rows share the id "${r.id}"`);
        ids.add(r.id);
        if (!r.name?.trim())
            errs.push(`row "${r.id}" has no name`);
    }
    if (!data.rows.length)
        errs.push("no rows");
    const keys = new Set(data.columns.map((c) => c.key));
    if (keys.size !== data.columns.length)
        errs.push("two columns share a key");
    if (!keys.has(data.rankBy))
        errs.push(`rankBy "${data.rankBy}" is not a column`);
    else if (!isMeasure(column(data, data.rankBy).kind))
        errs.push(`rankBy "${data.rankBy}" is not a measure`);
    for (const c of data.columns) {
        if (isMeasure(c.kind) && !c.noun)
            errs.push(`measure "${c.key}" has no noun for titles`);
        if (c.source && !data.sources.some((s) => s.id === c.source))
            errs.push(`column "${c.key}" names a source "${c.source}" the league does not hold`);
        if (c.rankFloor && !keys.has(c.rankFloor.of))
            errs.push(`column "${c.key}" has a floor on "${c.rankFloor.of}", which is not a column`);
        if (c.range) {
            if (!isMeasure(c.kind))
                errs.push(`column "${c.key}" has a range but is not a measure`);
            if (c.range === "league") { /* worked out from the rows (section 4.15) */ }
            else if (!(Number.isFinite(c.range.from) && Number.isFinite(c.range.to) && c.range.from < c.range.to))
                errs.push(`column "${c.key}": a range runs from a lower number to a higher one`);
            else
                for (const r of data.rows) {
                    const v = num(r.cells[c.key]);
                    if (v !== null && (v < c.range.from || v > c.range.to))
                        errs.push(`row "${r.id}" column "${c.key}": ${v} is outside the range ${c.range.from} to ${c.range.to}`);
                }
        }
        for (const r of data.rows) {
            const v = r.cells[c.key];
            if (v === undefined)
                errs.push(`row "${r.id}" has no cell for "${c.key}"; write null with a reason`);
            if (isMeasure(c.kind) && v !== null && v !== undefined && num(v) === null)
                errs.push(`row "${r.id}" column "${c.key}": "${v}" is not a number`);
            const code = r.why?.[c.key];
            if (code && c.nullReasons && !c.nullReasons[code])
                errs.push(`row "${r.id}" column "${c.key}": reason code "${code}" is not in the column's reasons`);
        }
    }
    if (!data.sources.length)
        errs.push("no source");
    for (const s of data.sources)
        if (!/^\d{4}-\d{2}(-\d{2})?$/.test(s.edition))
            errs.push(`source "${s.id}" has no edition date`);
    if (data.rows.some((r) => r.prev) && !data.previous)
        errs.push("rows carry prev but the league names no previous edition");
    for (const f of data.filters ?? [])
        if (!data.rows.some((r) => r.groups?.[f.key]))
            errs.push(`filter "${f.key}" has no values`);
    if (!data.path.startsWith("/") || !data.path.endsWith("/"))
        errs.push("path is an absolute path on the site ending in /");
    if (errs.length)
        throw new Error(`league "${data.id}":\n  ${errs.join("\n  ")}`);
}
/**
 * What a build should hear about but need not stop for (0.9.2): a measure drawn as bars from
 * zero whose figures sit so close together, far from zero, that every bar is about the same
 * length. Such a measure wants `range: "league"` (docs/LEAGUE-TABLE.md section 4.15).
 */
export function leagueWarnings(data) {
    const out = [];
    for (const c of data.columns) {
        if (!isMeasure(c.kind) || c.range)
            continue;
        const vs = data.rows.map((r) => num(r.cells[c.key])).filter((v) => v !== null);
        if (vs.length < 2)
            continue;
        const lo = Math.min(...vs), hi = Math.max(...vs);
        // The gap between the lowest and highest is under a quarter of the highest.
        if (lo > 0 && lo / hi > 0.75)
            out.push(`league "${data.id}" column "${c.key}": every figure lies between ${lo} and ${hi}, so bars from zero all look alike; consider range: "league" (docs/LEAGUE-TABLE.md section 4.15)`);
    }
    return out;
}
