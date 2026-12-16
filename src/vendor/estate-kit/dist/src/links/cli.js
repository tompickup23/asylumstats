/**
 * estate-kit-links: the command. Kept apart from the bin file so it can be tested, and so importing
 * it runs nothing. Only `snapshot` reaches the network, through the fetch the bin hands it.
 *
 *   estate-kit-links snapshot --out <dir> [--for <site> | --sites a,b]
 *   estate-kit-links build --site <site> --snapshot <file> --pages <file> --out <file>
 *   estate-kit-links check --site <site> --snapshot <file> --dist <dir> [--allow <file>]
 *   estate-kit-links age (--snapshot <file> | --links <file>) [--today YYYY-MM-DD]
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildLinks } from "./build.js";
import { checkDist } from "./check.js";
import { freshness } from "./age.js";
import { isFamilyKey } from "./rules.js";
import { snapshotFileName, snapshotProblems, sitesFor, takeSnapshot } from "./snapshot.js";
export const USAGE = `usage:
  estate-kit-links snapshot --out <dir> [--for <site> | --sites a,b]
  estate-kit-links build --site <site> --snapshot <file> --pages <file> --out <file>
  estate-kit-links check --site <site> --snapshot <file> --dist <dir> [--allow <file>]
  estate-kit-links age (--snapshot <file> | --links <file>) [--today YYYY-MM-DD]`;
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
function flags(args) {
    const out = {};
    for (let i = 0; i < args.length; i++) {
        const f = args[i];
        const v = args[i + 1];
        if (!f.startsWith("--") || v === undefined || v.startsWith("--"))
            throw new Error(`unknown or incomplete option: ${f}`);
        out[f.slice(2)] = v;
        i++;
    }
    return out;
}
function siteFlag(f, name = "site") {
    const s = f[name];
    if (!s || !isFamilyKey(s))
        throw new Error(`--${name} must name a family site, not ${JSON.stringify(s)}`);
    return s;
}
function readSnapshot(path) {
    const bytes = readFileSync(path);
    const snapshot = JSON.parse(bytes.toString("utf8"));
    const problems = snapshotProblems(snapshot);
    if (problems.length)
        throw new Error(`${path}:\n  ${problems.join("\n  ")}`);
    return { snapshot, sha256: createHash("sha256").update(bytes).digest("hex") };
}
const need = (f, ...names) => { for (const n of names)
    if (!f[n])
        throw new Error(`--${n} is required`); };
export async function runCli(argv, io = {}) {
    const log = io.log ?? (m => console.log(m));
    const error = io.error ?? (m => console.error(m));
    const [cmd, ...rest] = argv;
    try {
        const f = flags(rest);
        if (cmd === "snapshot") {
            need(f, "out");
            if (!io.fetch)
                throw new Error("snapshot needs a fetch; it is the only step that reads the network");
            if (f.for && f.sites)
                throw new Error("give --for or --sites, not both");
            const sites = f.for ? sitesFor(siteFlag(f, "for")) : f.sites ? f.sites.split(",").map(s => { if (!isFamilyKey(s))
                throw new Error(`"${s}" is not in the family register`); return s; }) : undefined;
            const snap = await takeSnapshot({ fetch: io.fetch, sites, now: io.now });
            mkdirSync(f.out, { recursive: true });
            const path = join(f.out, snapshotFileName(snap));
            writeFileSync(path, json(snap));
            for (const file of snap.files)
                log(`${file.sha256.slice(0, 12)}  ${String(file.bytes).padStart(9)}  ${file.url}`);
            for (const [k, d] of Object.entries(snap.sites))
                log(`${k}: ${d.urls.length} sitemap addresses`);
            log(`wrote ${path}`);
            return 0;
        }
        if (cmd === "build") {
            need(f, "snapshot", "pages", "out");
            const site = siteFlag(f);
            const { snapshot, sha256 } = readSnapshot(f.snapshot);
            const pages = JSON.parse(readFileSync(f.pages, "utf8"));
            const file = buildLinks({ site, snapshot, pages, snapshotSha256: sha256 });
            mkdirSync(dirname(f.out), { recursive: true });
            writeFileSync(f.out, json(file));
            log(json(file.counts).trim());
            log(`unmatched: ${file.unmatched.length}; wrote ${f.out}`);
            const fr = freshness(snapshot.taken, io.now?.().toISOString().slice(0, 10));
            if (fr.stale)
                error(`warning: ${fr.message}`);
            return 0;
        }
        if (cmd === "check") {
            need(f, "snapshot", "dist");
            const site = siteFlag(f);
            const { snapshot } = readSnapshot(f.snapshot);
            const allow = f.allow ? JSON.parse(readFileSync(f.allow, "utf8")) : [];
            const r = checkDist(site, snapshot, f.dist, allow);
            for (const [k, n] of Object.entries(r.bySite))
                log(`${k}: ${n} rendered links`);
            for (const a of r.allowed)
                log(`allowed by review: ${a.route} ${a.url} (${a.review})`);
            if (r.problems.length) {
                error(`${r.problems.length} sister link problems in ${r.pages} pages:\n  ${r.problems.slice(0, 100).join("\n  ")}`);
                return 1;
            }
            log(`sister links: ${r.checked} checked in ${r.pages} pages, every one in the snapshot of ${snapshot.taken} and within the tier rule`);
            return 0;
        }
        if (cmd === "age") {
            if (!f.snapshot === !f.links)
                throw new Error("give --snapshot or --links");
            const taken = f.snapshot ? readSnapshot(f.snapshot).snapshot.taken : JSON.parse(readFileSync(f.links, "utf8")).snapshot.taken;
            const fr = freshness(taken, f.today ?? io.now?.().toISOString().slice(0, 10));
            (fr.stale ? error : log)(fr.message);
            return fr.stale ? 1 : 0;
        }
        error(USAGE);
        return 2;
    }
    catch (e) {
        error(e instanceof Error ? e.message : String(e));
        return 1;
    }
}
