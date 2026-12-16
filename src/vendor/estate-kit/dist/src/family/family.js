/**
 * The family block: the publisher's other sites at the foot of a page, and the smallest line that
 * names the publisher. Markup only, as a string, so an Astro site, a Python build and a hand written
 * page all take the same block. No inline style and no script, so a strict CSP needs nothing added.
 */
import { FAMILY, FOOTERS, PUBLISHER, TITLES } from "./registry.js";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const byKey = new Map(FAMILY.map(s => [s.key, s]));
const isHost = (site) => site === "tompickup" || byKey.has(site);
/** The sites a host lists, in the order it lists them. A host never lists itself. */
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
/** The block. A `nav` landmark named by its heading, one list, one link per site, then the publisher line. */
export function familyFooterHtml(host, o = {}) {
    const sites = familySites(host, o.order);
    const density = o.density ?? "full";
    const level = o.level ?? 2;
    const id = `ek-family-title${o.id ? `-${esc(o.id)}` : ""}`;
    const title = o.title ?? TITLES[host === "tompickup" ? "publisher" : "family"];
    const foot = FOOTERS[host];
    const items = sites.map(s => {
        const about = density === "full" ? `<span class="ek-family-about">${esc(s.about)}</span>` : "";
        return `<li class="ek-family-item"><a class="ek-family-site" href="${esc(href(s, o.to))}" data-family="${s.key}">${familyMark(s.key)}<span class="ek-family-text"><span class="ek-family-name">${esc(s.name)}</span>${about}</span></a></li>`;
    }).join("");
    return `<nav class="ek-family" aria-labelledby="${id}" data-host="${host}" data-ground="${foot.ground}" data-density="${density}">` +
        `<h${level} class="ek-family-title" id="${id}">${esc(title)}</h${level}>` +
        `<ul class="ek-family-list" role="list" data-wide="${sites.length % 4 !== 0 && sites.length % 3 === 0 ? 3 : 4}">${items}</ul>` +
        publisherLine(host, o.sign) +
        `</nav>`;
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
