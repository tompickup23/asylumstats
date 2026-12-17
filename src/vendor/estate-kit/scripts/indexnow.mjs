#!/usr/bin/env node
/**
 * Tells IndexNow (Bing, Yandex, Seznam, Naver and others) which of a site's URLs changed.
 * A dry run by default: it prints the address list and sends nothing.
 *
 *   estate-kit-indexnow --site https://example.org --url <absolute> [--url ...]
 *   estate-kit-indexnow --site https://example.org --sitemap [--lastmod 2026-12-01]   (default: today)
 *   estate-kit-indexnow --site https://example.org --changed [--dist dist]
 *   estate-kit-indexnow --site https://example.org --changed --previous prev.json --manifest next.json [--dist dist]
 *
 *   --submit            send, after the dry run's checks; without it nothing is sent
 *   --key-env <NAME>    the environment variable holding the key (default INDEXNOW_KEY), in
 *                       capitals, digits and underscores; the key is read from there only and
 *                       never printed, and no message repeats the name given
 *   --endpoint <url>    default https://api.indexnow.org/indexnow
 *
 * Lifted in 0.7.1 from three sites' own scripts (UK Demographics' and Asylum Stats'
 * indexnow-submit.mjs, UK Councils' indexnow.mjs), which each hard coded the site, the key
 * and the endpoint. What each one taught is kept:
 *
 * `--sitemap` (UK Demographics): the live sitemap's URLs with a lastmod on or after
 * --lastmod, which defaults to today (UTC) as the donor's did, so a run with no date never
 * announces every page.
 * `--changed` (Asylum Stats): the built sitemap against the live one, before the deploy
 * replaces it: URLs that are new or whose lastmod moved. A live sitemap that cannot be read
 * or parses to nothing submits nothing, so a first deploy never announces every page.
 * `--changed --previous` (UK Councils), for a sitemap with no lastmod: each page's <main>
 * is hashed and compared with the manifest from the last submitted build; --manifest
 * writes the new one. With no previous manifest every sitemap URL is a candidate.
 * Batches of 50 with a pause (Asylum Stats): one request of 448 URLs came back 403 while
 * the same key took 10 and 50 in the same minute, so the documented 10,000 is not trusted.
 * A sitemap index (five sites serve one) is followed one level down, on the same origin,
 * to at most 100 child sitemaps; /sitemap-index.xml, Astro's name, is read when there is no
 * /sitemap.xml. The same holds for the built sitemap under --dist.
 * The key file must be live first (Asylum Stats, UK Councils): IndexNow checks <site>/<key>.txt, and a
 * submit before it is published earns a 403, so the submit stops and says so.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ENDPOINT = "https://api.indexnow.org/indexnow";
/** URLs per request. 50 is verified good on Asylum Stats; 448 in one request is not. */
export const BATCH_SIZE = 50;
/** The protocol's own ceiling for one notification. */
export const LIMIT = 10_000;

/** loc to lastmod (empty where the URL carries none), in sitemap order. */
export function parseSitemap(xml) {
  const entries = new Map();
  for (const [, block] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = block.match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1];
    if (!loc) continue;
    entries.set(loc.replaceAll("&amp;", "&"), block.match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/)?.[1] ?? "");
  }
  return entries;
}

/** The child sitemap addresses of a sitemap index, or null when the XML is not an index. */
export function parseIndex(xml) {
  if (!/<sitemapindex[\s>]/.test(xml)) return null;
  return [...xml.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/g)]
    .map(([, block]) => block.match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1])
    .filter(Boolean).map((loc) => loc.replaceAll("&amp;", "&"));
}

/** The most child sitemaps an index may list. Fifty thousand addresses a child, so ample. */
export const MAX_CHILDREN = 100;
/** Where a site's sitemap is looked for, in order: the usual name, then Astro's index. */
export const SITEMAP_NAMES = ["sitemap.xml", "sitemap-index.xml"];

/**
 * A sitemap's entries, following a sitemap index one level down. `read(url)` returns the
 * XML at a same origin address, or undefined when there is none. Children must be on the
 * site's origin, there may be at most MAX_CHILDREN, and a child that is itself an index is
 * refused rather than followed.
 */
export async function readSitemap(site, read) {
  const origin = new URL(site).origin;
  let first, found;
  for (const name of SITEMAP_NAMES) { found = `${origin}/${name}`; first = await read(found); if (first !== undefined) break; }
  if (first === undefined) throw new Error(`no sitemap at ${SITEMAP_NAMES.map((n) => `/${n}`).join(" or ")}`);
  const children = parseIndex(first);
  if (!children) return { entries: parseSitemap(first), children: 0, found };
  const foreign = children.filter((c) => { try { return new URL(c).origin !== origin; } catch { return true; } });
  if (foreign.length) throw new Error(`the sitemap index lists a child sitemap on another origin (${foreign.length} of ${children.length}); only ${origin} is read`);
  if (children.length > MAX_CHILDREN) throw new Error(`the sitemap index lists ${children.length} child sitemaps, more than the ${MAX_CHILDREN} this follows`);
  const entries = new Map();
  for (const child of children) {
    const xml = await read(child);
    if (xml === undefined) throw new Error(`the sitemap index lists ${new URL(child).pathname}, which is not there`);
    if (parseIndex(xml)) throw new Error(`${new URL(child).pathname} is itself a sitemap index: only one level is followed`);
    for (const [loc, lastmod] of parseSitemap(xml)) entries.set(loc, lastmod);
  }
  return { entries, children: children.length, found };
}

/** URLs whose lastmod is on or after the cutoff (ISO dates compare as text). */
export function changedSince(entries, cutoff) {
  return [...entries].filter(([, lastmod]) => lastmod && lastmod.slice(0, 10) >= cutoff).map(([loc]) => loc);
}

/** New URLs, and URLs whose lastmod moved. A URL with no lastmod on either side is skipped. */
export function changedAgainst(built, live) {
  const changed = [];
  for (const [loc, lastmod] of built) {
    if (!live.has(loc)) changed.push(loc);
    else if (lastmod && lastmod !== live.get(loc)) changed.push(loc);
  }
  return changed;
}

/** The HTML file a sitemap URL is built to, under Astro's build.format "directory". */
export function builtFile(dist, url) {
  const path = decodeURIComponent(new URL(url).pathname);
  return path.endsWith("/") ? join(dist, path, "index.html") : join(dist, path);
}

/** Hash of what a reader sees: <main> when the page has one, so a head change marks nothing. */
export function contentHash(html) {
  const main = html.match(/<main[\s>][\s\S]*<\/main>/);
  return createHash("sha256").update(main ? main[0] : html).digest("hex");
}

/** Refuses anything not on the site's own origin, and more than the protocol takes. */
export function checkUrls(site, urls) {
  const origin = new URL(site).origin;
  const foreign = urls.filter((u) => { try { return new URL(u).origin !== origin; } catch { return true; } });
  if (foreign.length) throw new Error(`IndexNow takes same host URLs only; not on ${origin}: ${foreign.slice(0, 3).join(", ")}${foreign.length > 3 ? ` and ${foreign.length - 3} more` : ""}`);
  if (urls.length > LIMIT) throw new Error(`${urls.length} URLs is more than IndexNow's ${LIMIT} a notification`);
  return urls;
}

const batches = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Sends the URLs in batches. Only called with --submit and a key. */
export async function submit({ site, key, urls, endpoint = ENDPOINT, batchSize = BATCH_SIZE, pauseMs = 1200, fetchImpl = fetch }) {
  const keyLocation = `${new URL(site).origin}/${key}.txt`;
  let published = false;
  try { const r = await fetchImpl(keyLocation); published = r.ok && (await r.text()).trim() === key; } catch { published = false; }
  if (!published) throw new Error(`the key file at ${new URL(site).origin}/<key>.txt does not serve the key yet: deploy it first, then submit`);
  let sent = 0;
  for (const [i, urlList] of batches(urls, batchSize).entries()) {
    if (i) await new Promise((r) => setTimeout(r, pauseMs));
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(site).host, key, keyLocation, urlList })
    });
    if (!response.ok) throw new Error(`IndexNow refused a batch of ${urlList.length} URLs (${sent} already accepted): HTTP ${response.status}`);
    sent += urlList.length;
  }
  return sent;
}

/** The live sitemap, as readSitemap reads it: a 404 means not there, any other failure stops. */
async function readLive(site, fetchImpl) {
  return readSitemap(site, async (url) => {
    const response = await fetchImpl(url);
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${new URL(url).pathname}`);
    return response.text();
  });
}

/** The built sitemap under dist, each same origin address read as the file it is built to. */
function readBuilt(site, dist) {
  return readSitemap(site, async (url) => {
    const file = join(dist, decodeURIComponent(new URL(url).pathname));
    return existsSync(file) ? readFileSync(file, "utf8") : undefined;
  });
}
const described = (s) => (s.children ? ` (an index of ${s.children} sitemaps)` : "");

/** The URL list for the options given, and lines to print about how it was made. */
export async function urlsFor(o, fetchImpl = fetch) {
  const notes = [];
  if (o.urls.length) return { urls: o.urls, notes };
  if (o.sitemap) {
    const read = await readLive(o.site, fetchImpl);
    const live = read.entries;
    const cutoff = o.lastmod ?? new Date().toISOString().slice(0, 10);
    return { urls: changedSince(live, cutoff), notes: [`${live.size} URLs in the live sitemap${described(read)}, filtered to lastmod on or after ${cutoff}${o.lastmod ? "" : " (today: no --lastmod given)"}`] };
  }
  if (!o.changed) throw new Error("say which URLs: --url, --sitemap or --changed");
  if (!SITEMAP_NAMES.some((n) => existsSync(join(o.dist, n)))) throw new Error(`${join(o.dist, "sitemap.xml")} does not exist, nor sitemap-index.xml beside it: build first`);
  const built = (await readBuilt(o.site, o.dist)).entries;
  if (o.previous !== undefined || o.manifest !== undefined) {
    const manifest = {};
    for (const url of built.keys()) { const f = builtFile(o.dist, url); if (existsSync(f)) manifest[url] = contentHash(readFileSync(f, "utf8")); }
    const previous = o.previous && existsSync(o.previous) ? JSON.parse(readFileSync(o.previous, "utf8")) : null;
    const urls = previous ? Object.keys(manifest).filter((u) => previous[u] !== manifest[u]) : [...built.keys()];
    notes.push(previous ? `${urls.length} of ${built.size} sitemap URLs are new or changed since the last submitted build` : `no previous manifest, so every one of ${built.size} sitemap URLs is a candidate`);
    if (o.manifest) { writeFileSync(o.manifest, `${JSON.stringify(manifest)}\n`); notes.push(`wrote the new manifest to ${o.manifest}`); }
    return { urls, notes };
  }
  let live;
  try { live = (await readLive(o.site, fetchImpl)).entries; } catch (e) { return { urls: [], notes: [`could not read the live sitemap (${e.message}); nothing is a candidate`] }; }
  if (!live.size) return { urls: [], notes: ["the live sitemap parsed to no URLs; nothing is a candidate"] };
  const urls = changedAgainst(built, live);
  return { urls, notes: [`${urls.length} of ${built.size} built sitemap URLs are new or have a new lastmod against the live sitemap`] };
}

/**
 * True for a name --key-env may take: capitals, digits and underscores, at most 64, and not
 * all hex. An IndexNow key is 8 to 128 hex digits or letters, and one passed here by mistake
 * must be refused without being printed, so no message repeats what --key-env was given.
 */
export function isVariableName(name) {
  return /^[A-Z_][A-Z0-9_]{0,63}$/.test(name) && !/^[0-9A-F]{8,}$/i.test(name);
}

export function parseArgs(argv) {
  const o = { urls: [], dist: "dist", keyEnv: "INDEXNOW_KEY", endpoint: ENDPOINT, pauseMs: 1200, submit: false, sitemap: false, changed: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${a} needs a value`); return v; };
    if (a === "--url") o.urls.push(next());
    else if (a === "--site") o.site = next();
    else if (a === "--sitemap") o.sitemap = true;
    else if (a === "--lastmod") o.lastmod = next();
    else if (a === "--changed") o.changed = true;
    else if (a === "--dist") o.dist = next();
    else if (a === "--previous") o.previous = next();
    else if (a === "--manifest") o.manifest = next();
    else if (a === "--submit") o.submit = true;
    else if (a === "--key-env") o.keyEnv = next();
    else if (a === "--endpoint") o.endpoint = next();
    else if (a === "--pause-ms") o.pauseMs = Number(next());
    else throw new Error(`unknown option ${a}`);
  }
  if (o.lastmod !== undefined && !/^\d{4}-\d\d-\d\d$/.test(o.lastmod)) throw new Error(`--lastmod takes a date as YYYY-MM-DD, not ${o.lastmod}`);
  if (!o.site) throw new Error("--site <https://origin> is required");
  if (!/^https?:\/\//.test(o.site)) throw new Error(`--site must be an http or https origin, not ${o.site}`);
  if (!isVariableName(o.keyEnv)) throw new Error("--key-env takes the name of an environment variable in capitals, digits and underscores, such as INDEXNOW_KEY, not a key; what was given is not repeated here");
  o.dist = resolve(o.dist);
  return o;
}

export async function main(argv, env = process.env, log = console.log) {
  const o = parseArgs(argv);
  const { urls, notes } = await urlsFor(o);
  for (const n of notes) log(`indexnow: ${n}`);
  checkUrls(o.site, urls);
  if (!urls.length) { log("indexnow: no URLs to submit"); return 0; }
  for (const u of urls) log(`  ${u}`);
  if (!o.submit) { log(`indexnow: dry run, ${urls.length} URLs would be submitted, nothing sent (add --submit to send)`); return 0; }
  const key = env[o.keyEnv];
  if (!key) throw new Error("--submit needs the key, and the environment variable --key-env names is empty");
  if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) throw new Error("the environment variable --key-env names does not hold a valid IndexNow key (8 to 128 letters, digits or dashes)");
  const sent = await submit({ site: o.site, key, urls, endpoint: o.endpoint, pauseMs: o.pauseMs });
  log(`indexnow: submitted ${sent} URLs to ${new URL(o.endpoint).host}`);
  return 0;
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(self)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.error(`indexnow: ${e.message}`); process.exit(1); });
}
