/**
 * The site mark for a league's lockup: the family register's tile (the site's deep accent
 * with a white glyph on the 64 unit grid), so a league, a share image and the family footer
 * (docs/family-footer/STANDARD.md, draft pull request 45) show one mark the same way. The
 * tile keeps its own ground, so it reads on light paper, dark paper and the social ground;
 * on a dark ground it takes a hairline in the ink at 18%, as the footer standard does.
 * It reads src/marks/marks.ts, not the register, so the league part names no publisher.
 * A site outside the register (Council Intel, the care atlas) has no mark: its lockup is
 * the wordmark alone.
 */
import { SITE_MARKS } from "../marks/marks.js";
const byKey = new Map(Object.entries(SITE_MARKS));
export const hasSiteMark = (site) => byKey.has(site);
/** The mark as inline HTML SVG, sized by CSS, hidden from assistive technology (the name beside it is the text). */
export function siteMark(site) {
    const m = byKey.get(site);
    if (!m)
        return "";
    return `<svg class="ek-lt-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect width="64" height="64" rx="14" fill="${m.deep}"/>${m.glyph}</svg>`;
}
/** The mark as an SVG group for an image, `size` units square at x, y; a hairline when on a dark ground. */
export function siteMarkGroup(site, x, y, size, hairline) {
    const m = byKey.get(site);
    if (!m)
        return "";
    const line = hairline ? `<rect x="0.5" y="0.5" width="63" height="63" rx="13.5" fill="none" stroke="${hairline}" stroke-opacity="0.18"/>` : "";
    return `<g class="ek-mark" transform="translate(${x} ${y}) scale(${size / 64})"><rect width="64" height="64" rx="14" fill="${m.deep}"/>${m.glyph}${line}</g>`;
}
