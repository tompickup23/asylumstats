#!/usr/bin/env node
// Builds every page fragment and share image of one league, for any site build.
//   estate-kit-league --data league.json --scopes scopes.json --out public [--png] [--no-svg] [--html] [--only all,region/] [--images rules.json] [--allow-businesses]
// league.json is a LeagueTableData record; scopes.json a list of scope declarations
// (src/league/scopes.ts). Writes, under --out, each image at its page address and
// league-pages.json listing every page's address, title, description and images. With
// --html, each page's table fragment as table.html beside its images. The same inputs give
// the same bytes: nothing reads the clock or the network.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { assertLeague, leaguePageHtml, leaguePages, leagueCardErrors } from "../dist/src/league/index.js";
import { toPalettePng } from "../dist/src/output/png.js";

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name) => args.includes(name);
const usage = "usage: estate-kit-league --data league.json --scopes scopes.json --out dir [--png] [--no-svg] [--html] [--only prefixes] [--images rules.json] [--allow-businesses]";
const dataPath = opt("--data"), scopesPath = opt("--scopes"), out = opt("--out");
if (!dataPath || !scopesPath || !out) { console.error(usage); process.exit(2); }

try {
  const data = JSON.parse(readFileSync(dataPath, "utf8"));
  const decls = JSON.parse(readFileSync(scopesPath, "utf8"));
  const rules = opt("--images") ? JSON.parse(readFileSync(opt("--images"), "utf8")) : undefined;
  const only = opt("--only")?.split(",").filter(Boolean);
  assertLeague(data);
  const pages = leaguePages(data, decls, { images: rules, allowBusinesses: flag("--allow-businesses"), only });
  const write = (href, body) => { const file = join(out, href); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, body); };
  let n = 0;
  for (const page of pages) {
    for (const img of page.images) {
      const errs = leagueCardErrors(img.card, data.site);
      if (errs.length) throw new Error(`${img.href}: ${errs.join("; ")}`);
      if (!flag("--no-svg")) write(img.svgHref, img.card.svg);
      if (flag("--png")) write(img.href, toPalettePng(img.card.svg));
      n++;
    }
    for (const sk of page.skipped) console.log(`skipped ${page.path}${sk.template}-${sk.format}-${sk.theme}: ${sk.reason}`);
    if (flag("--html")) write(`${page.path}table.html`, leaguePageHtml(data, page) + "\n");
  }
  const manifest = pages.map((p) => ({
    id: p.scope.id, path: p.path, title: p.title, description: p.description,
    og: p.og ? { href: p.og.href, width: p.og.card.width, height: p.og.card.height, alt: p.og.card.alt } : null,
    skipped: p.skipped,
    images: p.images.map((i) => ({ href: i.href, svg: i.svgHref, template: i.card.template, format: i.card.format, theme: i.card.theme, width: i.card.width, height: i.card.height, title: i.card.title, alt: i.card.alt }))
  }));
  write(`${data.path}league-pages.json`, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`${pages.length} pages, ${n} images, under ${out}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
