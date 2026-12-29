/**
 * Names on the illegal working penalty lists, and the declared nationality of directors of penalised
 * companies. Totals only. Run by hand: `npm run transform:penaltypeople`. CI cannot see the inputs.
 *
 * Names: the checked tables in the tompickup.co.uk research folder (two separately written routes agree).
 * Nationality: a Companies House read, one row per company, in the private data folder. It holds coded
 * nationalities and a one-way hash of the officer id, never a name. The owners file is the second route.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileSha256, readCsv } from "../lib/csv-parser.mjs";

const NAMES = join(homedir(), "tompickup.co.uk/docs/research/penalty-list-names-2026-12-23/tables");
const NAT = join(homedir(), "observatory-data/raw/companies_house_bulk/directors/nat_2026-12-29");
const TOP = 10;
const MIN_LISTED = 10;
const COMPANIES = { penalised: 2192 };
// The comparison sample: 1,000 live companies in the eight main trades, read 13 and 14 December 2026.
const RATES = join(homedir(), "tompickup.co.uk/docs/research/sponsor-licences/national/directors/director_rates_2026-12-13.csv");

const title = (s) => s.toLowerCase().replace(/(^|[\s-])\w/g, (c) => c.toUpperCase());
function nameTable(file, column) {
  const path = join(NAMES, `${file}.csv`);
  const rows = readCsv(path);
  const named = rows.filter((r) => r[column] !== "(initial only)");
  let n = TOP;
  while (named[n].people === named[n - 1].people) n += 1; // a tie is never split
  const list = named.slice(0, n).map((r) => ({
    name: r[column] === "MOHAMMED (full spellings)" ? "Mohammed" : r[column] === "MOHAMMED (abbreviations)" ? "Md or Mohd" : title(r[column]),
    people: Number(r.people)
  }));
  return { people: Number(rows[0].denominator), list, inputSha256: fileSha256(path) };
}

const lines = readFileSync(join(NAT, "nat.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
function directors(pop) {
  const own = lines.filter((l) => l.pop === pop);
  if (new Set(own.map((l) => l.crn)).size !== COMPANIES[pop] || own.length !== COMPANIES[pop]) throw new Error(`${pop}: ${own.length} companies read, expected ${COMPANIES[pop]}`);
  if (own.some((l) => !l.ok)) throw new Error(`${pop}: ${own.filter((l) => !l.ok).length} companies could not be read`);
  const posts = own.flatMap((l) => l.d);
  // One person can be a director of several companies: count each once, by hashed officer id.
  const people = [...new Map(posts.map((d, i) => [d.h || `none-${i}`, d])).values()];
  const by = (list, c) => list.filter((d) => d.class === c).length;
  const nats = new Map();
  let several = 0;
  for (const d of people.filter((x) => x.class === "non_british_only")) {
    if (d.tokens.length > 1) several += 1;
    for (const t of d.tokens) nats.set(t, (nats.get(t) ?? 0) + 1);
  }
  return {
    companies: own.length, posts: posts.length, people: people.length,
    british: by(people, "british_only"), dual: by(people, "dual_incl_british"), nonBritish: by(people, "non_british_only"), unstated: by(people, "unstated"),
    several, nationalities: [...nats].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  };
}
const cut = (d) => {
  const small = d.nationalities.filter(([, n]) => n < MIN_LISTED);
  const { nationalities, ...rest } = d;
  return { ...rest, listed: nationalities.filter(([, n]) => n >= MIN_LISTED).map(([name, people]) => ({ name, people })), smallNationalities: small.length, smallPeople: small.reduce((n, [, c]) => n + c, 0) };
};

const psc = JSON.parse(readFileSync(join(NAT, "psc_route.json"), "utf8"));
const penalised = cut(directors("penalised"));
const rate = readCsv(RATES).find((r) => r.group.startsWith("Same-trade baseline"));
const [companies, people, british, nonBritish, percent] = ["companies_read", "directors", "directors_british_only", "directors_non_british_only", "pct_directors_non_british_only_of_readable"].map((k) => Number(rate[k]));
if (companies !== 1000 || british + nonBritish > people || Math.abs((nonBritish / people) * 100 - percent) > 0.06) throw new Error("The comparison sample does not add up.");
const mart = {
  $note: "Names and declared nationality of people behind penalties on the Home Office's named lists. Totals only. See CLAUDE.md, Who is named.",
  names: {
    lists: { from: "2008-07", to: "2026-06" }, officersRead: "2026-12-14",
    soleTraders: { first: nameTable("ind_name_postcode_forename_grouped", "forename_first_token"), last: nameTable("ind_name_postcode_surname_grouped", "surname") },
    directors: { first: nameTable("dir_in_period_name_birth_forename_grouped", "forename_first_token"), last: nameTable("dir_in_period_name_birth_surname_grouped", "surname") }
  },
  directorNationality: {
    lists: { from: "2024-04", to: "2026-06" }, read: "2026-12-29", minListed: MIN_LISTED, penalised,
    baseline: { read: "2026-12-14", companies, people, british, nonBritish },
    owners: { snapshot: "2026-12-28", companies: psc.companies, british: psc.classes.british_only, nonBritish: psc.classes.non_british_only, dual: psc.classes.dual_incl_british, top: psc.nationalities.slice(0, 8).map(([name, people]) => ({ name, people })) }
  }
};
writeFileSync(new URL("../../src/data/live/illegal-working-people.json", import.meta.url), `${JSON.stringify(mart, null, 2)}\n`);
console.log(JSON.stringify(mart.directorNationality, null, 1));
