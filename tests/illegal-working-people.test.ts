import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import mart from "../src/data/live/illegal-working-people.json";
import penalties from "../src/data/live/illegal-working-penalties.json";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const NAMES = "src/content/findings/illegal-working-most-common-names.md";
const NATIONALITY = "src/content/findings/illegal-working-penalties-by-director-nationality.md";
const names = read(NAMES);
const nationality = read(NATIONALITY);
const int = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`;
const d = mart.directorNationality;
/** One sentence of the prose, found by words that carry no figure, so each figure is held where it is said. */
const sentence = (text: string, words: string) => {
  const found = text.replace(/^---[\s\S]*?\n---\n/, "").split(/(?<=[.:])\s+|\n+/).filter((x) => x.includes(words));
  expect(found, words).toHaveLength(1);
  return found[0];
};
const front = (text: string, key: string) => text.match(new RegExp(`^${key}: "(.*)"$`, "m"))![1];
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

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
  it("stops each list at ten, more only for a tie, and prints no other row", () => {
    const tables = names.match(/\| First name[\s\S]*?\n\n/g)!;
    [mart.names.soleTraders, mart.names.directors].forEach((group, i) => {
      for (const { list } of [group.first, group.last]) {
        expect(list.length).toBeGreaterThanOrEqual(10);
        for (const row of list.slice(10)) expect(row.people).toBe(list[9].people);
        list.slice(1).forEach((row, n) => expect(row.people).toBeLessThanOrEqual(list[n].people));
      }
      expect(tables[i].trim().split("\n")).toHaveLength(2 + Math.max(group.first.list.length, group.last.list.length));
    });
  });
  it("holds each figure in the prose to the data, in its own sentence", () => {
    const { soleTraders: s, directors: x } = mart.names;
    expect(sentence(names, "We counted 3,")).toContain(`counted ${int(s.last.people)} of them`);
    const initial = s.first.initialOnly;
    expect(sentence(names, "the list also gives")).toBe(`For ${int(s.first.people)} the list also gives a first name or an initial:`);
    expect(sentence(names, "a first name in full and")).toBe(`${int(s.first.people - initial)} a first name in full and ${initial} an initial only.`);
    expect(sentence(names, "listed with an initial only")).toBe(`- The ${initial} sole traders and partners listed with an initial only are in the ${int(s.first.people)} but not in the table.`);
    expect(sentence(names, "About 9%")).toBe(`About ${pct(s.first.list[0].people, s.first.people)} of the ${int(s.first.people)} are called Mohammed.`);
    expect(sentence(names, "who were directors of a penalised company")).toContain(`counted ${int(x.first.people)} people`);
    expect(sentence(names, "of the directors are called")).toContain(`About ${((x.first.list[0].people / x.first.people) * 100).toFixed(1)}% of`);
    expect(sentence(names, "directors had one of them")).toContain(`${x.first.list.find((r) => r.name === "Md or Mohd")!.people} directors`);
  });
  it("compares with other companies in words, with no count beside it", () => {
    const paragraph = names.split("\n").find((l) => l.includes("Mohammed also comes first"))!;
    expect(paragraph).not.toMatch(/\d/);
  });
});

describe("directors' declared nationality", () => {
  const p = d.penalised;
  it("adds up, and names no nationality below the threshold", () => {
    expect(p.british + p.nonBritish + p.dual + p.unstated).toBe(p.people);
    for (const n of p.listed) expect(n.people).toBeGreaterThanOrEqual(d.minListed);
    expect(p.listed.reduce((n, x) => n + x.people, 0) + p.smallPeople).toBeGreaterThanOrEqual(p.nonBritish);
  });
  it("holds each figure in the prose to the data, in its own sentence", () => {
    expect(sentence(nationality, "companies and found")).toBe(`We looked at ${int(p.companies)} companies and found ${int(p.people)} directors.`);
    expect(sentence(nationality, "declared British nationality only")).toBe(`${int(p.british)} of them, or ${pct(p.british, p.people)}, declared British nationality only.`);
    expect(sentence(nationality, "declared only another nationality")).toBe(`${int(p.nonBritish)}, or ${pct(p.nonBritish, p.people)}, declared only another nationality.`);
    const top = p.listed.slice(0, 5).map((n) => `${n.name} (${n.people})`);
    expect(sentence(nationality, "The largest of those groups")).toBe(`The largest of those groups are ${top.slice(0, 4).join(", ")} and ${top[4]}.`);
    expect(front(nationality, "stat_value")).toBe(pct(p.nonBritish, p.people));
    expect(front(nationality, "summary")).toContain(`${pct(p.british, p.people)} of the directors`);
    expect(front(nationality, "summary")).toContain(`${pct(p.nonBritish, p.people)} declared only another nationality, and ${p.listed[0].name} is the largest`);
    expect(front(nationality, "seo_description")).toContain(`${pct(p.british, p.people)} declared British only`);
    expect(sentence(nationality, "gave two nationalities")).toMatch(p.several === 1 ? /^- One director gave/ : /^$/);
  });
  it("sets the sample beside the penalised companies in the same trades, as posts from one read", () => {
    const { sample, penalised } = d.comparison;
    for (const x of [sample, penalised]) expect(x.british + x.dual + x.nonBritish + x.unstated).toBe(x.posts);
    expect(sentence(nationality, "we read a sample of")).toContain(`a sample of ${int(sample.companies)} other active private limited companies in the eight trades`);
    expect(d.comparison.trades).toBe(8);
    expect(sentence(nationality, "In the sample,")).toContain(`${pct(sample.nonBritish, sample.posts)} of director posts (${int(sample.nonBritish)} of ${int(sample.posts)})`);
    expect(sentence(nationality, "Among the penalised companies in the same")).toContain(`it was ${pct(penalised.nonBritish, penalised.posts)} (${int(penalised.nonBritish)} of ${int(penalised.posts)})`);
    expect(nationality).toMatch(/leaves out companies licensed to sponsor overseas workers and companies on these penalty lists/);
  });
  it("counts owner entries, not people", () => {
    const o = d.owners;
    const entries = o.british + o.nonBritish + o.dual;
    expect(sentence(nationality, "owner entries")).toBe(`It has ${int(entries)} owner entries, at ${int(o.companies)} of the companies, and ${pct(o.nonBritish, entries)} declared only a non-British nationality.`);
  });
  it("agrees with the owners register on who comes first", () => {
    expect(d.owners.top.slice(0, 2).map((x) => x.name)).toEqual(p.listed.slice(0, 2).map((x) => x.name));
    expect(Math.abs(d.owners.nonBritish / (d.owners.british + d.owners.nonBritish + d.owners.dual) - p.nonBritish / p.people)).toBeLessThan(0.02);
  });
});

describe("copy rules for both", () => {
  it("says when the lists were read, in the source line and the source list", () => {
    for (const f of [names, nationality]) {
      expect(front(f, "source_label")).toContain(`read ${day(mart.listsRead)}`);
      expect(f.slice(f.indexOf("## Sources"))).toContain(`read ${day(mart.listsRead)}`);
    }
    expect(mart.listsRead).toBe(penalties.source.store.built);
  });
  it("states an entry taken off a list after it was read, with its date", () => {
    expect(mart.removedSinceRead.length).toBeLessThanOrEqual(1);
    for (const f of [names, nationality]) {
      for (const r of mart.removedSinceRead) {
        expect(r.companies).toBe(1);
        expect(r.date > mart.listsRead).toBe(true);
        expect(sentence(f, "took one company off its list")).toContain(`on ${day(r.date)}, after we read it.`);
      }
      if (mart.removedSinceRead.length === 0) expect(f).not.toMatch(/took one company off its list/);
    }
  });
  it("is about people who run businesses, never the workers or asylum", () => {
    for (const f of [names, nationality]) {
      expect(f).not.toMatch(/asylum(?! ?stats)|migrant|foreigners|times (as|more) (common|likely)|—|–|\S - |penalties issued/i);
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
