#!/usr/bin/env node
/**
 * Release-day news draft: council asylum support, this edition against the last.
 *
 *   npm run news:draft                 reads src/data/live/local-route-releases.json
 *   npm run news:draft -- --releases <file> --out <dir> --force
 *
 * Writes ONE draft markdown file to data/drafts/news/ (gitignored, and outside
 * src/content/findings/, so the build never sees it). The findings collection has no draft
 * flag, so the path is the safeguard: nothing here is published until a person has read
 * every line, checked it against the source file and moved it into src/content/findings/.
 *
 * Not wired into refresh-data.yml on purpose. It refuses to write when the two editions are
 * the same release, the same file or the same figures, because a "nothing changed" story
 * is a wrong story.
 *
 * Every figure comes from the held Home Office table (Reg_02, "Supported Asylum
 * (population)") for the two editions. Councils without a figure in both are left out and
 * the count of those that remain is stated. The total is a sum of those councils, labelled
 * as such, never called the UK total.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const longDate = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const fmt = (n) => Math.abs(n).toLocaleString("en-GB");
const placePath = (name) => `/places/${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}/`;
const yamlString = (s) => `"${s.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

/** Throws when the two editions cannot honestly be compared as a release-day story. */
export function assertDifferentEditions(current, previous) {
  if (!current || !previous) throw new Error("Need two editions: the held releases file lists fewer than two.");
  if (current.snapshotDate === previous.snapshotDate) {
    throw new Error(`Both editions describe ${current.snapshotDate}. Refusing to write a draft.`);
  }
  if (current.fileSha256 && current.fileSha256 === previous.fileSha256) {
    throw new Error("Both editions come from the same source file. Refusing to write a draft.");
  }
  if (current.snapshotDate < previous.snapshotDate) {
    throw new Error(`The "current" edition (${current.snapshotDate}) is older than the previous one (${previous.snapshotDate}).`);
  }
  const figures = (r) => JSON.stringify(Object.keys(r.areas).sort().map((code) => [code, r.areas[code].supportedAsylum]));
  if (figures(current) === figures(previous)) {
    throw new Error("Every council figure is identical in the two editions. Refusing to write a draft.");
  }
}

/** The comparison the draft is written from. Pure, so the test can check it. */
export function compareEditions(current, previous) {
  assertDifferentEditions(current, previous);
  const rows = [];
  for (const [code, area] of Object.entries(current.areas)) {
    const before = previous.areas[code];
    if (typeof area.supportedAsylum !== "number" || typeof before?.supportedAsylum !== "number") continue;
    rows.push({ code, name: area.areaName, previous: before.supportedAsylum, current: area.supportedAsylum, delta: area.supportedAsylum - before.supportedAsylum });
  }
  const total = (key) => rows.reduce((sum, row) => sum + row[key], 0);
  const byDelta = (a, b) => b.delta - a.delta || a.name.localeCompare(b.name);
  return {
    councils: rows.length,
    previousTotal: total("previous"),
    currentTotal: total("current"),
    rises: rows.filter((r) => r.delta > 0).sort(byDelta).slice(0, 5),
    falls: rows.filter((r) => r.delta < 0).sort((a, b) => a.delta - b.delta || a.name.localeCompare(b.name)).slice(0, 5)
  };
}

function table(rows, previous, current) {
  if (rows.length === 0) return "None in this edition.\n";
  const head = `| Council | ${longDate(previous.snapshotDate)} | ${longDate(current.snapshotDate)} | Change |\n|---|---:|---:|---:|\n`;
  return head + rows.map((r) => `| [${r.name}](${placePath(r.name)}) | ${fmt(r.previous)} | ${fmt(r.current)} | ${r.delta > 0 ? "up" : "down"} ${fmt(r.delta)} |`).join("\n") + "\n";
}

export function buildReleaseNewsDraft(current, previous) {
  const c = compareEditions(current, previous);
  const change = c.currentTotal - c.previousTotal;
  const pct = c.previousTotal ? ((Math.abs(change) / c.previousTotal) * 100).toFixed(1) : null;
  const moved = change === 0 ? "was unchanged" : `${change > 0 ? "rose" : "fell"} by ${fmt(change)}${pct ? ` (${pct}%)` : ""}`;
  const when = `${longDate(previous.snapshotDate)} to ${longDate(current.snapshotDate)}`;
  const slug = `asylum-support-by-council-${current.snapshotDate}`;
  const headline = `Asylum support by council at ${longDate(current.snapshotDate)}: the largest rises and falls`;
  const summary =
    `Across the ${c.councils} councils with a figure in both Home Office editions, the number of people on asylum ` +
    `support ${moved}, from ${fmt(c.previousTotal)} at ${longDate(previous.snapshotDate)} to ${fmt(c.currentTotal)} at ${longDate(current.snapshotDate)}.`;
  const source = (r) => `Home Office, ${r.release}, table ${r.table}, "${r.column ?? "Supported Asylum (population)"}", published ${longDate(r.releaseDate)}: [${r.fileName}](${r.sourceUrl})`;

  const markdown = `---
# DRAFT written by scripts/news/draft-release-news.mjs. Not published. Check every figure
# against the two source files below, add context, then move it into src/content/findings/.
headline: ${yamlString(headline)}
date: "${current.releaseDate}"
category: routes
content_type: news
stat_value: ${yamlString(fmt(change))}
stat_label: ${yamlString(`${change >= 0 ? "Rise" : "Fall"} in people on asylum support across ${c.councils} councils, ${when}`)}
verdict: info
source_url: ${yamlString(current.releasePage)}
source_label: ${yamlString(`Home Office, regional and local authority dataset, table ${current.table}, ${longDate(previous.snapshotDate)} and ${longDate(current.snapshotDate)}`)}
summary: ${yamlString(summary)}
seo_title: ${yamlString(`Asylum support by council: ${MONTHS[Number(current.snapshotDate.slice(5, 7)) - 1]} ${current.snapshotDate.slice(0, 4)} changes`)}
seo_description: ${yamlString(`The councils where the number of people on asylum support rose and fell most, ${when}. Home Office figures.`)}
---

**What moved.** ${summary} The total is the sum of those councils: check it against the Home Office's published UK total before calling it one.

## Largest rises

${table(c.rises, previous, current)}
## Largest falls

${table(c.falls, previous, current)}
Every council's figures are in the [league tables](/tables/), and the national picture is in
[how many asylum seekers are in the UK](/explained/how-many-asylum-seekers-are-in-the-uk/).

**Sources.**

- ${source(current)}
- ${source(previous)}
`;
  return { slug, markdown };
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = resolve(arg("--releases") ?? join(ROOT, "src/data/live/local-route-releases.json"));
  const outDir = resolve(arg("--out") ?? join(ROOT, "data/drafts/news"));
  try {
    const [current, previous] = JSON.parse(readFileSync(file, "utf8")).releases;
    const { slug, markdown } = buildReleaseNewsDraft(current, previous);
    const out = join(outDir, `${slug}.md`);
    if (existsSync(out) && !process.argv.includes("--force")) throw new Error(`${out} exists. Pass --force to replace it.`);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(out, markdown);
    console.log(`news:draft wrote ${out}\nIt is a draft: read it, check it against the sources, then move it into src/content/findings/.`);
  } catch (error) {
    console.error(`news:draft: ${error.message}`);
    process.exit(1);
  }
}
