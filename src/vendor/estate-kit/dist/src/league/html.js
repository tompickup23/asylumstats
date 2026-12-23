/**
 * The league table as one HTML string: the server half of the part, used by
 * LeagueTable.astro and by the string export for a site with no build step. Whole without
 * script (principle 1): every row, every figure, the bar on the ranked measure, the source
 * and the notes are here; the controls band is `hidden` until the script runs.
 *
 * Every measure's rank is written into each row once, as one span per measure, and the
 * table's `data-measure` attribute picks which shows, so changing the measure is one
 * attribute and a reorder, not a redraw of every cell (section 4.9). Every measure cell
 * carries its own bar as a 1000 unit SVG rect, so no inline style is needed (CSP safe) and
 * the bar follows the measure with no script work.
 */
import { tokens } from "../../generated/tokens.js";
import { isMeasure } from "./types.js";
import { column, inOrder, measures, movement, nullText, num, placings, rankedCount } from "./rank.js";
import { count, fitPlaces, fold, longDate, rankText, scaleEnd, show, spoken, withRanges } from "./format.js";
import { leagueTitle, movementWords, orderWords, sourceLine, standing, unitIn } from "./words.js";
import { siteMark } from "./mark.js";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The ordinal rank cell content for every measure: one span each, the shown one picked by CSS. */
function rankCell(row, all, previous) {
    return all.map(({ col, p, m }, i) => {
        const pl = p.get(row.id);
        const t = rankText(pl);
        const top = pl.rank !== null && pl.rank <= 3 ? ` data-top="${pl.rank}"` : "";
        let inner;
        if (pl.rank === null)
            inner = `<span class="ek-lt-vh">Not ranked on ${esc(col.short ?? col.label)}</span>`;
        else if (pl.level)
            inner = `<span aria-hidden="true">=</span>${pl.rank}<span class="ek-lt-vh"> (shared)</span>`;
        else
            inner = t;
        const mv = m.get(row.id);
        const mvHtml = mv === null || mv === undefined ? "" : mv === 0
            ? `<span class="ek-lt-mv ek-lt-mv-0" title="${esc(movementWords(0, previous))}"><span aria-hidden="true">=</span><span class="ek-lt-vh">${esc(movementWords(0, previous))}</span></span>`
            : `<span class="ek-lt-mv ek-lt-mv-${mv > 0 ? "up" : "dn"}" title="${esc(movementWords(mv, previous))}"><span aria-hidden="true">${mv > 0 ? "\u25B2" : "\u25BC"}${Math.abs(mv)}</span><span class="ek-lt-vh">${esc(movementWords(mv, previous))}</span></span>`;
        return `<span class="ek-lt-r" data-i="${i}" data-rk="${pl.rank ?? ""}"${top}><span class="ek-lt-rn">${inner}</span>${mvHtml}</span>`;
    }).join("");
}
function measureCell(col, i, row, max, min, pl, bars = true) {
    const v = num(row.cells[col.key]);
    if (v === null)
        return `<td class="ek-lt-v ek-lt-null" data-i="${i}" data-p="${col.priority}" data-v="">${esc(nullText(col, row))}</td>`;
    const s = show(col, row.cells[col.key]);
    const say = spoken(col, row.cells[col.key]);
    let bar = "";
    if (col.range && col.range !== "league") {
        // A dot on the declared range: a hairline track, the dot a round capped stroke of no length,
        // which keeps its shape when the drawing is stretched to the cell.
        const x = Math.round(((v - col.range.from) / (col.range.to - col.range.from)) * 1000);
        bar = `<svg class="ek-lt-bar ek-lt-dot" viewBox="0 0 1000 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><line x2="1000" y1="5" y2="5"/><line class="ek-lt-dt" x1="${x}" x2="${x}" y1="5" y2="5"/></svg>`;
    }
    else if (bars) {
        const span = Math.max(max, 0) - Math.min(min, 0);
        // Bars from zero: a measure with negative values draws both ways from a zero line.
        const zero = span > 0 ? (-Math.min(min, 0) / span) * 1000 : 0;
        const len = span > 0 ? (Math.abs(v) / span) * 1000 : 0;
        const x = v < 0 ? zero - len : zero;
        bar = `<svg class="ek-lt-bar" viewBox="0 0 1000 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect x="${Math.round(x)}" width="${Math.max(1, Math.round(len))}" height="10"/></svg>`;
    }
    // A figure under the measure's floor is shown, not ranked, and says why beside it (decision 12).
    const why = pl && pl.rank === null && pl.why ? `<span class="ek-lt-sub ek-lt-why">${esc(pl.why)}</span>` : "";
    return `<td class="ek-lt-v" data-i="${i}" data-p="${col.priority}" data-v="${v}">${bar}<span class="ek-lt-num"${say !== s ? ` aria-label="${esc(say)}"` : ""}>${esc(s)}</span>${why}</td>`;
}
/**
 * The labelled ends of a range, under its heading and lined up with the dots: the ends span the
 * drawing's width, and a hidden copy of the widest figure stands in for the figures beside it.
 */
const axis = (col, widest) => col.range && col.range !== "league"
    ? `<span class="ek-lt-ax" aria-hidden="true"><span class="ek-lt-ends"><span>${esc(scaleEnd(col, col.range.from))}</span><span>${esc(scaleEnd(col, col.range.to))}</span></span><span class="ek-lt-num ek-lt-gh">${esc(widest)}</span></span>`
    : "";
const headCell = (col, i, sorted, dir, widest = "") => `<th scope="col" class="ek-lt-c-m" data-i="${i}" data-key="${esc(col.key)}" data-kind="${col.kind}" data-p="${col.priority}"${sorted ? ` aria-sort="${dir}"` : ""}><span class="ek-lt-h" title="${esc(col.label)}">${esc(col.short ?? col.label)}</span>${col.sub ? `<span class="ek-lt-sub">${esc(col.sub)}</span>` : ""}${axis(col, widest)}</th>`;
/** A source line ends with a full stop before the link that follows it, so the two never run together. */
const stop = (s, more) => (more && !/[.!?]$/.test(s) ? `${s}.` : s);
/** The league as HTML. Pure: the same data and options give the same string. */
export function leagueHtml(data, o = {}) {
    const scope = o.scope;
    const rows = scope?.rows ?? data.rows;
    // Places are fitted to the rows this page shows (section 4.14); ranks still come from the full figures.
    // A range: "league" is worked out from the whole league, so every scope page shares the scale.
    const declared = data.columns;
    data = withRanges(data);
    const given = data.columns;
    data = { ...data, columns: data.columns.map((c) => fitPlaces(c, rows.map((r) => r.cells[c.key]))) };
    const rankRows = scope && !scope.ranksWithin ? data.rows : rows;
    const key = o.measure ?? data.rankBy;
    const ms = measures(data);
    const mi = ms.findIndex((c) => c.key === key);
    if (mi < 0)
        throw new Error(`league: "${key}" is not a measure`);
    if (ms.length > 8)
        throw new Error("league: at most 8 measures (the stylesheet holds eight measure slots)");
    const all = ms.map((col) => {
        const p = placings(data, rankRows, col.key);
        return { col, p, m: movement(data, rankRows, col.key, p) };
    });
    const p = all[mi].p;
    const total = rankedCount(p);
    const ordered = inOrder(data, rows, key, "best", p);
    const cut = o.cut ?? 10;
    const id = esc(data.id);
    const level = o.level ?? 2;
    if (level !== 1 && level !== 2 && level !== 3)
        throw new Error(`league: level is 1, 2 or 3, not ${level}`);
    const H = `h${level}`;
    const site = tokens.sites[data.site];
    const title = leagueTitle(data, scope, key);
    const unit = unitIn(data, scope);
    const texts = data.columns.filter((c) => !isMeasure(c.kind));
    const ext = ms.map((col) => {
        const vals = data.rows.map((r) => num(r.cells[col.key])).filter((v) => v !== null);
        return { max: Math.max(0, ...vals), min: Math.min(0, ...vals) };
    });
    // Bars keep the whole league's scale on every page, so a figure never looks bigger on one page
    // than another. On a scope page where every bar would be under an eighth of the track, the bars
    // say nothing: that column shows figures only, and the notes say why (0.9.2).
    const stubs = ms.map((col, i) => {
        if (!scope || scope.kind === "all" || col.range)
            return false;
        const span = ext[i].max - ext[i].min;
        const vs = rows.map((r) => num(r.cells[col.key])).filter((v) => v !== null);
        return span > 0 && vs.length > 0 && vs.every((v) => Math.abs(v) / span < 1 / 8);
    });
    const filters = data.filters ?? [];
    const look = o.look ?? "standings";
    // The last row inside the first `cut` places on the shown measure: the cut line sits under it.
    let cutId = "";
    if (cut > 0 && total > cut)
        for (const r of ordered) {
            const pl = p.get(r.id);
            if (pl.rank !== null && pl.rank <= cut)
                cutId = r.id;
        }
    const brand = (o.brand ?? !o.underBand) === false ? "" : `<p class="ek-lt-brand">${siteMark(data.site)}<span class="ek-lt-site">${esc(site.name)}</span></p>`;
    const scopeNav = o.scopeLinks?.length
        ? `<nav class="ek-lt-scopes" aria-label="The same figures, other leagues"><ul>${o.scopeLinks.map((l) => `<li><a href="${esc(l.path)}"${l.current ? ` aria-current="page"` : ""}>${esc(l.label)}</a></li>`).join("")}</ul></nav>`
        : "";
    const col0 = all[mi].col;
    const period = col0.period ? `<span>${esc(col0.period)}</span>` : "";
    // A scope ranked among the whole league (the places either side of one) counts the whole league.
    const meta = `<p class="ek-lt-meta"><span><strong>${count(total)}</strong> ${esc(scope && !scope.ranksWithin ? data.unit.many : unit)} ranked</span>${period}<span>Figures to ${esc(longDate(data.sources[0].edition))}</span></p>`;
    const podium = look === "podium" ? `<ol class="ek-lt-podium" aria-label="First three places">${ordered.filter((r) => (p.get(r.id).rank ?? 99) <= 3).slice(0, 3).map((r) => {
        const pl = p.get(r.id);
        return `<li><span class="ek-lt-pd-rank">${rankText(pl)}</span><span class="ek-lt-pd-name">${esc(r.name)}</span><span class="ek-lt-pd-val">${esc(show(col0, r.cells[col0.key]) ?? "")}</span></li>`;
    }).join("")}</ol>` : "";
    const limits = data.limits?.length ? `<details class="ek-lt-limits"><summary>What this table is not</summary><ul>${data.limits.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></details>` : "";
    const fLabel = (f) => {
        const vals = [...new Set(rows.map((r) => r.groups?.[f.key]).filter((v) => !!v))].sort((a, b) => a.localeCompare(b, "en-GB"));
        if (vals.length < 2)
            return "";
        return `<label class="ek-lt-f"><span>${esc(f.label)}</span><select data-filter="${esc(f.key)}"><option value="">${esc(f.all)}</option>${vals.map((v) => `<option>${esc(v)}</option>`).join("")}</select></label>`;
    };
    // The controls are the band's lower deck: a <details>, open on a wide table, one "Filter and
    // sort" button on a narrow one; hidden until the script runs, so nothing inert is drawn.
    const controls = `<details class="ek-lt-controls" open hidden><summary>Filter and sort</summary><div class="ek-lt-sheet">
<label class="ek-lt-f ek-lt-find"><span>Find a ${esc(data.unit.one)}</span><input type="search" data-q autocomplete="off" spellcheck="false"></label>
<label class="ek-lt-f ek-lt-by"><span>Rank by</span><select data-by>${ms.map((c, i) => `<option value="${esc(c.key)}"${i === mi ? " selected" : ""}>${esc(c.short ?? c.label)}, ${esc(orderWords(c))}</option><option value="${esc(c.key)}:worst">${esc(c.short ?? c.label)}, ${esc(orderWords(c, "worst"))}</option>`).join("")}</select></label>
<label class="ek-lt-f ek-lt-pinf"><span>Your ${esc(data.unit.one)}</span><input data-pin list="${id}-names" autocomplete="off" spellcheck="false"><datalist id="${id}-names">${data.rows.map((r) => `<option value="${esc(r.name)}"></option>`).join("")}</datalist></label>
${filters.map(fLabel).join("")}
<div class="ek-lt-acts"><button type="button" data-act="cmp" aria-pressed="false">Compare</button><button type="button" data-act="share" hidden>Share</button><button type="button" data-act="link">Copy link</button><button type="button" data-act="csv">CSV of this view</button><button type="button" data-act="reset" hidden>Reset</button></div>
</div></details>`;
    const standingBox = `<div class="ek-lt-you" hidden><p class="ek-lt-you-say" data-you></p><p class="ek-lt-you-acts"><a data-you-view hidden>Open this view</a> <a data-you-img hidden>Image of this view</a> <button type="button" data-act="unpin">Unpin</button></p></div><div class="ek-lt-cmp" hidden><p class="ek-lt-cmp-say" data-cmp-say></p><div class="ek-lt-cmp-t" data-cmp-t></div></div>`;
    const status = `<p class="ek-lt-status" data-status aria-hidden="true"></p><p class="ek-lt-vh" role="status" data-live></p>`;
    const groupKey = filters[0]?.key;
    // The widest figure each range column prints, so its labelled ends line up with its dots.
    const widestOf = (c) => rows.map((r) => show(c, r.cells[c.key]) ?? "").reduce((a, b) => (b.length > a.length ? b : a), "");
    const head = `<thead><tr><th scope="col" class="ek-lt-c-rank">Rank</th><th scope="col" class="ek-lt-c-name">${esc(data.unit.one.charAt(0).toUpperCase() + data.unit.one.slice(1))}${groupKey ? `<span class="ek-lt-sub">and ${esc(filters[0].label.toLowerCase())}</span>` : ""}</th>${ms.map((c, i) => headCell(c, i, i === mi, (c.better ?? "higher") === "higher" ? "descending" : "ascending", c.range ? widestOf(c) : "")).join("")}${groupKey ? `<th scope="col" class="ek-lt-c-g"><span class="ek-lt-h">${esc(filters[0].label)}</span></th>` : ""}${texts.map((c) => `<th scope="col" class="ek-lt-c-t" data-kind="${c.kind}" data-p="${c.priority}" data-key="${esc(c.key)}"><span class="ek-lt-h">${esc(c.short ?? c.label)}</span></th>`).join("")}</tr></thead>`;
    const body = ordered.map((r) => {
        const g = filters.map((f) => (r.groups?.[f.key] ? ` data-g-${esc(f.key)}="${esc(r.groups[f.key])}"` : "")).join("");
        const search = fold([r.name, ...(r.alias ?? [])].join(" "));
        const name = r.href ? `<a href="${esc(r.href)}">${esc(r.name)}</a>` : esc(r.name);
        const grp = groupKey && r.groups?.[groupKey] ? `<span class="ek-lt-grp">${esc(r.groups[groupKey])}</span>` : "";
        const cls = r.id === cutId ? ` class="ek-lt-cut"` : "";
        return `<tr id="${id}-${esc(r.id)}" data-id="${esc(r.id)}" data-place="${esc(r.id)}" data-s="${esc(search)}"${g}${cls}><td class="ek-lt-rk">${rankCell(r, all, data.previous)}</td><th scope="row" class="ek-lt-nm">${name}${grp}</th>${ms.map((c, i) => measureCell(c, i, r, ext[i].max, ext[i].min, all[i].p.get(r.id), !stubs[i])).join("")}${groupKey ? `<td class="ek-lt-gc">${esc(r.groups?.[groupKey] ?? "")}</td>` : ""}${texts.map((c) => `<td class="ek-lt-t" data-p="${c.priority}">${esc(show(c, r.cells[c.key]) ?? "")}</td>`).join("")}</tr>`;
    }).join("\n");
    const caption = `<caption class="ek-lt-vh">${esc(title)}. ${count(rows.length)} ${esc(data.unit.many)}, ${count(total)} ranked on ${esc(col0.short ?? col0.label)}. Column headings sort the table once the page's script has run.</caption>`;
    const notes = [];
    notes.push({ term: "What is counted", text: data.counts });
    for (const c of ms)
        notes.push({ term: c.label, text: c.counts + (c.basis.basis === "derived" ? ` Worked out by the site from ${c.basis.from}.` : "") });
    notes.push({ term: "Ties", text: `${data.unit.many.charAt(0).toUpperCase() + data.unit.many.slice(1)} with the same figure share a rank, marked "=", and the next rank is skipped (1, 2, =3, =3, 5). Ranks are among the ${count(rankRows.length)} ${data.unit.many} in ${scope && scope.ranksWithin && scope.kind !== "all" ? "this league" : "the whole league"}.` });
    for (const c of ms) {
        const r = c.range;
        if (r && r !== "league")
            notes.push({ term: `Scale of ${c.short ?? c.label}`, text: `Each figure is a dot on a scale from ${scaleEnd(c, r.from)} to ${scaleEnd(c, r.to)}, not a bar from zero, so close figures can be told apart.${declared.find((g) => g.key === c.key)?.range === "league" ? " The scale runs from the lowest to the highest figure in the whole league, rounded outward, so it is the same on every page of this league." : ""} The ends are labelled under the heading.` });
    }
    ms.forEach((c, i) => {
        if (stubs[i])
            notes.push({ term: `Bars on ${c.short ?? c.label}`, text: `Not drawn on this page: every figure here is under an eighth of the highest in the whole league, ${scaleEnd(c, ext[i].max)}, so each bar would be a stub. Bars keep the whole league's scale, so a figure never looks bigger on one page than on another.` });
    });
    const floors = ms.filter((c) => c.rankFloor);
    for (const c of floors)
        notes.push({ term: `Not ranked on ${c.short ?? c.label}`, text: c.rankFloor.reason });
    if (data.previous)
        notes.push({ term: "Movement", text: `Places moved since ${data.previous.label}, among the ${data.unit.many} ranked in both editions. A ${data.unit.one} not ranked in either has no mark.` });
    const fitted = ms.filter((c) => c.clashWords || (given.find((g) => g.key === c.key).decimals ?? 0) !== c.decimals);
    if (fitted.length)
        notes.push({ term: "Figures", text: fitted.map((c) => c.clashWords ?? `${c.short ?? c.label} prints to ${c.decimals} place${c.decimals === 1 ? "" : "s"} here, the fewest that keep every two different ranks apart`).join(". ") + ". The CSV of this view has every figure in full." });
    for (const n of data.notes ?? [])
        notes.push(n);
    const sources = data.sources.map((s) => `<li>${esc(stop(s.line ?? `${s.publisher}, ${s.title}, ${s.table}, ${longDate(s.edition)}${s.published ? `, published ${longDate(s.published)}` : ""}`, !!s.url))}${s.url ? ` <a href="${esc(s.url)}">Source page</a>` : ""}${s.licence ? `. ${esc(s.licence)}` : ""}</li>`).join("");
    const foot = `<footer class="ek-lt-foot">
<div class="ek-lt-src"><p class="ek-lt-src-h">Source</p><ul>${sources}</ul>${data.csvUrl ? `<p><a href="${esc(data.csvUrl)}" download>Full table as CSV</a></p>` : ""}</div>
<dl class="ek-lt-notes">${notes.map((n) => `<dt>${esc(n.term)}</dt><dd>${esc(n.text)}</dd>`).join("")}</dl>
${o.images?.length ? `<p class="ek-lt-imgs">Images of this table: ${o.images.map((im) => `<a href="${esc(im.href)}">${esc(im.label)}</a>`).join(", ")}</p>` : ""}
<p class="ek-lt-sig">${siteMark(data.site)}<span class="ek-lt-domain">${esc(site.domain)}</span><span class="ek-lt-sigsrc">${esc(sourceLine(data, key).replace(/^Source: /, ""))}</span></p>
</footer>`;
    const config = JSON.stringify({
        id: data.id, unit: data.unit, rankBy: data.rankBy, cut,
        measures: ms.map((c) => ({ key: c.key, label: c.short ?? c.label, full: c.label, noun: c.noun ?? c.label, kind: c.kind, better: c.better ?? "higher", words: [orderWords(c), orderWords(c, "worst")] })),
        filters: filters.map((f) => f.key), placeImage: o.placeImage ?? "", placePath: o.placePath ?? "", ranksWithin: scope ? scope.ranksWithin : true,
        previous: data.previous?.label ?? "", edition: data.sources[0].edition, source: sourceLine(data, key).replace(/^Source: /, "")
    }).replace(/</g, "\\u003c");
    return `<section class="ek-lt" id="${id}" data-lt="${id}" data-look="${look}" data-lt-site="${esc(data.site)}"${o.underBand ? " data-ek-under-band" : ""} data-measure="${mi}" data-dir="best" aria-labelledby="${id}-h">
<header class="ek-lt-head">${brand}<${H} class="ek-lt-title" id="${id}-h">${esc(title)}</${H}>
<p class="ek-lt-counts">${esc(data.counts)}</p>${meta}${scopeNav}</header>
${controls}${podium}${limits}${standingBox}${status}
<div class="ek-lt-scroll" role="region" aria-label="${esc(title)}, the table" tabindex="0">
<table class="ek-lt-table">${caption}${head}<tbody class="ek-lt-pin" hidden></tbody><tbody class="ek-lt-body">
${body}
</tbody></table>
<p class="ek-lt-empty" hidden></p>
</div>
${foot}
<script type="application/json" class="ek-lt-config">${config}</script>
</section>`;
}
/** The plain words a row's standing reads as, for a place page beside the league: "12th of 361 councils, level with one other". */
export function standingFor(data, id, key = data.rankBy, scope) {
    const rows = scope && scope.ranksWithin ? scope.rows : data.rows;
    const p = placings(data, rows, key);
    return standing(data, p.get(id), rankedCount(p));
}
export { column };
