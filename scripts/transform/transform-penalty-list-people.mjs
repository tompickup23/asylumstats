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

const NAMES = join(homedir(), "tompickup.co.uk/docs/research/penalty-list-names-2026-12-31/tables");
const NAT = join(homedir(), "observatory-data/raw/companies_house_bulk/directors/nat_2026-12-29");
// Entries the Home Office took off a list after it was read, and not counted here (change history of the GOV.UK page,
// read 31 December 2026).
const removedSinceRead = [{ date: "2026-12-23", list: { from: "2026-04-01", to: "2026-06-30" }, companies: 1 }];
const TOP = 10;
const MIN_LISTED = 10;
const COMPANIES = { penalised: 2192 }; // companies in the read, before the removal below
// The comparison: 1,000 active private limited companies in the eight main trades (sponsor licence holders and
// penalised companies left out), and the penalised companies in the same trades, from one read of 13 and 14 December 2026.
// One row per company, counts of director posts only.
const DIRECTORS = join(homedir(), "tompickup.co.uk/docs/research/sponsor-licences/national/directors");
const RATES = join(DIRECTORS, "director_rates_2026-12-13.csv");
// A company the Home Office took off a list after the read is dropped here: in the identity file the read was made
// from, and not in the one the penalty mart uses now. No company number is written in this script or the output.
const IDENTITY = (edition) => join(homedir(), `tompickup.co.uk/docs/research/sponsor-licences/national/penalty_identity_full_${edition}.csv`);
const numbers = (edition) => new Set(readCsv(IDENTITY(edition)).map((r) => r.ch_number).filter(Boolean));
const now = numbers("2026-12-31");
const gone = new Set([...numbers("2026-12-13")].filter((n) => !now.has(n)));
const MAIN_TRADES = ["56103", "56101", "56102", "96020", "47110", "96090", "81299", "45200"];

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
  const initial = rows.find((r) => r[column] === "(initial only)");
  return { people: Number(rows[0].denominator), ...(initial && { initialOnly: Number(initial.people) }), list, inputSha256: fileSha256(path) };
}

const lines = readFileSync(join(NAT, "nat.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
function directors(pop) {
  const own = lines.filter((l) => l.pop === pop);
  if (new Set(own.map((l) => l.crn)).size !== COMPANIES[pop] || own.length !== COMPANIES[pop]) throw new Error(`${pop}: ${own.length} companies read, expected ${COMPANIES[pop]}`);
  if (own.some((l) => !l.ok)) throw new Error(`${pop}: ${own.filter((l) => !l.ok).length} companies could not be read`);
  const kept = own.filter((l) => !gone.has(l.crn));
  if (own.length - kept.length !== removedSinceRead.length) throw new Error("The removed companies and the identity files disagree.");
  const posts = kept.flatMap((l) => l.d);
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
    companies: kept.length, posts: posts.length, people: people.length,
    british: by(people, "british_only"), dual: by(people, "dual_incl_british"), nonBritish: by(people, "non_british_only"), unstated: by(people, "unstated"),
    several, nationalities: [...nats].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  };
}
const cut = (d) => {
  const small = d.nationalities.filter(([, n]) => n < MIN_LISTED);
  const { nationalities, ...rest } = d;
  return { ...rest, listed: nationalities.filter(([, n]) => n >= MIN_LISTED).map(([name, people]) => ({ name, people })), smallNationalities: small.length, smallPeople: small.reduce((n, [, c]) => n + c, 0) };
};

const psc = JSON.parse(readFileSync(join(NAT, "psc_route_2026-12-31.json"), "utf8"));
const penalised = cut(directors("penalised"));
// Counted again from the per company file, then checked against the research table.
function sameTrade(file, group) {
  const rows = readCsv(join(DIRECTORS, file)).filter((r) => MAIN_TRADES.includes(r.sic1));
  if (rows.some((r) => r.officers_read !== "yes")) throw new Error(`${group}: a company could not be read.`);
  const count = (list, k) => list.reduce((n, r) => n + Number(r[`${k}_ref`] || 0), 0);
  const tally = (list) => ({
    companies: list.length, posts: count(list, "directors"), british: count(list, "british_only"),
    dual: count(list, "dual_incl_british"), nonBritish: count(list, "non_british_only"), unstated: count(list, "unstated")
  });
  const all = tally(rows);
  const table = readCsv(RATES).find((r) => r.group.startsWith(group) && r.date === "ref");
  if (all.companies !== Number(table.companies_read) || all.posts !== Number(table.directors) || all.british !== Number(table.directors_british_only) || all.nonBritish !== Number(table.directors_non_british_only)) throw new Error(`${group}: the per company file and the research table disagree.`);
  if (all.british + all.dual + all.nonBritish + all.unstated !== all.posts) throw new Error(`${group}: the classes do not add up.`);
  return tally(rows.filter((r) => !gone.has(r.company_number)));
}
const comparison = {
  read: { from: "2026-12-13", to: "2026-12-14" }, trades: MAIN_TRADES.length, unit: "director posts",
  sample: sameTrade("same_trade_baseline_directors_2026-12-13.csv", "Same-trade baseline"),
  penalised: sameTrade("penalised_directors_2026-12-13.csv", "Penalised, in the eight main SIC classes")
};
if (comparison.sample.companies !== 1000) throw new Error("The comparison sample is not 1,000 companies.");
const built = readFileSync(join(homedir(), "observatory-data/raw/illegal_working_penalties/README.md"), "utf8").match(/Built (\d{1,2} \w+ \d{4})/);
if (!built) throw new Error('The store README no longer says when it was built ("Built <date>").');
const listsRead = new Date(`${built[1]} UTC`).toISOString().slice(0, 10);
const mart = {
  $note: "Names and declared nationality of people behind penalties on the Home Office's named lists. Totals only. See CLAUDE.md, Names and directors' nationality.",
  listsRead, removedSinceRead,
  names: {
    lists: { from: "2008-07", to: "2026-06" }, officersRead: "2026-12-14",
    soleTraders: { first: nameTable("ind_name_postcode_forename_grouped", "forename_first_token"), last: nameTable("ind_name_postcode_surname_grouped", "surname") },
    directors: { first: nameTable("dir_in_period_name_birth_forename_grouped", "forename_first_token"), last: nameTable("dir_in_period_name_birth_surname_grouped", "surname") }
  },
  directorNationality: {
    lists: { from: "2024-04", to: "2026-06" }, read: "2026-12-29", minListed: MIN_LISTED, penalised,
    comparison,
    owners: { snapshot: "2026-12-28", companies: psc.companies, british: psc.classes.british_only, nonBritish: psc.classes.non_british_only, dual: psc.classes.dual_incl_british, top: psc.nationalities.slice(0, 8).map(([name, people]) => ({ name, people })) }
  }
};
writeFileSync(new URL("../../src/data/live/illegal-working-people.json", import.meta.url), `${JSON.stringify(mart, null, 2)}\n`);
console.log(JSON.stringify(mart.directorNationality, null, 1));
