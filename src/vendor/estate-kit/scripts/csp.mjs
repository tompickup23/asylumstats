#!/usr/bin/env node
/**
 * Writes the sha256 hashes of a built site's inline scripts into its _headers file.
 *
 *   estate-kit-csp [dist]                  rewrite <dist>/_headers (default dist)
 *   estate-kit-csp [dist] --check          change nothing; exit 1 if the header is not in step
 *
 * Lifted in 0.7.1 from UK Council Tax's scripts/inject_csp_hashes.mjs (UK Councils carries
 * the same file with a fixed dist folder), which was ported from aidoge-site. The CSP allows
 * no inline script and no 'unsafe-inline'. Astro inlines some blocks anyway: component
 * scripts small enough to cost less than a request, and the island runtime if an island is
 * ever added. No configuration turns that off, and `astro dev` and `astro preview` apply no
 * headers, so a blocked script only shows on the host.
 *
 * A hash allows exactly the bytes that were built and nothing else. Running this after
 * every build keeps the two in step: the hashes are never written by hand, so they cannot
 * go stale, and a changed script changes the header in the same commit.
 *
 * public/_headers stays the template and holds no hashes. This rewrites the copy of it in
 * dist/, which is the file Cloudflare Pages reads. Only the script-src and script-src-elem
 * directives of a Content-Security-Policy line change, matched by their whole names; every
 * other line is left as it was. A policy with neither, when there are scripts to hash, stops
 * the run and fails --check: the hashes would have nowhere to go.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The script types a browser executes. Anything else in a <script> tag is data the CSP does
 * not govern: `application/ld+json` is the common one, and hashing it would put a hash in
 * the header for bytes no engine ever runs.
 */
export const EXECUTABLE = new Set(["", "module", "text/javascript", "application/javascript", "importmap"]);

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;

function typeOf(attributes) {
  const match = /\btype\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attributes);
  if (!match) return "";
  return (match[2] ?? match[3] ?? match[4] ?? "").trim().toLowerCase();
}

export function hashOf(body) {
  return `sha256-${createHash("sha256").update(body, "utf-8").digest("base64")}`;
}

/** Every executable inline script in one HTML document, in source order. */
export function inlineScripts(html) {
  const found = [];
  for (const [, attributes, body] of html.matchAll(SCRIPT)) {
    // An external script carries the code at its src and an empty body. Only a body with
    // something in it is inline script under the CSP.
    if (!body.trim()) continue;
    if (!EXECUTABLE.has(typeOf(attributes))) continue;
    found.push(body);
  }
  return found;
}

function* htmlFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name.endsWith(".html")) yield path;
  }
}

/** The hashes the built tree needs, each with one example page, so a failure names somewhere to look. */
export function hashesIn(dist) {
  const seen = new Map();
  for (const file of htmlFiles(dist)) {
    for (const body of inlineScripts(readFileSync(file, "utf-8"))) {
      const hash = hashOf(body);
      if (!seen.has(hash)) seen.set(hash, { page: file.slice(dist.length) || "/", bytes: body.length });
    }
  }
  return seen;
}

const CSP = "Content-Security-Policy:";
/** The directives that take the hashes. script-src-elem, where a policy has it, governs <script> elements ahead of script-src. */
export const HASHED = ["script-src", "script-src-elem"];
const nameOf = (directive) => directive.trim().split(/\s+/)[0]?.toLowerCase() ?? "";

/** The tokens of one directive of the policy, hashes and all, matched by its whole name. */
export function scriptSrcOf(headers, name = "script-src") {
  const line = headers.split("\n").find((l) => l.includes(CSP)) ?? "";
  const policy = line.split(CSP)[1] ?? "";
  const directive = policy.split(";").find((p) => nameOf(p) === name) ?? "";
  return directive.trim().split(/\s+/).slice(1).filter(Boolean);
}

/** Numbers (from 1) of the policy lines with neither script-src nor script-src-elem. */
export function linesWithoutScriptSrc(headers) {
  return headers.split("\n").flatMap((line, i) => (line.includes(CSP) && !line.split(CSP)[1].split(";").some((p) => HASHED.includes(nameOf(p))) ? [i + 1] : []));
}

/** The headers file with each policy's script-src and script-src-elem carrying exactly these hashes. */
export function rewrite(headers, hashes) {
  return headers.split("\n").map((line) => {
    if (!line.includes(CSP)) return line;
    const at = line.indexOf(CSP) + CSP.length;
    const directives = line.slice(at).split(";").map((piece) => {
      if (!HASHED.includes(nameOf(piece))) return piece;
      const [lead, trail] = [piece.match(/^\s*/)[0], piece.match(/\s*$/)[0]];
      const [name, ...tokens] = piece.trim().split(/\s+/);
      // Re-running over an already written file must not stack a second copy of the
      // hashes, so the existing ones are dropped before the new ones go on.
      const kept = tokens.filter((t) => t && !t.startsWith("'sha256-"));
      return `${lead}${[name, ...kept, ...hashes.map((h) => `'${h}'`)].join(" ")}${trail}`;
    });
    return line.slice(0, at) + directives.join(";");
  }).join("\n");
}

/**
 * Rewrites <dist>/_headers, or with `check` only compares. Returns the hashes found and
 * whether the file was already in step. Throws when there is no _headers to rewrite.
 */
export function injectHashes(dist = "dist", { check = false } = {}) {
  const root = resolve(dist);
  const headersPath = join(root, "_headers");
  let headers;
  try { headers = readFileSync(headersPath, "utf-8"); }
  catch { throw new Error(`${headersPath} is not there. Build the site first.`); }
  const found = hashesIn(root);
  const hashes = [...found.keys()].sort();
  // With no script-src the policy falls back to default-src, the hashes have nowhere to go,
  // and the scripts stay blocked: --check must not call that in step.
  const bare = hashes.length ? linesWithoutScriptSrc(headers) : [];
  if (bare.length) throw new Error(`${headersPath}: the Content-Security-Policy on line ${bare.join(", ")} has no script-src (nor script-src-elem), so the ${hashes.length} hashes have nowhere to go. Add script-src 'self' to the site's public/_headers.`);
  const next = rewrite(headers, hashes);
  if (!check && next !== headers) writeFileSync(headersPath, next);
  return { hashes, found, inStep: next === headers, headersPath };
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(self)) {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const dist = args.find((a) => !a.startsWith("--")) ?? "dist";
  try {
    const { hashes, found, inStep, headersPath } = injectHashes(dist, { check });
    const listed = [...found.entries()].map(([hash, where]) => `  ${hash}  ${where.bytes} bytes  ${where.page}`).join("\n");
    if (check) {
      console.log(`csp: ${hashes.length} inline scripts; ${headersPath} is ${inStep ? "in step" : "NOT in step: run estate-kit-csp"}${listed ? `\n${listed}` : ""}`);
      if (!inStep) process.exit(1);
    } else {
      console.log(`csp: allowed ${hashes.length} inline scripts in ${headersPath}${listed ? `\n${listed}` : ""}`);
    }
  } catch (e) {
    console.error(`csp: ${e.message}`);
    process.exit(1);
  }
}
