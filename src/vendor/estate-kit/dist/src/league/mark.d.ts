import type { SiteKey } from "../../generated/tokens.js";
export declare const hasSiteMark: (site: SiteKey | string) => boolean;
/** The mark as inline HTML SVG, sized by CSS, hidden from assistive technology (the name beside it is the text). */
export declare function siteMark(site: SiteKey | string): string;
/** The mark as an SVG group for an image, `size` units square at x, y; a hairline when on a dark ground. */
export declare function siteMarkGroup(site: SiteKey | string, x: number, y: number, size: number, hairline?: string): string;
