/**
 * The rendered check: a site runs it on its built output. Every link to another family site must be
 * an address in the snapshot (a sitemap address, or a file the snapshot read, such as a registry a
 * page cites), and no link may break the tier rule. A link to a linked nowhere site always fails.
 * Inside the family block (`<nav class="ek-family">`, the footer of `familyFooterHtml`) the tier
 * rule does not apply (Tom's ruling, 13 December 2026), and a link to a family site's home page
 * passes without a snapshot: the address is the register's own, and a standalone site is never read.
 * A page of record in the block (the `to` option) must still be in the snapshot.
 * A link the site has reviewed by hand passes only if it is listed in `allow` with the review,
 * for that page; it is counted, so it stays visible.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { FAMILY } from "../family/registry.js";
import { linkRefusal, siteForHost } from "./rules.js";
const HREF = /<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
/** The family block as `familyFooterHtml` writes it. It holds no `nav` of its own, so the first closing tag ends it. */
const FAMILY_BLOCK = /<nav\b[^>]*\sclass\s*=\s*(?:"ek-family"|'ek-family')[^>]*>[\s\S]*?<\/nav\s*>/gi;
const HOMES = new Map(FAMILY.map(s => [s.key, `https://${s.domain}/`]));
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#38;/g, "&");
export function checkRendered(site, snapshot, pages, allow = []) {
    const known = new Map();
    for (const [k, d] of Object.entries(snapshot.sites))
        known.set(k, new Set(d.urls));
    for (const f of snapshot.files)
        known.get(f.site)?.add(f.url);
    for (const a of allow)
        if (!a.review?.trim())
            throw new Error(`allowed link ${a.url} on ${a.route} gives no review`);
    const r = { pages: 0, checked: 0, bySite: {}, allowed: [], problems: [] };
    for (const { route, html } of pages) {
        r.pages++;
        const blocks = [...html.matchAll(FAMILY_BLOCK)].map(b => [b.index, b.index + b[0].length]);
        for (const m of html.matchAll(HREF)) {
            const place = blocks.some(([from, to]) => m.index >= from && m.index < to) ? "family-block" : "page";
            const raw = decode((m[1] ?? m[2] ?? "").trim());
            let url;
            try {
                url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
            }
            catch {
                continue;
            }
            if (!/^https?:$/.test(url.protocol))
                continue;
            const owner = siteForHost(url.hostname);
            if (!owner)
                continue;
            if ("key" in owner && owner.key === site)
                continue;
            url.hash = "";
            const href = url.href;
            const to = "key" in owner ? owner.key : url.hostname.replace(/^www\./, "");
            r.checked++;
            if ("key" in owner)
                r.bySite[owner.key] = (r.bySite[owner.key] ?? 0) + 1;
            const refusal = linkRefusal(site, to, place);
            const home = place === "family-block" && "key" in owner && href === HOMES.get(owner.key);
            const missing = "key" in owner && !home && !(url.protocol === "https:" && known.get(owner.key)?.has(href)) ? `${href} is not in the links snapshot of ${snapshot.taken}` : null;
            const reason = refusal ?? missing;
            if (!reason)
                continue;
            const ok = !("nowhere" in owner) && allow.find(a => a.route === route && a.url === href);
            if (ok)
                r.allowed.push({ ...ok, reason });
            else
                r.problems.push(`${route}: ${href}: ${reason}`);
        }
    }
    return r;
}
/** Every HTML file under a built site, as routes ("/seats/burnley/") and their markup. */
export function* distPages(dir) {
    const walk = function* (d) {
        for (const n of readdirSync(d).sort()) {
            const p = join(d, n);
            if (statSync(p).isDirectory())
                yield* walk(p);
            else if (n.endsWith(".html"))
                yield p;
        }
    };
    for (const file of walk(dir)) {
        yield { route: `/${relative(dir, file).split(sep).join("/")}`.replace(/index\.html$/, ""), html: readFileSync(file, "utf8") };
    }
}
export const checkDist = (site, snapshot, dir, allow = []) => checkRendered(site, snapshot, distPages(dir), allow);
