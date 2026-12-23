/**
 * The estate's place contract (docs/PLACE.md): one place memory per site, shared by the league
 * table, the site header's place door and the map (Tom's decision of 17 December 2026).
 *
 * One storage key, `estate:place`, in localStorage, holds the reader's place code (a GSS code
 *   for a council, a slug where there is none). A part that does not hold the code ignores it and
 *   leaves it in place for the parts that do.
 * One event, `estate:place`, dispatched on document when a reader picks a place, with
 *   `{ place, from, league?, map? }`. Every part pins on an event whose `from` is not its own.
 * One event, `estate:view`, dispatched on document by a league whenever its view changes (and
 *   once when it loads), with `{ from: "league", league, measure, dir, filters, q }`, so a map can
 *   follow the league's measure and filters without watching its attributes (maps decision 8).
 *
 * The address parameter `pin` carries the same code between pages. Plain module, no dependency:
 * a site's own script may import it from the vendored copy.
 */
export const PLACE_KEY = "estate:place";
export const PLACE_EVENT = "estate:place";
export const VIEW_EVENT = "estate:view";
const storeOf = (win) => { try {
    return win.localStorage;
}
catch {
    return null;
} };
/** The remembered place, or "" when there is none or storage is refused. */
export function recallPlace(win = window) {
    try {
        return storeOf(win)?.getItem(PLACE_KEY) ?? "";
    }
    catch {
        return "";
    }
}
/** Remembers a place, or forgets it when given "". Storage refused is not an error: the address still holds it. */
export function rememberPlace(code, win = window) {
    try {
        code ? storeOf(win)?.setItem(PLACE_KEY, code) : storeOf(win)?.removeItem(PLACE_KEY);
    }
    catch { /* refused */ }
}
