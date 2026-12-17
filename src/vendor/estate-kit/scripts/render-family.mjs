#!/usr/bin/env node
// Prints the family block for one host as HTML, for a site with no Astro build: a Python
// generator or a hand written page splices the output between its own markers.
//   estate-kit-family <host> [--variant full|compact|line] [--sign name|position|none] [--level 2|3|4] [--title "..."] [--exclude key,key] [--json-ld]
// --density (full or compact) is the old name of --variant, kept for one release; --order is ignored.
import { familyFooterHtml, publisherJsonLd } from "../dist/src/family/family.js";

const [host, ...rest] = process.argv.slice(2);
if (!host || host.startsWith("--")) {
  console.error("usage: estate-kit-family <host> [--variant full|compact|line] [--sign name|position|none] [--level 2|3|4] [--title text] [--exclude key,key] [--json-ld]");
  process.exit(2);
}
const options = {};
let jsonLd = false;
for (let i = 0; i < rest.length; i++) {
  const flag = rest[i];
  if (flag === "--json-ld") { jsonLd = true; continue; }
  const value = rest[++i];
  if (!["--variant", "--density", "--sign", "--order", "--level", "--title", "--exclude"].includes(flag) || value === undefined) {
    console.error(`unknown or incomplete option: ${flag}`);
    process.exit(2);
  }
  options[flag.slice(2)] = flag === "--level" ? Number(value) : flag === "--exclude" ? value.split(",").map((k) => k.trim()).filter(Boolean) : value;
}
try {
  process.stdout.write((jsonLd ? publisherJsonLd(host) : familyFooterHtml(host, options)) + "\n");
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
