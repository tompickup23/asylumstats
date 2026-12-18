import { column, rankedCount } from "./rank.js";
import { count, countWord, longDate, ordinal, withUnit } from "./format.js";
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** Which end of the measure comes first: "most" or "fewest", "highest" or "lowest". */
export function extreme(col, dir = "best") {
    const high = (col.better ?? "higher") === "higher" ? dir === "best" : dir === "worst";
    return col.kind === "count" ? (high ? "most" : "fewest") : high ? "highest" : "lowest";
}
/** "most first", "lowest first". */
export const orderWords = (col, dir = "best") => `${extreme(col, dir)} first`;
/** The unit noun with a scope: "councils", "councils in the North West". */
export function unitIn(data, scope) {
    if (!scope || scope.kind === "all")
        return data.unit.many;
    if (scope.unit)
        return scope.unit;
    if (scope.kind === "peers")
        return `${data.unit.many} in ${scope.phrase}`;
    if (scope.kind === "near")
        return `${data.unit.many} ${scope.phrase}`;
    return `${data.unit.many} ${scope.phrase}`;
}
const words = (s) => s.split(/\s+/).filter(Boolean).length;
function checked(s, max, what) {
    if (words(s) > max)
        throw new Error(`league ${what} is ${words(s)} words, over ${max}: "${s}". Shorten the column's noun or the unit.`);
    return s;
}
/** The page title of a league or scope: "Councils in the North West by named illegal working penalties, most first". */
export function leagueTitle(data, scope, key = data.rankBy, dir = "best") {
    const col = column(data, key);
    if (scope?.kind === "near")
        return checked(`${cap(data.unit.many)} ${scope.phrase} by ${col.noun}`, 25, "title");
    return checked(`${cap(unitIn(data, scope))} by ${col.noun}, ${orderWords(col, dir)}`, 25, "title");
}
/** The short headline of a first n image: "Councils with the most named illegal working penalties". */
export function firstTitle(data, scope, key, dir) {
    const col = column(data, key);
    return checked(`${cap(unitIn(data, scope))} with the ${extreme(col, dir)} ${col.noun}`, 14, "image title");
}
/**
 * The "of how many" line for a first n: "First 10 of 361 councils ranked". When ties take the
 * set past n it says so: "11 councils in the first 10 places: two share 10th".
 */
export function firstLine(data, rows, p, n, dir) {
    const total = rankedCount(p);
    const end = dir === "best" ? "First" : "Last";
    if (rows.length === n || rows.length === 0)
        return `${end} ${n} of ${count(total)} ${data.unit.many} ranked`;
    const edge = dir === "best" ? rows[rows.length - 1] : rows[0];
    const shared = p.get(edge.id);
    return `${count(rows.length)} ${data.unit.many} in the ${end.toLowerCase()} ${n} places of ${count(total)}: ${countWord(shared.level + 1)} share ${ordinal(shared.rank)}`;
}
/** "12th of 361 councils, level with one other", or why it is not ranked. */
export function standing(data, pl, total) {
    if (!pl || pl.rank === null)
        return `Not ranked: ${pl?.why ?? "no figure"}`;
    const level = pl.level ? `, level with ${countWord(pl.level)} other${pl.level > 1 ? "s" : ""}` : "";
    return `${ordinal(pl.rank)} of ${count(total)} ${data.unit.many}${level}`;
}
/** The sentence for "your place": "Burnley is 12th of 361 councils for named illegal working penalties, level with one other." */
export function standingSentence(data, row, pl, total, key = data.rankBy, scope) {
    const col = column(data, key);
    const where = scope && scope.kind !== "all" && scope.kind !== "near" ? ` ${scope.kind === "peers" ? `among ${scope.phrase}` : scope.phrase}` : "";
    if (!pl || pl.rank === null)
        return `${row.name} is not ranked on ${col.noun}${where}: ${pl?.why ?? "no figure"}.`;
    const level = pl.level ? `, level with ${countWord(pl.level)} other${pl.level > 1 ? "s" : ""}` : "";
    return checked(`${row.name} is ${ordinal(pl.rank)} of ${count(total)} ${data.unit.many}${where} for ${col.noun}${level}.`, 25, "sentence");
}
/** The movement words: "Up 3 places since 2025 to 2026", "No change", or "" when there is none to say. */
export function movementWords(m, previous) {
    if (m === null || m === undefined || !previous)
        return "";
    if (m === 0)
        return `Same place as ${previous.label}`;
    const n = Math.abs(m);
    return `${m > 0 ? "Up" : "Down"} ${countWord(n)} place${n > 1 ? "s" : ""} since ${previous.label}`;
}
/** The longest a description may be: search results cut a meta description near 160 characters. */
export const DESCRIPTION_MAX = 160;
/**
 * The meta description of a league or scope page, by rule, at most 160 characters (0.9.2). An
 * either side page says where its place stands in the whole league rather than "ranked" twice.
 * Each candidate is a whole set of sentences, richest first; the first that fits is used, so
 * nothing is cut mid sentence.
 */
export function leagueDescription(data, scope, p, key = data.rankBy) {
    const col = column(data, key);
    const src = data.sources[0];
    const period = col.period ? `, ${col.period}` : "";
    const n = rankedCount(p);
    const from = `Source: ${src.publisher}, ${longDate(src.edition)}.`;
    const by = `Source: ${src.publisher}.`;
    let tries;
    if (scope?.kind === "near") {
        const row = data.rows.find((r) => r.id === scope.focus);
        const pl = scope.focus ? p.get(scope.focus) : undefined;
        const at = row && pl?.rank ? ` ${row.name} is ${ordinal(pl.rank)} of ${count(n)} ${data.unit.many}${pl.level ? `, level with ${countWord(pl.level)} other${pl.level > 1 ? "s" : ""}` : ""}.` : "";
        const head = `${cap(data.unit.many)} either side of ${scope.name} on ${col.noun}`;
        tries = [`${head}${period}.${at} ${from}`, `${head}${period}.${at} ${by}`, `${head}.${at} ${by}`, `${head}.${at}`, `${head}.`];
    }
    else {
        const unranked = (scope?.rows ?? data.rows).length - n;
        const not = unranked > 0 ? ` ${count(unranked)} not ranked, each with the reason.` : "";
        const head = `${count(n)} ${unitIn(data, scope)} ranked by ${col.noun}`;
        const bare = `${cap(unitIn(data, scope))} by ${col.noun}`;
        tries = n === 0 ? [`${bare}${period}. None ranked yet, each with the reason. ${from}`, `${bare}${period}. ${by}`, `${bare}.`] : [`${head}${period}.${not} ${from}`, `${head}${period}. ${from}`, `${head}${period}. ${by}`, `${head}${period}.`, `${head}.`, `${bare}.`];
    }
    return tries.find((t) => t.length <= DESCRIPTION_MAX) ?? tries[tries.length - 1];
}
/** One line naming the source for an image or a caption: "Source: Home Office, Illegal working civil penalties, named lists, to 30 June 2026". */
export function sourceLine(data, key = data.rankBy, short = false) {
    const col = column(data, key);
    const s = (col.source && data.sources.find((x) => x.id === col.source)) || data.sources[0];
    if (short && s.short)
        return `Source: ${s.short}`;
    if (s.line)
        return `Source: ${s.line}`;
    return `Source: ${s.publisher}, ${s.title}, ${s.table}, ${longDate(s.edition)}`;
}
/** The value and unit for a sentence, or the null reason. */
export function valueWords(col, row, nullWords) {
    return withUnit(col, row.cells[col.key]) ?? nullWords;
}
