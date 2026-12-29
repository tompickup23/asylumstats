import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import mart from "../src/data/live/illegal-working-people.json";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const NAMES = "src/content/findings/illegal-working-most-common-names.md";
const NATIONALITY = "src/content/findings/illegal-working-penalties-by-director-nationality.md";
const names = read(NAMES);
const nationality = read(NATIONALITY);
const int = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`;
const d = mart.directorNationality;

describe("names on the penalty lists", () => {
  it("prints the counts the data hold, for both groups", () => {
    const tables = names.match(/\| First name[\s\S]*?\n\n/g)!;
    expect(tables).toHaveLength(2);
    [mart.names.soleTraders, mart.names.directors].forEach((group, i) => {
      group.first.list.forEach((r, n) => expect(tables[i].split("\n")[n + 2]).toContain(`| ${r.name} | ${r.people} |`));
      group.last.list.forEach((r, n) => expect(tables[i].split("\n")[n + 2]).toMatch(new RegExp(`\\| ${r.name} \\| ${r.people} \\|$`)));
      expect(names).toContain(int(group.first.people));
    });
    expect(mart.names.soleTraders.first.list[0].name).toBe("Mohammed");
    expect(mart.names.directors.first.list[0].name).toBe("Mohammed");
  });
});

describe("directors' declared nationality", () => {
  const p = d.penalised;
  it("adds up, and names no nationality below the threshold", () => {
    expect(p.british + p.nonBritish + p.dual + p.unstated).toBe(p.people);
    for (const n of p.listed) expect(n.people).toBeGreaterThanOrEqual(d.minListed);
    expect(p.listed.reduce((n, x) => n + x.people, 0) + p.smallPeople).toBeGreaterThanOrEqual(p.nonBritish);
    expect(p.british + d.owners.nonBritish).toBeGreaterThan(0);
  });
  it("prints the counts the data hold", () => {
    for (const words of [int(p.people), `${int(p.british)} of them`, `${int(p.nonBritish)}, or `, pct(p.british, p.people), pct(p.nonBritish, p.people), int(p.companies)]) expect(nationality).toContain(words);
    for (const n of p.listed.slice(0, 5)) expect(nationality).toMatch(new RegExp(`${n.name}[^.]*\\b${n.people}\\b`));
  });
  it("agrees with the owners register on who comes first", () => {
    expect(d.owners.top.slice(0, 2).map((x) => x.name)).toEqual(p.listed.slice(0, 2).map((x) => x.name));
    expect(Math.abs(d.owners.nonBritish / (d.owners.british + d.owners.nonBritish + d.owners.dual) - p.nonBritish / p.people)).toBeLessThan(0.02);
  });
});

describe("copy rules for both", () => {
  it("is about people who run businesses, never the workers or asylum", () => {
    for (const f of [names, nationality]) {
      expect(f).not.toMatch(/asylum(?! ?stats)|migrant|foreigners|times (as|more) (common|likely)|—|–/i);
      expect(f).toMatch(/not a conviction/);
      expect(f).toMatch(/not the workers/);
    }
    expect(nationality).toMatch(/does not publish the nationality of the workers/);
    expect(names).toMatch(/do not show nationality, religion or immigration status/);
  });
  it("holds no company number and is read by the two findings' code only", () => {
    expect(JSON.stringify(mart)).not.toMatch(/\b\d{8}\b(?![0-9a-f])/);
    const files = readdirSync(join(process.cwd(), "src"), { recursive: true }).map(String).filter((f) => /\.(ts|astro)$/.test(f) && !f.startsWith("vendor"));
    const readers = files.filter((f) => existsSync(join("src", f)) && /illegal-working-people/.test(read(`src/${f}`))).sort();
    expect(readers).toEqual(["components/illegal-working/IwDirectorNationality.astro", "lib/illegal-working-people.ts"]);
  });
});
