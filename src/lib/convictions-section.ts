/**
 * The convictions by nationality section's pages, in one place, so the hub, the findings, the
 * explainers and the table link to the same set. The hub and the table are wired into the header
 * menu (src/data/site-frame.json), the sitemap, the search index (src/lib/site-search.ts) and
 * llms.txt; the section's source is a justice_context row in src/data/live/source-scope.json.
 * tests/convictions-wiring.test.ts holds that wiring.
 */
export const CONVICTIONS_HUB_PATH = "/convictions-by-nationality/";
export const CONVICTIONS_TABLE_PATH = "/tables/convictions-by-nationality/";

/** A view of the full table: one recorded nationality across offences, or one offence. */
export const nationalityView = (name: string) => `${CONVICTIONS_TABLE_PATH}?nationality=${encodeURIComponent(name)}`;
export const offenceView = (key: string) => `${CONVICTIONS_TABLE_PATH}?offence=${encodeURIComponent(key)}`;

export const CONVICTIONS_FINDINGS = [
  { slug: "convictions-by-nationality-released-2026-12-18", title: "The Ministry of Justice publishes convictions by recorded nationality" },
  { slug: "one-in-three-sexual-assault-convictions-checked", title: "One in three? The sexual assault figure, checked" },
  { slug: "convictions-raw-rises-and-per-head", title: "Raw rises in convictions recorded under a foreign nationality, set against population" },
  { slug: "convictions-release-withheld-and-wrong", title: "What the Ministry withheld, and what is wrong in what it published" }
] as const;

/** Every file in the section, for the copy rules in tests/convictions.test.ts. */
export const CONVICTIONS_SOURCE_FILES = [
  "src/pages/convictions-by-nationality.astro",
  "src/pages/tables/convictions-by-nationality.astro",
  "src/components/convictions/CvTile.astro",
  "src/components/convictions/CvShareTiles.astro",
  "src/components/convictions/CvBenchmarks.astro",
  "src/components/convictions/CvSexualAssault.astro",
  "src/components/convictions/CvTrends.astro",
  "src/components/convictions/CvGrid.astro",
  "src/components/convictions/CvFaults.astro",
  "src/components/convictions/CvCannotTell.astro",
  "src/components/convictions/CvMethod.astro",
  "src/components/convictions/CvNationalityTable.astro",
  "src/components/convictions/CvTableControls.astro",
  "src/lib/explainers/crime.ts",
  ...CONVICTIONS_FINDINGS.map((f) => `src/content/findings/${f.slug}.md`)
];

