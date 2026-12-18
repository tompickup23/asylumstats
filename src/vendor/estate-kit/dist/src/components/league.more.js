/**
 * The league table's parts loaded on first use: your place's strip and standing, compare, copy
 * link, share, the CSV of the view and the forgiving search. league.client.ts fetches this file
 * when the reader reaches the controls, pins a place (or the address or storage holds one),
 * ticks compare (or the address holds a comparison) or a search matches nothing. The pin
 * itself, its estate:place event, the address and storage are the core's, and work at once.
 */
import { fold, nf, ord } from "./league.client.js";
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const cw = (n) => (n <= 10 ? WORDS[n] : nf(n));
const slug = (s) => fold(s).replace(/ /g, "-");
/** "Burnley is 250th of 331 councils on average food hygiene rating, level with one other." */
export function standing(c, r) {
    const { cfg, st, rows, rankOf } = c;
    const m = cfg.measures[st.m], rk = rankOf(r, st.m);
    if (rk === null)
        return `${r.name} is not ranked on ${m.noun}: ${((c) => c?.querySelector(".ek-lt-why")?.textContent ?? c?.textContent)(r.el.querySelector(`td[data-i="${st.m}"]`)) ?? "no figure"}.`;
    const level = rows.filter((x) => x !== r && rankOf(x, st.m) === rk).length;
    return `${r.name} is ${ord(rk)} of ${nf(c.ranked(st.m))} ${cfg.unit.many} on ${m.noun}${level ? `, level with ${cw(level)} other${level > 1 ? "s" : ""}` : ""}.`;
}
/** The pinned place with the places either side of it on the shown measure. */
export function pinPaint(c) {
    const { st, rows, byId, cfg, $, you } = c;
    const pinBody = $(".ek-lt-pin");
    pinBody.replaceChildren();
    rows.forEach((r) => r.el.classList.toggle("ek-lt-focus", r.id === st.pin));
    const r = byId.get(st.pin);
    you.hidden = !r;
    if (!r) {
        pinBody.hidden = true;
        return;
    }
    const seq = c.order().filter((x) => x.v[st.m] !== null || x === r);
    const at = seq.indexOf(r);
    for (const x of [seq[at - 1], r, seq[at + 1]]) {
        if (!x)
            continue;
        const t = x.el.cloneNode(true);
        // The copy must not share the row's view-transition-name, or a sort's transition aborts.
        t.removeAttribute("id");
        t.hidden = false;
        t.classList.remove("ek-lt-cut");
        t.style.removeProperty("view-transition-name");
        t.tabIndex = -1;
        t.classList.toggle("ek-lt-focus", x === r);
        t.querySelectorAll(".ek-lt-cmpbox").forEach((b) => b.remove());
        pinBody.append(t);
    }
    pinBody.hidden = false;
    $("[data-you]").textContent = standing(c, r);
    const v = $("[data-you-view]"), im = $("[data-you-img]");
    v.hidden = !cfg.placePath;
    im.hidden = !cfg.placeImage;
    if (cfg.placePath)
        v.href = cfg.placePath.replace("{slug}", slug(r.name));
    if (cfg.placeImage)
        im.href = cfg.placeImage.replace("{slug}", slug(r.name));
}
const edits = (a, b) => {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        for (let j = 1; j <= b.length; j++)
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = cur;
    }
    return prev[b.length];
};
/** One slip forgiven in a word of four letters or more, so "burnly" still finds Burnley. */
export const near = (w, s) => {
    if (w.length < 4)
        return false;
    const n = w.length;
    return s.split(" ").some((x) => [x.slice(0, n + 1), x.slice(0, n), x.slice(0, n).slice(0, -1)].some((p) => edits(w, p) <= 1));
};
export function cmpPaint(c) {
    const { st, rows, byId, cfg, doc, act, $ } = c;
    const on = act("cmp").getAttribute("aria-pressed") === "true" || st.cmp.length > 0;
    act("cmp").setAttribute("aria-pressed", String(on));
    rows.forEach((r) => {
        let b = r.el.querySelector(".ek-lt-cmpbox");
        if (on && !b) {
            b = doc.createElement("input");
            b.type = "checkbox";
            b.className = "ek-lt-cmpbox";
            b.setAttribute("aria-label", `Compare ${r.name}`);
            b.addEventListener("change", () => {
                if (b.checked && st.cmp.length >= 4) {
                    b.checked = false;
                    c.say("Four places at most. Untick one first.");
                    return;
                }
                st.cmp = b.checked ? [...st.cmp, r.id] : st.cmp.filter((x) => x !== r.id);
                cmpPaint(c);
                c.write();
            });
            r.el.querySelector("th").prepend(b);
        }
        if (!on && b)
            b.remove();
        if (b)
            b.checked = st.cmp.includes(r.id);
    });
    const chosen = st.cmp.map((x) => byId.get(x));
    $(".ek-lt-cmp").hidden = chosen.length < 2;
    if (chosen.length < 2)
        return;
    const t = doc.createElement("table");
    const head = t.createTHead().insertRow();
    head.append(Object.assign(doc.createElement("th"), { scope: "col", textContent: "Measure" }));
    chosen.forEach((r) => head.append(Object.assign(doc.createElement("th"), { scope: "col", textContent: r.name })));
    const tb = t.createTBody();
    cfg.measures.forEach((m, i) => {
        const tr = tb.insertRow();
        tr.append(Object.assign(doc.createElement("th"), { scope: "row", textContent: m.label }));
        chosen.forEach((r) => {
            const rk = c.rankOf(r, i);
            const cell = r.el.querySelector(`td[data-i="${i}"]`);
            tr.insertCell().textContent = `${cell.querySelector(".ek-lt-num")?.textContent ?? cell.textContent}${rk !== null ? ` (${ord(rk)})` : ""}`;
        });
    });
    $("[data-cmp-t]").replaceChildren(t);
    $("[data-cmp-say]").textContent = `${chosen.map((r) => r.name).join(", ").replace(/, ([^,]*)$/, " and $1")} side by side. Ranks in brackets are among all ${cfg.unit.many} ranked on each measure.`;
}
/** No row shown: say what was asked for, and offer the way back. */
export function empty(c, clear) {
    const { cfg, st, doc } = c, f = Object.values(st.f).filter(Boolean);
    const box = c.$(".ek-lt-empty");
    box.textContent = `No ${cfg.unit.one} matches${st.q ? ` "${st.q}"` : ""}${f.length ? ` in ${f.join(", ")}` : ""}. `;
    const b = doc.createElement("button");
    b.type = "button";
    b.textContent = "Clear the search and filters";
    b.addEventListener("click", clear);
    box.append(b);
}
export async function link(c) {
    try {
        await c.win.navigator.clipboard.writeText(c.win.location.href);
        c.say("Link copied.");
        c.status.textContent = "Link copied.";
    }
    catch {
        c.say("The link is in the address bar.");
    }
}
export function share(c) {
    c.win.navigator.share({ title: c.sec.querySelector(".ek-lt-title")?.textContent ?? "", text: c.you.hidden ? undefined : c.$("[data-you]").textContent ?? undefined, url: c.win.location.href }).catch(() => undefined);
}
export function csv(c) {
    const { cfg, st, doc, win } = c;
    const cell = (s) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const head = ["id", "name", ...cfg.filters, `rank on ${cfg.measures[st.m].full}`, ...cfg.measures.map((m) => m.full), "edition", "source"];
    const lines = [head.map(cell).join(",")];
    for (const r of c.order()) {
        if (r.el.hidden)
            continue;
        const rk = r.el.querySelector(`.ek-lt-r[data-i="${st.m}"] .ek-lt-rn`)?.textContent?.replace(/\s*\(shared\)/, "").replace("Not ranked on " + cfg.measures[st.m].label, "") ?? "";
        lines.push([r.id, r.name, ...cfg.filters.map((k) => r.g[k] ?? ""), rk, ...r.v.map((v) => (v === null ? "" : String(v))), cfg.edition, cfg.source].map(cell).join(","));
    }
    const blob = new Blob(["﻿" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
    const a = Object.assign(doc.createElement("a"), { href: URL.createObjectURL(blob), download: `${cfg.id}${win.location.search ? "-view" : ""}.csv` });
    doc.body.append(a);
    a.click();
    a.remove();
    win.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    c.say("CSV of this view downloaded.");
}
