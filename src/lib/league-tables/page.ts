/**
 * What a /tables/ page needs beyond the table itself: its structured data, the rank and
 * tie notes, the release line and the cite line. Kept here so the page template does no
 * arithmetic of its own.
 */
import { ROUTES_RELEASE_DATE } from "../data-releases";
import { HOME_OFFICE_LOCAL_AUTHORITY_SOURCE, OGL_V3, SITE_ORGANIZATION } from "../datasets";
import { formatFindingDate } from "../finding-dates";
import { routesRelease } from "../headline-figures";
import { SITE_URL } from "../site-identity";
import { n, sourceLine, tablePath } from "./shared";
import type { ColumnSource, LeagueTable } from "./types";

/** A column source as the Dataset it was read from. */
function columnSourceNode(source: ColumnSource) {
  const publisher = { "@type": "Organization", name: source.publisher };
  return {
    "@type": "Dataset",
    name: `${source.title}: ${source.table}`,
    url: source.releasePage,
    sameAs: source.url,
    creator: publisher,
    publisher,
    license: OGL_V3,
    datePublished: source.published
  };
}

/** Dataset for the whole table, plus an ItemList naming its first rows in default order. */
export function leagueStructuredData(table: LeagueTable) {
  const url = `${SITE_URL}${tablePath(table.slug)}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: table.title,
      description: table.answer,
      url,
      isAccessibleForFree: true,
      license: OGL_V3,
      creator: SITE_ORGANIZATION,
      publisher: SITE_ORGANIZATION,
      isBasedOn: table.columnSources?.length
        ? [table.source.datasetNode ?? HOME_OFFICE_LOCAL_AUTHORITY_SOURCE, ...table.columnSources.map(columnSourceNode)]
        : table.source.datasetNode ?? HOME_OFFICE_LOCAL_AUTHORITY_SOURCE,
      ...(table.source.datasetNode
        ? table.source.published ? { dateModified: table.source.published } : {}
        : ROUTES_RELEASE_DATE ? { dateModified: ROUTES_RELEASE_DATE } : {}),
      temporalCoverage: table.source.temporalCoverage ?? table.source.asAt,
      spatialCoverage: table.view
        ? { "@type": "Place", name: `${table.view.area.name}, United Kingdom` }
        : { "@type": "Country", name: "United Kingdom" },
      variableMeasured: table.columns.filter((c) => c.kind !== "rank").map((c) => c.label),
      ...(table.csvPath ? { distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${SITE_URL}${table.csvPath}` }] } : {})
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: table.title,
      numberOfItems: table.rows.length,
      itemListOrder: table.defaultSort.direction === "descending" ? "https://schema.org/ItemListOrderDescending" : "https://schema.org/ItemListOrderAscending",
      itemListElement: table.rows.slice(0, table.topCount).map((row, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: row.rowKind === "county" ? `${row.displayName} County Council` : row.displayName,
        ...(row.href ? { url: `${SITE_URL}${row.href}` } : {})
      }))
    }
  ];
}

/** The rank, floor and tie notes, generated from the table so the counts stay true. */
export function rankNotes(table: LeagueTable): string[] {
  const notes: string[] = [];
  if (table.columns.some((c) => c.key === "rank")) {
    notes.push("Councils on the same number share a rank, and the next rank skips: two councils tied in 4th place are followed by 6th.");
  }
  if (table.rateRank) {
    const { populationFloor, excluded } = table.rateRank;
    notes.push(
      `The table is in order of the number of people, not the rate, because a rate in a very small council can swing on one family. ` +
        `The per head rank is given only to councils with at least ${n(populationFloor)} residents; ` +
        `${excluded === 1 ? "1 council falls" : `${excluded} councils fall`} below that, and ${excluded === 1 ? "it is" : "they are"} still listed with ${excluded === 1 ? "its" : "their"} rate, marked "Not ranked".`
    );
  }
  return [...notes, ...table.notes];
}

/** "The next edition is due by 28 February 2027", or null once that date has passed. */
export function nextReleaseLine(today = new Date().toISOString().slice(0, 10), table?: LeagueTable): string | null {
  if (table && table.nextRelease !== undefined) return table.nextRelease;
  const due = routesRelease().nextEditionDueBy;
  if (!due || due < today) return null;
  return `The Home Office's next edition of this table is due by ${formatFindingDate(due)}, and the table here rewrites itself when it is published.`;
}

/** The copy-ready source sentence for "How to cite this page". */
export function citeLine(table: LeagueTable): string {
  return `Source: ${sourceLine(table.source)}, via asylumstats.co.uk`;
}

export function publishedYear(table: LeagueTable): string {
  return (table.source.published ?? table.source.asAt).slice(0, 4);
}
