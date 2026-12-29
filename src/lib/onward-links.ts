/**
 * Links onward from a page that would otherwise be a dead end: county and region pages,
 * findings and explainers. Every address comes from the helper that owns it, so a renamed
 * table, explainer or finding fails the build instead of leaving a broken link.
 *
 * Three sections are kept apart from the asylum pages by their own rules in CLAUDE.md: illegal
 * working (the lists do not publish the workers' immigration status) and convictions by
 * nationality (the data hold no immigration status), and the asylum seeker crime register (one site's
 * list of court cases, which may not sit beside support counts). Their pages get site navigation only, in
 * words that name no topic, and their findings are never offered as "the latest finding" on a
 * page about asylum support.
 */
import { isAsylumCrimeFinding } from "./asylum-crime-register";
import { CONVICTIONS_FINDINGS } from "./convictions-section";
import { ASYLUM_CRIME_SLUG } from "./explainers/asylum-crime";
import { explainerPath, getExplainer, type Explainer } from "./explainers";
import { TABLES_HUB, getLeagueTable, tablePath } from "./league-tables";
import { newestFirst, type ResearchItem } from "./research-sections";

export interface OnwardLink {
  href: string;
  label: string;
  /** A short line above the label saying what kind of page it is. */
  kind?: string;
}

type Finding = ResearchItem & { data: ResearchItem["data"] & { headline: string } };

const slugOf = (id: string) => id.replace(/\.md$/, "");
const convictionSlugs = new Set<string>(CONVICTIONS_FINDINGS.map((f) => f.slug));

/** True for a finding in the illegal working, convictions by nationality or asylum seeker crime section. */
export const findingKeptApart = (slug: string): boolean =>
  slug.startsWith("illegal-working-") || convictionSlugs.has(slug) || isAsylumCrimeFinding(slug);

/** True for an explainer in either of those sections, and for the one that says no asylum crime figure exists. */
export const explainerKeptApart = (explainer: Pick<Explainer, "slug" | "topic">): boolean =>
  explainer.topic === "crime" || explainer.slug === ASYLUM_CRIME_SLUG || explainer.slug.startsWith("illegal-working-");

/** The newest published finding outside the two sections, leaving out the page it is shown on. */
export function latestFindingLink(findings: Finding[], currentSlug?: string): OnwardLink {
  const latest = newestFirst(findings).find((f) => {
    const slug = slugOf(f.id);
    return slug !== currentSlug && !findingKeptApart(slug);
  });
  if (!latest) throw new Error("No published finding to link to.");
  return { href: `/findings/${slugOf(latest.id)}/`, label: latest.data.headline, kind: "Latest finding" };
}

export function tableLink(slug: string): OnwardLink {
  const table = getLeagueTable(slug);
  if (!table) throw new Error(`Onward link to missing table "${slug}".`);
  return { href: tablePath(slug), label: table.title, kind: "Table" };
}

function explainerLink(slug: string): OnwardLink {
  const explainer = getExplainer(slug);
  if (!explainer) throw new Error(`Onward link to missing explainer "${slug}".`);
  return { href: explainerPath(slug), label: explainer.question, kind: "Explained" };
}

/** County, region and /regional/ pages: the two council tables, three explainers, the latest finding. */
export const placeGroupLinks = (findings: Finding[]): OnwardLink[] => [
  tableLink("asylum-seekers-by-council"),
  tableLink("asylum-hotels-by-council"),
  explainerLink("how-many-asylum-seekers-are-in-the-uk"),
  explainerLink("how-many-asylum-hotels-are-there"),
  explainerLink("which-council-has-the-most-asylum-seekers"),
  latestFindingLink(findings)
];

/** Findings and explainers. `keptApart` pages get the list of findings, not a headline. */
export const siteLinks = (findings: Finding[], { keptApart, currentSlug }: { keptApart: boolean; currentSlug?: string }): OnwardLink[] => [
  { href: "/places/", label: "Find your council", kind: "Places" },
  { href: TABLES_HUB.path, label: "Compare councils in tables", kind: "Tables" },
  keptApart ? { href: "/findings/", label: "All findings", kind: "Findings" } : latestFindingLink(findings, currentSlug)
];
