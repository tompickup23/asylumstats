/**
 * One place for nationality names and their page slugs.
 *
 * The Home Office's own label is the name, everywhere: "Congo (Democratic Republic)",
 * "Gambia, The", "Myanmar (Burma)". Nothing here renames a country. Two things are added:
 *
 *  - a slug for a URL, made from the label and nothing else, so the same label always gets the
 *    same address whichever sheet, mart or page it came from;
 *  - a short table of checked aliases (data/manual/nationality-name-aliases.csv) for the few
 *    cases where one workbook prints the same label two ways.
 *
 * The convictions pages and the small boats chart use the same labels; tests/nationality-names
 * holds their slugs and names to this file, so there is no second spelling list.
 */
import { readFileSync } from "node:fs";
import { parseCsvGrid } from "./csv-parser.mjs";

const text = (value) => String(value ?? "").trim();

/** "Gambia, The" -> "The Gambia"; every other name is as the Home Office prints it. */
export function nationalityDisplayName(name) {
  return text(name).replace(/^(.+), The$/, "The $1");
}

/** "Congo (Democratic Republic)" -> "congo-democratic-republic"; "Gambia, The" -> "gambia". */
export function nationalitySlug(name) {
  return text(name)
    .replace(/, The$/, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Two labels with the same key are the same words in another order or case:
 * "Korea (South)" and "South Korea", "Trinidad And Tobago" and "Trinidad and Tobago".
 */
export function nameVariantKey(name) {
  return text(name).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").sort().join(" ");
}

/** Labels that stand for "not split by nationality here", in the nationality column itself. */
export const NOT_BY_NATIONALITY = /^(N\/A\b|Total \(|Not available$)/;

/** Regions the workbooks use for labels that name no country. */
const REGIONS_WITHOUT_COUNTRY = /^(Other$|Not currently recorded$|Not available$|N\/A\b|Total \()/;
export const regionNamesCountry = (region) => !REGIONS_WITHOUT_COUNTRY.test(text(region));

/** as_published -> use, from the checked alias table. */
export function readNameAliases(csvPath) {
  const [header, ...rows] = parseCsvGrid(readFileSync(csvPath, "utf8"));
  const at = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`${csvPath}: no "${name}" column`);
    return i;
  };
  const from = at("as_published");
  const to = at("use");
  const aliases = new Map();
  for (const row of rows) {
    if (!text(row[from])) continue;
    if (!text(row[to])) throw new Error(`${csvPath}: "${row[from]}" has no name to use`);
    aliases.set(text(row[from]), text(row[to]));
  }
  return aliases;
}

/**
 * Refuse a set of labels in which two differ only by word order, case or punctuation and no
 * alias joins them: a new variant would otherwise split one nationality's counts across two rows.
 */
export function assertNoUnaliasedVariants(names) {
  const byKey = new Map();
  for (const name of names) {
    const key = nameVariantKey(name);
    byKey.set(key, [...(byKey.get(key) ?? []), name]);
  }
  const clashes = [...byKey.values()].filter((group) => group.length > 1);
  if (clashes.length) {
    throw new Error(
      `Nationality labels that differ only in spelling: ${clashes.map((g) => g.join(" / ")).join("; ")}. ` +
        "Check them against the workbook and add a row to data/manual/nationality-name-aliases.csv."
    );
  }
}
