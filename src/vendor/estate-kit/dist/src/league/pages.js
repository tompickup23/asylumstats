import { scopesFor, scopePlacings } from "./scopes.js";
import { leagueDescription, leagueTitle } from "./words.js";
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
    const linkKinds = o.linkKinds ?? ["all", "group"];
    const tabScopes = scopes.filter((s) => linkKinds.includes(s.kind));
    const wanted = o.only ? scopes.filter((s) => o.only.some((w) => s.id === w || s.id.startsWith(w))) : scopes;
    return wanted.map((scope) => {
        const p = scopePlacings(data, scope);
        const s = scope.kind === "all" ? undefined : scope;
        const { images, skipped } = imageSet(data, scope, o.images ?? DEFAULT_IMAGES, o.allowBusinesses);
        const og = images.find((i) => i.card.format === "og" && i.card.theme === "dark");
        return {
            scope,
            path: scope.path,
            title: leagueTitle(data, s),
            description: leagueDescription(data, s, p),
            og,
            images,
            skipped,
            links: tabScopes.map((t) => ({ label: t.kind === "all" ? `All ${data.unit.many}` : t.name, path: t.path, current: t.id === scope.id }))
        };
    });
}
/** The table HTML for one page, with its scope tabs and image links filled in. */
export function leaguePageHtml(data, page, o = {}) {
    const images = page.images.filter((i) => i.card.theme === "dark").map((i) => ({ label: `${i.card.template === "top" ? "First 10" : "This place"}, ${FORMAT_WORDS[i.card.format]}`, href: i.href }));
    return leagueHtml(data, { ...o, scope: page.scope.kind === "all" ? undefined : page.scope, scopeLinks: page.links.length > 1 ? page.links : undefined, images });
}
const FORMAT_WORDS = {
    square: "square (1080 by 1080)",
    portrait: "portrait (1080 by 1350)",
    story: "story (1080 by 1920)",
    og: "link preview (1200 by 630)"
};
