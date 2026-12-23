/**
 * What the council money tables share: one row per council the site has a page for, plus a
 * row of its own for each county council (the site has no county pages, so those rows are
 * unlinked and labelled "county council"), and the source lines for the three publications.
 *
 * Nothing here adds one basis to another. Each column of a money table holds one basis,
 * one series and one year (src/lib/council-money-basis.ts), and the table builders call
 * combinable() before the only sums they make (a council's awards under one scheme group).
 */
import districtToUtla from "../../data/lookups/district-to-utla.json";
import { OGL_V3 } from "../datasets";
import { formatFindingDate } from "../finding-dates";
import { commonAreaName } from "../serp";
import { loadCouncilGrants, type CouncilGrantRow, type GrantGroup } from "../council-grants";
import { returnsSource, type ReturnsSource } from "../council-returns";
import { areas, baseRow, n } from "./shared";
import type { CellValue, LeagueRow, LeagueSource } from "./types";

export const MONEY_HUB = { href: "/cost/", label: "The cost of the asylum system", text: "the national figures, and what is priced for each council" };

/** The county councils of England's two-tier areas, with the region of their districts. */
export function countyCouncils(): Array<{ code: string; name: string; regionName: string }> {
  const byCode = new Map(areas().map((a) => [a.areaCode, a]));
  const seen = new Map<string, { code: string; name: string; regionName: string }>();
  for (const [district, entry] of Object.entries(districtToUtla.districts as Record<string, { countyCode: string; countyName: string }>)) {
    if (seen.has(entry.countyCode)) continue;
    const region = byCode.get(district)?.regionName;
    if (region) seen.set(entry.countyCode, { code: entry.countyCode, name: entry.countyName, regionName: region });
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const isCountyCode = (code: string) => code.startsWith("E10");

/** A county council's row: unlinked, labelled, never folded into its districts'. */
export function countyRow(county: { code: string; name: string; regionName: string }, cells: Record<string, CellValue>, reasons?: Record<string, string>): LeagueRow {
  return {
    areaCode: county.code,
    areaName: county.name,
    displayName: county.name,
    href: null,
    rowKind: "county",
    regionName: county.regionName,
    countryName: "England",
    cells,
    ...(reasons && Object.keys(reasons).length ? { reasons } : {})
  };
}

/** A place-page council's row, with its reasons where a cell is empty for a known cause. */
export function placeRow(code: string, cells: Record<string, CellValue>, reasons?: Record<string, string>): LeagueRow {
  const area = areas().find((a) => a.areaCode === code);
  if (!area) throw new Error(`council money: no place page for ${code}`);
  const row = baseRow(area, cells);
  return reasons && Object.keys(reasons).length ? { ...row, reasons } : row;
}

/** Largest first, nulls last, then name: the default order of every money table. */
export function moneyOrder(key: string) {
  return (a: LeagueRow, b: LeagueRow) => {
    const left = a.cells[key];
    const right = b.cells[key];
    if (typeof left !== "number" && typeof right !== "number") return a.displayName.localeCompare(b.displayName);
    if (typeof left !== "number") return 1;
    if (typeof right !== "number") return -1;
    return right - left || a.displayName.localeCompare(b.displayName);
  };
}

/** "£474,750", or "£119.1 million" from a million up: for sentences, never for cells. */
export function poundsWords(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `£${(value / 1_000_000).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} million`;
  return `£${n(Math.round(value))}`;
}

/** "Lancashire County Council" or "Burnley": how a sentence names a row. */
export const rowName = (row: LeagueRow) => (row.rowKind === "county" ? `${row.displayName} County Council` : row.displayName);

/** "A", "A and B", "A, B and C". */
export const listWords = (names: string[]) =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * The register's scheme titles as a phrase. Titles that share a stem before the register's
 * own " - " ("Leaving Care (LC) - ENGLAND", "... - WALES") are named once with their parts
 * ("Leaving Care (LC), for England and Wales"); others are quoted as printed.
 */
export function schemeList(titles: string[]): string {
  const title = (word: string) => (word === word.toUpperCase() ? word.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : word);
  const stems = new Map<string, string[]>();
  const plain: string[] = [];
  for (const t of [...new Set(titles)]) {
    const [stem, ...rest] = t.split(/\s+-\s+/);
    if (rest.length) stems.set(stem, [...(stems.get(stem) ?? []), title(rest.join(" "))]);
    else plain.push(`"${t}"`);
  }
  const grouped = [...stems.entries()].map(([stem, parts]) => (parts.length === 1 ? `"${stem}" (${parts[0]})` : `"${stem}", for ${listWords(parts.sort())}`));
  return listWords([...plain, ...grouped]);
}

// ---------------------------------------------------------------------------------------
// Grants register

/** The register editions held, oldest first ("2021-22" ... "2024-25"). */
export const registerEditions = () => loadCouncilGrants().editions.map((e) => e.edition).sort();

/** "2024-25" as "2024 to 2025", the register's own wording, for titles and sentences. */
export const yearWords = (edition: string) => `${edition.slice(0, 4)} to ${Number(edition.slice(0, 4)) + 1}`;

/** The register's edition record. */
export function registerEdition(edition: string) {
  const found = loadCouncilGrants().editions.find((e) => e.edition === edition);
  if (!found) throw new Error(`council money: no register edition ${edition}`);
  return found;
}

/**
 * The register's title without its own " - " ("Government grants register 2024 to 2025 -
 * scheme and award data" reads "Government grants register 2024 to 2025: scheme and award
 * data"). The verbatim title is in the CSV and the file name.
 */
export const registerTitle = (edition: string) => registerEdition(edition).title.replace(/\s+-\s+/g, ": ");

/** The edition's line: publisher, title, sheet, column, edition, date updated. */
export function registerLine(edition: string): string {
  const e = registerEdition(edition);
  return `${e.publisher}, ${registerTitle(edition)}, sheet ${e.sheet}, column Amount Awarded, ${e.edition} edition, file updated ${formatFindingDate(e.updated.slice(0, 10))}`;
}

/** A council's awards for one edition and group: own rows only (the mart's rows are one per council, edition and group). */
export function awardFor(code: string, edition: string, group: GrantGroup): CouncilGrantRow | null {
  return loadCouncilGrants().councils.find((row) => row.areaCode === code && row.edition === edition && row.group === group) ?? null;
}

export function registerLeagueSource(edition: string, earliest: string): LeagueSource {
  const e = registerEdition(edition);
  const publisher = { "@type": "Organization", name: e.publisher, url: "https://www.gov.uk/government/organisations/cabinet-office" };
  return {
    publisher: e.publisher,
    title: registerTitle(edition),
    table: `${e.sheet}, Amount Awarded`,
    edition: e.edition,
    url: e.url,
    releasePage: e.pageUrl,
    published: e.updated.slice(0, 10),
    asAt: `${Number(edition.slice(0, 4)) + 1}-03-31`,
    line: registerLine(edition),
    urlLabel: `The ${e.edition} register file (ODS)`,
    temporalCoverage: `${earliest.slice(0, 4)}-04-01/${Number(edition.slice(0, 4)) + 1}-03-31`,
    datasetNode: {
      "@type": "Dataset",
      name: registerTitle(edition),
      url: e.pageUrl,
      creator: publisher,
      publisher,
      license: OGL_V3,
      datePublished: e.updated.slice(0, 10)
    }
  };
}

/** The register's own words on what Amount Awarded is, for every register table. */
/** The place block, the children table and the methodology say this about the Home Office lines. */
export const LINES_CAUTION =
  "Payments under £25,000 do not appear in these files, a month may not be out yet, and a council may be paid on another cycle, so a council with no line here may still have been paid.";

export const AWARDED_NOTE =
  "Awarded, not paid. The register describes Amount Awarded both as the value of the award in the financial year under the funding agreement and as the total paid out in that year, and the Home Office calls its figures budgeted values. The register does not settle which, so this site calls every register figure awarded.";

// ---------------------------------------------------------------------------------------
// Council returns and Department for Education

export function returnsLine(source: ReturnsSource, detail?: string): string {
  return `${source.publisher}, ${source.title.replace(/\s+-\s+/g, ": ")}${detail ? `, ${detail}` : `, ${source.table}`}, ${source.edition}`;
}

export function returnsLeagueSource(sourceId: string, year: string, line: string, datasetName: string): LeagueSource {
  const s = returnsSource(sourceId);
  const publisher = { "@type": "Organization", name: s.publisher };
  const updated = s.edition.match(/(\d{4}-\d{2}-\d{2})/g)?.at(-1) ?? null;
  return {
    publisher: s.publisher,
    title: s.title.replace(/\s+-\s+/g, ": "),
    table: s.table,
    edition: s.edition,
    url: s.url,
    releasePage: s.pageUrl,
    published: updated,
    asAt: `${Number(year.slice(0, 4)) + 1}-03-31`,
    line,
    urlLabel: "The MHCLG file",
    temporalCoverage: `${year.slice(0, 4)}-04-01/${Number(year.slice(0, 4)) + 1}-03-31`,
    datasetNode: { "@type": "Dataset", name: datasetName, url: s.pageUrl, creator: publisher, publisher, license: OGL_V3, ...(updated ? { datePublished: updated } : {}) }
  };
}

/** The display name for a council code: its place page name, or its county name. */
export function councilName(code: string): string {
  const area = areas().find((a) => a.areaCode === code);
  if (area) return commonAreaName(area.areaName);
  const county = countyCouncils().find((c) => c.code === code);
  return county ? `${county.name} County Council` : code;
}
