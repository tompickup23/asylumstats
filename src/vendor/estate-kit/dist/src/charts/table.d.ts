export interface TableSpec {
    caption: string;
    head: string[];
    rows: string[][];
    source: string;
    /** Columns after the first are numbers: right aligned with tabular figures. */
    numeric?: boolean;
    /** Trusted caller links, validated by AreaMap before rendering. */
    rowLinks?: string[];
    /** An id per row, so a map's areas can link to their row (0.10.0). */
    rowIds?: string[];
    /** A place code per row, written as data-place, the key a map and a league share (0.10.0). */
    rowPlaces?: string[];
}
export declare function tableTwin(t: TableSpec): string;
