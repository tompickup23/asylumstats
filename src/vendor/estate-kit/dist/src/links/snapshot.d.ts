import { type FamilyKey, type IndexShape, type PageKind } from "../family/registry.js";
export declare const SNAPSHOT_SCHEMA = "estate-kit-links/snapshot/1";
export interface SnapshotFile {
    site: FamilyKey;
    url: string;
    finalUrl: string;
    accessed: string;
    status: number;
    bytes: number;
    sha256: string;
}
/** A hub record: the registry's own slug, and the slug it records for each sister site that has a page. */
export interface HubRecord {
    slug: string;
    coverage: Partial<Record<FamilyKey, string>>;
}
export interface IndexRow {
    gss: string | null;
    slug: string | null;
    url: string;
}
export type IndexExtract = Record<string, HubRecord> | IndexRow[];
export interface Snapshot {
    schema: typeof SNAPSHOT_SCHEMA;
    /** The date (UTC) of the first read; the age limit is counted from it. */
    taken: string;
    note: string;
    files: SnapshotFile[];
    sites: Partial<Record<FamilyKey, {
        origin: string;
        urls: string[];
        indexes: Record<string, IndexExtract>;
    }>>;
}
export type Fetch = (url: string, init?: {
    headers?: Record<string, string>;
    redirect?: "follow";
}) => Promise<{
    status: number;
    ok: boolean;
    url: string;
    arrayBuffer(): Promise<ArrayBuffer>;
}>;
/** Keeps only the join fields of an index; the file record's sha256 still covers the whole file as served. */
export declare function extractIndex(shape: IndexShape, body: unknown, base: string): IndexExtract;
/** The sites a consuming site's links need: each target site, and the hub where a join goes through it. */
export declare function sitesFor(consumer: FamilyKey): FamilyKey[];
export interface SnapshotOptions {
    fetch: Fetch;
    /** The sites to read. Default: every site some other site may link to. */
    sites?: FamilyKey[];
    now?: () => Date;
    userAgent?: string;
}
/** Reads the listed sites and returns the snapshot. Any failed read stops the whole step, so a partial snapshot is never written. */
export declare function takeSnapshot(o: SnapshotOptions): Promise<Snapshot>;
/** The file name a snapshot is written under. */
export declare const snapshotFileName: (s: Snapshot) => string;
/** What is wrong with a snapshot as read from disk: shape, records, and no site the tier rule keeps out. */
export declare function snapshotProblems(s: Snapshot): string[];
export type { PageKind };
