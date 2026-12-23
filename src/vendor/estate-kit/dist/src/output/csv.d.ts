import type { ChartOutput } from "../charts/frame.js";
/** The largest data URI, in bytes of the href, that a link may carry: 8 KB. */
export declare const CSV_INLINE_LIMIT = 8192;
/** The file a page writes for a chart above the limit: its name and its bytes. */
export declare function chartCsvFile(out: Pick<ChartOutput, "csv">, name: string): {
    name: string;
    body: string;
};
/** The data URI for a chart's CSV, or undefined when it is over the limit. */
export declare function csvDataUri(out: Pick<ChartOutput, "csv">): string | undefined;
/** A file name from a chart's id or keys: lower case letters, digits and hyphens, ending .csv. */
export declare function csvName(name: string): string;
export interface CsvLinkOptions {
    /** The file name the reader saves. */
    name: string;
    /** The address of a file the page wrote (chartCsvFile). Required when the CSV is over the limit. */
    href?: string;
}
/**
 * The link's HTML. Throws when the CSV is over the limit and no href is given, so a page
 * learns at build time that it must write the file (or opt out with csv: false).
 */
export declare function csvLinkHtml(out: Pick<ChartOutput, "csv">, o: CsvLinkOptions): string;
