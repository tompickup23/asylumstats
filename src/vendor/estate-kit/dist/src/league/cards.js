/**
 * League share images: the same league data and the same brand signature as the page, drawn
 * as SVG with real font metrics and rasterised by resvg, with no hand work. The signature
 * (docs/league-table/DESIGN.md section 5): the accent rule along the top, the head band on
 * the estate's social ground with the lockup and the title in the display serif, rank
 * numerals in the serif with the first three in the accent, one bar on the ranked measure,
 * and the footer rule with the mark, the domain in the accent on the left and the source on
 * the right, which is the estate post card grammar (clawd briefings/uk-network-brand/
 * BRAND-SYSTEM-2026-08-23.md section 5b). A light image is the page in light: the head band
 * stays on the ground and the rows sit on paper. A dark image keeps the band on the ground and
 * sets the rows on the dark scheme's raised surface, so the band is a shape in both.
 *
 * Templates: top (the first n), bottom (the first n the other way, places only by default),
 * place (a place with the rows either side), versus (two places), stat (one place's figure
 * and rank, with every ranked place as a tick). Formats: square 1080x1080, portrait
 * 1080x1350, story 1080x1920 (content kept inside the story safe area) and og 1200x630.
 *
 * Type floors, checked on every image: at 1080 wide no text under 30 px and no place name or
 * figure under 36 px; at 1200 wide (og, shown at about half size in a link preview) no text
 * under 22 px and no name or figure under 28 px.
 */
import { tokens } from "../../generated/tokens.js";
import { measure, textWidth, wrap } from "../charts/canvas.js";
import { contrast } from "../qa/colour.js";
import { DASHES } from "../qa/gates.js";
import { column, firstPlaces, inOrder, movement, num, placings, rankedCount } from "./rank.js";
import { count, countWord, fitPlaces, ordinal, rankText, scaleEnd, show, withRanges, withUnit } from "./format.js";
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
import { extreme, firstLine, firstTitle, movementWords, sourceLine, standing } from "./words.js";
import { siteMarkGroup } from "./mark.js";
export const LEAGUE_FORMATS = ["square", "portrait", "story", "og"];
export const LEAGUE_TEMPLATES = ["top", "bottom", "place", "versus", "stat"];
export const FORMATS = {
    square: { W: 1080, H: 1080, pad: 60, rule: 12, min: 30, minRow: 36, nameRow: 40, title: 50, safeTop: 0, safeBottom: 0, cols: 1 },
    portrait: { W: 1080, H: 1350, pad: 72, rule: 12, min: 30, minRow: 36, title: 60, safeTop: 0, safeBottom: 0, cols: 1 },
    // Instagram and TikTok draw their own controls over about the top 250 and bottom 300 px of a story.
    story: { W: 1080, H: 1920, pad: 80, rule: 14, min: 30, minRow: 36, title: 68, safeTop: 220, safeBottom: 300, cols: 1 },
    og: { W: 1200, H: 630, pad: 44, rule: 10, min: 22, minRow: 28, title: 36, safeTop: 0, safeBottom: 0, cols: 2 }
};
const SANS = `'Source Sans 3', sans-serif`;
const SERIF = `'Source Serif 4', serif`;
const xesc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const r1 = (v) => Math.round(v * 10) / 10;
// An image has no column heading to carry the unit, so money and shares carry their own.
const showOn = (col, cell) => {
    const v = show(col, cell);
    if (v === null)
        return null;
    if (col.kind === "money" && col.unit === "\u00a3")
        return v.startsWith("\u2212") ? `\u2212\u00a3${v.slice(1)}` : v.startsWith("+") ? `+\u00a3${v.slice(1)}` : `\u00a3${v}`;
    if ((col.kind === "share" || col.kind === "change") && col.unit === "%")
        return `${v}%`;
    return v;
};
function palette(site, theme) {
    const s = tokens.sites[site];
    const L = tokens.color.light, D = tokens.color.dark;
    const ground = L.ground; // #0f1317, the estate's social ground (brand system section 3)
    // Dark: the rows sit on the dark scheme's raised surface, so the band stays a shape in both themes.
    if (theme === "dark")
        return { ground, band: ground, bandInk: L["ground-ink"], bandMuted: L["ground-muted"], paper: D["bg-subtle"], ink: L["ground-ink"], muted: L["ground-muted"], faint: D["text-faint"], line: D.border, accent: s.bright, bright: s.bright, wash: s.darkWash, up: D.positive, down: D.critical };
    return { ground, band: ground, bandInk: L["ground-ink"], bandMuted: L["ground-muted"], paper: L.bg, ink: L.text, muted: L["text-muted"], faint: L["text-faint"], line: L.border, accent: s.deep, bright: s.bright, wash: s.wash, up: L.positive, down: L.critical };
}
/** One text element. `role` names what the gate checks it as. */
function text(x, y, s, o) {
    const fam = o.family === "display" ? SERIF : SANS;
    const cls = o.role ? ` class="${o.role}"` : "";
    return `<text x="${r1(x)}" y="${r1(y)}" font-family="${fam}" font-size="${r1(o.size)}" font-weight="${o.weight ?? 400}" fill="${o.fill}"${o.anchor && o.anchor !== "start" ? ` text-anchor="${o.anchor}"` : ""} data-ground="${o.ground}"${cls}>${xesc(s)}</text>`;
}
/** Shrinks text to fit a width, never under `floor`; past the floor it ends with an ellipsis, and says so. */
function fit(s, maxW, size, floor, family = "sans", weight = 600) {
    let z = size;
    while (z > floor && textWidth(s, z, family, weight) > maxW)
        z -= 1;
    if (textWidth(s, z, family, weight) <= maxW)
        return { s, size: z, cut: false };
    let t = s;
    while (t.length > 1 && textWidth(`${t}\u2026`, z, family, weight) > maxW)
        t = t.slice(0, -1);
    return { s: `${t.trimEnd()}\u2026`, size: z, cut: true };
}
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const DATE = new RegExp(`\\d{1,2} (${MONTHS}) \\d{4}|(${MONTHS}) \\d{4}|Table \\d+`, "g");
/**
 * A source line in as few lines as fit, never breaking a date ("27 September 2026") or a table
 * number, and balanced so two lines are of a length rather than one long and one stub.
 */
export function wrapSource(s, maxW, size) {
    const toks = s.replace(DATE, (m) => m.replace(/ /g, "\u0001")).split(/\s+/).filter(Boolean).map((t) => t.replace(/\u0001/g, " "));
    const fill = (w) => {
        const out = [];
        let line = "";
        for (const t of toks) {
            const next = line ? `${line} ${t}` : t;
            if (line && textWidth(next, size, "sans", 400) > w) {
                out.push(line);
                line = t;
            }
            else
                line = next;
        }
        if (line)
            out.push(line);
        return out;
    };
    const best = fill(maxW);
    if (best.length < 2)
        return best;
    let lo = maxW / best.length, hi = maxW;
    while (hi - lo > 4) {
        const mid = (lo + hi) / 2;
        if (fill(mid).length > best.length)
            lo = mid;
        else
            hi = mid;
    }
    return fill(hi);
}
/** A description's sentences: split after a full stop, question or exclamation mark and a space. */
const sentences = (s) => s.split(/(?<=[.!?])\s+(?=\S)/);
/**
 * A head line fitted to two lines (0.9.2): a strong line shrinks to the floor first; past that the
 * line is cut after its last whole sentence that fits, never inside one, and what is left out is
 * returned so the build can say so. A first sentence too long for two lines may take a third.
 */
export function fitLine(s, w, size, floor, weight) {
    let z = size, ls = wrap(s, w, z, "sans", weight);
    while (ls.length > 2 && z > floor) {
        z -= 1;
        ls = wrap(s, w, z, "sans", weight);
    }
    if (ls.length <= 2)
        return { lines: ls, size: z, dropped: "" };
    const parts = sentences(s);
    let keep = "";
    for (const part of parts) {
        const next = keep ? `${keep} ${part}` : part;
        if (wrap(next, w, z, "sans", weight).length > 2)
            break;
        keep = next;
    }
    if (!keep) {
        keep = parts[0];
        if (wrap(keep, w, z, "sans", weight).length > 3)
            throw new Error(`league card: the sentence "${keep}" needs more than three lines at ${z} px; give the column a shorter cardCounts`);
    }
    return { lines: wrap(keep, w, z, "sans", weight), size: z, dropped: s.slice(keep.length).trim() };
}
/** The head band (lockup, title, lines) and the footer (rule, mark, domain, source). Returns the free area between. */
function frame(data, req, title, lines, src) {
    const f = FORMATS[req.format], theme = req.theme ?? "dark", p = palette(data.site, theme), site = data.site;
    const s = tokens.sites[site];
    const svg = [];
    const x = f.pad, w = f.W - 2 * f.pad;
    // Footer first, from the bottom up, so the rows know their room.
    const fsz = f.min, lh = Math.round(fsz * 1.25);
    const markS = Math.round(fsz * 1.35);
    const domW = markS + 14 + textWidth(s.domain, fsz, "sans", 600);
    let srcLines = wrapSource(src, w - domW - 40, fsz);
    const srcSize = fsz;
    const srcBelow = srcLines.length > 3;
    if (srcBelow)
        srcLines = wrapSource(src, w, fsz);
    const footLines = srcBelow ? 1 + srcLines.length : Math.max(1, srcLines.length);
    const footBottom = f.H - f.pad * 0.8 - f.safeBottom;
    const footTop = footBottom - footLines * lh - 18;
    // Head band.
    const tsz0 = f.title;
    let tsz = tsz0, tl = wrap(title, w, tsz, "display", 600);
    while (tl.length > 3 && tsz > tsz0 * 0.8) {
        tsz -= 2;
        tl = wrap(title, w, tsz, "display", 600);
    }
    if (tl.length > 3)
        throw new Error(`league card: the title "${title}" needs more than three lines at ${req.format}`);
    const lockY = f.rule + f.safeTop + Math.round(f.pad * 0.6);
    const lockS = Math.round(f.min * 1.6);
    let y = lockY + lockS + Math.round(tsz * 1.05);
    const head = [];
    head.push(siteMarkGroup(site, x, lockY, lockS, p.bandInk));
    head.push(text(x + lockS + 14, lockY + lockS * 0.72, s.name, { size: Math.round(lockS * 0.62), fill: p.bandInk, family: "display", weight: 600, role: "ek-lockup", ground: p.band }));
    y += Math.round(tsz * 0.35);
    for (const l of tl) {
        head.push(text(x, y, l, { size: tsz, fill: p.bandInk, family: "display", weight: 600, role: "ek-title", ground: p.band }));
        y += Math.round(tsz * 1.12);
    }
    y += Math.round(f.min * 0.2);
    const dropped = [];
    for (const l of lines) {
        const fl = fitLine(l.s, w, l.strong ? Math.round(f.min * 1.1) : f.min, f.min, l.strong ? 600 : 400);
        if (fl.dropped)
            dropped.push(fl.dropped);
        for (const one of fl.lines) {
            const sz = fl.size;
            head.push(text(x, y, one, { size: sz, fill: l.strong ? p.bright : p.bandMuted, weight: l.strong ? 600 : 400, role: "ek-line", ground: p.band }));
            y += Math.round(sz * 1.3);
        }
    }
    const bandBottom = y + Math.round(f.min * 0.4);
    svg.push(`<rect width="${f.W}" height="${f.H}" fill="${p.paper}"/>`);
    svg.push(`<rect width="${f.W}" height="${bandBottom}" fill="${p.band}" data-ek-card="band"/>`);
    svg.push(`<rect x="0" y="0" width="${f.W}" height="${f.rule}" fill="${s.bright}" data-ek-card="rule"/>`);
    svg.push(...head);
    // Footer.
    svg.push(`<line x1="${x}" x2="${f.W - x}" y1="${footTop}" y2="${footTop}" stroke="${p.ink}" stroke-width="2" data-ek-card="footer"/>`);
    const fy = footTop + 18 + fsz;
    svg.push(siteMarkGroup(site, x, fy - markS * 0.8, markS, theme === "dark" ? p.ink : undefined));
    svg.push(text(x + markS + 14, fy, s.domain, { size: fsz, fill: p.accent, weight: 600, role: "ek-domain", ground: p.paper }));
    const sy0 = srcBelow ? fy + lh : fy;
    srcLines.forEach((l, i) => svg.push(text(f.W - x, sy0 + i * lh, l, { size: srcSize, fill: p.muted, anchor: "end", role: "ek-source", ground: p.paper })));
    return { svg, f, p, top: bandBottom + Math.round(f.min * 0.8), bottom: footTop - Math.round(f.min * 0.8), alt: [], site, dropped };
}
const rangeIn = (c) => (c.range && c.range !== "league" ? c.range : undefined);
/** Rows of a league: rank numeral, name, figure, and a bar from zero under the name (a dot on its range, where the measure declares one). */
function rows(fr, data, col, list, max, o = {}) {
    const { f, p } = fr;
    const x0 = o.x0 ?? f.pad, x1 = o.x1 ?? f.W - f.pad;
    const top = o.top ?? fr.top, bottom = o.bottom ?? fr.bottom;
    const range = col.range && col.range !== "league" ? col.range : undefined;
    // Two columns of one image pass the same slots, so their rows share one height and the
    // marks are drawn in both or in neither (0.9.2).
    const n = Math.max(o.slots ?? 0, list.length + (o.note ? 1 : 0));
    const sizes = (room) => {
        const h = Math.min(o.maxRowH ?? f.minRow * 2.6, room / n);
        return { rowH: h, fs: Math.max(f.nameRow ?? f.minRow, Math.min(Math.round(h * 0.5), Math.round(f.minRow * 1.3))) };
    };
    let { rowH, fs } = sizes(bottom - top);
    // A measure with a range is drawn as dots, whose scale's ends are labelled on a line under the
    // rows: room is made for it when the rows have room for their marks at all.
    let ends = range && rowH > fs * 1.6 ? Math.round(f.min * 1.6) : 0;
    if (ends)
        ({ rowH, fs } = sizes(bottom - top - ends));
    if (rowH <= fs * 1.6)
        ends = 0;
    if (rowH < fs * 1.15)
        throw new Error(`league card: ${n} rows do not fit at ${req(fr)}: ${Math.floor(rowH)} px a row for ${fs} px type`);
    const rs = Math.round(fs * 1.25);
    const rankW = textWidth(`=${count(Math.max(...list.map((l) => l.pl.rank ?? 0)))}`, rs * 1.15, "display", 600) + Math.round(fs * 0.6);
    const vals = list.map((l) => showOn(col, l.row.cells[col.key]) ?? "");
    const valW = Math.max(...vals.map((v) => textWidth(v, fs, "sans", 600)));
    const nameX = x0 + rankW, nameW = x1 - nameX - valW - Math.round(fs * 0.8);
    // The bar is a thin line under the name on a faint track to the scale's end, flat at both ends
    // (a round cap adds length); the figure keeps its own column to the right.
    const barH = Math.max(5, Math.round(rowH * 0.07));
    const blockTop = top + Math.max(0, (bottom - top - ends - rowH * n) / 2);
    let slot = 0;
    list.forEach((l, i) => {
        const yT = blockTop + slot * rowH;
        slot++;
        if (o.note && l.row.id === o.note.after) {
            const ny = blockTop + slot * rowH;
            fr.svg.push(text(nameX, ny + rowH * 0.5 + f.min * 0.35, o.note.text, { size: f.min, fill: p.muted, weight: 400, role: "ek-note", ground: p.paper }));
            fr.alt.push(o.note.text);
            slot++;
        }
        const focus = l.row.id === o.focus;
        if (focus) {
            fr.svg.push(`<rect x="${x0 - 16}" y="${r1(yT + 2)}" width="${x1 - x0 + 32}" height="${r1(rowH - 4)}" fill="${p.wash}" data-ek-focus="${xesc(l.row.id)}"/>`);
            fr.svg.push(`<rect x="${x0 - 16}" y="${r1(yT + 2)}" width="8" height="${r1(rowH - 4)}" fill="${p.accent}"/>`);
        }
        const base = yT + rowH * 0.5 + fs * 0.3 - (rowH > fs * 1.9 ? barH : 0);
        const top3 = l.pl.rank !== null && l.pl.rank <= 3;
        const numSize = l.pl.rank === 1 ? Math.round(rs * 1.25) : rs;
        const rk = rankText(l.pl);
        // Your place's rank is in the ink: its row sits on the wash, where a bright accent can fall
        // under 4.5:1 (UK Demographics' #7b74f2 on #1c1b3a is 4.44:1). The accent bar marks the row.
        if (rk.startsWith("=")) {
            const w = textWidth(rk.slice(1), numSize, "display", 600);
            fr.svg.push(text(nameX - Math.round(fs * 0.55) - w, base, "=", { size: Math.round(numSize * 0.7), fill: p.muted, family: "display", weight: 600, anchor: "end", role: "ek-rank", ground: focus ? p.wash : p.paper }));
        }
        fr.svg.push(text(nameX - Math.round(fs * 0.55), base, rk.replace("=", ""), { size: numSize, fill: focus ? p.ink : top3 ? p.accent : p.muted, family: "display", weight: 600, anchor: "end", role: "ek-rank", ground: focus ? p.wash : p.paper }));
        // One bold figure a row, as on the page: names are regular, your place's name is bold.
        const nw = focus ? 600 : 400;
        const room = nameW - (l.mv !== null ? fs * 1.6 : 0);
        const nm = f.nameRow && textWidth(l.row.name, fs, "sans", nw) > room ? fit(l.row.name, room, f.minRow, f.minRow, "sans", nw) : fit(l.row.name, room, fs, f.minRow, "sans", nw);
        fr.svg.push(text(nameX, base, nm.s, { size: nm.size, fill: p.ink, weight: nw, role: "ek-row", ground: focus ? p.wash : p.paper }));
        if (l.mv !== null && l.mv !== undefined && l.mv !== 0) {
            const mx = nameX + textWidth(nm.s, nm.size, "sans", nw) + Math.round(fs * 0.35);
            // The triangle is drawn, not typed: the card faces carry no geometric shapes.
            const ms = Math.max(f.min, Math.round(fs * 0.7)), t = ms * 0.55, ty = base - ms * 0.35;
            const tri = l.mv > 0 ? `M${r1(mx)} ${r1(ty + t / 2)}L${r1(mx + t)} ${r1(ty + t / 2)}L${r1(mx + t / 2)} ${r1(ty - t / 2)}Z` : `M${r1(mx)} ${r1(ty - t / 2)}L${r1(mx + t)} ${r1(ty - t / 2)}L${r1(mx + t / 2)} ${r1(ty + t / 2)}Z`;
            fr.svg.push(`<path d="${tri}" fill="${p.muted}"/>`);
            fr.svg.push(text(mx + t + 6, base, String(Math.abs(l.mv)), { size: ms, fill: p.muted, weight: 600, role: "ek-move", ground: focus ? p.wash : p.paper }));
        }
        fr.svg.push(text(x1, base, vals[i] || "", { size: fs, fill: p.ink, weight: 600, anchor: "end", role: "ek-row", ground: focus ? p.wash : p.paper }));
        const v = num(l.row.cells[col.key]);
        if (v !== null && range && rowH > fs * 1.6) {
            // A dot on the range, on a hairline track that spans it.
            const cy = r1(base + Math.round(fs * 0.36) + barH / 2);
            const cx = nameX + ((v - range.from) / (range.to - range.from)) * nameW;
            fr.svg.push(`<rect x="${r1(nameX)}" y="${r1(cy - 1)}" width="${r1(nameW)}" height="2" fill="${p.ink}" fill-opacity="0.3"/>`);
            fr.svg.push(`<circle cx="${r1(cx)}" cy="${cy}" r="${r1(barH * 1.4)}" fill="${p.accent}" data-ek-dot="1"/>`);
        }
        else if (v !== null && max > 0 && o.bars !== false && rowH > fs * 1.6) {
            const by = r1(base + Math.round(fs * 0.36));
            const bw = Math.max(2, (Math.abs(v) / max) * nameW);
            fr.svg.push(`<rect x="${r1(nameX)}" y="${by}" width="${r1(nameW)}" height="${barH}" fill="${p.ink}" fill-opacity="0.08"/>`);
            fr.svg.push(`<rect x="${r1(nameX)}" y="${by}" width="${r1(bw)}" height="${barH}" fill="${p.accent}" data-ek-bar="1"/>`);
        }
        if (i < list.length - 1 && !focus && list[i + 1].row.id !== o.focus)
            fr.svg.push(`<line x1="${x0}" x2="${x1}" y1="${r1(yT + rowH)}" y2="${r1(yT + rowH)}" stroke="${p.line}" stroke-width="1"/>`);
        fr.alt.push(`${rk || "not ranked"} ${l.row.name} ${withUnit(col, l.row.cells[col.key]) ?? ""}${nm.cut ? " (name shortened on the image)" : ""}`.trim());
    });
    if (ends && range) {
        const y = blockTop + n * rowH + Math.round(f.min * 1.2);
        const end = (x) => scaleEnd(col, x);
        fr.svg.push(text(nameX, y, end(range.from), { size: f.min, fill: p.muted, weight: 400, role: "ek-end", ground: p.paper }));
        fr.svg.push(text(nameX + nameW, y, end(range.to), { size: f.min, fill: p.muted, weight: 400, anchor: "end", role: "ek-end", ground: p.paper }));
        fr.alt.push(`Each figure is a dot on a scale from ${end(range.from)} to ${end(range.to)}, not from zero.`);
    }
}
const req = (fr) => `${fr.f.W}x${fr.f.H}`;
/** The counts line, with the words owed when figures print alike at the source's own places. */
const clash = (line, col) => (col.clashWords ? `${line} ${col.clashWords}.` : line);
function flip(col) { return { ...col, better: (col.better ?? "higher") === "higher" ? "lower" : "higher" }; }
function withCol(data, col) { return { ...data, columns: data.columns.map((c) => (c.key === col.key ? col : c)) }; }
/** One share image. Throws with the reason when the data cannot make it honestly. */
/**
 * A card is rasterised by resvg from the same advances the kit's measure reads, so it is laid
 * out from the advances alone, without the browser text width rule (0.9.1).
 */
function resvgMeasure(draw) {
    const was = measure.browser;
    measure.browser = false;
    try {
        return draw();
    }
    finally {
        measure.browser = was;
    }
}
export function leagueCard(data, rq) {
    return resvgMeasure(() => drawLeagueCard(data, rq));
}
function drawLeagueCard(data, rq) {
    // A range: "league" takes the whole league's lowest and highest figure, the page's scale.
    data = withRanges(data);
    if ((data.level ?? "place") === "business" && !rq.allowBusinesses)
        throw new Error("league card: business level images are off by default; naming businesses on a share image is Tom's decision (allowBusinesses)");
    const theme = rq.theme ?? "dark";
    const key = rq.key ?? data.rankBy;
    const col0 = column(data, key);
    const scope = rq.scope;
    const rowsIn = scope?.rows ?? data.rows;
    const rankRows = scope && !scope.ranksWithin ? data.rows : rowsIn;
    const f = FORMATS[rq.format];
    const n = rq.n ?? 10;
    // Every image states its period: from the counts sentence when it already names it, else in front of it.
    const said = col0.cardCounts ?? col0.counts;
    const periodLine = col0.period && !said.includes(col0.period) ? `${cap(col0.period)}. ${said}` : said;
    const src = sourceLine(data, key, true);
    let fr, title, places = 0;
    // Bars keep the league's scale; when every figure drawn would be under an eighth of it, the
    // image draws figures only rather than a column of stubs (0.9.2), decided once for the image.
    const stubs = (list, max) => !rangeIn(col0) && max > 0 && list.every((r) => Math.abs(num(r.cells[key]) ?? 0) / max < 1 / 8);
    if (rq.template === "top" || rq.template === "bottom") {
        const col = rq.template === "top" ? col0 : flip(col0);
        const d = withCol(data, col);
        const p = placings(d, rankRows, key);
        // Ties can take the first n past what one image holds, and a long title leaves less room:
        // then the image shows fewer places and its counts line says so.
        const max = Math.max(0, ...rankRows.map((r) => Math.abs(num(r.cells[key]) ?? 0)));
        const mv = movement(d, rankRows, key, p);
        title = firstTitle(data, scope, key, rq.template === "top" ? "best" : "worst");
        let nn = Math.min(n, rankedCount(p));
        if (!nn)
            throw new Error("league card: no ranked rows");
        for (;;) {
            const list = firstPlaces(d, rankRows, key, nn, "best");
            if (list.length > n + 1 && nn > 3) {
                nn--;
                continue;
            }
            if (list.length > n + 1)
                throw new Error(`league card: ${list.length} rows tie within the first three places, too many for one image`);
            const fc = fitPlaces(col, list.map((r) => r.cells[key]));
            fr = frame(data, rq, title, [{ s: firstLine(data, list, p, nn, "best") + (rq.template === "bottom" ? `, ${extreme(col0, "worst")} first` : ""), strong: true }, { s: clash(periodLine, fc) }], src);
            const items = list.map((row) => ({ row, pl: p.get(row.id), mv: mv.get(row.id) ?? null }));
            try {
                const bars = !stubs(list, max);
                if (!bars)
                    fr.alt.push("Figures only: every bar would be a stub on the whole league's scale");
                if (f.cols === 2 && items.length > 5) {
                    // One row height for both columns, the larger column's, so the rows line up and the
                    // bars are drawn in both columns or in neither.
                    const half = Math.ceil(items.length / 2), mid = f.W / 2;
                    rows(fr, data, fc, items.slice(0, half), max, { x1: mid - 28, slots: half, bars });
                    rows(fr, data, fc, items.slice(half), max, { x0: mid + 28, slots: half, bars });
                }
                else
                    rows(fr, data, fc, items, max, { bars });
                places = items.length;
                break;
            }
            catch (e) {
                if (!/do not fit/.test(e.message) || nn <= 3)
                    throw e;
                nn--;
            }
        }
    }
    else if (rq.template === "place") {
        const id = rq.place;
        const p = placings(data, rankRows, key);
        const pl = p.get(id);
        const row = data.rows.find((r) => r.id === id);
        if (!row || !pl)
            throw new Error(`league card: no row "${id}" in this league`);
        // The window: places ranked above, the place, places ranked below. A place inside a tie
        // keeps the tie as one line ("and 33 more share 88th") rather than a page of equal rows.
        const order = inOrder(data, rankRows, key, "best", p).filter((r) => p.get(r.id).rank !== null || r.id === id);
        const k = rq.format === "square" || rq.format === "og" ? 2 : 3;
        const mine = pl.rank;
        const above = mine === null ? [] : order.filter((r) => p.get(r.id).rank < mine).slice(-k);
        const below = mine === null ? order.slice(-k) : order.filter((r) => p.get(r.id).rank > mine).slice(0, k);
        const list = [...above, row, ...below];
        const tieNote = pl.level ? `${cap(countWord(pl.level))} more ${pl.level === 1 ? `${data.unit.one} shares` : `${data.unit.many} share`} ${ordinal(mine)}` : "";
        title = `${row.name}: ${col0.noun}`;
        const total = rankedCount(p);
        const mvs = movement(data, rankRows, key, p);
        const mvw = movementWords(mvs.get(id), data.previous);
        const fc = fitPlaces(col0, list.map((r) => r.cells[key]));
        fr = frame(data, rq, title, [{ s: `${standing(data, pl, total)}${scope && scope.kind !== "all" && scope.kind !== "near" ? ` ${scope.phrase}` : ""}${mvw ? `. ${mvw}` : ""}`, strong: true }, { s: clash(periodLine, fc) }], src);
        const max = Math.max(0, ...rankRows.map((r) => Math.abs(num(r.cells[key]) ?? 0)));
        const bars = !stubs(list, max);
        if (!bars)
            fr.alt.push("Figures only: every bar would be a stub on the whole league's scale");
        rows(fr, data, fc, list.map((r) => ({ row: r, pl: p.get(r.id), mv: mvs.get(r.id) ?? null })), max, { focus: id, note: tieNote ? { after: id, text: tieNote } : undefined, bars });
        places = list.length;
    }
    else if (rq.template === "stat") {
        const id = rq.place;
        const p = placings(data, rankRows, key);
        const pl = p.get(id);
        const row = data.rows.find((r) => r.id === id);
        if (!row || !pl)
            throw new Error(`league card: no row "${id}" in this league`);
        title = `${row.name}: ${col0.noun}`;
        const total = rankedCount(p);
        // The figure, the lowest and the highest are what the image prints.
        const vals = rankRows.map((r) => num(r.cells[key])).filter((q) => q !== null);
        const fc = fitPlaces(col0, [row.cells[key], Math.min(...vals), Math.max(...vals)]);
        fr = frame(data, rq, title, [{ s: clash(periodLine, fc) }], src);
        stat(fr, data, fc, row, pl, total, rankRows, key);
        places = 1;
    }
    else {
        const [a, b] = rq.versus ?? [];
        const ra = data.rows.find((r) => r.id === a), rb = data.rows.find((r) => r.id === b);
        if (!ra || !rb || a === b)
            throw new Error("league card: versus takes two different rows of the league");
        title = `${ra.name} and ${rb.name}: ${col0.noun}`;
        fr = frame(data, rq, title, [{ s: periodLine }], src);
        versus(fr, data, [ra, rb], rankRows, key);
        places = 2;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${f.W}" height="${f.H}" viewBox="0 0 ${f.W} ${f.H}" role="img" aria-label="${xesc(title)}">${fr.svg.join("")}</svg>`;
    const alt = `${title}. ${fr.alt.join("; ")}. ${src}.`;
    const card = { template: rq.template, format: rq.format, theme, svg, width: f.W, height: f.H, title, alt, key, places, dropped: fr.dropped };
    const errs = leagueCardErrors(card, data.site);
    if (errs.length)
        throw new Error(`league card failed its gate:\n  ${errs.join("\n  ")}`);
    return card;
}
/** One place's figure, large, its rank, and every ranked place as a tick on one line, the place in the accent. */
function stat(fr, data, col, row, pl, total, rankRows, key) {
    const { f, p } = fr;
    const x = f.pad, w = f.W - 2 * f.pad;
    const area = fr.bottom - fr.top;
    const big = Math.min(Math.round(f.W * 0.17), Math.round(area * 0.32));
    const value = withUnit(col, row.cells[col.key]);
    const st = standing(data, pl, total);
    const stl = wrap(st, w, Math.round(f.minRow * 1.2), "sans", 600);
    // The figure, its standing and the strip sit as one block in the middle of the free area.
    const tickH = Math.round(f.min * 1.4);
    const blockH = big + Math.round(f.min * 1.8) + stl.length * Math.round(f.minRow * 1.5) + Math.round(area * 0.18) + tickH + f.min * 1.2;
    let y = fr.top + big + Math.max(0, Math.round((area - blockH) / 2));
    const v = fit(value ?? "Not ranked", w, big, f.minRow, "display", 600);
    fr.svg.push(text(x, y, v.s, { size: v.size, fill: p.accent, family: "display", weight: 600, role: "ek-row", ground: p.paper }));
    y += Math.round(f.min * 1.8);
    for (const l of stl) {
        fr.svg.push(text(x, y, l, { size: Math.round(f.minRow * 1.2), fill: p.ink, weight: 600, role: "ek-row", ground: p.paper }));
        y += Math.round(f.minRow * 1.5);
    }
    // The strip.
    const vals = rankRows.map((r) => num(r.cells[key])).filter((q) => q !== null);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const sy = Math.min(fr.bottom - f.min * 2.4, y + Math.round(area * 0.18));
    const sx = (q) => x + (hi === lo ? w / 2 : ((q - lo) / (hi - lo)) * w);
    const tick = Math.round(f.min * 1.4);
    fr.svg.push(`<line x1="${x}" x2="${x + w}" y1="${sy}" y2="${sy}" stroke="${p.line}" stroke-width="2"/>`);
    for (const q of vals)
        fr.svg.push(`<line x1="${r1(sx(q))}" x2="${r1(sx(q))}" y1="${sy - tick / 2}" y2="${sy + tick / 2}" stroke="${p.faint}" stroke-width="2" stroke-opacity="0.55"/>`);
    const me = num(row.cells[key]);
    if (me !== null)
        fr.svg.push(`<rect x="${r1(sx(me) - 5)}" y="${sy - tick}" width="10" height="${tick * 2}" fill="${p.accent}" data-ek-focus="${xesc(row.id)}"/>`);
    const better = (col.better ?? "higher") === "higher";
    const lsz = f.min;
    fr.svg.push(text(x, sy + tick + lsz * 1.2, `${showOn(col, lo)} ${better ? extreme(col, "worst") : extreme(col, "best")}`, { size: lsz, fill: p.muted, role: "ek-axis", ground: p.paper }));
    fr.svg.push(text(x + w, sy + tick + lsz * 1.2, `${extreme(col, better ? "best" : "worst")} ${showOn(col, hi)}`, { size: lsz, fill: p.muted, anchor: "end", role: "ek-axis", ground: p.paper }));
    fr.svg.push(text(x, sy - tick - lsz * 0.6, `Each line is one of ${count(vals.length)} ${data.unit.many} ranked`, { size: lsz, fill: p.muted, role: "ek-axis", ground: p.paper }));
    fr.alt.push(`${row.name}: ${value ?? "not ranked"}, ${st}`);
}
/** Two places side by side: each measure a row, each figure with its rank. */
function versus(fr, data, two, rankRows, key) {
    const { f, p } = fr;
    const ms = [column(data, key), ...data.columns.filter((c) => c.key !== key && ["count", "rate", "share", "money", "score", "change"].includes(c.kind))].slice(0, f.cols === 2 ? 2 : 4);
    const x = f.pad, w = f.W - 2 * f.pad, mid = f.W / 2;
    const nsz = Math.round(f.minRow * 1.25);
    let y = fr.top + nsz;
    two.forEach((r, i) => {
        const cx = i === 0 ? x : f.W - x;
        const nm = fit(r.name, w / 2 - 24, nsz, f.minRow, "display", 600);
        fr.svg.push(text(cx, y, nm.s, { size: nm.size, fill: p.ink, family: "display", weight: 600, anchor: i === 0 ? "start" : "end", role: "ek-row", ground: p.paper }));
    });
    y += Math.round(f.min * 0.8);
    const block = (fr.bottom - y) / ms.length;
    ms.forEach((given, mi) => {
        const col = fitPlaces(given, two.map((r) => r.cells[given.key]));
        if (col.clashWords)
            fr.alt.push(col.clashWords);
        const top = y + mi * block;
        const pp = placings(data, rankRows, col.key), total = rankedCount(pp);
        const lab = fit(col.short ?? col.label, w, f.min, f.min, "sans", 400);
        fr.svg.push(`<line x1="${x}" x2="${f.W - x}" y1="${r1(top)}" y2="${r1(top)}" stroke="${p.line}" stroke-width="${mi === 0 ? 2 : 1}"/>`);
        fr.svg.push(text(mid, top + f.min * 1.3, lab.s, { size: lab.size, fill: p.muted, anchor: "middle", role: "ek-axis", ground: p.paper }));
        const vsz = Math.max(f.minRow, Math.min(Math.round(block * (mi === 0 ? 0.42 : 0.34)), mi === 0 ? Math.round(f.W * 0.09) : Math.round(f.minRow * 1.5)));
        two.forEach((r, i) => {
            const cx = i === 0 ? x : f.W - x, anchor = i === 0 ? "start" : "end";
            const val = showOn(col, r.cells[col.key]) ?? "Not published";
            const pl = pp.get(r.id);
            const vy = top + f.min * 1.4 + vsz;
            fr.svg.push(text(cx, vy, val, { size: val === "Not published" ? f.minRow : vsz, fill: mi === 0 ? p.accent : p.ink, family: "display", weight: 600, anchor, role: "ek-row", ground: p.paper }));
            const rk = pl.rank === null ? "Not ranked" : `${pl.level ? "=" : ""}${ordinal(pl.rank)} of ${count(total)}`;
            fr.svg.push(text(cx, vy + f.min * 1.35, rk, { size: f.min, fill: p.muted, weight: 600, anchor, role: "ek-axis", ground: p.paper }));
            fr.alt.push(`${r.name}, ${col.short ?? col.label}: ${withUnit(col, r.cells[col.key]) ?? "not published"}, ${rk}`);
        });
    });
}
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const unx = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
/** Every way an image breaks the grammar, the type floors or contrast, as sentences. Empty when sound. */
export function leagueCardErrors(card, site) {
    return resvgMeasure(() => cardErrors(card, site));
}
function cardErrors(card, site) {
    const f = FORMATS[card.format];
    const s = tokens.sites[site];
    const errs = [];
    const svg = card.svg;
    const root = svg.match(/^<svg[^>]*>/)?.[0] ?? "";
    if (attr(root, "width") !== String(f.W) || attr(root, "height") !== String(f.H))
        errs.push(`not ${f.W}x${f.H}`);
    const rule = svg.match(/<rect[^>]*data-ek-card="rule"[^>]*>/)?.[0];
    if (!rule || attr(rule, "y") !== "0" || attr(rule, "width") !== String(f.W) || attr(rule, "fill") !== s.bright)
        errs.push("no accent rule along the top");
    const texts = [...svg.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].map((m) => ({ a: m[1], t: unx(m[2]), size: Number(attr(m[1], "font-size")), x: Number(attr(m[1], "x")), y: Number(attr(m[1], "y")), cls: attr(m[1], "class") ?? "", fill: attr(m[1], "fill"), ground: attr(m[1], "data-ground"), anchor: attr(m[1], "text-anchor") ?? "start", serif: /Serif/.test(m[1]), weight: Number(attr(m[1], "font-weight")) }));
    const lockup = texts.find((t) => t.cls === "ek-lockup");
    if (!lockup || lockup.t !== s.name || lockup.y > f.H * 0.25)
        errs.push(`no lockup with "${s.name}" at the top`);
    const dom = texts.find((t) => t.cls === "ek-domain");
    if (!dom || dom.t !== s.domain)
        errs.push("the domain is not in the footer");
    const src = texts.filter((t) => t.cls === "ek-source");
    if (!src.length || !src[0].t.startsWith("Source: ") || src.some((t) => t.anchor !== "end"))
        errs.push("the source is not on the right of the footer");
    if (!/data-ek-card="footer"/.test(svg))
        errs.push("no footer rule");
    for (const t of texts) {
        if (t.size < f.min - 0.01)
            errs.push(`"${t.t}" is ${t.size} px, under the ${f.min} px floor`);
        if (t.cls === "ek-row" && t.size < f.minRow - 0.01)
            errs.push(`"${t.t}" is ${t.size} px, under the ${f.minRow} px floor for names and figures`);
        if (DASHES.test(t.t))
            errs.push(`dash in "${t.t}"`);
        const c = contrast(t.fill, t.ground);
        if (c < 4.5)
            errs.push(`"${t.t}" is ${c.toFixed(2)}:1 on its ground, under 4.5:1`);
        const tw = textWidth(t.t, t.size, t.serif ? "display" : "sans", t.weight >= 600 ? 600 : 400);
        const left = t.anchor === "end" ? t.x - tw : t.anchor === "middle" ? t.x - tw / 2 : t.x;
        if (left < f.pad * 0.5 - 1 || left + tw > f.W - f.pad * 0.5 + 1)
            errs.push(`"${t.t}" runs past the edge`);
        const safeEnd = f.H - f.safeBottom;
        // The whole line, cap height included, not only its baseline, keeps out of a story's covered bands.
        if (t.y > safeEnd || t.y < f.safeTop + t.size * 0.75)
            errs.push(`"${t.t}" is outside the safe area`);
    }
    for (const b of svg.matchAll(/<(?:rect[^>]*data-ek-bar|circle[^>]*data-ek-dot)="1"[^>]*>/g)) {
        const fill = attr(b[0], "fill");
        const ground = card.theme === "dark" ? tokens.color.light.ground : tokens.color.light.bg;
        if (contrast(fill, ground) < 3)
            errs.push(`a bar is ${contrast(fill, ground).toFixed(2)}:1 on its ground, under 3:1`);
        break;
    }
    return errs;
}
/** The file name of an image: "top-square-dark". */
export const cardName = (c) => `${c.template}-${c.format}-${c.theme}`;
