/**
 * The illegal working rate map, drawn once for the page (IwRateMap.astro) and its CSV
 * (src/pages/data/charts/iw-rate-map.csv.ts), so the file a reader downloads is the
 * chart's own rows. Named penalties in the last four lists per 10,000 business sites, by
 * council. The rate is derived (src/lib/illegal-working-figures.ts) and given only where
 * a council had at least RATE_FLOOR named penalties; below that the council is drawn as
 * having no figure. Breaks are fixed here once and never recomputed from the data.
 */
import { areaMap, defineMapIndicators, type AreaMapOptions } from "../vendor/estate-kit/dist/src/index.js";
import boundaries from "../../data/canonical/ons_geography/lad26-uk-bsc.json";
import { RATE_FLOOR, illegalWorkingFigures, rateKey } from "./illegal-working-figures";
import { getLeagueTable, tablePath } from "./league-tables";
import { PENALTY_TABLE_SLUG, penaltyPeriod } from "./illegal-working-data";

export const RATE_MAP_CSV = "/data/charts/iw-rate-map.csv";

export function iwRateMap() {
  const period = penaltyPeriod();
  const table = getLeagueTable(PENALTY_TABLE_SLUG);
  if (!table) throw new Error("iwRateMap: the illegal working table is missing");
  const links = Object.fromEntries(table.rows.map((row) => [row.areaCode, row.href]));
  const areas = boundaries.features as unknown as AreaMapOptions["areas"];
  const values = Object.fromEntries(boundaries.features.map((f) => [f.properties.code, rateKey(f.properties.code)]));
  const registry = defineMapIndicators({
    iwRate: { kind: "fixed", label: "Named penalties per 10,000 business sites", unit: "rate", breaks: [2.5, 5, 7.5, 10] }
  });
  const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  const floorWord = WORDS[RATE_FLOOR] ?? String(RATE_FLOOR);
  const tableHref = tablePath(PENALTY_TABLE_SLUG);
  // The kit calls an area with no figure "No figure" unless told otherwise. These councils
  // are known, just under the floor, so the key says no rate is shown and this sentence (from the same RATE_FLOOR the
  // rate uses) sits under the map, opens the table twin and is in the alt text.
  const noRate = "No rate shown";
  const floorNote = `Councils marked "${noRate}" had fewer than ${floorWord} penalties on the last four lists, where one penalty moves the rate too far; their counts are in the council table.`;
  const out = areaMap({
    set: illegalWorkingFigures(),
    id: "iw-rate-map",
    title: "Named illegal working penalties per 10,000 business sites, last four lists",
    description: `Illegal working penalties the Home Office named in its four lists from ${period.windowFrom} to ${period.windowTo}, per 10,000 business sites in the council. ${floorNote}`,
    areas,
    links,
    registry,
    indicator: "iwRate",
    modeData: "fixed",
    values,
    boundaryCredit: `Boundaries: ${boundaries.source.publisher}, ${boundaries.source.title}. ${boundaries.source.credit}`,
    notDrawn: `a rate for councils with fewer than ${RATE_FLOOR} named penalties in the four lists, where one penalty moves the figure too far; named penalties whose postcode could not be placed. Derived: named penalties divided by ONS local units, times 10,000. It compares councils; it does not measure how much illegal working there is.`,
    missingLabel: noRate,
    plates: false,
    site: "asylumstats",
    titlePlacement: "html",
    sourcePlacement: "html"
  } as AreaMapOptions);
  const floorHtml = floorNote.replace("the council table", `the <a href="${tableHref}">council table</a>`);
  return { out, values, floorHtml };
}
