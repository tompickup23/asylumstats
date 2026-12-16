import type { LinksFile } from "./build.js";
export declare const isoToday: () => string;
/** Whole days from the snapshot's date to `today`, both ISO dates. */
export declare function snapshotAgeDays(taken: string, today?: string): number;
export interface Freshness {
    taken: string;
    today: string;
    age: number;
    limit: number;
    stale: boolean;
    message: string;
}
export declare function freshness(taken: string, today?: string): Freshness;
/** For a consuming site's tests: throws past the limit. */
export declare function assertFresh(x: {
    taken: string;
} | {
    snapshot: {
        taken: string;
    };
}, today?: string): Freshness;
/** For a consuming site's build: the file as it is, or what the site's `onStale` says to do with a stale one. */
export declare function linksForBuild(file: LinksFile, o?: {
    today?: string;
    warn?: (m: string) => void;
}): LinksFile;
/** Test helper: forget which sites have been warned about. */
export declare const resetStaleWarnings: () => void;
