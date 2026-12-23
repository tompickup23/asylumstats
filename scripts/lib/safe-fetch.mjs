/**
 * Guards for fetch scripts that read a URL or file name out of a publisher's API answer and
 * hand it to curl and the file system: the council returns fetch and the grants register fetch.
 *
 * An API answer is data, not a command. A URL in it is parsed and refused unless it is https on
 * one of the publishers' hosts, with no user name, password or port; it is then passed to curl
 * after --url (so it cannot be read as an option) with --proto =https, --proto-redir =https and
 * --globoff. A file name is refused unless it is a plain data file name that stays inside the
 * raw folder.
 */

import path from "node:path";

/** Hosts a URL read from an API may point at. Anything else is refused before curl sees it. */
export const PUBLISHER_HOSTS = new Set([
  "www.gov.uk",
  "assets.publishing.service.gov.uk",
  "content.explore-education-statistics.service.gov.uk"
]);

/** curl options that keep it on https, through redirects too, and stop it expanding [] and {}. */
export const CURL_SAFETY = ["--proto", "=https", "--proto-redir", "=https", "--globoff"];

/** The URL, normalised, if it is https on an allowed host; otherwise throws. */
export function safeUrl(raw, hosts = PUBLISHER_HOSTS) {
  let url;
  try {
    url = new URL(String(raw));
  } catch {
    throw new Error(`Not a URL: ${JSON.stringify(raw)}`);
  }
  if (url.protocol !== "https:" || !hosts.has(url.hostname) || url.username || url.password || url.port) {
    throw new Error(`Refusing URL outside the allowed publisher hosts: ${url.href}`);
  }
  return url.href;
}

/** A plain .csv, .ods or .json file name that stays inside rawDir; otherwise throws. */
export function safeFileName(name, rawDir) {
  const text = String(name ?? "");
  if (!/^[A-Za-z0-9][\w.-]*\.(csv|ods|json)$/.test(text) || text.includes("..")) {
    throw new Error(`Refusing file name ${JSON.stringify(name)}`);
  }
  const dir = path.resolve(rawDir);
  if (path.dirname(path.resolve(dir, text)) !== dir) throw new Error(`Refusing file name ${JSON.stringify(name)}`);
  return text;
}

/** The tail of a curl argument list: safety options, the output file if any, then --url. */
export function curlTarget(url, outFile) {
  return [...CURL_SAFETY, ...(outFile ? ["-o", outFile] : []), "--url", safeUrl(url)];
}
