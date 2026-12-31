/**
 * Nationality names and slugs for pages: the Home Office's own labels, one slug each. The rules
 * live in scripts/lib/nationality-names.mjs, which the transform uses too, so a page, a mart and
 * a URL cannot spell a nationality three ways. tests/nationality-names.test.ts holds the
 * convictions pages and the small boats chart to it.
 */
export { nationalityDisplayName, nationalitySlug } from "../../scripts/lib/nationality-names.mjs";
