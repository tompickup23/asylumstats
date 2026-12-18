/**
 * The convictions by nationality section's pages, in one place, so the hub, the findings, the
 * explainers and the table link to the same set. Wiring into the sitemap, search index, llms.txt
 * and the header menu waits for the Estate Kit pull requests (234, 235, 236) to land.
 */
export const CONVICTIONS_HUB_PATH = "/convictions-by-nationality/";
export const CONVICTIONS_TABLE_PATH = "/tables/convictions-by-nationality/";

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
  "src/lib/explainers/crime.ts",
  ...CONVICTIONS_FINDINGS.map((f) => `src/content/findings/${f.slug}.md`)
];

/**
 * The section's entry on /sources/, in the shape of src/data/live/source-scope.json. It lives here
 * until that file gains the same entry (the brief for this pull request kept that file unchanged, so
 * the entry waits for a person to add it); sources.astro adds it to the justice_context group only if the file has none.
 */
export const CONVICTIONS_SOURCE_ENTRY = {
  name: "Police National Computer conviction occasions by recorded nationality (2020 to 2025)",
  type: "official national",
  coverage: "England and Wales, seven offence groups and the sexual offence codes, by first recorded nationality",
  scope: "justice_context",
  publiclyIncluded: "yes",
  use: "Conviction occasions recorded under a foreign nationality, as shares with ranges and against an age and sex benchmark on two population bases. Occasions, not people; the data hold no immigration status, so no count or ratio is tied to asylum seekers.",
  sourceUrl: "https://www.gov.uk/government/publications/pnc-conviction-data-by-nationality-adhoc-2020-2025"
} as const;
