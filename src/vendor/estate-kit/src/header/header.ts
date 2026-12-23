/**
 * The site header as markup strings: the skip link and the bar, the door dialog and the
 * breadcrumb. Pure functions of the site's data (types.ts) and the page's path, so an Astro site
 * (SiteHeader.astro), a Python build and a hand written page take the same header.
 *
 * Whole with no script: the section menus and the phone menu are `<details>` in `name` groups, the
 * door is a link to the site's directory page. header.client.ts adds Escape, click outside, focus
 * return, the door, its keys and its live status, and the theme control.
 *
 * It reads src/marks/marks.ts for the register mark and nothing that names the publisher, so
 * the `plain` look (UK Public Contracts) carries no family look and no name.
 * Specification: docs/top-of-page/STANDARD.md and DESIGN.md (draft pull request 52), with the
 * decisions of 17 December 2026; docs/SITE-HEADER.md says how a site takes it.
 */
import { SITE_MARKS } from "../marks/marks.ts";
import type { Crumb, DoorPostcode, HeaderConfig, MenuLink, MenuSection } from "./types.ts";

/** The door's postcode mode when a site sets none: the site's own list only, nothing sent. */
export const LOCAL: DoorPostcode = { mode: "local" };

export type { Crumb, DoorPostcode, HeaderConfig, HeaderDoor, MenuLink, MenuSection } from "./types.ts";

const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const DASH = /[\u2013\u2014]| - /; // dash-ok: the pattern itself
const ID = /^[a-z][a-z0-9-]*$/;
const KEY = /^[a-z][a-z0-9-]*$/;

/** A path on the site, as written: one leading slash, optionally a hash. */
const isPath = (h: unknown) => typeof h === "string" && h.startsWith("/") && !h.startsWith("//") && !/\s/.test(h);

/** The page path a link points at, for marking the current page: no hash, no query, one trailing slash. */
export function bare(href: string): string {
  const p = href.split("#")[0].split("?")[0] || "/";
  return p.endsWith("/") || /\.[a-z0-9]+$/i.test(p) ? p : `${p}/`;
}

/** Thrown with every fault in the data at once, each on its own line. */
export class HeaderConfigError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`The site header's data has ${problems.length} ${problems.length === 1 ? "fault" : "faults"}:\n${problems.map((p) => `  ${p}`).join("\n")}`);
    this.name = "HeaderConfigError";
    this.problems = problems;
  }
}

/**
 * Every fault in the data, each naming where it is. Empty means the header can be drawn.
 * The rules: every link a path on the site with a label and a one line description; no
 * description carries a figure (it sits on every page with no source beside it); no dash used
 * as a dash; ids unique; the door says where a postcode goes; a `band` site is in the register
 * and a `plain` site is not, and draws nothing of the family.
 */
export function headerProblems(c: HeaderConfig): string[] {
  const out: string[] = [];
  const say = (where: string, what: string) => out.push(`${where}: ${what}`);
  if (!c || typeof c !== "object") return ["the data is not an object"];
  const look = c.look ?? "band";
  if (look !== "band" && look !== "plain") say("look", `"${look}" is not "band" or "plain"`);
  if (typeof c.site !== "string" || !KEY.test(c.site)) say("site", "a lower case key is needed");
  else if (look === "band" && !(c.site in SITE_MARKS)) say("site", `"${c.site}" has no register mark; a band header is for a family site (use look "plain" for any other)`);
  else if (look === "plain" && c.site in SITE_MARKS) say("site", `"${c.site}" is a family site; the plain look is for a site that takes the behaviour only`);
  if (look === "band" && c.mark !== undefined) say("mark", "a band header draws the register mark; its own mark is for the plain look");
  if (c.mark !== undefined && (typeof c.mark !== "string" || !/^<svg[\s>]/.test(c.mark.trim()) || /<script|\son[a-z]+=/i.test(c.mark))) say("mark", "must be one SVG element with no script");
  if (typeof c.name !== "string" || !c.name.trim()) say("name", "the site's name is needed");
  if (typeof c.domain !== "string" || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(c.domain)) say("domain", "a bare domain is needed, as asylumstats.co.uk");
  if (!c.theme || typeof c.theme.key !== "string" || !KEY.test(c.theme.key)) say("theme.key", "the site's existing theme storage key is needed");
  const words = (where: string, s: unknown, figure: boolean) => {
    if (typeof s !== "string" || !s.trim()) return say(where, "is empty");
    if (DASH.test(s)) say(where, `"${s}" has a dash`);
    if (figure && /\d/.test(s)) say(where, `"${s}" carries a figure; a menu line sits on every page with no source beside it`);
  };
  const link = (where: string, l: MenuLink) => {
    if (!l || typeof l !== "object") return say(where, "is not a link");
    if (!isPath(l.href)) say(`${where}.href`, `"${l.href}" is not a path on the site (one leading slash)`);
    words(`${where}.label`, l.label, false);
    words(`${where}.description`, l.description, true);
  };
  if (!Array.isArray(c.links)) say("links", "a list is needed (it may be empty)");
  else c.links.forEach((l, i) => link(`links[${i}]`, l));
  if (!Array.isArray(c.sections)) say("sections", "a list is needed (it may be empty)");
  else {
    const ids = new Set<string>();
    c.sections.forEach((s: MenuSection, i) => {
      const w = `sections[${i}]`;
      if (!ID.test(s?.id ?? "")) say(`${w}.id`, "lower case letters, digits and hyphens");
      else if (ids.has(s.id)) say(`${w}.id`, `"${s.id}" is used twice`);
      else ids.add(s.id);
      words(`${w}.label`, s?.label, false);
      words(`${w}.description`, s?.description, true);
      if (s?.href !== undefined && !isPath(s.href)) say(`${w}.href`, `"${s.href}" is not a path on the site`);
      if (!Array.isArray(s?.links) || !s.links.length) say(`${w}.links`, "a section holds at least one page");
      else s.links.forEach((l, j) => link(`${w}.links[${j}]`, l));
    });
  }
  if (c.more && (!c.more.label || !c.sections?.length)) say("more", "needs a label and at least one section");
  if (c.tagline !== undefined) words("tagline", c.tagline, true);
  const d = c.door;
  if (!d || typeof d !== "object") say("door", "is needed");
  else {
    words("door.label", d.label, false);
    if (d.placeholder !== undefined) words("door.placeholder", d.placeholder, false);
    if (!d.browse || !isPath(d.browse.href) || !d.browse.label) say("door.browse", "a directory page { href, label } is needed: it is the door with scripts off");
    if (typeof d.index !== "string" || !(isPath(d.index) || /^[a-z0-9][\w./-]*\.json$/i.test(d.index))) say("door.index", "the address of the index file is needed");
    if ("placeKey" in d) say("door.placeKey", "is gone: the place is kept under the one key of the place contract, estate:place (docs/PLACE.md)");
    const p = d.postcode ?? LOCAL;
    if (!["lookup", "local", "none"].includes(p.mode)) say("door.postcode.mode", "\"lookup\", \"local\" or \"none\"");
    else if (p.mode === "lookup") {
      if (!p.service || !p.serviceUrl?.startsWith("https://")) say("door.postcode", "lookup names its service and links its page (https) before the reader sends anything");
      if (!p.endpoint?.startsWith("https://")) say("door.postcode.endpoint", "lookup sends a postcode only to an endpoint the site sets (https); there is no default");
      if (!p.approval?.trim()) say("door.postcode.approval", "lookup sends a postcode to an outside service: record the publisher's approval for this site (docs/SITE-HEADER.md)");
      if (p.match !== undefined && p.match !== "name" && p.match !== "gss") say("door.postcode.match", "\"name\" or \"gss\"");
    } else if (p.mode === "none" && (!p.tool || !isPath(p.tool.href) || !p.tool.label)) say("door.postcode.tool", "none points to the site's own postcode tool { href, label }");
  }
  return out;
}

/** Throws a HeaderConfigError naming every fault, or returns the data. */
export function validateHeader<T extends HeaderConfig>(c: T): T {
  const p = headerProblems(c);
  if (p.length) throw new HeaderConfigError(p);
  return c;
}

const ICON = {
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20 20"/></svg>`,
  menu: `<svg class="sh-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h10"/></svg>`,
  close: `<svg class="sh-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>`,
  caret: `<svg class="sh-caret" viewBox="0 0 10 6" fill="none" aria-hidden="true" focusable="false"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  theme: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>`
};

/** The site's mark at header size: the register tile for a band site, its own SVG for a plain one, else nothing. */
export function headerMark(c: HeaderConfig, cls = "sh-mark"): string {
  if ((c.look ?? "band") === "plain") return c.mark ? c.mark.trim().replace(/^<svg/, `<svg class="${cls}" aria-hidden="true" focusable="false"`) : "";
  const m = (SITE_MARKS as Record<string, { deep: string; glyph: string }>)[c.site];
  return m ? `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect width="64" height="64" rx="14" fill="${m.deep}"/>${m.glyph}</svg>` : "";
}

export interface HeaderOptions {
  /** The page's path, which marks the current page and its section. */
  current: string;
  /** The id of the page's main element, the skip link's target. Default `main`. */
  main?: string;
}

/** The section that holds the current page, if any. */
export function currentSection(c: HeaderConfig, current: string): MenuSection | undefined {
  const here = bare(current);
  return c.sections.find((s) => s.links.some((l) => bare(l.href) === here) || (s.href !== undefined && bare(s.href) === here));
}

/** The skip link and the header. Throws a HeaderConfigError on faulty data. */
export function headerHtml(c: HeaderConfig, o: HeaderOptions): string {
  validateHeader(c);
  const look = c.look ?? "band";
  const here = bare(o.current);
  const cur = (href: string) => (bare(href) === here && !href.includes("#") ? ` aria-current="page"` : "");
  const inSec = (s: MenuSection) => currentSection(c, o.current) === s;
  const note = `<span class="sh-vh">, current section</span>`;
  const item = (l: MenuLink) => `<li><a class="sh-link" href="${esc(l.href)}"${cur(l.href)}><b>${esc(l.label)}</b><span>${esc(l.description)}</span></a></li>`;
  const list = (s: MenuSection) => `<ul class="sh-links">${s.links.map(item).join("")}</ul>`;
  // The foot line (mark, domain, tagline and the browse link) is printed once, at the end of
  // the phone sheet. Until 0.10.0 every open panel ended with it too, so a five section menu
  // linked the browse page ten times from each page's header (UKD audit, Part D item 2).
  const foot = `<div class="sh-foot"><span class="sh-addr">${look === "band" ? headerMark(c, "") : ""}${esc(c.domain)}</span>${c.tagline ? `<span class="sh-tag">${esc(c.tagline)}</span>` : ""}<a class="sh-end" href="${esc(c.door.browse.href)}">${esc(c.door.browse.label)}</a></div>`;
  const disclosure = (label: string, current: boolean, body: string) =>
    `<li class="sh-item"><details class="sh-sec" name="sh-sec"${current ? " data-current" : ""}><summary>${esc(label)}${current ? note : ""}${ICON.caret}</summary><div class="sh-panel"><div class="sh-panel-in${c.more ? " sh-cols" : ""}">${body}</div></div></details></li>`;
  const direct = c.links.map((l) => `<li class="sh-item"><a href="${esc(l.href)}"${cur(l.href)}>${esc(l.label)}</a></li>`).join("");
  const secs = c.more
    ? disclosure(c.more.label, c.sections.some(inSec), c.sections.map((s) => `<div class="sh-col"><p class="sh-h">${esc(s.label)}</p><p class="sh-d">${esc(s.description)}</p>${list(s)}</div>`).join(""))
    : c.sections.map((s) => disclosure(s.label, inSec(s), `<div class="sh-intro"><p class="sh-h">${esc(s.label)}</p><p>${esc(s.description)}</p>${s.href ? `<a href="${esc(s.href)}">All of ${esc(s.label.toLowerCase())}</a>` : ""}</div>${list(s)}`)).join("");
  const accs = c.sections.map((s) => `<details class="sh-acc" name="sh-acc"${inSec(s) ? " open data-current" : ""}><summary><span><b>${esc(s.label)}</b>${inSec(s) ? note : ""}<small>${esc(s.description)}</small></span>${ICON.caret}</summary>${list(s)}</details>`).join("");
  const cards = c.links.length ? `<ul class="sh-direct">${c.links.map((l) => `<li><a href="${esc(l.href)}"${cur(l.href)}><b>${esc(l.label)}</b><span>${esc(l.description)}</span></a></li>`).join("")}</ul>` : "";
  const door = `<a class="sh-door" href="${esc(c.door.browse.href)}" data-door aria-haspopup="dialog">${ICON.search}<span class="sh-door-label">${esc(c.door.label)}</span><kbd aria-hidden="true">/</kbd></a>`;
  const mark = headerMark(c);
  return `<a class="sh-skip" href="#${esc(o.main ?? "main")}">Skip to content</a>` +
    `<header class="sh" data-look="${look}" data-sh data-site="${esc(c.site)}" data-theme-key="${esc(c.theme.key)}" data-pagefind-ignore>` +
    `<div class="sh-bar">` +
    `<a class="sh-lockup" href="/" data-domain="${esc(c.domain)}"${here === "/" ? ` aria-current="page"` : ""}>${mark}<span class="sh-word">${esc(c.name)}</span><span class="sh-vh">, home</span></a>` +
    (direct || secs ? `<nav class="sh-nav" aria-label="Sections"><ul>${direct}${secs}</ul></nav>` : `<span class="sh-nav"></span>`) +
    `<nav class="sh-tools" aria-label="Site tools">${door}` +
    `<a class="sh-icon sh-door-icon" href="${esc(c.door.browse.href)}" data-door aria-haspopup="dialog">${ICON.search}<span class="sh-vh">Search: ${esc(c.door.label.toLowerCase())}</span></a>` +
    `<button class="sh-icon sh-theme" type="button" data-theme-cycle aria-label="Colour theme: system. Change theme">${ICON.theme}</button>` +
    `<details class="sh-drawer" name="sh-drawer"><summary class="sh-icon">${ICON.menu}${ICON.close}<span class="sh-vh">Menu</span></summary>` +
    `<div class="sh-sheet"><div class="sh-sheet-door">${door}</div>${cards}${accs}` +
    `<label class="sh-theme-row"><span>Colour theme</span><select data-theme-select><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>${foot}</div>` +
    `</details></nav></div></header>`;
}

/**
 * What the door says under a postcode, before the reader does anything, for the site's mode:
 * `note` follows a full postcode as [words, link text, link address, words]; `part` follows an
 * outward code alone, which `lookup` never sends.
 */
export function postcodeNote(p: DoorPostcode = LOCAL): { note: [string, string?, string?, string?]; part?: string } {
  if (p.mode === "lookup") return {
    note: [" looks like a postcode. Choose Find it to look up its council: the postcode is sent to ", p.service, p.serviceUrl, ", and nowhere else. It is not stored and never put in an address."],
    part: " is part of a postcode. Type the whole postcode to find its council, or the place name."
  };
  if (p.mode === "local") return { note: [" looks like a postcode. Search here finds places by name in this site's own list and sends nothing anywhere."] };
  return { note: [" looks like a postcode. Search here finds places by name and sends nothing anywhere. ", p.tool!.label, p.tool!.href, "."] };
}

/** The door dialog, placed once per page after main. Data attributes carry what the script needs; no inline script. */
export function doorDialogHtml(c: HeaderConfig): string {
  validateHeader(c);
  const d = c.door;
  const p = d.postcode ?? LOCAL;
  // The endpoint travels only in lookup mode, and only as the site set it: there is no default.
  const pc = { mode: p.mode, match: p.match, service: p.service, ...postcodeNote(p), endpoint: p.mode === "lookup" ? p.endpoint : undefined };
  return `<dialog class="sh-dlg" data-look="${c.look ?? "band"}" data-door-dialog aria-labelledby="sh-dlg-h" data-index="${esc(d.index)}" data-postcode="${esc(JSON.stringify(pc))}" data-browse="${esc(d.browse.href)}" data-browse-label="${esc(d.browse.label)}">` +
    `<h2 class="sh-vh" id="sh-dlg-h">Search ${esc(c.name)}</h2>` +
    `<form role="search" data-door-form><label for="sh-q">${ICON.search}<span class="sh-vh">${esc(d.label)}</span></label>` +
    `<input id="sh-q" type="search" name="q" autocomplete="off" spellcheck="false" enterkeyhint="go"${d.placeholder ? ` placeholder="${esc(d.placeholder)}"` : ""} aria-describedby="sh-status">` +
    `<button class="sh-x" type="button" data-door-close>Close</button></form>` +
    `<div class="sh-res" data-door-results></div>` +
    `<p class="sh-status" id="sh-status"><span role="status" data-door-status>Type a place, a postcode or a topic.</span><span class="sh-keys" aria-hidden="true"><kbd>&uarr;</kbd><kbd>&darr;</kbd> move <kbd>Esc</kbd> close</span></p>` +
    `</dialog>`;
}

/**
 * The breadcrumb's steps, from the same data, so the crumb and the bar cannot disagree: Home,
 * then the current section (linked where it has a page), then the page's title. A page in no
 * section has Home and its title. The home page has none.
 */
export function headerCrumbs(c: HeaderConfig, current: string, title: string): Crumb[] {
  if (bare(current) === "/") return [];
  const s = currentSection(c, current);
  const link = c.links.find((l) => bare(l.href) === bare(current));
  return [{ label: "Home", href: "/" }, ...(s && !link ? [{ label: s.label, ...(s.href && bare(s.href) !== bare(current) ? { href: s.href } : {}) }] : []), { label: title }];
}

/** The breadcrumb as a named nav, for the top of main. */
export function crumbsHtml(crumbs: Crumb[]): string {
  if (!crumbs.length) return "";
  return `<nav class="sh-crumbs" aria-label="Breadcrumb"><ol>${crumbs.map((k, i) => i === crumbs.length - 1
    ? `<li><span aria-current="page">${esc(k.label)}</span></li>`
    : `<li>${k.href ? `<a href="${esc(k.href)}">${esc(k.label)}</a>` : `<span>${esc(k.label)}</span>`}</li>`).join("")}</ol></nav>`;
}
