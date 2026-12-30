/**
 * The scope labels a source or a mart may carry (CLAUDE.md, critical rule 1). Public pages
 * show route_specific and local_route_relevant material; context_only stays in the research
 * layer. enforcement_context is allowed for the illegal working section and for foreign national
 * offenders (the UK count living in the community, on /routes/ and in one finding, and returns by
 * offence in another; no table holds any asylum information), and carries
 * the worker status rule with it: the Home Office lists do not publish the immigration
 * status of the workers, so nothing labelled with it may be tied to asylum seekers.
 * justice_context is allowed for the convictions by nationality section only, and carries the
 * same kind of status rule: the Police National Computer counts hold no immigration status.
 * case_register is allowed for the asylum seeker crime section only (Tom, 29 December 2026): totals of
 * court cases this site has found, never a rate, a national count or a figure beside official ones.
 */
export const SCOPE_LABELS = [
  {
    id: "route_specific",
    label: "Route specific",
    description: "Direct asylum, refugee, or route-specific evidence that can support public charts and claims."
  },
  {
    id: "local_route_relevant",
    label: "Local route relevant",
    description: "Place-level sources that are safe to publish when tied to a route or scheme with clear logic."
  },
  {
    id: "enforcement_context",
    label: "Enforcement context",
    description:
      "Home Office immigration enforcement records: the illegal working section, the UK count of foreign national offenders it is trying to remove who are living in the community, returns of foreign national offenders by offence, and the offender tables no longer updated. None of these sources publishes asylum or immigration route information, so no figure here is tied to asylum seekers."
  },
  {
    id: "justice_context",
    label: "Justice context",
    description:
      "Ministry of Justice conviction counts by recorded nationality, published in the convictions by nationality section only. The data hold no immigration status, so no count or ratio here is tied to asylum seekers or to any immigration status."
  },
  {
    id: "case_register",
    label: "Case register",
    description:
      "This site's own list of UK court cases where a source says the offender had claimed asylum or was a refugee, used in the asylum seeker crime section only. Totals of cases found, not an official statistic, not a rate and not every case."
  },
  {
    id: "context_only",
    label: "Context only",
    description: "Useful research or infrastructure sources that stay out of the public product unless promoted."
  }
] as const;

export type ScopeLabel = (typeof SCOPE_LABELS)[number]["id"];

export const SCOPE_LABEL_IDS: readonly string[] = SCOPE_LABELS.map((scope) => scope.id);

