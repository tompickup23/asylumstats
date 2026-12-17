/**
 * The estate family block for this site's footer: the kit's familyFooterHtml (family part,
 * 0.9.0) with AI DOGE left out. Critical Rule 3 in CLAUDE.md says no page references AI DOGE,
 * and roadmap R516 (5 October 2026) refused it in other sites' footers. Kit 0.9.0 offers no
 * option to leave a sister out, so the site removes its list item here; kit 0.9.1 is to add a
 * supported option, and this filter should then become that option. The build fails if the
 * site is still named or linked after the filter, so a change in the kit's markup cannot let
 * it back in quietly. tests/no-aidoge.test.ts checks every built page.
 */
import { FAMILY, familyFooterHtml, type FamilyKey, type FamilyOptions } from "../vendor/estate-kit/dist/src/family/family.js";

export const FAMILY_LEFT_OUT: readonly FamilyKey[] = ["aidoge"];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function siteFamilyHtml(options: FamilyOptions): string {
  let html = familyFooterHtml("asylumstats", options);
  for (const key of FAMILY_LEFT_OUT) {
    const site = FAMILY.find((s) => s.key === key);
    if (!site) throw new Error(`siteFamilyHtml: no family site with key ${key}`);
    const item = new RegExp(`<li>(?:(?!</li>).)*?href="https://${escapeRe(site.domain)}/?"(?:(?!</li>).)*?</li>`, "g");
    html = html.replace(item, "");
    if (html.includes(site.domain) || html.includes(`>${site.name}<`)) {
      throw new Error(`siteFamilyHtml: ${site.name} is still in the family block after the filter`);
    }
  }
  return html;
}
