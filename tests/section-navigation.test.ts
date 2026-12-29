import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import frame from "../src/data/site-frame.json";
import { KEPT_APART, keptApartSection } from "../src/lib/kept-apart";
import { PRISONERS_PATH } from "../src/lib/prison-nationality";

/**
 * How a reader reaches the four landing pages under "Crime and enforcement", and the rule that the
 * records behind them stay apart (CLAUDE.md): the site may list the pages together by name, but no
 * landing page links the asylum crime register to the others, and no list of them carries a figure.
 */
const DIST = resolve(import.meta.dirname ?? __dirname, "../dist");
const html = (path: string) => readFileSync(join(DIST, path, "index.html"), "utf8");
const main = (path: string) => /<main[\s\S]*?<\/main>/.exec(html(path))?.[0] ?? "";
const HUBS = [...Object.values(KEPT_APART).map((s) => s.hub), PRISONERS_PATH];

describe("the Crime and enforcement menu", () => {
  const menu = frame.header.sections.find((s) => s.id === "crime")!;

  it("holds the four landing pages and nothing else, and no other menu repeats them", () => {
    expect(menu.links.map((l) => l.href).sort()).toEqual([...HUBS].sort());
    const others = frame.header.sections.filter((s) => s.id !== "crime").flatMap((s) => s.links.map((l) => l.href));
    for (const hub of HUBS) expect(others).not.toContain(hub);
  });

  it("carries no figure", () => {
    expect(JSON.stringify([menu.label, menu.description, menu.links.map((l) => [l.label, l.description])])).not.toMatch(/\d/);
  });
});

describe.skipIf(!existsSync(join(DIST, "index.html")))("the landing pages in the built site", () => {
  it("are linked from the homepage's topic list, which carries no figure", () => {
    const list = /<nav class="topics[\s\S]*?<\/nav>/.exec(main("/"))?.[0] ?? "";
    for (const hub of HUBS) expect(list).toContain(`href="${hub}"`);
    expect(list.replace(/<[^>]+>/g, " ")).not.toMatch(/\d/);
  });

  it("are linked from /findings/ and /explained/", () => {
    for (const { hub } of Object.values(KEPT_APART)) {
      for (const page of ["/findings/", "/explained/"]) expect(main(page), page).toContain(`href="${hub}"`);
    }
  });

  it("are the parent of their own findings in the breadcrumb", () => {
    let checked = 0;
    for (const file of readdirSync(resolve(DIST, "../src/content/findings"))) {
      const section = keptApartSection(file);
      if (!section) continue;
      const trail = /<nav class="breadcrumbs"[\s\S]*?<\/nav>/.exec(html(`/findings/${file.replace(/\.md$/, "")}/`))?.[0] ?? "";
      expect(trail, file).toContain(`href="${section.hub}"`);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("never link the asylum crime register to the penalty, conviction or prison records, or back", () => {
    const register = KEPT_APART["asylum-crime"].hub;
    for (const hub of HUBS) {
      const page = main(hub);
      if (hub === register) for (const other of HUBS.filter((h) => h !== register)) expect(page).not.toContain(`href="${other}"`);
      else expect(page, hub).not.toContain(`href="${register}"`);
    }
  });

  it.skipIf(!existsSync(join(DIST, "og")))("each have a preview image of their own", () => {
    for (const hub of HUBS) {
      const card = `/og${hub.replace(/\/$/, "")}.png`;
      expect(html(hub), hub).toMatch(new RegExp(`og:image" content="[^"]*${card}"`));
      expect(existsSync(join(DIST, card)), card).toBe(true);
    }
  });
});
