/**
 * The build step: no network. Joins a consuming site's pages to its sister sites' pages through the
 * snapshot, and returns one links file for that site.
 *
 * A council is joined on its GSS code, a constituency on its PCON24 code; a slug is used only as
 *   the hub or an index records it for that code. Reissued codes (`LINK_RULES.codeSuccession`) are
 *   tried too, and only one may match.
 * A link is written only when its address is in the target's sitemap in the snapshot.
 * Two different addresses passing for one page and one target is an error, and so is one code
 *   matching two hub records. Every such conflict is collected and the build throws once.
 * Every page and target with no link is listed with the reason.
 */
import { FAMILY, JOIN_KEY, LINK_HUB, LINK_RULES, SITE_LINKS } from "../family/registry.js";
import { linkRefusal, isFamilyKey } from "./rules.js";
export const LINKS_SCHEMA = "estate-kit-links/links/1";
export const REASONS = {
    noCode: "the page has no code",
    notInHub: "code not in the UK Places registry",
    noSlug: "no slug recorded for this site",
    notInSitemap: "address not in sitemap",
    notInIndex: "no row for this page in the site's index",
    parentMissing: "the page it sits under is not linked"
};
/** The codes tried for one code: itself, then any it replaced or that replaced it. */
export function codesFor(code) {
    const out = [code, ...(LINK_RULES.codeSuccession[code] ?? [])];
    for (const [next, olds] of Object.entries(LINK_RULES.codeSuccession))
        if (olds.includes(code))
            out.push(next);
    return [...new Set(out)];
}
const fill = (path, slug) => path.replace("{slug}", slug);
/** The targets a site links to, checked against the register and the tier rule. Throws on any target it may not have. */
export function targetsFor(site) {
    const cfg = SITE_LINKS[site];
    if (!cfg)
        throw new Error(`"${site}" is not in the family register`);
    const out = { council: [], constituency: [] };
    for (const [kind, list] of Object.entries(cfg.links ?? {})) {
        for (const t of list) {
            const [to, type] = t.split("/");
            if (!isFamilyKey(to))
                throw new Error(`${site} links to ${t}: "${to}" is not in the family register`);
            const refusal = linkRefusal(site, to);
            if (refusal)
                throw new Error(`${site} may not link to ${t}: ${refusal}`);
            if (to === site)
                throw new Error(`${site} links to itself (${t}); sister links are to other sites`);
            const page = SITE_LINKS[to].pages[type];
            if (!page)
                throw new Error(`${site} links to ${t}: ${to} has no page type "${type}"`);
            if (page.kind !== kind)
                throw new Error(`${site} links its ${kind} pages to ${t}, which is a ${page.kind} page`);
            out[kind].push({ site: to, type, page });
        }
    }
    return out;
}
export function buildLinks(o) {
    const { site, snapshot } = o;
    const targets = targetsFor(site);
    const conflicts = [];
    const sitemap = new Map();
    const data = (s) => {
        const d = snapshot.sites[s];
        if (!d)
            throw new Error(`the snapshot of ${snapshot.taken} holds no ${s}; take one that includes it (estate-kit-links snapshot --for ${site})`);
        return d;
    };
    const urls = (s) => sitemap.get(s) ?? sitemap.set(s, new Set(data(s).urls)).get(s);
    const hub = (kind) => {
        const ix = data(LINK_HUB.site).indexes[LINK_HUB[kind]];
        if (!ix || Array.isArray(ix))
            throw new Error(`the snapshot holds no ${LINK_HUB.site}${LINK_HUB[kind]}`);
        return ix;
    };
    const file = { schema: LINKS_SCHEMA, site, snapshot: { taken: snapshot.taken, sha256: o.snapshotSha256 ?? null }, counts: {}, pages: {}, unmatched: [] };
    for (const kind of ["council", "constituency"]) {
        const input = o.pages[kind];
        if (!input)
            continue;
        if (!targets[kind].length)
            throw new Error(`${site} has ${kind} pages but links them to nothing in the register`);
        const ids = new Set();
        const rows = {};
        const counts = { pages: input.length };
        for (const t of targets[kind])
            counts[`${t.site}/${t.type}`] = 0;
        for (const pg of [...input].sort((a, b) => a.id.localeCompare(b.id))) {
            if (ids.has(pg.id))
                throw new Error(`${kind} page "${pg.id}" is listed twice`);
            ids.add(pg.id);
            const links = [];
            const miss = (t, reason) => file.unmatched.push({ kind, id: pg.id, site: t.site, type: t.type, reason });
            const codes = pg.code ? codesFor(pg.code) : [];
            let hubRec;
            const hubRecord = () => {
                if (hubRec !== undefined)
                    return hubRec;
                const found = codes.map(c => [c, hub(kind)[c]]).filter(([, r]) => r);
                if (new Set(found.map(([, r]) => r.slug)).size > 1)
                    conflicts.push(`${kind} ${pg.id}: ${found.map(([c]) => c).join(" and ")} are both in the UK Places registry`);
                return (hubRec = found[0]?.[1] ?? null);
            };
            const resolved = new Map(); // page type to the slug its link used, for parent joins
            for (const t of targets[kind]) {
                if (!pg.code) {
                    miss(t, REASONS.noCode);
                    continue;
                }
                const j = t.page.join;
                let candidates = [];
                if (j.via === "hub") {
                    const r = hubRecord();
                    if (!r) {
                        miss(t, REASONS.notInHub);
                        continue;
                    }
                    const slugs = [j.coverage ? r.coverage[j.coverage] : undefined, j.shared ? r.slug : undefined].filter((x) => Boolean(x));
                    if (!slugs.length) {
                        miss(t, REASONS.noSlug);
                        continue;
                    }
                    candidates = slugs.map(s => ({ url: data(t.site).origin + fill(t.page.path, s), slug: s }));
                }
                else if (j.via === "index") {
                    const ix = data(t.site).indexes[j.index];
                    if (!Array.isArray(ix))
                        throw new Error(`the snapshot holds no ${t.site}${j.index}`);
                    let rows;
                    if (j.by === "gss")
                        rows = ix.filter(r => r.gss && codes.includes(r.gss));
                    else {
                        const r = hubRecord();
                        if (!r) {
                            miss(t, REASONS.notInHub);
                            continue;
                        }
                        rows = ix.filter(x => x.slug === r.slug);
                    }
                    if (!rows.length) {
                        miss(t, REASONS.notInIndex);
                        continue;
                    }
                    candidates = rows.map(r => ({ url: r.url, slug: r.slug }));
                }
                else {
                    const parentSlug = resolved.get(`${t.site}/${j.parent}`);
                    if (!parentSlug) {
                        miss(t, REASONS.parentMissing);
                        continue;
                    }
                    candidates = [{ url: data(t.site).origin + fill(t.page.path, parentSlug), slug: parentSlug }];
                }
                const live = [...new Map(candidates.filter(c => urls(t.site).has(c.url)).map(c => [c.url, c])).values()];
                if (live.length > 1) {
                    conflicts.push(`${kind} ${pg.id} ${t.site}/${t.type}: ${live.map(c => c.url).join(" and ")} are both in the sitemap`);
                    continue;
                }
                if (!live.length) {
                    miss(t, REASONS.notInSitemap);
                    continue;
                }
                const hit = live[0];
                const slug = hit.slug ?? new URL(hit.url).pathname.split("/").filter(Boolean).at(-1) ?? "";
                resolved.set(`${t.site}/${t.type}`, slug);
                links.push({ site: t.site, type: t.type, url: hit.url, ...(pg.name ? { label: t.page.label.replace("{name}", pg.name) } : {}) });
                counts[`${t.site}/${t.type}`] += 1;
            }
            rows[pg.id] = { code: pg.code, links };
        }
        file.pages[kind] = rows;
        file.counts[kind] = counts;
    }
    if (conflicts.length)
        throw new Error(`conflicting sister links:\n  ${conflicts.join("\n  ")}`);
    return file;
}
/** The links for one page, in the order the register gives, or none. */
export function linksFor(file, kind, id) {
    return file.pages[kind]?.[id]?.links ?? [];
}
/** The name the register gives a site, for showing beside a link. */
export const siteName = (key) => FAMILY.find(s => s.key === key).name;
export { JOIN_KEY };
