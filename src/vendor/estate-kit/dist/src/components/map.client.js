/**
 * The map enhancer (0.10.0; docs/maps/STANDARD.md section 8): progressive, no library. Without
 * it every area is a link to its row in the table and no area is a tab stop. With it, each map
 * drawing becomes one tab stop: arrow keys walk to the nearest area that way (every area reachable), Enter or Space
 * pins, Escape leaves; a live region reads the area; a pointer shows a small card and a click
 * pins; a pinned line names the area and links to its own page, or its table row; "Find an area" pins by name. A pin halos the area in every drawing of the figure (map,
 * inset, hex), is written to the address as ?pin=, remembered under the estate's one place key,
 * and dispatched as `estate:place`; a pin from a league or the header pins the map. A league's
 * `estate:view` dims the areas whose rows its filters hide. Styles: map.css.
 */
import { PLACE_EVENT, VIEW_EVENT, recallPlace, rememberPlace } from "./place.js";
const DIRS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
const AREA = ".ek-map-areas [data-place]";
/** The area's words from its link: "Burnley: 4.1; 2 to under 5.5". */
const wordsOf = (el) => el.closest("a")?.getAttribute("aria-label") ?? el.getAttribute("data-place") ?? "";
/** The nearest box from `from` in a direction: along the axis first, sideways counting double. */
export function nearest(boxes, from, dir) {
    const [ax, ay] = dir === "ArrowLeft" ? [-1, 0] : dir === "ArrowRight" ? [1, 0] : dir === "ArrowUp" ? [0, -1] : [0, 1];
    let best, score = Infinity;
    for (const b of boxes) {
        if (b.code === from.code)
            continue;
        const dx = b.x - from.x, dy = b.y - from.y, along = dx * ax + dy * ay;
        if (along <= 0)
            continue;
        const s = along + 2 * Math.abs(dx * ay - dy * ax);
        if (s < score) {
            score = s;
            best = b;
        }
    }
    return best;
}
/**
 * Where each arrow key goes from each area. Nearest alone can leave an area no arrow reaches
 * (Test Valley, between Winchester and Wiltshire, on the national map), so any area left out
 * is put on the way between the reached area closest to it and that area's next one in the
 * same direction; each pass reaches one more area and loses none, so every area is reachable
 * from the first.
 */
export function arrowGraph(boxes) {
    const g = new Map(boxes.map((b) => [b.code, Object.fromEntries(DIRS.flatMap((d) => { const n = nearest(boxes, b, d); return n ? [[d, n]] : []; }))]));
    const reach = () => {
        const seen = new Set(boxes.length ? [boxes[0].code] : []), queue = boxes.slice(0, 1);
        while (queue.length)
            for (const n of Object.values(g.get(queue.shift().code)))
                if (n && !seen.has(n.code)) {
                    seen.add(n.code);
                    queue.push(n);
                }
        return seen;
    };
    for (let i = 0; i < boxes.length; i++) {
        const seen = reach();
        let best, dist = Infinity;
        for (const u of boxes)
            if (!seen.has(u.code))
                for (const v of boxes)
                    if (seen.has(v.code)) {
                        const d = (u.x - v.x) ** 2 + (u.y - v.y) ** 2;
                        if (d < dist) {
                            dist = d;
                            best = [v, u];
                        }
                    }
        if (!best)
            break;
        const [v, u] = best, dx = u.x - v.x, dy = u.y - v.y;
        const d = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "ArrowRight" : "ArrowLeft") : (dy > 0 ? "ArrowDown" : "ArrowUp");
        const w = g.get(v.code)[d];
        g.get(v.code)[d] = u;
        if (w && w.code !== u.code)
            g.get(u.code)[d] = w;
    }
    return g;
}
export function enhanceMap(fig, win = window) {
    const doc = win.document;
    const svgs = [...fig.querySelectorAll("svg[data-ek-map]")];
    if (!svgs.length || fig.dataset.ekMapOn)
        return;
    fig.dataset.ekMapOn = "1";
    const id = svgs[0].getAttribute("data-ek-map");
    const all = () => [...fig.querySelectorAll(`[data-place]`)].filter((n) => n.closest("svg"));
    const codes = [...new Set(all().map((n) => n.getAttribute("data-place")))];
    const live = doc.createElement("p");
    live.className = "ek-map-live";
    live.setAttribute("aria-live", "polite");
    fig.append(live);
    const card = doc.createElement("div");
    card.className = "ek-map-card";
    card.hidden = true;
    fig.append(card);
    // Find an area: a labelled field with every name, shown only with script.
    const names = new Map();
    for (const n of all())
        names.set(wordsOf(n).split(":")[0].trim(), n.getAttribute("data-place"));
    const find = doc.createElement("p");
    find.className = "ek-map-find";
    const fid = `${id}-find`;
    const lab = doc.createElement("label"), input = doc.createElement("input"), list = doc.createElement("datalist");
    lab.htmlFor = input.id = fid;
    lab.textContent = "Find an area";
    list.id = `${fid}-list`;
    input.setAttribute("list", list.id);
    input.autocomplete = "off";
    for (const nm of [...names.keys()].sort()) {
        const o = doc.createElement("option");
        o.value = nm;
        list.append(o);
    }
    find.append(lab, " ", input, list);
    fig.insertBefore(find, svgs[0].closest(".ek-drawings") ?? svgs[0]);
    // The pinned area in words, with a link to its own page where the site gives one, else to its
    // row in the table (STANDARD.md section 8): a click pins, so the link must stay reachable.
    const pinLine = doc.createElement("p");
    pinLine.className = "ek-map-pinline";
    pinLine.hidden = true;
    fig.insertBefore(pinLine, find.nextSibling);
    const choose = () => { const c = names.get(input.value.trim()); if (c)
        pin(c, true); };
    input.addEventListener("change", choose);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") {
        e.preventDefault();
        choose();
    } });
    let pinned = "";
    function pin(code, tell) {
        if (!codes.includes(code))
            return;
        pinned = code;
        for (const n of all())
            n.toggleAttribute("data-ek-pinned", n.getAttribute("data-place") === code);
        const first = all().find((n) => n.getAttribute("data-place") === code);
        live.textContent = `Pinned: ${wordsOf(first)}`;
        const href = first.closest("a")?.getAttribute("href") ?? "";
        const name = wordsOf(first).split(":")[0].trim();
        const go = doc.createElement("a");
        go.href = href;
        go.textContent = href.startsWith("#") ? `${name} in the table` : `Open ${name}`;
        pinLine.replaceChildren(`Pinned: ${wordsOf(first)}. `, go);
        pinLine.hidden = !href;
        const u = new URL(win.location.href);
        u.searchParams.set("pin", code);
        win.history.replaceState(win.history.state, "", u);
        rememberPlace(code, win);
        if (tell)
            doc.dispatchEvent(new win.CustomEvent(PLACE_EVENT, { detail: { place: code, from: "map", map: id } }));
    }
    for (const svg of svgs) {
        const label = svg.getAttribute("aria-label") ?? "";
        svg.setAttribute("tabindex", "0");
        svg.setAttribute("aria-label", `${label} Arrow keys move between areas, Enter pins one, Escape leaves.`);
        let boxes = null;
        let graph = null;
        let cur;
        const measure = () => (boxes ??= [...svg.querySelectorAll(AREA)].map((el) => { const b = el.getBBox(); const m = el.getCTM(); const p = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(m ?? undefined); return { x: p.x, y: p.y, code: el.getAttribute("data-place"), el }; }));
        const show = (b) => {
            svg.querySelector("[data-ek-current]")?.removeAttribute("data-ek-current");
            cur = b;
            if (!b)
                return;
            b.el.setAttribute("data-ek-current", "");
            live.textContent = wordsOf(b.el);
        };
        svg.addEventListener("keydown", (e) => {
            const k = e.key;
            if (k === "Escape") {
                show(undefined);
                svg.blur();
                return;
            }
            if ((k === "Enter" || k === " ") && cur) {
                e.preventDefault();
                pin(cur.code, true);
                return;
            }
            if (!k.startsWith("Arrow"))
                return;
            e.preventDefault();
            const bs = measure();
            const start = cur ?? bs.find((b) => b.code === pinned) ?? bs[0];
            graph ??= arrowGraph(bs);
            show(cur ? graph.get(cur.code)?.[k] ?? cur : start);
        });
        svg.addEventListener("click", (e) => {
            const el = e.target.closest("[data-place]");
            if (!el)
                return;
            e.preventDefault();
            pin(el.getAttribute("data-place"), true);
        });
        svg.addEventListener("pointerover", (e) => {
            const el = e.target.closest("[data-place]");
            if (!el) {
                card.hidden = true;
                return;
            }
            card.textContent = wordsOf(el);
            const r = fig.getBoundingClientRect();
            card.style.left = `${Math.max(0, e.clientX - r.left + 12)}px`;
            card.style.top = `${e.clientY - r.top + 12}px`;
            card.hidden = false;
        });
        svg.addEventListener("pointerleave", () => { card.hidden = true; });
    }
    doc.addEventListener(PLACE_EVENT, (e) => {
        const d = e.detail;
        if (d && !(d.from === "map" && d.map === id))
            pin(d.place, false);
    });
    // A league's filters hide rows; the map dims the same areas, so both show one subset.
    doc.addEventListener(VIEW_EVENT, (e) => {
        const d = e.detail;
        win.requestAnimationFrame(() => {
            const sec = doc.querySelector(`[data-lt="${d.league}"]`);
            const rows = sec ? [...sec.querySelectorAll("tr[data-place]")] : [];
            const filtered = Object.keys(d.filters ?? {}).length > 0 || !!d.q;
            const shown = new Set(rows.filter((r) => !r.hidden && r.offsetParent !== null).map((r) => r.getAttribute("data-place")));
            for (const n of all())
                n.classList.toggle("ek-map-dim", filtered && rows.length > 0 && !shown.has(n.getAttribute("data-place")));
        });
    });
    const start = new URL(win.location.href).searchParams.get("pin") || recallPlace(win);
    if (start)
        pin(start, false);
}
/** Enhances every kit map on the page. */
export function enhanceMaps(root = document, win = window) {
    for (const svg of root.querySelectorAll("svg[data-ek-map]")) {
        const fig = svg.closest("figure") ?? svg.parentElement;
        if (fig)
            enhanceMap(fig, win);
    }
}
