/**
 * Two explainers built on series the route marts already hold: returns from the UK
 * (Home Office returns tables, Ret_D01) and people on asylum support by council (Reg_02).
 * The next refresh rewrites both. One figure is not from a mart: asylum-related returns,
 * held in official-figures.ts with its period, and shown as dated once the marts move on.
 */
import { loadRouteDashboard, loadLocalRouteLatest, type RouteSeriesPoint } from "../route-data";
import { formatRatePer10k } from "../rate-format";
import { buildPlacePath } from "../site";
import { tablePath } from "../league-tables/shared";
import { fmtInt, formatLongDate, routesRelease } from "../headline-figures";
import { ASYLUM_RELATED_RETURNS } from "../official-figures";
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
  const enforced = must(latestFourQuarters(series.enforced), "enforced returns, latest four quarters");
  const voluntary = must(latestFourQuarters(series.voluntary), "voluntary returns, latest four quarters");
  const port = must(latestFourQuarters(series.refusedEntryDeparted), "port returns, latest four quarters");
  // The Home Office's headline measure: enforced and voluntary returns. It reports port
  // returns (refused entry on arrival, then departed) beside that total, never inside it.
  const removed = enforced.value + voluntary.value;
  const enforcedYears = calendarYearTotals(series.enforced, RETURNS_COMPARABLE_FROM);
  const voluntaryYears = new Map(calendarYearTotals(series.voluntary, RETURNS_COMPARABLE_FROM).map((row) => [row.year, row.value]));
  const portYears = new Map(calendarYearTotals(series.refusedEntryDeparted, RETURNS_COMPARABLE_FROM).map((row) => [row.year, row.value]));
  const years = enforcedYears.map((row) => {
    const voluntaryValue = must(voluntaryYears.get(row.year), `voluntary ${row.year}`);
    return {
      year: row.year,
      enforced: row.value,
      voluntary: voluntaryValue,
      removed: row.value + voluntaryValue,
      port: must(portYears.get(row.year), `port returns ${row.year}`)
    };
  });
  const enforcedPeak = peakOf(enforcedYears);
  const lastYear = must(years.at(-1), "complete years of returns");
  const url = sourceUrl("returns");
  const window = enforced.label;

  // Asylum-related returns arrive from the release text, not the marts. Lead with them
  // only while they describe the same period as the marts; once a newer release has been
  // ingested they are shown as a dated figure and the page leads with all returns.
  const asylum = ASYLUM_RELATED_RETURNS;
  const asylumInStep = asylum.periodEnd === enforced.periodEnd;
  const asylumSentence =
    `There were ${fmtInt(asylum.value)} asylum-related returns from the UK in ${asylum.appliesTo}, the Home Office's count of returns of people who had claimed asylum at some stage. ` +
    `${fmtInt(asylum.enforced)} were enforced, the nearest official measure to deportation, and ${fmtInt(asylum.voluntary)} were voluntary.`;
  const allReturnsSentence =
    `There were ${fmtInt(removed)} enforced and voluntary returns from the UK in ${window}, according to the Home Office: ` +
    `${fmtInt(enforced.value)} enforced, the nearest official measure to deportation, and ${fmtInt(voluntary.value)} voluntary.`;

  // Returns from one year's asylum claims, from the outcome analysis: the latest claim
  // year whose returns the Home Office treats as settled.
  const cohorts = loadRouteDashboard().nationalSystemDynamics.outcomeCohorts;
  const settled = cohorts.filter((cohort) => cohort.returnsSettled && cohort.returnRatePct !== null).at(-1);

  return {
    slug: "how-many-asylum-seekers-are-deported-from-the-uk",
    topic: "decisions",
    question: "How many asylum seekers are deported from the UK?",
    seoTitle: asylumInStep
      ? `Asylum seekers deported or returned from the UK: ${fmtInt(asylum.value)}`
      : `UK deportations and returns: ${fmtInt(removed)} in a year`,
    seoDescription: asylumInStep
      ? `${fmtInt(asylum.value)} asylum-related returns in ${asylum.appliesTo}: ${fmtInt(asylum.enforced)} enforced, ${fmtInt(asylum.voluntary)} voluntary. What "deported" means here.`
      : `${fmtInt(removed)} enforced and voluntary returns from the UK in ${window}, ${fmtInt(enforced.value)} enforced. What "deported" means here.`,
    figure: fmtInt(asylumInStep ? asylum.value : removed),
    figureLabel: asylumInStep ? `asylum-related returns, ${asylum.appliesTo}` : `enforced and voluntary returns, ${window}`,
    answer: asylumInStep
      ? `${asylumSentence} All enforced and voluntary returns, asylum-related or not, came to ${fmtInt(removed)}.`
      : `${allReturnsSentence} That covers everyone returned, not only people who had claimed asylum. In ${asylum.appliesTo}, the latest period checked, ${fmtInt(asylum.value)} returns were asylum-related.`,
    asAt: enforced.periodEnd,
    ...releaseDates(),
    leadQuestions: [
      {
        question: "What is the difference between deported and returned?",
        answer:
          "\"Deported\" is the everyday word. The Home Office counts \"returns\", in three types: enforced returns, which it carries out itself and which include administrative removals and deportation action, for example after a serious criminal conviction; voluntary returns, where people liable to removal leave of their own accord, sometimes with its help; and port returns, where someone is refused entry on arrival and then leaves."
      },
      {
        question: "How many people are returned from the UK in total?",
        answer: `${fmtInt(removed)} in ${window}, counting enforced returns (${fmtInt(enforced.value)}) and voluntary returns (${fmtInt(voluntary.value)}), whether or not the person had claimed asylum. The Home Office reports a further ${fmtInt(port.value)} port returns separately: people refused entry on arrival who then left.`
      },
      {
        question: "How many failed asylum seekers are deported?",
        answer: settled
          ? `Among main applicants who claimed asylum in ${settled.claimYear}, the Home Office had recorded ${fmtInt(settled.returnsCount)} returns by its latest outcome data: ${fmtInt(settled.enforcedReturns)} enforced and ${fmtInt(settled.voluntaryReturns)} voluntary. That is equal to ${settled.returnRatePct}% of the ${fmtInt(settled.returnableOutcomeCount)} claims from that year that ended in refusal or withdrawal. Later claim years are too recent for most of their returns to have happened.`
          : "No claim year in the Home Office's outcome analysis is yet old enough to give a settled figure."
      }
    ],
    sources: [
      { label: asylum.source, url: asylum.url },
      { label: "Home Office, immigration system statistics: returns from the UK (Ret_D01)", url },
      { label: "Home Office, immigration system statistics: outcome analysis of asylum claims (Asy_D04)", url: sourceUrl("asylum_outcome_analysis") }
    ],
    keyFigures: [
      { label: "Asylum-related returns", value: fmtInt(asylum.value), note: asylum.appliesTo },
      { label: "of which enforced", value: fmtInt(asylum.enforced), note: asylum.appliesTo },
      { label: "of which voluntary", value: fmtInt(asylum.voluntary), note: asylum.appliesTo },
      { label: "All enforced and voluntary returns", value: fmtInt(removed), note: window },
      { label: "Port returns, reported separately", value: fmtInt(port.value), note: window },
      { label: `Enforced returns, highest year since ${RETURNS_COMPARABLE_FROM}`, value: fmtInt(enforcedPeak.value), note: enforcedPeak.year }
    ],
    chart: {
      title: "Enforced and voluntary returns from the UK, by calendar year",
      description: `All enforced and voluntary returns, asylum-related or not, ${years[0].year} to ${lastYear.year}. Port returns are not included. Complete years only. Years before ${RETURNS_COMPARABLE_FROM} are left out because the Home Office says they are not directly comparable.`,
      points: years.map((row) => ({ label: row.year, value: row.removed })),
      source: "Home Office, Ret_D01",
      sourceUrl: url
    },
    table: {
      title: "Returns by type and year",
      caption: `Returns from the UK in each calendar year, ${years[0].year} to ${lastYear.year}, asylum-related or not. Port returns are shown beside the enforced and voluntary total, not added to it.`,
      columns: ["Year", "Enforced", "Voluntary", "Enforced and voluntary", "Port returns"],
      rows: [...years].reverse().map((row) => [row.year, fmtInt(row.enforced), fmtInt(row.voluntary), fmtInt(row.removed), fmtInt(row.port)]),
      source: "Home Office, immigration system statistics, Ret_D01",
      sourceUrl: url
    },
    basis: [
      "Asylum-related returns are returns where there had been an asylum claim or further submission at some stage before the return. The Home Office says this covers people whose claims were withdrawn or refused and whose appeal rights are exhausted, people returned under third-country provisions, and a small number who were granted protection but removed for other reasons. The figure counts enforced and voluntary returns; asylum-related port returns are left out, as in the Home Office's own headline.",
      "These are counts of returns, not of people: someone returned more than once in the period is counted each time. The latest seven quarters are provisional, and voluntary returns are revised upwards over time, because some people leave without telling the Home Office and are only counted later, when their departure is found in passenger data. In November 2020 the department revised the whole series, which now shows more voluntary and fewer enforced returns than it had published before.",
      "The chart and table cover all enforced and voluntary returns, of every nationality and immigration status, because the asylum-related series is not yet in this site's data: people refused asylum, people who overstayed a visa and foreign national offenders are all in them. Port returns are people refused entry on arrival who then left; the Home Office reports them separately, so they are shown beside the total and never added to it."
    ],
    questions: [
      {
        question: "Are returns going up or down?",
        answer: `There were ${fmtInt(removed)} enforced and voluntary returns in ${window}, and ${fmtInt(lastYear.removed)} in the calendar year ${lastYear.year}; the table above gives every year since ${RETURNS_COMPARABLE_FROM}. Enforced returns were highest in ${enforcedPeak.year}, at ${fmtInt(enforcedPeak.value)}, in the years counted the same way since ${RETURNS_COMPARABLE_FROM}.`
      },
      {
        question: "Do the returns figures include small boat arrivals?",
        answer: "Yes, where they have been returned. The Home Office publishes returns of people who arrived by small boat in a separate table, which this site does not yet carry."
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
      { href: tablePath("asylum-seekers-by-council"), label: "Every council in one table" },
      { href: "/places/", label: "Every council, with its own page" },
      { href: buildPlacePath(topCount), label: topCount.areaName },
      ...(sameCouncil ? [] : [{ href: buildPlacePath(topRate), label: topRate.areaName }])
    ]
  };
}

export function returnsAndCouncilExplainers(): Explainer[] {
  return [whichCouncilExplainer(), returnsExplainer()];
}
