/**
 * Council recipient names to area codes, shared by every source that names a council the
 * way a payment system spells it: the Cabinet Office grants register, and (later) the Home
 * Office spending files. Both write names like "BURNLEY BOROUGH COUNCIL (G)" and
 * "KENT COUNTY COUNCIL 1 (G)"; the housing department writes "DEVON COUNTY CNCL".
 *
 * Two steps, in this order:
 *
 *   1. data/manual/council-name-aliases.csv: hand-reviewed spellings. Exact spelling (case
 *      and spacing ignored). A row may name an area code, or a recipient type and no code
 *      for a recipient that is not a council (a charity, a health board, the International
 *      Organisation for Migration) or a council that no longer exists. Read first, so a
 *      checked row can overrule step 2. A row with a scheme_code applies to that scheme
 *      only: "Fife" is NHS Fife in the resettlement health care scheme and Fife Council
 *      elsewhere.
 *   2. A plain normaliser: upper case, "&" to "AND", drop anything in brackets, trailing
 *      digits, punctuation and the generic words in GENERIC_WORDS, then look the remainder up
 *      in a key built the same way from the site's area names and the county lookup. A key
 *      that two codes share is ambiguous and matches nothing.
 *
 * A name neither step matches is returned unmatched. Callers list it; they never drop it.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { readCsv } from "./csv-parser.mjs";

/** Words that say what kind of council a body is, not which one. */
export const GENERIC_WORDS = new Set([
  "COUNCIL",
  "CNCL",
  "BOROUGH",
  "DISTRICT",
  "CITY",
  "COUNTY",
  "CO",
  "METROPOLITAN",
  "MET",
  "MBC",
  "DC",
  "BC",
  "CC",
  "UA",
  "UNITARY",
  "AUTHORITY",
  "OF",
  "THE",
  "ROYAL",
  "RB",
  "LB"
]);

/**
 * Recipient types an alias row may carry. "council" needs an area code; the rest must not
 * have one. Two of them are councils that cannot be placed, and callers list them as
 * unmatched with the row's note as the reason: "predecessor_council" (a council abolished
 * in a reorganisation, with no single successor on this site) and "unresolved" (checked,
 * and the register does not say which council was meant). The others are not councils.
 */
export const UNMATCHED_TYPES = new Set(["predecessor_council", "unresolved"]);
export const NON_COUNCIL_TYPES = new Set([
  "charity_or_community_group",
  "health_body",
  "international_organisation",
  "council_association",
  "strategic_migration_partnership",
  "other_public_body",
  "university",
  "company"
]);
export const RECIPIENT_TYPES = new Set(["council", ...UNMATCHED_TYPES, ...NON_COUNCIL_TYPES]);

/** Spelling as the alias file keys it: case and runs of spaces ignored, nothing else. */
export function spellingKey(name) {
  return String(name ?? "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

function aliasKey(name, schemeCode) {
  return `${spellingKey(name)}|${String(schemeCode ?? "").trim()}`;
}

/** The plain normaliser. Same function for recipient names and for the site's area names. */
export function normaliseCouncilName(name) {
  let text = spellingKey(name)
    .replace(/\([^)]*\)/g, " ")
    .replace(/&/g, " AND ")
    .replace(/\bLONDON BOROUGH\b/g, " ")
    .replace(/\bST\.?\s/g, "ST ")
    .replace(/[.,'’]/g, "")
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/(\D)\d+\b/g, "$1 ")
    .replace(/\b\d+\b/g, " ");
  const words = text.split(/\s+/).filter((word) => word && !GENERIC_WORDS.has(word));
  return words.join(" ");
}

/**
 * Build a matcher.
 *   areas:   [{ code, name }]: the councils a name may match (site areas plus counties)
 *   aliases: rows of council-name-aliases.csv
 *
 * @param {{ areas: Array<{ code: string, name: string }>, aliases?: Array<Record<string, string>> }} options
 */
export function createCouncilMatcher({ areas, aliases = [] }) {
  const byKey = new Map();
  const names = new Map();
  for (const { code, name } of areas) {
    names.set(code, name);
    const key = normaliseCouncilName(name);
    if (!key) continue;
    const codes = byKey.get(key) ?? new Set();
    codes.add(code);
    byKey.set(key, codes);
  }

  const aliasBySpelling = new Map();
  for (const row of aliases) {
    const spelling = aliasKey(row.recipient_spelling, row.scheme_code);
    if (aliasBySpelling.has(spelling)) {
      throw new Error(`council-name-aliases.csv: "${row.recipient_spelling}" appears twice${row.scheme_code ? ` for ${row.scheme_code}` : ""}`);
    }
    const type = row.recipient_type || "council";
    if (!RECIPIENT_TYPES.has(type)) {
      throw new Error(`council-name-aliases.csv: "${row.recipient_spelling}" has unknown recipient_type "${type}"`);
    }
    if (type === "council" && !names.has(row.area_code)) {
      throw new Error(`council-name-aliases.csv: "${row.recipient_spelling}" names ${row.area_code || "no code"}, which is not a known council`);
    }
    if (type !== "council" && row.area_code) {
      throw new Error(`council-name-aliases.csv: "${row.recipient_spelling}" is ${type} and must not carry an area code`);
    }
    aliasBySpelling.set(spelling, { areaCode: type === "council" ? row.area_code : null, recipientType: type, note: row.note ?? "" });
  }

  /**
   * { areaCode, areaName, recipientType, method, note }
   * method: "alias", "normaliser", "ambiguous" or "none". areaCode is null unless a council matched.
   * schemeCode, when given, lets a scheme-specific alias row apply.
   *
   * @param {string} name
   * @param {{ schemeCode?: string }} [options]
   */
  function match(name, { schemeCode } = {}) {
    const alias = (schemeCode && aliasBySpelling.get(aliasKey(name, schemeCode))) || aliasBySpelling.get(aliasKey(name, ""));
    if (alias) {
      return {
        areaCode: alias.areaCode,
        areaName: alias.areaCode ? names.get(alias.areaCode) : null,
        recipientType: alias.recipientType,
        method: "alias",
        note: alias.note
      };
    }
    const codes = byKey.get(normaliseCouncilName(name));
    if (codes?.size === 1) {
      const [areaCode] = codes;
      return { areaCode, areaName: names.get(areaCode), recipientType: "council", method: "normaliser", note: "" };
    }
    return {
      areaCode: null,
      areaName: null,
      recipientType: null,
      method: codes ? "ambiguous" : "none",
      note: codes ? `normalised name fits ${[...codes].join(", ")}` : ""
    };
  }

  return { match, ambiguousKeys: [...byKey].filter(([, codes]) => codes.size > 1).map(([key, codes]) => ({ key, codes: [...codes] })) };
}

/**
 * The councils this site can name: its own areas (from the routes mart) plus the English
 * county councils in src/data/lookups/district-to-utla.json.
 */
export function loadSiteCouncils(root = process.cwd()) {
  const latest = JSON.parse(readFileSync(path.join(root, "data/marts/uk_routes/local-route-latest.json"), "utf8"));
  const lookup = JSON.parse(readFileSync(path.join(root, "src/data/lookups/district-to-utla.json"), "utf8"));
  const areas = latest.areas.map((area) => ({ code: area.areaCode, name: area.areaName }));
  const counties = new Map();
  for (const district of Object.values(lookup.districts)) counties.set(district.countyCode, district.countyName);
  for (const [code, name] of counties) areas.push({ code, name });
  return areas;
}

export function loadCouncilAliases(root = process.cwd()) {
  return readCsv(path.join(root, "data/manual/council-name-aliases.csv"));
}
