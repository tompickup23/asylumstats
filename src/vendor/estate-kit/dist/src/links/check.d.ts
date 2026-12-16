import { type FamilyKey } from "../family/registry.js";
import type { Snapshot } from "./snapshot.js";
export interface Allowed {
    route: string;
    url: string;
    review: string;
}
export interface CheckResult {
    pages: number;
    checked: number;
    bySite: Partial<Record<FamilyKey, number>>;
    allowed: (Allowed & {
        reason: string;
    })[];
    problems: string[];
}
export declare function checkRendered(site: FamilyKey, snapshot: Snapshot, pages: Iterable<{
    route: string;
    html: string;
}>, allow?: Allowed[]): CheckResult;
/** Every HTML file under a built site, as routes ("/seats/burnley/") and their markup. */
export declare function distPages(dir: string): Generator<{
    route: string;
    html: string;
}>;
export declare const checkDist: (site: FamilyKey, snapshot: Snapshot, dir: string, allow?: Allowed[]) => CheckResult;
