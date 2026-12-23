/**
 * The one place this site resolves council codes that two publishers write differently.
 *
 * Barnsley and Sheffield are E08000038 and E08000039 in the Home Office data the site's
 * areas come from, and E08000016 and E08000019 in the ONS lookup, HMRC, DfE, DHSC and
 * UK Demographics files. The pairs live in src/data/area-code-aliases.json, which the
 * transforms read too. A lookup that skips this module drops both councils without an
 * error: until December 2026 their place pages had no special educational needs or adult
 * social care section, and neither was in the pressure index ranking.
 * tests/area-code-resolution.test.ts checks every per-council dataset.
 */
import areaCodeAliases from "../data/area-code-aliases.json";

/** Site (Home Office) code to the code the other publishers use. */
export const AREA_CODE_ALIASES: Readonly<Record<string, string>> = areaCodeAliases.aliases;

const SITE_CODES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(AREA_CODE_ALIASES).map(([siteCode, otherCode]) => [otherCode, siteCode])
);

/** The code ONS, DfE, DHSC, HMRC and UK Demographics use, given either code. */
export function publisherAreaCode(areaCode: string): string {
  return AREA_CODE_ALIASES[areaCode] ?? areaCode;
}

/** The code this site's areas use, given either code. */
export function siteAreaCode(areaCode: string): string {
  return SITE_CODES[areaCode] ?? areaCode;
}

/** The key a record holds an area under, whichever code it was built with; null if it holds neither. */
export function resolveAreaKey(record: Readonly<Record<string, unknown>>, areaCode: string): string | null {
  return [areaCode, publisherAreaCode(areaCode), siteAreaCode(areaCode)].find((code) => Object.hasOwn(record, code)) ?? null;
}

/** An area's entry in a record keyed by either code; null if it has none. */
export function lookupArea<T>(record: Readonly<Record<string, T>>, areaCode: string): T | null {
  const key = resolveAreaKey(record, areaCode);
  return key === null ? null : record[key] ?? null;
}
