/**
 * The chart's data as CSV (0.8.0, decision of 17 December 2026 on draft PR 47): a
 * "Download the data (CSV)" link under every chart, with no script. The file is the chart's
 * own rows, read from its table twin (ChartOutput.csv), with the source line last. Under
 * CSV_INLINE_LIMIT the link carries the file as a data URI; above it the page must write the
 * file and pass its address, so a long table never doubles the weight of the page.
 */
import { esc } from "../charts/canvas.js";
/** The largest data URI, in bytes of the href, that a link may carry: 8 KB. */
export const CSV_INLINE_LIMIT = 8192;
/** A byte order mark, so a spreadsheet opens the file as UTF-8 and the pound sign survives. */
const BOM = "﻿";
/** The file a page writes for a chart above the limit: its name and its bytes. */
export function chartCsvFile(out, name) {
    if (!out.csv)
        throw new Error("this chart has no table, so it has no CSV");
    return { name: csvName(name), body: BOM + out.csv };
}
/** The data URI for a chart's CSV, or undefined when it is over the limit. */
export function csvDataUri(out) {
    if (!out.csv)
        return undefined;
    const uri = `data:text/csv;charset=utf-8,${encodeURIComponent(BOM + out.csv)}`;
    return uri.length <= CSV_INLINE_LIMIT ? uri : undefined;
}
/** A file name from a chart's id or keys: lower case letters, digits and hyphens, ending .csv. */
export function csvName(name) {
    const stem = name.toLowerCase().replace(/^ek-twin-/, "").replace(/\.csv$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (!stem)
        throw new Error("a CSV needs a name");
    return `${stem}.csv`;
}
/**
 * The link's HTML. Throws when the CSV is over the limit and no href is given, so a page
 * learns at build time that it must write the file (or opt out with csv: false).
 */
export function csvLinkHtml(out, o) {
    if (!out.csv)
        return "";
    const name = csvName(o.name);
    const href = o.href ?? csvDataUri(out);
    if (!href)
        throw new Error(`${name}: the CSV is over ${CSV_INLINE_LIMIT} bytes as a data URI; write it with chartCsvFile() and pass its address as csv.href, or pass csv={false}`);
    return `<a class="ek-csv" href="${esc(href)}" download="${esc(name)}">Download the data (CSV)</a>`;
}
