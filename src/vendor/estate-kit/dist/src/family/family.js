/**
 * The family block: the publisher's other sites at the foot of a page, and the smallest line that
 * names the publisher. Markup only, as a string, so an Astro site, a Python build and a hand written
 * page all take the same block. No inline style and no script, so a strict CSP needs nothing added.
 */
import { FAMILY, FAMILY_GROUPS, FAMILY_LINES, FOOTERS, PUBLISHER, TITLES } from "./registry.js";
// The family part's one entry (@tompickup23/estate-kit/family): the names the root index
// carried up to 0.7.0, so a site that takes the part imports them all from here.
export { FAMILY, FAMILY_GROUPS, FAMILY_KEYS, FAMILY_LINES, PUBLISHER, TITLES } from "./registry.js";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const byKey = new Map(FAMILY.map(s => [s.key, s]));
const isHost = (site) => site === "tompickup" || byKey.has(site);
/**
 * The groups a host shows, in order, each site flagged where it is the host. The same on every
 * site, less any site the host excludes; a group left with no site is dropped (0.9.1).
 */
export function familyGroups(host, exclude = []) {
    if (!isHost(host))
        throw new Error(`"${host}" is not in the family register`);
    for (const k of exclude) {
        if (!byKey.has(k))
            throw new Error(`exclude: "${k}" is not in the family register`);
        if (k === host)
            throw new Error(`exclude: "${k}" is the reader's own site, which the block always marks in its place`);
    }
    const out = new Set(exclude);
    return FAMILY_GROUPS
        .map((g) => ({ id: g.id, name: g.name, sites: g.sites.filter((k) => !out.has(k)).map((k) => ({ ...byKey.get(k), here: k === host })) }))
        .filter((g) => g.sites.length);
}
/**
 * The sites other than the host, in the related or the family order. The block no longer reads
 * this (it lists the groups, familyGroups); kept for a caller that wants the others.
 */
export function familySites(host, order = "related") {
    if (!isHost(host))
        throw new Error(`"${host}" is not in the family register`);
    const others = FAMILY.filter(s => s.key !== host);
    const self = byKey.get(host);
    if (order === "family" || !self)
        return others;
    const lead = self.related.map(k => byKey.get(k));
    return [...lead, ...others.filter(s => !self.related.includes(s.key))];
}
/** The mark as a standalone SVG: the tile and its glyph on the 64 unit grid. Decorative, so hidden from assistive technology. */
export function familyMark(key) {
    const s = byKey.get(key);
    if (!s)
        throw new Error(`"${key}" is not in the family register`);
    return `<svg class="ek-family-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect width="64" height="64" rx="14" fill="${s.deep}"/>${s.glyph}</svg>`;
}
/**
 * The line that names the publisher. On the publisher's own site there is nothing to say.
 * The link carries rel="author", as the UK Demographics footer does (R684).
 */
export function publisherLine(host, sign = "name") {
    if (sign === "none" || host === "tompickup")
        return "";
    const who = `<a href="${PUBLISHER.url}" rel="author">${esc(PUBLISHER.name)}</a>`;
    return `<p class="ek-family-sign">Published by ${who}${sign === "position" ? `, ${esc(PUBLISHER.position)}` : ""}</p>`;
}
/** WebSite structured data naming the publisher, for a site that has none. One script element's worth of JSON, no more than the footer says. */
export function publisherJsonLd(host) {
    const s = byKey.get(host);
    if (!s)
        throw new Error(`"${host}" is not in the family register`);
    return JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: s.name,
        url: `https://${s.domain}/`,
        publisher: { "@type": "Person", name: PUBLISHER.name, url: PUBLISHER.url }
    });
}
function href(site, to) {
    const path = to?.[site.key];
    if (path === undefined)
        return `https://${site.domain}/`;
    if (!path.startsWith("/") || path.startsWith("//"))
        throw new Error(`a page of record is a path on the site, starting with one slash: "${path}"`);
    return `https://${site.domain}${path}`;
}
/**
 * The block: one `nav` named by its visible heading; in full and compact a list per group, each
 * named by its group name, with the reader's own site in its place, not a link, marked
 * `aria-current="true"` and "(this site)"; in line one sentence of the others. Then the publisher
 * line. No script, no inline style, no new window, no arrow.
 */
export function familyFooterHtml(host, o = {}) {
    const groups = familyGroups(host, o.exclude);
    const variant = o.variant ?? o.density ?? "full";
    if (!["full", "compact", "line"].includes(variant))
        throw new Error(`"${variant}" is not a family footer variant: full, compact or line`);
    const level = o.level ?? 2;
    const id = `ek-family-title${o.id ? `-${esc(o.id)}` : ""}`;
    const title = o.title ?? TITLES[host === "tompickup" ? "publisher" : "family"];
    const item = (s) => {
        const mark = variant === "full" ? familyMark(s.key) : "";
        const about = variant === "full" ? `<span class="ek-family-about">${esc(FAMILY_LINES[s.key].line)}</span>` : "";
        if (s.here)
            return `<li class="ek-family-here" aria-current="true"><span class="ek-family-site">${mark}<span class="ek-family-text"><span><span class="ek-family-name">${esc(s.name)}</span> <span class="ek-family-now">(this site)</span></span>${about}</span></span></li>`;
        return `<li><a class="ek-family-site" href="${esc(href(s, o.to))}">${mark}<span class="ek-family-text"><span class="ek-family-name">${esc(s.name)}</span>${about}</span></a></li>`;
    };
    const body = variant === "line"
        ? `<ul class="ek-family-list">${groups.flatMap((g) => g.sites).filter((s) => !s.here).map(item).join("")}</ul>`
        : groups.map((g) => `<div class="ek-family-group"><p class="ek-family-group-name" id="${id}-${g.id}">${esc(g.name)}</p><ul class="ek-family-list" role="list" aria-labelledby="${id}-${g.id}">${g.sites.map(item).join("")}</ul></div>`).join("");
    return `<nav class="ek-family" aria-labelledby="${id}" data-variant="${variant}" data-host="${host}" data-ground="${FOOTERS[host].ground}">` +
        `<h${level} class="ek-family-title" id="${id}">${esc(title)}${variant === "line" ? ":" : ""}</h${level}>` +
        body + publisherLine(host, o.sign) + `</nav>`;
}
/**
 * The rules that differ by host: the ink of a site whose footer has its own colours. Where the live
 * footer has no muted ink the rule mixes one from the ink. Written into family.css below its marker;
 * tests/family.test.ts holds the file to this string.
 */
export function familyHostCss() {
    return Object.entries(FOOTERS)
        .filter(([, f]) => f.ink)
        .map(([host, f]) => `.ek-family[data-host="${host}"] { --ek-family-ink: ${f.ink}; --ek-family-muted: ${f.muted ?? `color-mix(in srgb, ${f.ink} 74%, transparent)`}; }`)
        .join("\n");
}
