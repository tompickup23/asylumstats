/**
 * The scope labels a source or a mart may carry (CLAUDE.md, critical rule 1). Public pages
 * show route_specific and local_route_relevant material; context_only stays in the research
 * layer. enforcement_context is allowed for the illegal working section only, and carries
 * the worker status rule with it: the Home Office lists do not publish the immigration
 * status of the workers, so nothing labelled with it may be tied to asylum seekers.
 * justice_context is allowed for the convictions by nationality section only, and carries the
 * same kind of status rule: the Police National Computer counts hold no immigration status.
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
      "Home Office immigration enforcement records, published in the illegal working section only. The workers' immigration status is not published, so no figure here is tied to asylum seekers."
  },
  {
    id: "justice_context",
    label: "Justice context",
    description:
      "Ministry of Justice conviction counts by recorded nationality, published in the convictions by nationality section only. The data hold no immigration status, so no count or ratio here is tied to asylum seekers or to any immigration status."
  },
  {
    id: "context_only",
    label: "Context only",
    description: "Useful research or infrastructure sources that stay out of the public product unless promoted."
  }
] as const;

export type ScopeLabel = (typeof SCOPE_LABELS)[number]["id"];

export const SCOPE_LABEL_IDS: readonly string[] = SCOPE_LABELS.map((scope) => scope.id);

