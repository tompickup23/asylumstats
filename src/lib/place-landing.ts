/**
 * The sentences a council, county or region page opens and answers with.
 *
 * Every sentence names the place, the figure and the date, so that a passage lifted out
 * of the page by a search engine or an AI answer still says where and when. The place is
 * the name people type (commonAreaName in serp.ts); the data keeps the statutory name.
 *
 * All figures come from the routes mart (Home Office, Immigration system statistics,
 * regional and local authority data, table Reg_02). Nothing here is typed by hand.
 *
 * WHAT CONTINGENCY ACCOMMODATION IS. The Home Office's own definition, from the Notes
 * sheet of the regional and local authority dataset (the "Supported Asylum seekers" note on
 * accommodation types; src/lib/reg-notes.ts gives its number): "Contingency accommodation: This is temporary
 * accommodation (including hotels) used when there is insufficient Initial or Dispersal
 * accommodation available." The Reg_02 column
 * is "of which, Supported Asylum - Contingency Accommodation (population)": a count of
 * people at the quarter end, not of hotels. The hotels sentences below say exactly that,
 * and never name, list or locate a site.
 *
 * WHAT THE ROUTES FIGURES ARE. The Afghan Resettlement Programme column is a stock: people
 * in the area on the last day of the quarter (the Afghan note on stock population). The Homes for Ukraine column is
 * arrivals, assigned by the sponsor's or accommodation postcode, excluding super sponsors
 * and the Ukraine Family Scheme (the Homes for Ukraine notes on the sponsor's postcode, the
 * Ukraine Family Scheme and super sponsor arrivals), and counts under 5 are suppressed (the
 * Homes for Ukraine note on disclosure control), which the mart carries as null with the reason (R758), never as 0. The two are
 * never presented as one figure.
 */
import { commonAreaName } from "./serp";
import { formatRatePer10k } from "./rate-format";
import { formatFindingDate } from "./finding-dates";
import type { ReleaseChange } from "./release-change";

const n = (value: number) => value.toLocaleString("en-GB");

/** The figures a place sentence needs, as they sit on the area record. */
export interface PlaceFigures {
  areaName: string;
  supportedAsylum: number;
  supportedAsylumRate: number | null;
  population?: number | null;
  initialAccommodation?: number;
  dispersalAccommodation?: number;
  contingencyAccommodation: number;
  otherAccommodation?: number;
  subsistenceOnly?: number;
  afghanProgrammePopulation?: number;
  homesForUkraineArrivals?: number | null;
}

const rateClause = (rate: number | null | undefined) =>
  typeof rate === "number" && rate > 0 ? `, ${formatRatePer10k(rate)} per 10,000 residents` : "";

/**
 * "At 30 September 2026, 4,114 people were on asylum support in Glasgow, 62.9 per 10,000
 * residents." The opening sentence of a council page and its copy-ready sentence.
 */
export function placeAnswerSentence(area: PlaceFigures, snapshotDate: string, placeName?: string): string {
  const place = placeName ?? commonAreaName(area.areaName);
  const when = formatFindingDate(snapshotDate);
  if (area.supportedAsylum === 0) {
    return `At ${when}, nobody was on asylum support in ${place}, according to the Home Office.`;
  }
  const who = area.supportedAsylum === 1 ? "1 person was" : `${n(area.supportedAsylum)} people were`;
  return `At ${when}, ${who} on asylum support in ${place}${rateClause(area.supportedAsylumRate)}.`;
}

/** The Home Office definition, quoted in the words of its note, for the hotels answers. */
export const CONTINGENCY_DEFINITION =
  "which the Home Office defines as temporary accommodation, including hotels, used when " +
  "there is not enough initial or dispersal accommodation";

/** The caveat that follows every hotels answer. */
export const HOTELS_CAVEAT =
  "The Home Office publishes a count of people, not a list or a number of hotels for each " +
  "council, so this figure does not say how many hotels are in use or where they are.";

/** The answer to "Are there asylum hotels in <place>?", count first, then the caveat. */
export function hotelsAnswer(contingency: number, snapshotDate: string, place: string): string {
  const when = formatFindingDate(snapshotDate);
  const lead =
    contingency === 0
      ? `At ${when}, nobody on asylum support in ${place} was in contingency accommodation, ` +
        `the Home Office category that includes hotels.`
      : `At ${when}, ${contingency === 1 ? "1 person" : `${n(contingency)} people`} on asylum ` +
        `support in ${place} ${contingency === 1 ? "was" : "were"} in contingency accommodation, ` +
        `${CONTINGENCY_DEFINITION}.`;
  return `${lead} ${HOTELS_CAVEAT}`;
}

/** The answer to "Where are asylum seekers housed in <place>?". */
export function housedAnswer(area: PlaceFigures, snapshotDate: string, place: string): string {
  const when = formatFindingDate(snapshotDate);
  if (area.supportedAsylum === 0) {
    return `At ${when}, nobody was on asylum support in ${place}, so the Home Office recorded ` +
      `nobody in its accommodation there.`;
  }
  const parts: string[] = [];
  const add = (value: number | undefined, where: string | null) => {
    if (!value || value <= 0) return;
    parts.push(where === null
      ? `${n(value)} received subsistence only, with no accommodation`
      : `${n(value)} ${value === 1 ? "was" : "were"} in ${where}`);
  };
  add(area.dispersalAccommodation, "dispersal accommodation");
  add(area.initialAccommodation, "initial accommodation");
  add(area.contingencyAccommodation, "contingency accommodation");
  add(area.otherAccommodation, "other accommodation");
  add(area.subsistenceOnly, null);
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  const whole = area.supportedAsylum === 1 ? "the 1 person" : `the ${n(area.supportedAsylum)} people`;
  return `At ${when}, of ${whole} on asylum support in ${place}, ${list}. Dispersal ` +
    `accommodation is longer term housing; initial accommodation is used while a claim for ` +
    `support is assessed.`;
}

/** Asylum support as a share of the population, from the two fields on the record. */
export function supportSharePct(area: PlaceFigures): number | null {
  if (!area.population || area.population <= 0) return null;
  return (area.supportedAsylum / area.population) * 100;
}

function formatShare(pct: number): string {
  if (pct === 0) return "0%";
  if (pct < 0.01) return "less than 0.01%";
  return `${pct.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/** The answer to "What share of <place>'s population are asylum seekers?". */
export function shareAnswer(area: PlaceFigures, snapshotDate: string, place: string): string {
  const when = formatFindingDate(snapshotDate);
  const pct = supportSharePct(area);
  if (pct === null) {
    return `The Home Office table gives no population figure for ${place}, so no share can be worked out.`;
  }
  const lead = area.supportedAsylum === 0
    ? `At ${when}, nobody was on asylum support in ${place}, so the share of its population is 0%.`
    : `At ${when}, people on asylum support were ${formatShare(pct)} of ${place}'s population, ` +
      `${formatRatePer10k(area.supportedAsylumRate)} per 10,000 residents.`;
  return `${lead} The population is the one the Home Office prints beside the count in the same ` +
    `table. The Home Office's own "percentage of population" column is a different figure: it ` +
    `adds Homes for Ukraine arrivals and the Afghan programme to asylum support.`;
}

/** The answer to "How many Afghan refugees are in <place>?". A stock, never a cumulative count. */
export function afghanAnswer(population: number, snapshotDate: string, place: string): string {
  const when = formatFindingDate(snapshotDate);
  const lead = population === 0
    ? `At ${when}, the Home Office recorded nobody from the Afghan Resettlement Programme living in ${place}.`
    : `At ${when}, ${population === 1 ? "1 person" : `${n(population)} people`} from the Afghan ` +
      `Resettlement Programme ${population === 1 ? "was" : "were"} living in ${place}, according to the Home Office.`;
  return `${lead} The programme covers people relocated under the Afghan Relocations and ` +
    `Assistance Policy, the Afghan Citizens Resettlement Scheme and the Afghanistan Response ` +
    `Route. This counts who was in the area on that date, not everyone resettled there since ` +
    `the schemes began, so it will differ from council totals of people "resettled", which are ` +
    `usually cumulative.`;
}

/** The answer to "How many Ukrainians came to <place> under Homes for Ukraine?". Cumulative arrivals. */
export function ukraineAnswer(arrivals: number | null, snapshotDate: string, place: string): string {
  const when = formatFindingDate(snapshotDate);
  const lead = arrivals === null
    ? `The Home Office does not publish a Homes for Ukraine figure for ${place} at ${when}. It ` +
      `suppresses the count for disclosure control, which means fewer than 5 people or a cell ` +
      `hidden to protect another, so it is not a zero.`
    : arrivals === 0
    ? `The Home Office table gives no Homes for Ukraine arrivals for ${place} by ${when}. It ` +
      `suppresses counts of fewer than 5, so this can mean a small number rather than none.`
    : `By ${when}, ${arrivals === 1 ? "1 person" : `${n(arrivals)} people`} had arrived in the UK ` +
      `under Homes for Ukraine with a sponsor or accommodation address in ${place}.`;
  return `${lead} This is a count of arrivals since the scheme opened, not of who lives there ` +
    `now, and it leaves out super sponsor arrivals and the Ukraine Family Scheme. It is a ` +
    `different kind of figure from the Afghan count and the two should not be added together.`;
}

/**
 * A sentence for a county or region sum of Homes for Ukraine arrivals when some member
 * councils have a suppressed count: the sum leaves them out, and says so. Empty when none.
 */
export function ukraineSuppressedNote(names: string[]): string {
  if (names.length === 0) return "";
  return ` The Home Office suppresses the figure for ${names.join(" and ")}, so ` +
    `${names.length === 1 ? "it is" : "they are"} not in the sum.`;
}

/**
 * The change since the previous release, as the sentence after the opening one: "That is
 * up 176 from 3,938 at 30 June 2026." Both counts are Reg_02, one per held release.
 */
export function placeChangeSentence(change: ReleaseChange): string {
  if (change.comparable) {
    const before = `${n(change.previous)} at ${formatFindingDate(change.previousDate!)}`;
    if (change.direction === "unchanged" && change.current === 0) {
      return `That is unchanged: nobody was on asylum support there at ${formatFindingDate(change.previousDate!)} either.`;
    }
    return change.direction === "unchanged"
      ? `That is unchanged from ${before}.`
      : `That is ${change.direction} ${n(Math.abs(change.delta))} from ${before}.`;
  }
  if (change.reason === "no_previous_release") {
    return "Change since the last release: not comparable, as only one release is held.";
  }
  const why = change.reason === "withheld"
    ? "the Home Office withheld one of the two figures"
    : "the two releases do not both list this area's code";
  return `Change since ${formatFindingDate(change.previousDate!)}: not comparable, because ${why}.`;
}

/** "Source: Home Office, <table and edition>, via asylumstats.co.uk", for the copy-ready sentence. */
export function citeSource(release: string, table: string): string {
  return `Source: Home Office, ${release}, regional and local authority data, table ${table}, via asylumstats.co.uk`;
}
