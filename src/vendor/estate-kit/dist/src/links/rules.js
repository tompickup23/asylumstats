/**
 * The attribution tier rule for links, in one place. Every part of the link generator (the
 * snapshot, the build and the rendered check) asks this module, and this module reads only the
 * register's data (`tier`, `LINK_RULES`), so a ruling is a data change.
 */
import { FAMILY, LINK_RULES } from "../family/registry.js";
const byKey = new Map(FAMILY.map(s => [s.key, s]));
const byDomain = new Map(FAMILY.map(s => [s.domain, s]));
export const isFamilyKey = (key) => byKey.has(key);
/** The family site or the linked nowhere site a host belongs to, `www.` ignored. */
export function siteForHost(host) {
    const h = host.toLowerCase().replace(/^www\./, "");
    const s = byDomain.get(h);
    if (s)
        return { key: s.key };
    const n = LINK_RULES.nowhere.find(x => x.domain === h);
    return n ? { nowhere: n.name } : null;
}
/**
 * Why a page on `from` may not link to a page on `to` (a family key or a domain), or null when it may.
 * A site linking to itself is not a sister link and is never refused here. Inside the family block the
 * isolated tiers do not apply (`LINK_RULES.familyBlockOverridesTiers`); a linked nowhere site is refused everywhere.
 */
export function linkRefusal(from, to, place = "page") {
    const nowhere = LINK_RULES.nowhere.find(x => x.domain === to || x.name === to);
    if (nowhere)
        return `${nowhere.name} is linked from nowhere: ${nowhere.why}`;
    const a = byKey.get(from), b = byKey.get(to) ?? byDomain.get(to);
    if (!a)
        return `"${from}" is not in the family register`;
    if (!b)
        return `"${to}" is not in the family register`;
    if (a.key === b.key)
        return null;
    if (place === "family-block" && LINK_RULES.familyBlockOverridesTiers)
        return null;
    if (LINK_RULES.isolatedTiers.includes(b.tier))
        return `${b.name} is ${b.tier}: no site links to it`;
    if (LINK_RULES.isolatedTiers.includes(a.tier))
        return `${a.name} is ${a.tier}: it links to no other site`;
    return null;
}
export const mayLink = (from, to) => linkRefusal(from, to) === null;
/** The sites a snapshot may read: every family site some other site may link to. */
export const linkableSites = () => FAMILY.filter(s => FAMILY.some(o => o.key !== s.key && mayLink(o.key, s.key))).map(s => s.key);
