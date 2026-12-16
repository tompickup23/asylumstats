/**
 * The snapshot step: the only part of the link generator that touches the network. It reads each
 * listed site's own sitemap (a sitemap index followed to its children on the same origin) and its
 * published index files, one GET per file, and returns one dated snapshot recording every file's
 * URL, final URL, access time, HTTP status, byte length and sha256.
 *
 * Nothing here runs on import. `takeSnapshot` is given its `fetch`, so a test can hand it a fake
 * and a site's build can never reach the network through this module by accident.
 */
import { createHash } from "node:crypto";
import { FAMILY, LINK_HUB, LINK_RULES, SITE_LINKS } from "../family/registry.js";
import { linkRefusal, linkableSites, mayLink } from "./rules.js";
export const SNAPSHOT_SCHEMA = "estate-kit-links/snapshot/1";
const origin = (site) => `https://${FAMILY.find(s => s.key === site).domain}`;
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const locs = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`, "g"))]
    .map(m => /<loc>\s*([^<\s]+)\s*<\/loc>/.exec(m[0])?.[1])
    .filter((u) => Boolean(u))
    .map(u => u.replace(/&amp;/g, "&"));
/** Keeps only the join fields of an index; the file record's sha256 still covers the whole file as served. */
export function extractIndex(shape, body, base) {
    if (shape === "council-index") {
        if (!Array.isArray(body))
            throw new Error(`${base}: a council index is an array of rows`);
        return body.map((r) => ({ gss: r.gss ?? null, slug: r.slug ?? null, url: new URL(String(r.url), base).href }))
            .sort((a, b) => a.url.localeCompare(b.url));
    }
    const records = Object.values(body?.places ?? body ?? {});
    const code = shape === "ukplaces-places" ? "gss" : "pcon24cd";
    const out = {};
    for (const r of records) {
        if (!r?.[code] || !r.slug)
            throw new Error(`${base}: a registry record has no ${code} or slug`);
        if (out[r[code]])
            throw new Error(`${base}: ${r[code]} is listed twice`);
        const cover = shape === "ukplaces-places" ? r.coverage ?? {} : r;
        const coverage = {};
        for (const s of FAMILY)
            if (cover[s.key]?.hasPage && cover[s.key].slug)
                coverage[s.key] = cover[s.key].slug;
        out[r[code]] = { slug: r.slug, coverage };
    }
    return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
/** The sites a consuming site's links need: each target site, and the hub where a join goes through it. */
export function sitesFor(consumer) {
    const need = new Set();
    for (const targets of Object.values(SITE_LINKS[consumer].links ?? {})) {
        for (const t of targets ?? []) {
            const [site, type] = t.split("/");
            need.add(site);
            let page = SITE_LINKS[site].pages[type];
            while (page?.join.via === "parent")
                page = SITE_LINKS[site].pages[page.join.parent];
            if (page?.join.via === "hub" || (page?.join.via === "index" && page.join.by === "ukplaces-slug"))
                need.add(LINK_HUB.site);
        }
    }
    return FAMILY.map(s => s.key).filter(k => need.has(k));
}
/** Reads the listed sites and returns the snapshot. Any failed read stops the whole step, so a partial snapshot is never written. */
export async function takeSnapshot(o) {
    const now = o.now ?? (() => new Date());
    const sites = o.sites ?? linkableSites();
    for (const site of sites) {
        if (!SITE_LINKS[site])
            throw new Error(`"${site}" is not in the family register`);
        if (!FAMILY.some(s => s.key !== site && mayLink(s.key, site)))
            throw new Error(`${site} is not read: ${linkRefusal(FAMILY.find(s => s.key !== site).key, site)}`);
    }
    const files = [];
    const seen = new Set();
    async function get(site, url) {
        if (seen.has(url))
            throw new Error(`${url} was listed twice; each file is read once`);
        seen.add(url);
        const accessed = now().toISOString();
        const res = await o.fetch(url, { headers: { "user-agent": o.userAgent ?? "estate-kit-links snapshot" }, redirect: "follow" });
        const bytes = new Uint8Array(await res.arrayBuffer());
        files.push({ site, url, finalUrl: res.url || url, accessed, status: res.status, bytes: bytes.length, sha256: sha256(bytes) });
        if (res.status !== 200)
            throw new Error(`${url}: HTTP ${res.status}`);
        if (new URL(res.url || url).origin !== new URL(url).origin)
            throw new Error(`${url} redirected off its site to ${res.url}`);
        return new TextDecoder().decode(bytes);
    }
    const out = {};
    for (const site of sites) {
        const base = origin(site);
        const cfg = SITE_LINKS[site];
        if (!cfg.sitemaps.length)
            throw new Error(`${site} lists no sitemap to read`);
        const urls = new Set();
        const queue = cfg.sitemaps.map(p => base + p);
        while (queue.length) {
            const url = queue.shift();
            const xml = await get(site, url);
            if (!/<(urlset|sitemapindex)\b/.test(xml))
                throw new Error(`${url} is not a sitemap`);
            for (const u of locs(xml, "url"))
                if (new URL(u).origin === base)
                    urls.add(u);
            for (const child of locs(xml, "sitemap"))
                if (new URL(child).origin === base && !seen.has(child))
                    queue.push(child);
        }
        if (urls.size < LINK_RULES.minUrls)
            throw new Error(`${site}: its sitemap lists only ${urls.size} page addresses (fewer than ${LINK_RULES.minUrls})`);
        const indexes = {};
        for (const ix of cfg.indexes)
            indexes[ix.path] = extractIndex(ix.shape, JSON.parse(await get(site, base + ix.path)), base + ix.path);
        out[site] = { origin: base, urls: [...urls].sort(), indexes };
    }
    return {
        schema: SNAPSHOT_SCHEMA,
        taken: files[0].accessed.slice(0, 10),
        note: "Sitemaps and index files of the estate's sites as served on the access date. A sister link is written only when its address is in one of these sitemaps. Written by estate-kit-links snapshot.",
        files,
        sites: out
    };
}
/** The file name a snapshot is written under. */
export const snapshotFileName = (s) => `snapshot-${s.taken}.json`;
/** What is wrong with a snapshot as read from disk: shape, records, and no site the tier rule keeps out. */
export function snapshotProblems(s) {
    const p = [];
    if (s?.schema !== SNAPSHOT_SCHEMA)
        return [`not a links snapshot (schema ${JSON.stringify(s?.schema)})`];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.taken))
        p.push(`taken date ${JSON.stringify(s.taken)} is not a date`);
    if (!s.files?.length)
        p.push("records no file");
    for (const f of s.files ?? []) {
        if (f.status !== 200)
            p.push(`${f.url}: status ${f.status}`);
        if (!/^[0-9a-f]{64}$/.test(f.sha256))
            p.push(`${f.url}: no sha256`);
        if (!Number.isInteger(f.bytes))
            p.push(`${f.url}: no byte length`);
        if (!/^\d{4}-\d{2}-\d{2}T/.test(f.accessed))
            p.push(`${f.url}: no access time`);
        if (new URL(f.url).origin !== origin(f.site))
            p.push(`${f.url}: not on ${f.site}`);
    }
    for (const [site, data] of Object.entries(s.sites ?? {})) {
        if (!FAMILY.some(o => o.key !== site && mayLink(o.key, site)))
            p.push(`${site} is in the snapshot, but no site may link to it`);
        if (data.origin !== origin(site))
            p.push(`${site}: origin ${data.origin}`);
        if (!(s.files ?? []).some(f => f.site === site))
            p.push(`${site}: no file record`);
        for (const u of data.urls)
            if (!u.startsWith(`${data.origin}/`)) {
                p.push(`${site}: ${u} is off its origin`);
                break;
            }
    }
    return p;
}
