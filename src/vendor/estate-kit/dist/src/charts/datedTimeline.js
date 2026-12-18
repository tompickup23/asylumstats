/**
 * DatedTimeline: a row of dated marks against today, each with a label and a source, and
 * no line joining them (K4 of the Council Intel kit upgrade plan, 11 November 2026; stage
 * 2.7 of the go live plan of 14 November 2026). Built for the lead's fortnight (P4) and
 * budget season (P13), which are both dates against today.
 *
 * The chart draws only the dates it is given. It never computes, infers or rounds a date:
 * today is the caller's too, given as an ISO date, so the same request draws the same
 * picture on any day. Dates are placed in proportion to time between the earliest and the
 * latest of the dates and today; that is placement, and no count of days is printed.
 *
 * Past and future are told apart three ways, none of them colour alone: the shape (a
 * hollow ring for a date gone by, a filled dot for a date ahead, a diamond for a date that
 * is today), the side the words sit on (a past date's words to the left of its mark, a
 * future date's to the right, so neither crosses the today rule), and a key in words. The
 * table twin says Past, Today or Ahead on every row, with the row's own source.
 *
 * Close dates never overlap: each day takes the first lane down where its mark and words
 * are clear of every other. Dates given for the same day share one mark and one printed
 * date, with each one's words starting a line of their own beneath it and a small gap
 * between them, so a crowded fortnight costs a line a date rather than a lane a date.
 * Words wrap within LABEL_WIDTH of the plot. The today rule is drawn in the gaps between
 * the lanes' words. With no dates the chart draws no marks and says Not held.
 *
 * The height follows the content and has no setting: the type is at the inline template's
 * sizes, so the drawing stays readable in a phone column, and the layout above is what
 * keeps it short. LABEL_WIDTH and ITEM_GAP were set on 19 November 2026 from the six
 * Council Intel demo councils' fortnights (Kirklees 1,865 units tall before, 1,586 after;
 * Lancashire 1,581 to 1,178), a recommendation awaiting Tom's confirmation.
 */
import { captionFor, sourceProblems, sourceText } from "../figures/figures.js";
import { esc, n2, textWidth, wrap } from "./canvas.js";
import { overlaps } from "./grammar/index.js";
import { frame, paired, isInline } from "./frame.js";
import { tableTwin } from "./table.js";
/** The words the key and the table twin use for each tense. */
export const TENSE_WORDS = { past: "Past", today: "Today", ahead: "Ahead" };
/** The widest a date's words may wrap to, as a share of the plot's width. */
export const LABEL_WIDTH = 0.94;
/** The space, in units, between the words of two dates given for the same day. */
export const ITEM_GAP = 6;
/** Each tense's mark, for the 3:1 gate: what it is and the colour it is drawn in. */
const MARKS = { past: ["a past date's ring", "text-muted"], today: ["today's diamond", "text"], ahead: ["a future date's dot", "accent"] };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The day number of a strict ISO date, or undefined when the text is not one ("2027-02-30" is not). */
export function isoDay(v) {
    if (typeof v !== "string")
        return undefined;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m)
        return undefined;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const t = Date.UTC(y, mo - 1, d);
    const back = new Date(t);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d)
        return undefined;
    return t / 86400000;
}
/** "2027-02-12" as "12 February 2027". The digits as given, the month by name. */
export function longDate(iso) {
    const [y, mo, d] = iso.split("-").map(Number);
    return `${d} ${MONTHS[mo - 1]} ${y}`;
}
/** Problems with the request, as plain sentences. Empty when it can be drawn. */
export function timelineProblems(o) {
    const errs = [];
    if (o.todayLabel !== undefined && (typeof o.todayLabel !== "string" || !o.todayLabel.trim()))
        errs.push("todayLabel is a word such as \"Pack built\", or left out for Today");
    if (isoDay(o.today) === undefined)
        errs.push(`today must be an ISO date such as "2026-11-18", not ${JSON.stringify(o.today)}; the kit never reads its own clock`);
    if (!Array.isArray(o.events))
        return [...errs, "events must be a list of { date, label, source }; an empty list draws Not held"];
    o.events.forEach((e, i) => {
        const at = `events[${i}]`;
        if (!e || typeof e !== "object") {
            errs.push(`${at}: not an object`);
            return;
        }
        if (isoDay(e.date) === undefined)
            errs.push(`${at}: date must be an ISO date such as "2027-02-12", not ${JSON.stringify(e.date)}`);
        if (typeof e.label !== "string" || !e.label.trim())
            errs.push(`${at}: label is required (what happens on the date)`);
        errs.push(...sourceProblems(at, e.source));
        if (e.fixture !== undefined && typeof e.fixture !== "boolean")
            errs.push(`${at}: fixture is true or left out`);
    });
    return errs;
}
function drawDatedTimeline(o) {
    if (o.template && !isInline(o.template))
        throw new Error("DatedTimeline draws the inline template only");
    const errs = timelineProblems(o);
    if (errs.length)
        throw new Error(`DatedTimeline: ${errs.join("; ")}`);
    const todayDay = isoDay(o.today);
    const todayShown = longDate(o.today);
    const todayWord = o.todayLabel?.trim() || TENSE_WORDS.today;
    const words = { ...TENSE_WORDS, today: todayWord };
    const sorted = o.events.map((e, i) => ({ e, i, day: isoDay(e.date) })).sort((a, b) => a.day - b.day || a.i - b.i);
    const head = ["Date", "What", `Against ${(o.todayLabel?.trim() || "today").toLowerCase()}`, "Source"];
    if (!sorted.length) {
        const note = o.notHeldNote?.trim();
        const fr = frame(o, "", 0);
        const { canvas, tpl, bg, plot: P } = fr;
        canvas.text(P.x, P.y + tpl.font.label, "Not held", { size: tpl.font.label, weight: 600, fill: "text", bg });
        let y = P.y + tpl.font.label * 1.3;
        if (note)
            y = canvas.para(P.x, y + 4, note, P.w, { size: tpl.font.axis, fill: "text-muted", bg });
        fr.close(y);
        canvas.assertTextBounds();
        const alt = o.alt ?? `No dates held.${note ? " " + note : ""}${fr.title ? " " + fr.title : ""}`;
        const svg = canvas.finish("DatedTimeline not held", alt);
        const table = tableTwin({ caption: fr.title ?? "Dates", head, rows: [["Not held", note ?? "No dates are held.", "", ""]], source: "Not held.", numeric: false });
        return { ...fr.sourceOutput, svg, table, alt, caption: "", title: fr.title, width: canvas.W, height: canvas.H };
    }
    const caption = captionFor(sorted.map((s) => s.e));
    const fr = frame(o, caption, 0, undefined, sorted.map((s) => s.e));
    const { canvas, tpl, bg, plot: P } = fr;
    const L = tpl.font.label, A = tpl.font.axis;
    const r = Math.round(L * 0.36);
    const gap = 8;
    const lineH = L * 1.25;
    const cap = P.w * LABEL_WIDTH;
    const gated = new Set();
    const tenseOf = (day) => (day < todayDay ? "past" : day > todayDay ? "ahead" : "today");
    const days = [todayDay, ...sorted.map((s) => s.day)];
    const lo = Math.min(...days), hi = Math.max(...days);
    const x0 = P.x + r + 2, x1 = P.x + P.w - r - 2;
    const xOf = (day) => (hi === lo ? (x0 + x1) / 2 : x0 + ((day - lo) / (hi - lo)) * (x1 - x0));
    const todayX = xOf(todayDay);
    // The key: one entry per tense drawn, the shape and its word.
    const tenses = ["past", "today", "ahead"].filter((t) => sorted.some((s) => tenseOf(s.day) === t));
    let kx = P.x;
    const keyMid = P.y + A * 0.6;
    for (const t of tenses) {
        drawMark(t, kx + r, keyMid, `the key mark for ${words[t]}`);
        canvas.text(kx + r * 2 + 6, keyMid, words[t], { size: A, fill: "text-muted", bg, baseline: "middle", group: `key-${t}` });
        kx += r * 2 + 6 + textWidth(words[t], A) + 22;
    }
    // Today's label, centred on its rule and kept inside the plot.
    const todayText = `${todayWord}, ${todayShown}`;
    const tw = textWidth(todayText, A, "sans", 600);
    const tl = Math.min(Math.max(todayX - tw / 2, P.x), P.x + P.w - tw);
    const labelTop = P.y + A * 1.2 + 14;
    canvas.text(tl + tw / 2, labelTop + A * 0.78, todayText, { size: A, weight: 600, fill: "text", bg, anchor: "middle" });
    const ruleTop = labelTop + A + 4;
    const laneTop = ruleTop + 8;
    // Each day: one mark, its date, and under the date the words of every date given for that
    // day, each starting its own line. The words go on the side the tense prefers, or the other
    // side when they do not fit, then into the first lane down where they touch nothing placed.
    const step = lineH + 6;
    const byDay = [];
    for (const s of sorted) {
        const last = byDay[byDay.length - 1];
        if (last && last.day === s.day)
            last.members.push(s);
        else
            byDay.push({ day: s.day, date: s.e.date, members: [s] });
    }
    const placed = [];
    const blocks = [];
    for (const g of byDay) {
        const tense = tenseOf(g.day);
        const x = xOf(g.day);
        const shown = longDate(g.date);
        const labels = g.members.map((s) => s.e.label.trim());
        const dateW = textWidth(shown, L, "sans", 600);
        const natural = Math.max(dateW, ...labels.map((l) => textWidth(l, L)));
        const room = { left: x - r - gap - P.x, right: P.x + P.w - (x + r + gap) };
        const pref = tense === "past" ? "left" : "right";
        const other = pref === "left" ? "right" : "left";
        // A side fits when it holds the words on one line, or at least the date and a block
        // of a quarter of the plot to wrap them in; the tense's own side is tried first.
        const fits = (side) => room[side] >= Math.min(natural, Math.max(dateW, P.w / 4));
        const side = fits(pref) ? pref : fits(other) ? other : room.left > room.right ? "left" : "right";
        const width = Math.min(room[side], cap);
        const parts = labels.map((l) => wrap(l, width, L));
        parts.forEach((p, k) => {
            // Words wider than the space are broken by wrap() (0.9.1), so only the date can refuse.
            if (Math.max(dateW, ...p.map((l) => textWidth(l, L))) > room[side])
                throw new Error(`DatedTimeline: "${labels[k]}" on ${shown} has no room for its date beside its mark`);
        });
        const w = Math.max(dateW, ...parts.flat().map((l) => textWidth(l, L)));
        const left = side === "right" ? x - r : x - r - gap - w;
        const right = side === "right" ? x + r + gap + w : x + r;
        const lines = 1 + parts.reduce((n, p) => n + p.length, 0);
        const h = lines * lineH + (parts.length - 1) * ITEM_GAP;
        let top = laneTop;
        const clear = (t) => {
            const b = { x: left - 5, y: t, w: right - left + 10, h };
            return !blocks.some((q) => overlaps(b, q.box));
        };
        while (!clear(top))
            top += step;
        blocks.push({ date: g.date, tense, shown, x, side, members: g.members.map((s, k) => ({ e: s.e, i: s.i, lines: parts[k] })), lines, top, box: { x: left - 5, y: top, w: right - left + 10, h: h + 2 }, h });
        for (const s of g.members)
            placed.push({ e: s.e, i: s.i, day: s.day, tense, shown });
    }
    const bottom = Math.max(...blocks.map((q) => q.top + q.h));
    // The today rule, in the gaps between the words and marks it would cross.
    const blocked = blocks.filter((q) => q.box.x <= todayX + 1 && q.box.x + q.box.w >= todayX - 1)
        .map((q) => [q.top - 3, q.top + q.h + 3]).sort((a, b) => a[0] - b[0]);
    canvas.mark("the today rule", "text-muted", [bg]);
    canvas.add(`<g class="ek-timeline-today" data-ek-today="${esc(o.today)}" data-x="${n2(todayX)}">`);
    let from = ruleTop;
    for (const [a, b] of [...blocked, [bottom + 4, bottom + 4]]) {
        if (a - from > 4) {
            canvas.line(todayX, from, todayX, a, "text-muted", 2);
            canvas.obstacle("the today rule", { x: todayX - 1, y: from, w: 2, h: a - from });
        }
        from = Math.max(from, b);
    }
    canvas.add(`</g>`);
    canvas.add(`<g class="ek-timeline">`);
    blocks.forEach((q, n) => {
        const cy = q.top + lineH / 2;
        const tx = q.side === "right" ? q.x + r + gap : q.x - r - gap;
        const anchor = q.side === "right" ? "start" : "end";
        const group = `day-${n}`;
        const base = (k) => q.top + k * lineH + (lineH - L * 0.98) / 2 + L * 0.78;
        canvas.add(`<g class="ek-timeline-date" data-ek-date="${esc(q.date)}" data-ek-tense="${q.tense}">`);
        drawMark(q.tense, q.x, cy, `the mark for ${q.shown}`);
        canvas.text(tx, base(0), q.shown, { size: L, weight: 600, fill: "text", bg, anchor, group, tabular: true });
        let k = 1, y = 0;
        for (const m of q.members) {
            canvas.add(`<g class="ek-timeline-event" data-ek-date="${esc(m.e.date)}" data-ek-tense="${q.tense}"><title>${esc(`${q.shown}: ${m.e.label.trim()} (${words[q.tense]})`)}</title>`);
            for (const l of m.lines)
                canvas.text(tx, base(k++) + y, l, { size: L, weight: 400, fill: "text", bg, anchor, group });
            canvas.add(`</g>`);
            y += ITEM_GAP;
        }
        canvas.add(`</g>`);
    });
    canvas.add(`</g>`);
    fr.close(bottom + 4);
    canvas.assertTextBounds();
    const counts = (t) => placed.filter((q) => q.tense === t).length;
    const n = placed.length;
    const first = placed[0], last = placed[n - 1];
    const tally = [`${counts("past")} past`, `${counts("today")} on ${todayWord === TENSE_WORDS.today ? "today" : `the ${todayWord.toLowerCase()} date`}`, `${counts("ahead")} ahead`].join(", ");
    const span = n === 1 ? `${first.shown}, ${words[first.tense].toLowerCase()}` : `${tally}; the earliest is ${first.shown} and the latest ${last.shown}`;
    const alt = o.alt ?? `A timeline of ${n === 1 ? "one date" : `${n} dates`} against ${todayWord === TENSE_WORDS.today ? "today" : todayWord.toLowerCase()}, ${todayShown}: ${span}.${fr.title ? " " + fr.title : ""}`;
    const svg = canvas.finish(`DatedTimeline ${o.today}`, alt);
    const table = tableTwin({
        caption: fr.title ?? `Dates against ${todayWord === TENSE_WORDS.today ? "today" : todayWord.toLowerCase()}, ${todayShown}`,
        head,
        rows: placed.map((q) => [q.shown, q.e.label.trim(), words[q.tense], sourceText(q.e.source)]),
        source: caption,
        numeric: false
    });
    return { ...fr.sourceOutput, svg, table, alt, caption, title: fr.title, width: canvas.W, height: canvas.H };
    function drawMark(t, x, y, what) {
        if (!gated.has(t)) {
            gated.add(t);
            canvas.mark(MARKS[t][0], MARKS[t][1], [bg]);
        }
        if (t === "past") {
            canvas.add(`<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r - 1)}" ${canvas.paint({ fill: bg, stroke: "text-muted" })} stroke-width="2.5" data-ek-mark="past"/>`);
        }
        else if (t === "ahead") {
            canvas.add(`<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" ${canvas.paint({ fill: "accent" })} data-ek-mark="ahead"/>`);
        }
        else {
            const d = r + 1.5;
            canvas.add(`<path d="M${n2(x)} ${n2(y - d)}L${n2(x + d)} ${n2(y)}L${n2(x)} ${n2(y + d)}L${n2(x - d)} ${n2(y)}Z" ${canvas.paint({ fill: "text" })} data-ek-mark="today"/>`);
        }
        canvas.obstacle(what, { x: x - r - 1.5, y: y - r - 1.5, w: (r + 1.5) * 2, h: (r + 1.5) * 2 });
    }
}
/** DatedTimeline, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
export const datedTimeline = paired("DatedTimeline", drawDatedTimeline);
