/**
 * The three sections kept apart from the asylum pages, and from one another, by their own rules in
 * CLAUDE.md, and which of them a finding belongs to. One lookup, so the breadcrumb, the groups on
 * /findings/, the Latest strip and the onward links cannot disagree.
 *
 * Illegal working: the lists do not publish the workers' immigration status. Convictions by
 * nationality: the data hold no immigration status. Asylum seeker crime: this site's own list of
 * court cases, which may not sit beside the other two or beside support counts.
 */
import { ASYLUM_CRIME_HUB_PATH, isAsylumCrimeFinding } from "./asylum-crime-register";
import { CONVICTIONS_FINDINGS, CONVICTIONS_HUB_PATH } from "./convictions-section";

export interface KeptApartSection {
  /** Also the id of the section's group on /findings/. */
  id: "asylum-crime" | "illegal-working" | "convictions";
  /** The name in the header menu, the breadcrumb and the group heading. */
  label: string;
  hub: string;
  /** The words of a link to the hub from another page. They name the subject, for readers and search engines. */
  linkText: string;
}

export const KEPT_APART: Record<KeptApartSection["id"], KeptApartSection> = {
  "asylum-crime": { id: "asylum-crime", label: "Asylum seeker crime", hub: ASYLUM_CRIME_HUB_PATH, linkText: "Asylum seeker crime: the court cases" },
  "illegal-working": { id: "illegal-working", label: "Illegal working", hub: "/illegal-working/", linkText: "Illegal working penalties: all the figures" },
  convictions: { id: "convictions", label: "Convictions by nationality", hub: CONVICTIONS_HUB_PATH, linkText: "Convictions by nationality: all the figures" }
};

const convictionSlugs = new Set<string>(CONVICTIONS_FINDINGS.map((f) => f.slug));

/** The section a finding belongs to, by slug or file name, or undefined for every other finding. */
export function keptApartSection(id: string): KeptApartSection | undefined {
  const slug = id.replace(/\.md$/, "");
  if (isAsylumCrimeFinding(slug)) return KEPT_APART["asylum-crime"];
  if (slug.startsWith("illegal-working-")) return KEPT_APART["illegal-working"];
  if (convictionSlugs.has(slug)) return KEPT_APART.convictions;
  return undefined;
}
