/**
 * Names on the Home Office's illegal working penalty lists, and the nationality directors of penalised
 * companies declared to Companies House (src/data/live/illegal-working-people.json, built by hand with
 * `npm run transform:penaltypeople`). Read by two findings only; the rules are in CLAUDE.md, "Names and
 * directors' nationality". Nothing here describes the workers, or shows anyone's immigration status.
 */
import { defineFigures, type FigureSet } from "../vendor/estate-kit/dist/src/index.js";
import mart from "../data/live/illegal-working-people.json";

const int = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const d = mart.directorNationality;
const pct = (n: number) => { const v = (n / d.penalised.people) * 100; return `${v < 1 ? v.toFixed(1) : Math.round(v)}%`; };

export const directorSummary = () => ({
  companies: int(d.penalised.companies),
  people: int(d.penalised.people),
  minListed: d.minListed,
  rows: [
    { name: "British only", people: int(d.penalised.british), share: pct(d.penalised.british) },
    ...d.penalised.listed.map((n) => ({ name: n.name, people: int(n.people), share: pct(n.people) })),
    { name: `${d.penalised.smallNationalities} others, fewer than ${d.minListed} each`, people: int(d.penalised.smallPeople), share: pct(d.penalised.smallPeople) },
    { name: "British and another, or not stated", people: int(d.penalised.dual + d.penalised.unstated), share: pct(d.penalised.dual + d.penalised.unstated) }
  ]
});

const shown = d.penalised.listed.slice(0, 10);
export const directorKeys = shown.map((n) => `director.${n.name}`);
export const directorFigures = (): FigureSet =>
  defineFigures(Object.fromEntries(shown.map((n) => [`director.${n.name}`, {
    kind: "value", unit: "count", dp: 0, value: n.people, name: n.name,
    label: `Directors of penalised companies who declared ${n.name} nationality`,
    display: { full: int(n.people), round: int(n.people), short: int(n.people) },
    source: {
      publisher: "Companies House", title: "Company officer records", table: "nationality declared by directors",
      edition: "read 29 December 2026", url: "https://find-and-update.company-information.service.gov.uk/", publicationDate: d.read
    }
  }])));
