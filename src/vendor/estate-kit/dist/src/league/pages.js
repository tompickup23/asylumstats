import { scopesFor, scopePlacings } from "./scopes.js";
import { leagueDescription, leagueTitle } from "./words.js";
import { column, leagueWarnings } from "./rank.js";
import { leagueHtml } from "./html.js";
import { cardName, leagueCard } from "./cards.js";
import { slug } from "./format.js";
/** What a scope page gets unless the site says otherwise: the first ten in every format and
 * theme on each league and group or peer scope, and each place's own window (square and
 * link preview, dark) on its near scope. The bottom template is off: on a measure where more is worse it reads as a
 * "worst 10", which is a site's decision. */
export const DEFAULT_IMAGES = [
    { template: "top", formats: ["square", "portrait", "story", "og"], themes: ["dark", "light"], scopes: ["all", "group", "peers"] },
    // One a place in every league: kept to two images so 361 councils stay near 50 MB.
    { template: "place", formats: ["square", "og"], themes: ["dark"], scopes: ["near"] }
];
// Ties too many for one image, or no ranked row, are data the image cannot carry honestly:
// that image is skipped and its reason kept. Any other failure is a fault and stops the build.
const UNDRAWABLE = /too many for one image|no ranked rows|not ranked/;
const imageSet = (data, scope, rules, allowBusinesses) => {
    const images = [], skipped = [];
    const edition = data.sources[0].edition;
    for (const r of rules) {
        if (!(r.scopes ?? ["all", "group", "peers"]).includes(scope.kind))
            continue;
        for (const format of r.formats)
            for (const theme of r.themes) {
                let card;
                try {
                    card = leagueCard(data, {
                        template: r.template, format, theme, key: r.key, n: r.n, allowBusinesses,
                        scope: scope.kind === "all" ? undefined : scope,
                        place: r.template === "place" || r.template === "stat" ? scope.focus : undefined
                    });
                }
                catch (e) {
                    const reason = e.message;
                    if (!UNDRAWABLE.test(reason))
                        throw e;
                    skipped.push({ template: r.template, format, theme, reason });
                    continue;
                }
                const name = `${cardName(card)}${r.key && r.key !== data.rankBy ? `-${slug(r.key)}` : ""}-${edition}`;
                images.push({ href: `${scope.path}${name}.png`, svgHref: `${scope.path}${name}.svg`, card });
            }
    }
    return { images, skipped };
};
/** Every page of a league: one per declared scope. */
export function leaguePages(data, decls, o = {}) {
    const scopes = scopesFor(data, decls);
    const said = new Set();
    const warn = (w) => { if (!said.has(w)) {
        said.add(w);
        if (!o.quiet)
            console.warn(`estate-kit league: ${w}`);
    } };
    const league = leagueWarnings(data);
    league.forEach(warn);
    const linkKinds = o.linkKinds ?? ["all", "group"];
    const tabScopes = scopes.filter((s) => linkKinds.includes(s.kind));
    const wanted = o.only ? scopes.filter((s) => o.only.some((w) => s.id === w || s.id.startsWith(w))) : scopes;
    return wanted.map((scope) => {
        const p = scopePlacings(data, scope);
        const s = scope.kind === "all" ? undefined : scope;
        const { images, skipped } = imageSet(data, scope, o.images ?? DEFAULT_IMAGES, o.allowBusinesses);
        const og = images.find((i) => i.card.format === "og" && i.card.theme === "dark");
        const warnings = [...league];
        for (const i of images)
            for (const d of i.card.dropped) {
                const w = `the ${i.card.template} image's description leaves out "${d}"; give column "${i.card.key}" a cardCounts of one sentence`;
                warnings.push(`${i.href}: ${w}`);
                warn(w);
            }
        return {
            scope,
            path: scope.path,
            title: leagueTitle(data, s),
            description: leagueDescription(data, s, p),
            og,
            images,
            skipped,
            links: tabScopes.map((t) => ({ label: t.kind === "all" ? `All ${data.unit.many}` : t.name, path: t.path, current: t.id === scope.id })),
            warnings
        };
    });
}
/** The table HTML for one page, with its scope tabs and image links filled in. */
export function leaguePageHtml(data, page, o = {}) {
    const images = imageLinks(data, page.images.filter((i) => i.card.theme === "dark"));
    return leagueHtml(data, { ...o, scope: page.scope.kind === "all" ? undefined : page.scope, scopeLinks: page.links.length > 1 ? page.links : undefined, images });
}
const FORMAT_WORDS = {
    square: "square (1080 by 1080)",
    portrait: "portrait (1080 by 1350)",
    story: "story (1080 by 1920)",
    og: "link preview (1200 by 630)"
};
/**
 * What an image shows, in words, from its template, the places it draws and the league's own
 * noun (0.9.2): "First 9 councils", "This council and those either side", "This council's figure".
 */
export function imageWords(data, card) {
    const { one, many } = data.unit;
    const n = card.places;
    switch (card.template) {
        case "top": return n === 1 ? `The first ${one}` : `First ${n} ${many}`;
        case "bottom": return n === 1 ? `The last ${one}` : `Last ${n} ${many}`;
        case "place": return `This ${one} and those either side`;
        case "stat": return `This ${one}'s figure`;
        default: return `The two ${many}`;
    }
}
/**
 * The links to a page's images, each labelled by what it shows and its format, unique within the
 * list (0.9.2): two images of one template and format on different measures add the measure, and
 * any still alike are numbered.
 */
export function imageLinks(data, images) {
    const base = images.map((i) => `${imageWords(data, i.card)}, ${FORMAT_WORDS[i.card.format]}`);
    const twice = (ls, l) => ls.filter((x) => x === l).length > 1;
    const named = base.map((l, i) => (twice(base, l) ? `${l}, ${(() => { const c = column(data, images[i].card.key); return c.short ?? c.label; })()}` : l));
    const seen = new Map();
    return named.map((l, i) => {
        const k = (seen.get(l) ?? 0) + 1;
        seen.set(l, k);
        return { label: twice(named, l) ? `${l} (${k})` : l, href: images[i].href };
    });
}
