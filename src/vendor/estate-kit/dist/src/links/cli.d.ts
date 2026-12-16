import { type Fetch } from "./snapshot.js";
export declare const USAGE = "usage:\n  estate-kit-links snapshot --out <dir> [--for <site> | --sites a,b]\n  estate-kit-links build --site <site> --snapshot <file> --pages <file> --out <file>\n  estate-kit-links check --site <site> --snapshot <file> --dist <dir> [--allow <file>]\n  estate-kit-links age (--snapshot <file> | --links <file>) [--today YYYY-MM-DD]";
export interface CliIo {
    fetch?: Fetch;
    log?: (m: string) => void;
    error?: (m: string) => void;
    now?: () => Date;
}
export declare function runCli(argv: string[], io?: CliIo): Promise<number>;
