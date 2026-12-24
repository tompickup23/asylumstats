/**
 * The unit of the named-list counts. The Home Office lists name penalties: an employer
 * penalised twice is on them twice, so every count from them is a count of named
 * penalties, never of employers. The mart counts distinct companies (Companies House
 * number, certain matches only) but not individuals, so there is still no count of distinct
 * employers, and no reader-facing string in this section may describe a count as a number
 * of employers.
 *
 * Checks the section's source files and figure records always, and the built pages (the
 * hub, the findings, the council table, its CSV, llms.txt and every place page) once a
 * build exists. One exemption: the film's own title card, transcribed word for word.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { FINDING_VIDEOS } from "../src/lib/finding-videos";
import { illegalWorkingFigures } from "../src/lib/illegal-working-figures";
import mart from "../src/data/live/illegal-working-penalties.json";

const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const DIST = join(ROOT, "dist");
const built = existsSync(DIST);

/**
 * A count described as employers: "employers named", "named employers", "1,243 employers" and the like.
 * The singular "an employer named twice counts twice" is the clarification the copy needs, so it passes.
 */
const EMPLOYER_UNIT =
  /\b(employers named|named employers?|employers (?:that |whom )?the Home Office (?:has )?named|employers were named|\d[\d,]* employers?\b|named (?:\{[^}]*\}|\$\{[^}]*\}|\d[\d,]*) employers?)/i;

/** Lines that reproduce the film's on-screen text verbatim; the film itself says what it says. */
const FILM_VERBATIM = Object.values(FINDING_VIDEOS)
  .flatMap((video) => [...video.transcript.flatMap((part) => part.lines), ...(video.titleCard ? [video.titleCard] : [])])
  .filter((line) => EMPLOYER_UNIT.test(line));

function withoutVerbatim(text: string): string {
  let out = text;
  for (const line of FILM_VERBATIM) out = out.split(line).join(" ");
  return out;
}

function hits(text: string): string[] {
  const flat = withoutVerbatim(text).replace(/\s+/g, " ");
  const found: string[] = [];
  const all = new RegExp(EMPLOYER_UNIT.source, "gi");
  for (const m of flat.matchAll(all)) found.push(flat.slice(Math.max(0, m.index! - 60), m.index! + m[0].length + 20));
  return found;
}

const SECTION_FILES = [
  "src/content/findings/illegal-working-penalties-2008-2026.md",
  "src/content/findings/illegal-working-penalties-issued-and-collected.md",
  "src/content/findings/illegal-working-penalties-not-held-by-council.md",
  "src/components/IllegalWorkingRow.astro",
  "src/pages/illegal-working.astro",
  "src/lib/league-tables/illegal-working.ts",
  "src/lib/illegal-working-figures.ts",
  "src/lib/illegal-working-data.ts",
  "src/lib/finding-videos.ts",
  "src/lib/datasets.ts",
  "src/lib/site-search.ts",
  "src/lib/explainers/work.ts",
  "src/pages/llms.txt.ts",
  "src/pages/glossary.astro",
  "src/data/site-frame.json",
  "src/data/live/source-scope.json",
  ...readdirSync(join(ROOT, "src/components/illegal-working")).map((f) => `src/components/illegal-working/${f}`)
];

describe("named-list counts are penalties, not employers", () => {
  it("only exempts the film's on-screen title, and the note that quotes it", () => {
    const titleLines = Object.values(FINDING_VIDEOS).flatMap((video) => video.transcript.flatMap((part) => part.lines)).filter((line) => line.startsWith("Title: "));
    for (const line of FILM_VERBATIM) {
      if (line.startsWith("Title: ")) continue;
      // A quoted title card must be words the transcript records on the title card itself.
      expect(titleLines.some((title) => title.includes(line)), line).toBe(true);
    }
  });

  it("captions the film in the site's own words, never YouTube's title", () => {
    for (const video of Object.values(FINDING_VIDEOS)) {
      expect(video.caption).not.toBe(video.youtubeTitle);
      expect(hits(video.caption)).toEqual([]);
      expect(video.caption).not.toMatch(/compan(y|ies) fined/i);
      expect(video.youtubeTitleRead).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("says penalties in every source file of the section", () => {
    const bad = SECTION_FILES.flatMap((file) => hits(readFileSync(join(ROOT, file), "utf8")).map((h) => `${file}: ${h}`));
    expect(bad).toEqual([]);
  });

  it("says penalties in every figure record label and note, and in the mart's measure", () => {
    const set = illegalWorkingFigures();
    const text = set.keys().map((key) => {
      const f = set.get(key) as { label?: string; name?: string; note?: string };
      return [f.label, f.name, f.note].filter(Boolean).join(" ");
    });
    expect(text.flatMap(hits)).toEqual([]);
    expect(hits(mart.measure)).toEqual([]);
    expect(mart.measure).toMatch(/not distinct employers/);
  });
});

function htmlUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? htmlUnder(join(dir, e.name)) : e.name.endsWith(".html") ? [join(dir, e.name)] : []
  );
}

describe.skipIf(!built)("named-list counts in the built pages", () => {
  const pages = [
    "illegal-working/index.html",
    "findings/illegal-working-penalties-2008-2026/index.html",
    "findings/illegal-working-penalties-issued-and-collected/index.html",
    "findings/illegal-working-penalties-not-held-by-council/index.html",
    "tables/illegal-working-penalties-by-council/index.html",
    "data/tables/illegal-working-penalties-by-council.csv",
    "llms.txt"
  ].map((p) => join(DIST, p));

  it("never describes a named-list count as employers", () => {
    const files = [...pages, ...htmlUnder(join(DIST, "places"))];
    expect(files.filter((f) => !existsSync(f))).toEqual([]);
    const bad = files.flatMap((file) => hits(readFileSync(file, "utf8")).map((h) => `${file.slice(DIST.length)}: ${h}`));
    expect(bad).toEqual([]);
  });
});
