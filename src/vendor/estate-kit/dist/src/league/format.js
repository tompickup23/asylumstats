/**
 * Display strings, computed from a column's kind, unit and decimals (section 4.2). A cell
 * never carries its unit: the unit is in the heading. A column prints to one number of
 * places, so the figures line up on the point; that is formatting only, never a new value.
 */
import { isMeasure } from "./types.js";
import { num } from "./rank.js";
const nf = new Map();
function fmt(decimals) {
    const k = String(decimals);
    if (!nf.has(k))
        nf.set(k, new Intl.NumberFormat("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
    return nf.get(k);
}
/**
 * The places a measure prints to for one set of shown rows (section 4.14): the fewest from
 * `minDecimals` to `decimals` at which no two different figures print alike. Equal figures
 * share a rank, so two different ranks never print the same value. `clash` counts the pairs
 * of neighbouring figures that still print alike at `decimals` (the source's own places):
 * the caller then says so in words. Every figure keeps its value; only the print changes.
 */
export function placesFor(col, cells) {
    const most = col.decimals ?? 0;
    const vs = [...new Set(cells.map(num).filter((v) => v !== null))].sort((a, b) => a - b);
    for (let d = Math.min(col.minDecimals ?? most, most);; d++) {
        let clash = 0;
        for (let i = 1; i < vs.length; i++)
            if (fmt(d).format(vs[i]) === fmt(d).format(vs[i - 1]))
                clash++;
        if (!clash || d >= most)
            return { places: d, clash };
    }
}
/** The column with its places fixed for these rows, and the words owed when figures still print alike. */
export function fitPlaces(col, cells) {
    if (!isMeasure(col.kind))
        return col;
    const { places, clash } = placesFor(col, cells);
    const out = { ...col, decimals: places };
    if (clash)
        out.clashWords = `Some ${col.short ?? col.label} figures print alike to ${places} place${places === 1 ? "" : "s"} but rank apart: the order uses the full figures, which are in the CSV`;
    return out;
}
/** U+2212, the true minus sign, used on screen and on images; speech gets "minus". */
export const MINUS = "\u2212";
/** A measure's value as printed, or null for a null cell (the caller prints the reason). */
export function show(col, cell) {
    if (col.kind === "category" || col.kind === "note")
        return cell === null || cell === undefined ? "" : String(cell);
    const v = num(cell);
    if (v === null)
        return null;
    const d = col.decimals ?? 0;
    const s = fmt(d).format(Math.abs(v));
    if (col.kind === "change")
        return v > 0 ? `+${s}` : v < 0 ? `${MINUS}${s}` : fmt(d).format(0);
    return v < 0 ? `${MINUS}${s}` : s;
}
/** The same value for speech: "minus 3" rather than a sign a screen reader may skip. */
export function spoken(col, cell) {
    const s = show(col, cell);
    if (s === null)
        return null;
    return s.replace(MINUS, "minus ").replace(/^\+/, "plus ");
}
/** The value with its unit, for a sentence or an image line: "£2,512", "12.4%", "17.2 per 10,000 business sites". */
export function withUnit(col, cell) {
    const s = show(col, cell);
    if (s === null || !col.unit)
        return s;
    if (col.unit === "£")
        return s.startsWith(MINUS) ? `${MINUS}£${s.slice(1)}` : `£${s}`;
    if (col.unit === "%")
        return `${s}%`;
    return `${s} ${col.unit}`;
}
/** "=7" for a shared rank, "7" alone, "" when not ranked. */
export const rankText = (p) => (!p || p.rank === null ? "" : `${p.level ? "=" : ""}${p.rank}`);
export function ordinal(n) {
    const t = n % 100;
    if (t >= 11 && t <= 13)
        return `${n}th`;
    return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** Small counts in words, larger ones as figures, as house style has it. */
export const countWord = (n) => (n >= 0 && n <= 10 ? WORDS[n] : new Intl.NumberFormat("en-GB").format(n));
export const count = (n) => new Intl.NumberFormat("en-GB").format(n);
/** "30 June 2026" from an ISO date; "June 2026" from a year and month. */
export function longDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1];
    return d ? `${d} ${month} ${y}` : `${month} ${y}`;
}
/** A slug for an address: lower case letters and digits joined by single hyphens. */
export const slug = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
/** Search folding: accent, case and punctuation insensitive, "St." finds "St", "&" finds "and". */
export const fold = (s) => slug(s).replace(/-/g, " ");
