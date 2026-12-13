/**
 * The questions a council page answers, in the words people search.
 *
 * Each heading is a typed query with the common place name ("Glasgow", not "Glasgow
 * City"), and each answer opens with one sentence that stands alone: the place, the figure
 * and the date. The caveat comes second. Search demand for these forms was read from
 * Google UK and Bing UK autocomplete on 2 December 2026 (asylumstats search plan, section
 * 2): "asylum hotels in [place]", "how many asylum seekers in [place]", "where are asylum
 * seekers housed in [place]", "percentage of asylum seekers in [place]", and the Afghan
 * and Ukrainian route questions.
 *
 * Every answer is built from the area record the page renders, so it cannot drift from the
 * figures above it. Sentences live in place-landing.ts, where the Home Office definitions
 * they rest on are quoted.
 *
 * The hotels answer never names, lists or locates a site. The Home Office publishes a count
 * of people in contingency accommodation, not hotels, and the answer says so.
 */
import { formatFindingDate } from "./finding-dates";
import { formatOrdinal } from "./route-analytics";
import { commonAreaName } from "./serp";
import {
  afghanAnswer, hotelsAnswer, housedAnswer, shareAnswer, ukraineAnswer, type PlaceFigures
} from "./place-landing";

export interface PlaceQuestionInput extends PlaceFigures {
  rank: number;
  areaCount: number;
  /** Percentile of the rate across all areas, 0-100. */
  ratePercentile: number;
  /** The AASC prime provider for the region, where one is identified. */
  primeProviderName: string | null;
  /** ISO date the figures describe, e.g. the quarter end. */
  snapshotDate: string;
}

export type PlaceQuestionId = "how-many" | "hotels" | "housed" | "share" | "afghan" | "ukraine" | "provider";

export interface AskedAndAnswered {
  id: PlaceQuestionId;
  question: string;
  answer: string;
}

export function buildPlaceQuestions(input: PlaceQuestionInput): AskedAndAnswered[] {
  const { supportedAsylum, rank, areaCount, ratePercentile, primeProviderName, snapshotDate } = input;
  const place = commonAreaName(input.areaName);
  const when = formatFindingDate(snapshotDate);
  const count = supportedAsylum.toLocaleString("en-GB");
  const items: AskedAndAnswered[] = [];

  items.push({
    id: "how-many",
    question: `How many asylum seekers are in ${place}?`,
    answer:
      supportedAsylum === 0
        ? `None: at ${when}, the Home Office recorded nobody receiving asylum support in ` +
          `${place}. Dozens of UK councils carry no supported asylum population at all, and ` +
          `the figure can move to and from zero between quarters as people are moved between areas.`
        : `At ${when}, ${count} ${supportedAsylum === 1 ? "person was" : "people were"} ` +
          `receiving Home Office asylum support in ${place}, which ranks ${formatOrdinal(rank)} ` +
          `of ${areaCount} UK local authorities. It counts people on support at that date, ` +
          `which is not the number who claimed asylum there and not the number waiting for a decision.`
  });

  items.push({
    id: "hotels",
    question: `Are there asylum hotels in ${place}?`,
    answer: hotelsAnswer(input.contingencyAccommodation, snapshotDate, place)
  });
  items.push({
    id: "housed",
    question: `Where are asylum seekers housed in ${place}?`,
    answer: housedAnswer(input, snapshotDate, place)
  });

  const rateNote =
    typeof input.supportedAsylumRate === "number" && input.supportedAsylumRate > 0
      ? ` On the rate per 10,000, ${place} sits in the ${formatOrdinal(ratePercentile)} percentile of UK local authorities.`
      : "";
  items.push({
    id: "share",
    question: `What share of ${place}'s population are asylum seekers?`,
    answer: shareAnswer(input, snapshotDate, place) + rateNote
  });

  items.push({
    id: "afghan",
    question: `How many Afghan refugees are in ${place}?`,
    answer: afghanAnswer(input.afghanProgrammePopulation ?? 0, snapshotDate, place)
  });
  items.push({
    id: "ukraine",
    question: `How many Ukrainians came to ${place} under Homes for Ukraine?`,
    answer: ukraineAnswer(input.homesForUkraineArrivals ?? null, snapshotDate, place)
  });

  if (primeProviderName && supportedAsylum > 0) {
    items.push({
      id: "provider",
      question: `Who houses asylum seekers in ${place}?`,
      answer:
        `${primeProviderName} holds the Home Office asylum accommodation contract for the ` +
        `region ${place} sits in, under the Asylum Accommodation and Support Contracts. ` +
        `The contract covers a whole region rather than a single council, and the Home ` +
        `Office does not publish a council-by-council split of which properties sit under it.`
    });
  }

  return items;
}
