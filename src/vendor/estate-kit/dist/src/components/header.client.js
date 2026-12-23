/**
 * The site header, scripts on. Everything here adds to a header that already works without it:
 * the menus are <details>, the door is a link to the site's directory page.
 * Donors (docs/harvest/nav-header.md, search.md, theme-select.md; draft pull request 46):
 *   UK Council Tax   details menus, Escape and click outside, focus back to the summary
 *   a donor drawer  `inert` on what the open phone menu covers
 *   UK Demographics  the door: "/" and Ctrl or Cmd K, arrows, live status, no figure in order
 *   UK Councils      a Retry after a failed load
 *   UK Food Hygiene  one theme state shared by every control, its state in words
 * The door never puts a postcode in an address and, by default, sends it nowhere. Only in lookup
 * mode, where the site has set its own endpoint and the note has named the service, is a full
 * postcode posted, when the reader presses Find it, and resolved to a council in the browser.
 * The chosen place follows the place contract (docs/PLACE.md, place.ts): kept under the one key
 * `estate:place` and announced on document as `estate:place` with { place, from: "header" }.
 */
import { PLACE_EVENT, recallPlace, rememberPlace } from "./place.js";
import { entriesOf, fold, isPage, placeCode, placeFor, postcode, rank } from "../header/door.js";
export function enhanceHeader(doc = document) {
    const root = doc.documentElement;
    const win = doc.defaultView;
    root.classList.add("js");
    const sh = doc.querySelector("[data-sh]");
    if (!sh || sh.dataset.ready)
        return;
    sh.dataset.ready = "1";
    const $$ = (s, r = doc) => [...r.querySelectorAll(s)];
    const store = (() => { try {
        return win.localStorage;
    }
    catch {
        return null;
    } })();
    const get = (k) => { try {
        return store?.getItem(k) ?? null;
    }
    catch {
        return null;
    } };
    const put = (k, v) => { try {
        v === null ? store?.removeItem(k) : store?.setItem(k, v);
    }
    catch { /* storage refused: the choice holds for this page */ } };
    /* The skip link: focus lands in main even where main has no tabindex. */
    const skip = doc.querySelector(".sh-skip");
    skip?.addEventListener("click", () => {
        const t = doc.getElementById(skip.hash.slice(1));
        if (t) {
            if (!t.hasAttribute("tabindex"))
                t.tabIndex = -1;
            t.focus();
        }
    });
    /* Theme: System, Light or Dark, under the site's existing key. */
    const KEY = sh.dataset.themeKey;
    const read = () => { const v = get(KEY); return v === "light" || v === "dark" ? v : "system"; };
    const apply = (v) => {
        if (v === "system")
            root.removeAttribute("data-theme");
        else
            root.setAttribute("data-theme", v);
        put(KEY, v === "system" ? null : v);
        for (const s of $$("[data-theme-select]"))
            s.value = v;
        for (const b of $$("[data-theme-cycle]"))
            b.setAttribute("aria-label", `Colour theme: ${v}. Change theme`);
    };
    apply(read());
    for (const s of $$("[data-theme-select]"))
        s.addEventListener("change", () => apply(s.value));
    const ORDER = ["system", "light", "dark"];
    for (const b of $$("[data-theme-cycle]"))
        b.addEventListener("click", () => apply(ORDER[(ORDER.indexOf(read()) + 1) % 3]));
    /* Menus. */
    const secs = $$(".sh-sec", sh);
    const drawer = sh.querySelector(".sh-drawer");
    const setCovered = (on) => { for (const e of [...doc.body.children])
        if (e !== sh && !e.matches("dialog, script"))
            e.inert = on; };
    for (const d of [...secs, drawer].filter(Boolean)) {
        d.addEventListener("toggle", () => {
            if (d.open && d !== drawer)
                for (const o of secs)
                    if (o !== d)
                        o.open = false; // where details[name] is not supported
            if (d === drawer)
                setCovered(d.open);
        });
    }
    let keys;
    doc.addEventListener("keydown", (e) => {
        if (doc.querySelector("dialog[open]"))
            return;
        if (e.key !== "Escape")
            return keys?.(e);
        const open = [...secs, drawer].find((d) => d?.open);
        if (open) {
            open.open = false;
            open.querySelector("summary").focus();
            e.preventDefault();
        }
    });
    doc.addEventListener("click", (e) => { if (!e.target.closest?.(".sh-sec"))
        for (const s of secs)
            s.open = false; });
    win.matchMedia?.("(min-width: 64rem)").addEventListener?.("change", (m) => { if (m.matches && drawer?.open)
        drawer.open = false; });
    /* The door. */
    const dlg = doc.querySelector("[data-door-dialog]");
    if (!dlg)
        return;
    const input = dlg.querySelector("input");
    const results = dlg.querySelector("[data-door-results]");
    const status = dlg.querySelector("[data-door-status]");
    const openers = $$("[data-door]");
    const pc = JSON.parse(dlg.dataset.postcode);
    const browse = dlg.dataset.browseLabel;
    const IDLE = status.textContent;
    const LOADING = "Loading the place list.";
    let opener = null;
    const open = (from) => {
        opener = from ?? doc.activeElement;
        if (drawer?.open)
            drawer.open = false;
        for (const o of openers)
            o.setAttribute("aria-expanded", "true");
        dlg.showModal();
        input.focus();
        load();
        run();
    };
    dlg.addEventListener("close", () => {
        for (const o of openers)
            o.setAttribute("aria-expanded", "false");
        (opener?.isConnected && opener.offsetParent ? opener : openers.find((o) => o.offsetParent))?.focus();
    });
    dlg.addEventListener("click", (e) => { if (e.target === dlg)
        dlg.close(); });
    dlg.querySelector("[data-door-close]").addEventListener("click", () => dlg.close());
    for (const o of openers) {
        o.setAttribute("aria-expanded", "false");
        o.addEventListener("click", (e) => { e.preventDefault(); open(o); });
    }
    keys = (e) => {
        const typing = e.target.closest?.("input, textarea, select, [contenteditable]");
        if ((e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) {
            e.preventDefault();
            open(null);
        }
    };
    /* The one place memory of the place contract: the chosen place's code, and the event every part listens for. */
    const choose = (e) => {
        const place = placeCode(e);
        rememberPlace(place, win);
        doc.dispatchEvent(new win.CustomEvent(PLACE_EVENT, { detail: { place, from: "header" } }));
    };
    doc.addEventListener(PLACE_EVENT, (e) => { const d = e.detail; if (d?.from !== "header" && typeof d?.place === "string")
        rememberPlace(d.place, win); });
    /* The list: fetched on first open, once; a failed fetch is not kept. */
    let index = null;
    let loading = null;
    const pages = $$(".sh-nav .sh-link, .sh-nav .sh-item > a", sh).map((a) => [a.querySelector("b")?.textContent ?? a.textContent, a.getAttribute("href"), "Page", a.querySelector("span")?.textContent ?? ""]);
    function load() {
        if (index || loading)
            return loading;
        say(LOADING);
        loading = win.fetch(dlg.dataset.index).then((r) => { if (!r.ok)
            throw new Error(); return r.json(); })
            .then((d) => { const en = entriesOf(d); index = [...en, ...pages.filter((p) => !en.some((e) => e[1] === p[1]))]; loading = null; run(); })
            .catch(() => { loading = null; say("The place list did not load. Pages in the menu can still be found."); status.append(" ", retry); run(true); });
        return loading;
    }
    const el = (tag, text, cls) => { const e = doc.createElement(tag); if (cls)
        e.className = cls; if (text != null)
        e.textContent = text; return e; };
    const say = (text) => { status.textContent = text; };
    const retry = el("button", "Retry");
    retry.type = "button";
    retry.addEventListener("click", () => { load(); input.focus(); });
    /** The name with the first matched word underlined, all as text nodes: an index name is never markup. */
    function hit(name, q) {
        const b = el("b");
        const w = q.split(" ")[0];
        const i = fold(name).indexOf(w);
        if (i < 0 || name.length !== fold(name).length)
            b.textContent = name;
        else
            b.append(name.slice(0, i), el("mark", name.slice(i, i + w.length)), name.slice(i + w.length));
        return b;
    }
    const row = (e, q) => {
        const a = el("a");
        a.href = e[1];
        a.append(hit(e[0], q), el("span", [isPage(e) ? "" : e[2], e[3]].filter(Boolean).join(", ")));
        if (!isPage(e))
            a.addEventListener("click", () => choose(e));
        const li = el("li");
        li.append(a);
        return li;
    };
    function run(failed) {
        const raw = input.value.trim();
        const q = fold(raw);
        results.replaceChildren();
        if (!q) {
            const mine = recallPlace(win);
            const e = mine ? (index ?? []).find((x) => placeCode(x) === mine) : undefined;
            if (e) {
                const s = el("section");
                const ul = el("ul");
                s.append(el("h3", "Your place"), ul);
                ul.append(row(e, ""));
                results.append(s);
            }
            if (!failed && !loading)
                say(IDLE);
            return;
        }
        const p = postcode(raw);
        if (p)
            results.append(postcodeBlock(p.code, p.full));
        const list = rank(index ?? pages, raw);
        const groups = new Map();
        for (const e of list) {
            const g = isPage(e) ? "Pages" : "Places";
            groups.set(g, [...(groups.get(g) ?? []), e]);
        }
        let shown = 0;
        for (const [g, rows] of groups) {
            const s = el("section");
            const ul = el("ul");
            s.append(el("h3", `${g} (${rows.length})`), ul);
            for (const r of rows.slice(0, 8)) {
                ul.append(row(r, q));
                shown++;
            }
            results.append(s);
        }
        if (failed)
            return;
        if (!list.length && !p && loading)
            return say(LOADING);
        if (!list.length && !p) {
            say(`Nothing matches "${raw}". Try fewer letters, or browse ${browse.toLowerCase()}.`);
            const a = el("a");
            a.href = dlg.dataset.browse;
            a.append(el("b", browse), el("span", "Directory"));
            const ul = el("ul");
            const li = el("li");
            li.append(a);
            ul.append(li);
            results.append(ul);
        }
        else if (list.length)
            say(`${list.length} ${list.length === 1 ? "match" : "matches"} for "${raw}"${shown < list.length ? `, first ${shown} shown` : ""}.`);
        else
            say(`"${raw}" looks like a postcode.`);
    }
    /** The note under a postcode: its words are the dialog's (doorDialogHtml), for the site's one mode. */
    function postcodeBlock(code, full) {
        const box = el("div", null, "sh-pc");
        const [pre, label, href, post] = full || !pc.part ? pc.note : [pc.part];
        box.append(el("b", code), pre);
        if (label) {
            const a = el("a", label);
            a.href = href;
            box.append(a, post);
        }
        if (full && pc.mode === "lookup" && pc.endpoint) {
            const b = el("button", "Find it");
            b.type = "button";
            b.dataset.find = code;
            b.addEventListener("click", () => lookup(code));
            box.append(el("br"), b);
        }
        return box;
    }
    async function lookup(code) {
        say(`Looking up ${code}.`);
        try {
            // POST, so the postcode is in the body of one request to the stated service and in no address.
            const r = await win.fetch(pc.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ postcodes: [code] }), referrerPolicy: "no-referrer", credentials: "omit" });
            if (!r.ok)
                throw new Error("down");
            const res = (await r.json()).result?.[0]?.result;
            if (!res)
                throw new Error("unknown");
            await load();
            const found = placeFor(index ?? [], { name: res.admin_district, gss: res.codes?.admin_district }, pc.match);
            if (!found)
                return say(`That postcode is in ${res.admin_district ?? "an area this site does not cover"}. No page here matches it.`);
            choose(found);
            say(`That postcode is in ${found[0]}. Opening its page.`);
            win.location.assign(found[1]);
        }
        catch (err) {
            const unknown = err.message == "unknown";
            say(unknown ? `${pc.service} does not know ${code}. Check it, or type the place name.` : "The lookup did not answer. Type the place name instead.");
        }
    }
    input.addEventListener("input", () => run());
    input.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") {
            const f = results.querySelector("a, button");
            if (f) {
                e.preventDefault();
                f.focus();
            }
        }
        if (e.key === "Enter") {
            e.preventDefault();
            (results.querySelector("[data-find]") ?? results.querySelector("a"))?.click();
        }
    });
    results.addEventListener("keydown", (e) => {
        const items = $$("a, button", results);
        const i = items.indexOf(doc.activeElement);
        if (e.key === "ArrowDown" && i < items.length - 1) {
            e.preventDefault();
            items[i + 1].focus();
        }
        if (e.key === "ArrowUp") {
            e.preventDefault();
            (i > 0 ? items[i - 1] : input).focus();
        }
    });
}
