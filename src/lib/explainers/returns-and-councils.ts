/**
 * Two explainers built on series the route marts already hold: returns from the UK
 * (Home Office returns tables, Ret_D01) and people on asylum support by council (Reg_02).
 * Nothing is typed in; the next refresh rewrites both.
 */
import { loadRouteDashboard, loadLocalRouteLatest, type RouteSeriesPoint } from "../route-data";
import { formatRatePer10k } from "../rate-format";
import { buildPlacePath } from "../site";
import { fmtInt, formatLongDate, routesRelease } from "../headline-figures";
import { calendarYearTotals, latestFourQuarters, peakOf } from "./series";
import type { Explainer } from "./types";

function sourceUrl(id: string): string {
  const source = loadRouteDashboard().sources.find((entry) => entry.source_id === id);
  if (!source?.source_url) throw new Error(`Route dashboard has no source "${id}" for an explainer.`);
  return source.source_url;
}

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Explainer data missing: ${what}`);
  return value;
}

function releaseDates() {
  const release = routesRelease();
  return {
    published: must(release.publishedDate, "routes release date"),
    nextUpdate: release.nextEditionDueBy
      ? { date: release.nextEditionDueBy, label: "Home Office quarterly statistics, next edition due by" }
      : undefined
  };
}

/**
 * The Home Office's note to its returns tables: before 2010, "other returns from
 * detention" were counted as voluntary, and from 2010 as enforced, so years before 2010
 * are not comparable with later ones and are left out of the chart and table.
 */
const RETURNS_COMPARABLE_FROM = 2010;

function returnsExplainer(): Explainer {
  const returns = loadRouteDashboard().nationalSystemDynamics.postDecisionPath.returns;
  const series = returns.series as Record<"total" | "enforced" | "voluntary" | "refusedEntryDeparted", RouteSeriesPoint[]>;
  const total = must(latestFourQuarters(series.total), "returns, latest four quarters");
  const enforced = must(latestFourQuarters(series.enforced), "enforced returns, latest four quarters");
  const voluntary = must(latestFourQuarters(series.voluntary), "voluntary returns, latest four quarters");
  const refused = must(latestFourQuarters(series.refusedEntryDeparted), "refused entry returns, latest four quarters");
  const years = calendarYearTotals(series.total, RETURNS_COMPARABLE_FROM);
  const enforcedYears = new Map(calendarYearTotals(series.enforced, RETURNS_COMPARABLE_FROM).map((row) => [row.year, row.value]));
  const voluntaryYears = new Map(calendarYearTotals(series.voluntary, RETURNS_COMPARABLE_FROM).map((row) => [row.year, row.value]));
  const refusedYears = new Map(calendarYearTotals(series.refusedEntryDeparted, RETURNS_COMPARABLE_FROM).map((row) => [row.year, row.value]));
  const enforcedPeak = peakOf(calendarYearTotals(series.enforced, RETURNS_COMPARABLE_FROM));
  const lastYear = must(years.at(-1), "complete years of returns");
  const url = sourceUrl("returns");
  const asAt = formatLongDate(total.periodEnd);
  const window = total.label;

  // Refused asylum claimants returned, from the outcome analysis: the latest claim year
  // whose returns the Home Office treats as settled.
  const cohorts = loadRouteDashboard().nationalSystemDynamics.outcomeCohorts;
  const settled = cohorts.filter((cohort) => cohort.returnsSettled && cohort.returnRatePct !== null).at(-1);

  return {
    slug: "how-many-asylum-seekers-are-deported-from-the-uk",
    topic: "decisions",
    question: "How many asylum seekers are deported from the UK?",
    seoTitle: `UK deportations and returns: ${fmtInt(total.value)} in a year`,
    seoDescription: `${fmtInt(total.value)} people were returned from the UK in ${window}, ${fmtInt(enforced.value)} enforced. What "deported" means here.`,
    figure: fmtInt(total.value),
    figureLabel: `returns from the UK, ${window}`,
    answer:
      `${fmtInt(total.value)} people were returned from the UK in ${window}, according to the Home Office. ` +
      `${fmtInt(enforced.value)} were enforced returns, the nearest official measure to deportation; ` +
      `${fmtInt(voluntary.value)} left voluntarily and ${fmtInt(refused.value)} were refused entry at a port and then left. ` +
      "The figure covers everyone returned, not only asylum seekers.",
    asAt: total.periodEnd,
    ...releaseDates(),
    leadQuestions: [
      {
        question: "What is the difference between deported and returned?",
        answer:
          "\"Deported\" is the everyday word; the Home Office's word is \"returned\", which covers people it removes by force (enforced returns, including deportations in the legal sense), people who leave voluntarily, and people refused entry at the border who then leave."
      },
      {
        question: "How many failed asylum seekers are deported?",
        answer: settled
          ? `Of main applicants who claimed asylum in ${settled.claimYear} and were refused or withdrew, ${settled.returnRatePct}% had been returned by the latest data, ${fmtInt(settled.returnsCount)} people; later claim years are still too recent for most of their returns to have happened, and the yearly returns total is not split by asylum.`
          : "The Home Office's yearly returns total is not split by asylum, and no claim year in the outcome analysis is yet old enough to give a settled rate."
      }
    ],
    sources: [
      { label: "Home Office, immigration system statistics: returns from the UK (Ret_D01)", url },
      { label: "Home Office, immigration system statistics: outcome analysis of asylum claims", url: sourceUrl("asylum_outcome_analysis") }
    ],
    keyFigures: [
      { label: `All returns, ${window}`, value: fmtInt(total.value) },
      { label: "Enforced returns", value: fmtInt(enforced.value) },
      { label: "Voluntary returns", value: fmtInt(voluntary.value) },
      { label: "Refused entry at port and departed", value: fmtInt(refused.value) },
      { label: `Enforced returns, highest year since ${RETURNS_COMPARABLE_FROM}`, value: fmtInt(enforcedPeak.value), note: enforcedPeak.year }
    ],
    chart: {
      title: "Returns from the UK, by calendar year",
      description: `All returns: enforced, voluntary and refused entry at a port, ${years[0].year} to ${lastYear.year}. Complete years only. Years before ${RETURNS_COMPARABLE_FROM} are left out because the Home Office says they are counted differently.`,
      points: years.map((row) => ({ label: row.year, value: row.value })),
      source: "Home Office, Ret_D01",
      sourceUrl: url
    },
    table: {
      title: "Returns by type and year",
      caption: `Returns from the UK in each calendar year, ${years[0].year} to ${lastYear.year}, by the Home Office's three return types.`,
      columns: ["Year", "Enforced", "Voluntary", "Refused entry and departed", "All returns"],
      rows: [...years].reverse().map((row) => [
        row.year,
        fmtInt(must(enforcedYears.get(row.year), `enforced ${row.year}`)),
        fmtInt(must(voluntaryYears.get(row.year), `voluntary ${row.year}`)),
        fmtInt(must(refusedYears.get(row.year), `refused entry ${row.year}`)),
        fmtInt(row.value)
      ]),
      source: "Home Office, immigration system statistics, Ret_D01",
      sourceUrl: url
    },
    basis: [
      `The count is people returned from the UK, of every nationality and immigration status: people refused asylum, people who overstayed a visa, foreign national offenders and people refused entry at a port. The Home Office publishes asylum-related returns in a separate table that this site does not yet carry, so the total here should not be read as a count of asylum seekers. Figures quoted without people refused entry at a port are lower: enforced and voluntary returns together came to ${fmtInt(enforced.value + voluntary.value)} in ${window}.`,
      "Enforced returns are removals the Home Office carries out, from detention or otherwise. Voluntary returns include people who leave with the department's help and people whose departure it later verifies. People who leave without telling the Home Office are not counted, and the department revised the series in November 2020 to show more voluntary and fewer enforced returns than it had published before."
    ],
    questions: [
      {
        question: "Are returns going up or down?",
        answer: `${fmtInt(total.value)} people were returned in ${window}. In whole calendar years the total was ${fmtInt(lastYear.value)} in ${lastYear.year}; enforced returns were highest in ${enforcedPeak.year}, at ${fmtInt(enforcedPeak.value)}, in the years counted the same way since ${RETURNS_COMPARABLE_FROM}.`
      },
      {
        question: "Does the returns figure include small boat arrivals?",
        answer: "It includes anyone returned, however they arrived, but the main returns table does not record how a person entered the UK, so it cannot say how many of those returned came by small boat."
      },
      {
        question: "What happens to people whose asylum claim is refused?",
        answer: "Most can appeal to the First-tier Tribunal. Those who lose and have no other right to stay are expected to leave, and the Home Office can remove them; many leave voluntarily, and some remain without permission, which no official series counts."
      }
    ],
    relatedFindings: ["returns-39k-vs-manifesto"],
    relatedExplainers: ["uk-asylum-grant-rate", "how-long-does-an-asylum-appeal-take", "how-many-small-boats-have-crossed-this-year"],
    relatedPages: [{ href: "/routes/", label: "Claims, decisions and returns" }]
  };
}

function whichCouncilExplainer(): Explainer {
  const local = loadLocalRouteLatest();
  const areas = local.areas.filter((area) => area.supportedAsylum > 0);
  const byCount = [...areas].sort((a, b) => b.supportedAsylum - a.supportedAsylum);
  const byRate = [...areas]
    .filter((area): area is typeof area & { supportedAsylumRate: number } => area.supportedAsylumRate !== null)
    .sort((a, b) => b.supportedAsylumRate - a.supportedAsylumRate);
  const topCount = must(byCount[0], "council with most people on support");
  const topRate = must(byRate[0], "council with highest rate");
  const sameCouncil = topCount.areaCode === topRate.areaCode;
  const nextByCount = byCount.slice(1, 3).map((area) => area.areaName);
  const nextByRate = byRate.filter((area) => area.areaCode !== topRate.areaCode).slice(0, 2).map((area) => area.areaName);
  const asAt = formatLongDate(local.snapshotDate);
  const url = sourceUrl("local_immigration_groups");
  const topTwenty = byCount.slice(0, 20).reduce((sum, area) => sum + area.supportedAsylum, 0);
  const allCouncils = areas.reduce((sum, area) => sum + area.supportedAsylum, 0);
  const topTwentyShare = (topTwenty / allCouncils) * 100;
  const topContingency = topCount.contingencyAccommodation ?? 0;
  const rateText = (rate: number | null) => (rate === null ? "no rate" : `${formatRatePer10k(rate)} per 10,000 residents`);

  const answer = sameCouncil
    ? `${topCount.areaName} had the most people on asylum support of any UK council at ${asAt}: ${fmtInt(topCount.supportedAsylum)}, ` +
      `and also the highest rate, ${rateText(topCount.supportedAsylumRate)}. ` +
      `Next by number were ${nextByCount.join(" and ")}; next by rate, ${nextByRate.join(" and ")}, ` +
      "because a smaller council can house fewer people but more for its size."
    : `${topCount.areaName} had the most people on asylum support of any UK council at ${asAt}: ${fmtInt(topCount.supportedAsylum)}. ` +
      `For its size, ${topRate.areaName} had the most, ${rateText(topRate.supportedAsylumRate)}, against ${rateText(topCount.supportedAsylumRate)} in ${topCount.areaName}. ` +
      "Big cities lead on numbers; the rate is the fairer comparison.";

  return {
    slug: "which-council-has-the-most-asylum-seekers",
    topic: "numbers",
    question: "Which council has the most asylum seekers?",
    seoTitle: `Which council has the most asylum seekers? ${topCount.areaName}`,
    seoDescription: `${topCount.areaName} had ${fmtInt(topCount.supportedAsylum)} people on asylum support at ${asAt}, the most of any UK council. Ranked by number and by rate.`,
    figure: fmtInt(topCount.supportedAsylum),
    figureLabel: `people on asylum support in ${topCount.areaName}, ${asAt}`,
    answer,
    asAt: local.snapshotDate,
    ...releaseDates(),
    leadQuestions: [
      {
        question: "Which council has the most asylum seekers for its population?",
        answer: `${topRate.areaName}, with ${rateText(topRate.supportedAsylumRate)} on asylum support at ${asAt}, followed by ${nextByRate.join(" and ")}.`
      },
      {
        question: "How many asylum seekers are in my area?",
        answer: `Every council in the UK has its own page with the number of people on asylum support at ${asAt}, the rate per 10,000 residents and how they are housed: find yours on the places page.`
      }
    ],
    sources: [{ label: "Home Office, immigration system statistics, regional and local authority data (Reg_02)", url }],
    keyFigures: [
      { label: `Most people on asylum support: ${topCount.areaName}`, value: fmtInt(topCount.supportedAsylum), note: rateText(topCount.supportedAsylumRate) },
      ...(sameCouncil
        ? []
        : [{ label: `Highest rate: ${topRate.areaName}`, value: formatRatePer10k(topRate.supportedAsylumRate), note: `per 10,000 residents, ${fmtInt(topRate.supportedAsylum)} people` }]),
      { label: "Councils with anyone on asylum support", value: fmtInt(areas.length), note: asAt }
    ],
    table: {
      title: "The ten highest rates per 10,000 residents",
      caption: `Councils ranked by people on asylum support per 10,000 residents at ${asAt}. The rate uses the mid-2025 population the Home Office prints beside each council in the same table.`,
      columns: ["Council", "Per 10,000 residents", "People on asylum support"],
      rows: byRate.slice(0, 10).map((area) => [area.areaName, formatRatePer10k(area.supportedAsylumRate), fmtInt(area.supportedAsylum)]),
      source: "Home Office, Reg_02",
      sourceUrl: url
    },
    basis: [
      `The count is people receiving Home Office asylum support who were living in each local authority at ${asAt}: in hotels, in dispersal housing, in other accommodation, or receiving cash only. It is a count on one day, not of everyone who has claimed asylum there. The Home Office's table leaves out unaccompanied children and care leavers, whom councils look after themselves.`,
      "Councils here are the local authorities in the Home Office's table: district, unitary, metropolitan and London borough councils and their Scottish, Welsh and Northern Irish equivalents. County councils are not listed, because the people they cover are counted in their districts. The rate divides the count by the mid-2025 population estimates the Home Office prints in the same table."
    ],
    questions: [
      {
        question: "Are asylum seekers spread evenly across councils?",
        answer: `No. ${fmtInt(areas.length)} councils had at least one person on asylum support at ${asAt}, but the 20 with the most held ${topTwentyShare.toFixed(0)}% of everyone on support in the Home Office's council table.`
      },
      {
        question: "Does the count mean asylum hotels?",
        answer: `No. It counts people on asylum support however they are housed. In ${topCount.areaName}, ${topContingency === 0 ? "none" : fmtInt(topContingency)} of the ${fmtInt(topCount.supportedAsylum)} were in contingency accommodation, which is mostly hotels; the rest were in dispersal housing, other accommodation or on cash support only.`
      },
      {
        question: "Does the council decide how many asylum seekers it houses?",
        answer: "No. The Home Office and its accommodation contractors decide where people are placed. Councils can agree to take part in dispersal and are consulted, but they do not set the number."
      }
    ],
    areas: {
      title: "The ten councils with the most people on asylum support",
      note: `By number of people on asylum support at ${asAt}, with the rate per 10,000 residents.`,
      rows: byCount.slice(0, 10).map((area) => ({
        name: area.areaName,
        href: buildPlacePath(area),
        value: fmtInt(area.supportedAsylum),
        detail: area.supportedAsylumRate !== null ? `${formatRatePer10k(area.supportedAsylumRate)} per 10,000` : undefined
      }))
    },
    relatedFindings: ["concentration-top-10-areas", "north-west-one-in-five"],
    relatedExplainers: ["how-many-asylum-seekers-are-in-the-uk", "how-many-asylum-hotels-are-there"],
    relatedPages: [
      { href: "/places/", label: "Every council, with its own page" },
      { href: buildPlacePath(topCount), label: topCount.areaName },
      ...(sameCouncil ? [] : [{ href: buildPlacePath(topRate), label: topRate.areaName }])
    ]
  };
}

export function returnsAndCouncilExplainers(): Explainer[] {
  return [whichCouncilExplainer(), returnsExplainer()];
}
