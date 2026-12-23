/**
 * The league table's progressive enhancement. The table is whole without it; this script
 * reorders, hides and marks, and never fetches or draws a row. Ranks for every measure are
 * already in the HTML, one span each: a sort is one attribute on the section and one
 * reorder of the body. State lives in the address (and "your place" also in storage).
 *
 * The map contract (docs/LEAGUE-TABLE.md section 4.12): every row carries data-place, its
 * stable place code. Pinning a row dispatches `estate:place` on document with
 * { place, from: "league", league }; an `estate:place` from anything else (a map click)
 * pins that row here. The address parameter `pin` carries the same code. The place is
 * remembered under the one storage key the site's header door and map share, and every change
 * of view dispatches `estate:view` (the estate contract, ./place.ts and docs/PLACE.md).
 */
import { PLACE_EVENT, VIEW_EVENT, recallPlace, rememberPlace, type PlaceDetail, type ViewDetail } from "./place.ts";
export type Cfg = {
  id: string; unit: { one: string; many: string }; rankBy: string; cut: number;
  measures: { key: string; label: string; full: string; noun: string; kind: string; better: string; words: [string, string] }[];
  filters: string[]; placeImage: string; placePath: string; ranksWithin: boolean; previous: string; edition: string; source: string;
};
export type Row = { el: HTMLTableRowElement; id: string; name: string; s: string; v: (number | null)[]; k: (number | null)[]; g: Record<string, string | undefined>; a: number };

const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
const ord = (n: number) => { const t = n % 100; return n + (t > 10 && t < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")); };
const nf = (n: number) => n.toLocaleString("en-GB");
export { ord, nf, fold };
/** What the part loaded on first use is given. */
export type Ctx = {
  cfg: Cfg; st: { m: number; dir: string; name: number; q: string; f: Record<string, string>; pin: string; cmp: string[] };
  rows: Row[]; byId: Map<string, Row>; sec: HTMLElement; doc: Document; win: Window;
  say(t: string): void; write(): void; rankOf(r: Row, i: number): number | null; ranked(i: number): number; order(): Row[];
  act(a: string): HTMLButtonElement; $: <T extends Element>(s: string) => T | null; you: HTMLElement; status: HTMLElement;
};

/** Above BIG rows a reorder draws the FIRST rows at once and the rest CHUNK rows a frame. */
const BIG = 1000, FIRST = 200, CHUNK = 1000;

export function enhanceLeague(sec: HTMLElement, win: Window = window): void {
  const doc = sec.ownerDocument;
  const cfg: Cfg = JSON.parse(sec.querySelector(".ek-lt-config")!.textContent!);
  const $ = <T extends Element>(s: string) => sec.querySelector<T>(s);
  const body = $<HTMLTableSectionElement>(".ek-lt-body")!, pinBody = $<HTMLTableSectionElement>(".ek-lt-pin")!;
  const controls = $<HTMLElement>(".ek-lt-controls")!;
  const many = doc.querySelectorAll(".ek-lt").length > 1;
  const pre = many ? `${cfg.id}.` : "";
  const reduce = win.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const collator = new Intl.Collator("en-GB", { sensitivity: "base", numeric: true });

  const rows: Row[] = [...body.rows].map((el) => ({
    el, id: el.dataset.id!, name: el.querySelector("th")!.textContent!.replace(el.querySelector(".ek-lt-grp")?.textContent ?? "", "").trim(), s: el.dataset.s!,
    v: cfg.measures.map((_, i) => { const d = (el.querySelector(`td[data-i="${i}"]`) as HTMLElement | null)?.dataset.v; return d ? Number(d) : null; }),
    // Ranks per measure (data-rk, empty when not ranked) and filter values, read from the page once: a sort reads no DOM.
    k: cfg.measures.map((_, i) => { const t = el.querySelector<HTMLElement>(`.ek-lt-r[data-i="${i}"]`)?.dataset.rk; return t ? Number(t) : null; }),
    g: Object.fromEntries(cfg.filters.map((f) => [f, el.dataset[`g${f.charAt(0).toUpperCase()}${f.slice(1)}`]])), a: 0
  }));
  [...rows].sort((x, y) => collator.compare(x.name, y.name)).forEach((r, i) => (r.a = i));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const st = { m: cfg.measures.findIndex((m) => m.key === cfg.rankBy), dir: "best" as "best" | "worst", name: 0, q: "", f: {} as Record<string, string>, pin: "", cmp: [] as string[] };
  const def = st.m;

  const rankOf = (r: Row, i: number) => r.k[i];
  const counts = cfg.measures.map((_, i) => rows.filter((r) => r.v[i] !== null && r.k[i] !== null).length);
  const ranked = (i: number) => counts[i];

  // Header buttons: added by script, so no inert control is drawn without it.
  const heads = [...sec.querySelectorAll<HTMLTableCellElement>("thead th")];
  heads.forEach((th) => {
    const i = th.dataset.i !== undefined ? Number(th.dataset.i) : th.classList.contains("ek-lt-c-name") ? -1 : null;
    if (i === null) return;
    const b = doc.createElement("button");
    b.type = "button"; b.className = "ek-lt-sortb";
    b.append(...th.childNodes);
    th.append(b);
    b.addEventListener("click", () => {
      if (i === -1) { st.name = st.name === 1 ? -1 : 1; }
      else if (st.m === i && !st.name) st.dir = st.dir === "best" ? "worst" : "best";
      else { st.m = i; st.dir = "best"; st.name = 0; }
      apply("sort");
    });
  });

  const q = $<HTMLInputElement>("[data-q]")!, by = $<HTMLSelectElement>("[data-by]")!, pinIn = $<HTMLInputElement>("[data-pin]")!;
  const fsel = [...sec.querySelectorAll<HTMLSelectElement>("[data-filter]")];
  const status = $<HTMLElement>("[data-status]")!, live = $<HTMLElement>("[data-live]")!;
  const you = $<HTMLElement>(".ek-lt-you")!;
  const empty = $<HTMLElement>(".ek-lt-empty")!;
  const act = (a: string) => $<HTMLButtonElement>(`[data-act="${a}"]`)!;

  // Read the address, then storage for the pin.
  const P = new URLSearchParams(win.location.search);
  const sort = P.get(`${pre}sort`);
  if (sort === "name") st.name = P.get(`${pre}dir`) === "desc" ? -1 : 1;
  else if (sort) { const i = cfg.measures.findIndex((m) => m.key === sort); if (i >= 0) st.m = i; }
  if (P.get(`${pre}dir`) === "worst") st.dir = "worst";
  st.q = (P.get(`${pre}q`) ?? "").slice(0, 80);
  for (const k of cfg.filters) { const v = P.get(`${pre}${k}`); if (v && fsel.find((s) => s.dataset.filter === k && [...s.options].some((o) => o.value === v))) st.f[k] = v; }
  st.pin = P.get(`${pre}pin`) ?? recallPlace(win);
  if (!byId.has(st.pin)) st.pin = "";
  st.cmp = (P.get(`${pre}cmp`) ?? "").split(",").filter((x) => byId.has(x)).slice(0, 4);

  let timer = 0, jobs = 0, cutRow: HTMLElement | undefined = body.querySelector<HTMLElement>(".ek-lt-cut") ?? undefined;
  function say(text: string, delay = 0) { win.clearTimeout(timer); timer = win.setTimeout(() => (live.textContent = text), delay); }

  let more: typeof import("./league.more.ts") | undefined;
  const load = () => import("./league.more.ts").then((m) => (more = m));
  const ctx: Ctx = { cfg, st, rows, byId, sec, doc, win, say, write, rankOf, ranked, order, act, $, you, status };

  function order(): Row[] {
    if (st.name) return [...rows].sort((x, y) => st.name * (x.a - y.a));
    const i = st.m, lower = cfg.measures[i].better === "lower";
    const r: Row[] = [], rest: Row[] = [];
    for (const x of rows) (x.v[i] !== null && x.k[i] !== null ? r : rest).push(x);
    rest.sort((x, y) => x.a - y.a);
    const s = st.dir === "best" ? 1 : -1;
    r.sort((x, y) => s * ((lower ? 1 : -1) * (x.v[i]! - y.v[i]!)) || x.a - y.a);
    return [...r, ...rest];
  }
  // Search: every word of the query starts a word of the name or an alias. When nothing matches, one
  // slip per word of four letters or more is forgiven, so "burnly" still finds Burnley.
  let close = false;
  let words: string[] = [];
  const said = (r: Row) => !words.length || words.every((w) => ` ${r.s}`.includes(` ${w}`) || (close && more!.near(w, r.s)));
  const matches = (r: Row) => said(r) && cfg.filters.every((k) => !st.f[k] || r.g[k] === st.f[k]);

  function paint(seq: Row[]) {
    let shown = 0;
    // The row holding the cut may be out of the document while a long league is still drawing.
    cutRow?.classList.remove("ek-lt-cut");
    close = false;
    words = fold(st.q).split(" ").filter(Boolean);
    // Nothing matches exactly: the forgiving search is loaded once, then the view is drawn again.
    if (st.q && !seq.some(matches)) { if (more) close = true; else load().then(() => apply("q")); }
    // Reorder and hide with the body out of the document: one change to the page, not one per row.
    // Re-inserting a row restyles all of it, about 22 elements, so a long league puts the rows that
    // fill the first screen in order at once and the rest in chunks, one a frame after it paints,
    // with the table marked busy until it is whole. A new sort drops the chunks still to come.
    const at = body.nextSibling, table = body.parentNode as HTMLTableElement;
    const big = seq.length > BIG && !!win.requestAnimationFrame;
    body.remove();
    if (big) body.replaceChildren();
    let i = 0;
    for (const r of seq) {
      const on = matches(r);
      if (r.el.hidden === on) r.el.hidden = !on;
      if (on) shown++;
      if (!big || i++ < FIRST) body.append(r.el);
    }
    table.insertBefore(body, at);
    const job = ++jobs;
    if (big) {
      table.setAttribute("aria-busy", "true");
      let n = FIRST;
      const step = () => {
        if (job !== jobs) return;
        const f = doc.createDocumentFragment();
        for (const end = Math.min(n + CHUNK, seq.length); n < end; n++) f.append(seq[n].el);
        body.append(f);
        if (n < seq.length) later();
        else table.removeAttribute("aria-busy");
      };
      const later = () => win.requestAnimationFrame(() => win.setTimeout(step));
      later();
    } else table.removeAttribute("aria-busy");
    // One row is in the tab order at a time (the pinned row, else the first shown); the arrows move between rows.
    const tab = rows.find((r) => r.id === st.pin && !r.el.hidden) ?? seq.find((r) => !r.el.hidden);
    for (const r of rows) { const t = r === tab ? 0 : -1; if (r.el.getAttribute("tabindex") !== String(t)) r.el.tabIndex = t; }
    if (!st.name && st.dir === "best" && cfg.cut) {
      let last: Row | undefined;
      for (const r of seq) { const k = r.k[st.m]; if (k !== null && k <= cfg.cut && !r.el.hidden) last = r; }
      if (last && ranked(st.m) > cfg.cut) (cutRow = last.el).classList.add("ek-lt-cut");
    }
    return shown;
  }

  function apply(why: string) {
    sec.dataset.measure = String(st.m);
    sec.dataset.dir = st.dir;
    heads.forEach((th) => {
      const i = th.dataset.i !== undefined ? Number(th.dataset.i) : th.classList.contains("ek-lt-c-name") ? -1 : null;
      const on = i === -1 ? !!st.name : i !== null && !st.name && i === st.m;
      if (!on) th.removeAttribute("aria-sort");
      else if (i === -1) th.setAttribute("aria-sort", st.name === 1 ? "ascending" : "descending");
      else { const lower = cfg.measures[i!].better === "lower"; th.setAttribute("aria-sort", (st.dir === "best") !== lower ? "descending" : "ascending"); }
    });
    by.value = `${cfg.measures[st.m].key}${st.dir === "worst" ? ":worst" : ""}`;
    doc.dispatchEvent(new (win as unknown as typeof globalThis).CustomEvent<ViewDetail>(VIEW_EVENT, { detail: { from: "league", league: cfg.id, measure: cfg.measures[st.m].key, dir: st.dir as ViewDetail["dir"], filters: Object.fromEntries(Object.entries(st.f).filter(([, v]) => v)), q: st.q } }));
    const seq = order();
    const run = () => {
      const shown = paint(seq);
      empty.hidden = shown > 0;
      if (!shown) load().then((m) => m.empty(ctx, clear));
      const m = cfg.measures[st.m];
      const order = st.name ? `by name, ${st.name === 1 ? "A to Z" : "Z to A"}` : `by ${m.noun}, ${m.words[st.dir === "best" ? 0 : 1]}`;
      const among = cfg.ranksWithin ? "" : " Ranks are among the whole league.";
      const filtered = shown < rows.length ? ` Ranks stay among all ${nf(ranked(st.m))} ranked.` : "";
      const spelt = close && shown ? ` No exact match for "${st.q}": close spellings shown.` : "";
      status.replaceChildren(Object.assign(doc.createElement("strong"), { textContent: nf(shown) }), ` of ${nf(rows.length)} ${cfg.unit.many} shown, ${order}.${filtered}${among}${spelt}`);
      say(status.textContent!, why === "q" ? 600 : 0);
      pinPaint();
      cmpPaint();
      write();
    };
    const vt = (doc as any).startViewTransition;
    if (why === "sort" && vt && !reduce && rows.length <= BIG) {
      // Name only the rows in view, before and after, so the transition stays cheap at any length.
      const view = (r: Row) => { const b = r.el.getBoundingClientRect(); return !r.el.hidden && b.bottom > -40 && b.top < win.innerHeight + 40; };
      const named = new Set(rows.filter(view));
      seq.filter(matches).slice(0, 40).forEach((r) => named.add(r));
      named.forEach((r) => r.el.style.setProperty("view-transition-name", `lt-${cfg.id}-${r.a}`));
      const t = vt.call(doc, run);
      t.finished.finally(() => named.forEach((r) => r.el.style.removeProperty("view-transition-name")));
    } else run();
  }

  function clear() { st.q = ""; st.f = {}; q.value = ""; fsel.forEach((s) => (s.value = "")); apply("filter"); }
  function pinPaint() { if (more) more.pinPaint(ctx); else if (st.pin) load().then(() => more!.pinPaint(ctx)); }
  function cmpPaint() { if (more) more.cmpPaint(ctx); else if (st.cmp.length || act("cmp").getAttribute("aria-pressed") === "true") load().then(() => more!.cmpPaint(ctx)); }

  function write() {
    const U = new URL(win.location.href);
    const set = (k: string, v: string) => (v ? U.searchParams.set(`${pre}${k}`, v) : U.searchParams.delete(`${pre}${k}`));
    set("sort", st.name ? "name" : st.m !== def ? cfg.measures[st.m].key : "");
    set("dir", st.name === -1 ? "desc" : !st.name && st.dir === "worst" ? "worst" : "");
    set("q", st.q);
    for (const k of cfg.filters) set(k, st.f[k] ?? "");
    set("pin", st.pin);
    set("cmp", st.cmp.join(","));
    win.history.replaceState(win.history.state, "", U);
    act("reset").hidden = !(st.name || st.m !== def || st.dir !== "best" || st.q || Object.values(st.f).some(Boolean) || st.pin || st.cmp.length);
  }

  function pin(id: string, from = "league") {
    st.pin = byId.has(id) ? id : "";
    rememberPlace(st.pin, win);
    pinIn.value = byId.get(st.pin)?.name ?? "";
    write();
    if (st.pin && from === "league") doc.dispatchEvent(new (win as unknown as typeof globalThis).CustomEvent<PlaceDetail>(PLACE_EVENT, { detail: { place: st.pin, from: "league", league: cfg.id } }));
    load().then((m) => { m.pinPaint(ctx); say(st.pin ? m.standing(ctx, byId.get(st.pin)!) : "Unpinned."); });
  }

  // Wire the controls.
  q.value = st.q;
  fsel.forEach((s) => (s.value = st.f[s.dataset.filter!] ?? ""));
  pinIn.value = byId.get(st.pin)?.name ?? "";
  q.addEventListener("input", () => { st.q = q.value.slice(0, 80); apply("q"); });
  q.addEventListener("keydown", (e) => { if (e.key === "Escape") { q.value = ""; st.q = ""; apply("q"); } });
  fsel.forEach((s) => s.addEventListener("change", () => { st.f[s.dataset.filter!] = s.value; apply("filter"); }));
  by.addEventListener("change", () => { const [k, w] = by.value.split(":"); st.m = cfg.measures.findIndex((m) => m.key === k); st.dir = w === "worst" ? "worst" : "best"; st.name = 0; apply("sort"); });
  // Safari fires no change on Enter in a text field (0.9.1), so Enter chooses too; a choice
  // already pinned is left alone, so the change that may follow does not pin it twice.
  const choose = () => { const f = fold(pinIn.value); const r = rows.find((x) => fold(x.name) === f); if (r && r.id !== st.pin) pin(r.id); else if (!f && st.pin) pin(""); };
  pinIn.addEventListener("change", choose);
  pinIn.addEventListener("keydown", (e) => { if (e.key === "Enter") choose(); });
  act("unpin").addEventListener("click", () => pin(""));
  act("cmp").addEventListener("click", () => { const on = act("cmp").getAttribute("aria-pressed") !== "true"; if (!on) st.cmp = []; act("cmp").setAttribute("aria-pressed", String(on)); cmpPaint(); write(); });
  act("reset").addEventListener("click", () => { st.m = def; st.dir = "best"; st.name = 0; st.q = ""; st.f = {}; st.cmp = []; q.value = ""; fsel.forEach((s) => (s.value = "")); act("cmp").setAttribute("aria-pressed", "false"); pin(""); apply("sort"); });
  // Copy link, share and the CSV live in the part loaded on first use; it is fetched as soon as
  // the reader reaches the controls, so the click still counts as theirs when it runs.
  controls.addEventListener("pointerover", load, { once: true });
  controls.addEventListener("focusin", load, { once: true });
  const later = (a: string, f: "link" | "share" | "csv") => act(a).addEventListener("click", () => load().then((m) => m[f](ctx)));
  later("link", "link"); later("csv", "csv");
  if ("share" in win.navigator) { act("share").hidden = false; later("share", "share"); }
  doc.addEventListener(PLACE_EVENT, (e) => { const d = (e as CustomEvent).detail; if (d?.from !== "league" && byId.has(d?.place)) pin(d.place, d.from); });

  // A click, Enter or Space on a row pins it, as choosing it in "Your place" does. A link, the
  // compare box and any control keep their own meaning, and a click that ends a text selection does not pin.
  const onRow = (e: Event) => {
    const t = e.target as Element, tr = t.closest<HTMLTableRowElement>("tr[data-id]");
    if (!tr || t.closest("a, input, button, label, select")) return;
    if (e.type === "click") { if (win.getSelection?.()?.toString()) return; }
    else {
      const k = (e as KeyboardEvent).key;
      if (t !== tr) return;
      if (k === "ArrowDown" || k === "ArrowUp") {
        e.preventDefault();
        let n = tr as Element | null;
        do n = k === "ArrowDown" ? n!.nextElementSibling : n!.previousElementSibling; while (n && (n as HTMLElement).hidden);
        (n as HTMLElement | null)?.focus();
        return;
      }
      if (k !== "Enter" && k !== " ") return;
      e.preventDefault();
    }
    if (tr.dataset.id !== st.pin) pin(tr.dataset.id!);
  };
  for (const b of [body, pinBody]) { b.addEventListener("click", onRow); b.addEventListener("keydown", onRow); }

  // A row link (#<league>-<code>) clears whatever hides its row.
  const hashRow = () => { const id = decodeURIComponent(win.location.hash.slice(1)); const r = rows.find((x) => x.el.id === id); if (r && !matches(r)) { clear(); r.el.scrollIntoView({ block: "center" }); } };
  win.addEventListener("hashchange", hashRow);

  // On a narrow table the controls start folded behind "Filter and sort", unless the address set a search or a filter.
  if (sec.getBoundingClientRect().width < 640 && !st.q && !Object.values(st.f).some(Boolean)) controls.removeAttribute("open");
  controls.hidden = false;
  sec.classList.add("ek-lt-on");
  apply("load");
  if (st.cmp.length) act("cmp").setAttribute("aria-pressed", "true"), cmpPaint();
  hashRow();
}

export function enhanceLeagues(doc: Document = document): void {
  doc.querySelectorAll<HTMLElement>(".ek-lt[data-lt]").forEach((s) => { if (!s.classList.contains("ek-lt-on")) enhanceLeague(s, doc.defaultView ?? window); });
}
