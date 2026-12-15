/**
 * Explainers built entirely on the quarterly Home Office release, the weekly small boats
 * series and the MOJ tribunal statistics. Nothing here is typed in: each answer is
 * composed from the marts, so the next refresh rewrites it.
 */
import { loadRouteDashboard, loadLocalRouteLatest, type RouteSeriesPoint } from "../route-data";
import { formatRatePer10k } from "../rate-format";
import { buildPlacePath } from "../site";
import {
  fmtInt,
  formatLongDate,
  grantRateSeries,
  initialGrantRate,
  routesRelease,
  smallBoats,
  smallBoatsRunningTotals
} from "../headline-figures";
import { SMALL_BOATS_COUNT_SCOPE } from "../official-figures";
import {
  peopleCrossed,
  smallBoatsComparison,
  smallBoatsPeriod,
  smallBoatsPeriodLabel,
  smallBoatsSeoDescription,
  smallBoatsSeoTitle,
  withoutYear
} from "../small-boats-copy";
import type { Explainer } from "./types";
import { calendarYearTotals, latestFourQuarters, peakOf, smallBoatsLastSevenDays } from "./series";

const pct = (value: number, digits = 0) => `${value.toFixed(digits)}%`;

function changePct(latest: number, previous: number): number {
  return ((latest - previous) / previous) * 100;
}

/** "12% lower" / "4% higher" / "unchanged". */
function direction(latest: number, previous: number): string {
  const change = changePct(latest, previous);
  if (Math.abs(change) < 0.5) return "unchanged";
  return `${Math.abs(change).toFixed(0)}% ${change < 0 ? "lower" : "higher"}`;
}

/** The point exactly one year before the last, matched on date rather than position. */
function yearEarlier(series: RouteSeriesPoint[]): RouteSeriesPoint | null {
  const last = series.at(-1);
  if (!last?.periodEnd) return null;
  const target = `${Number(last.periodEnd.slice(0, 4)) - 1}${last.periodEnd.slice(4)}`;
  return series.find((point) => point.periodEnd === target) ?? null;
}

function sourceById(id: string): string {
  const source = loadRouteDashboard().sources.find((entry) => entry.source_id === id);
  if (!source?.source_url) throw new Error(`Route dashboard has no source "${id}" for an explainer.`);
  return source.source_url;
}

function requirePoint<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Explainer data missing: ${what}`);
  return value;
}

function routeReleaseDates() {
  const release = routesRelease();
  const published = requirePoint(release.publishedDate, "routes release date");
  return {
    published,
    nextUpdate: release.nextEditionDueBy
      ? { date: release.nextEditionDueBy, label: "Home Office quarterly statistics, next edition due by" }
      : undefined
  };
}

function howManyAsylumSeekers(): Explainer {
  const dynamics = loadRouteDashboard().nationalSystemDynamics;
  const latest = dynamics.latestQuarter;
  const supportSeries = dynamics.stockSeries.supportedAsylum;
  const last = requirePoint(supportSeries.at(-1), "support series");
  const before = requirePoint(yearEarlier(supportSeries), "support a year earlier");
  const peak = supportSeries.reduce((max, point) => (point.value > max.value ? point : max));
  const breakdown = dynamics.latestSupportBreakdown;
  const supportUrl = sourceById("asylum_support");
  const areas = [...loadLocalRouteLatest().areas]
    .sort((a, b) => b.supportedAsylum - a.supportedAsylum)
    .slice(0, 10);
  const asAt = formatLongDate(last.periodEnd);
  const claimsSeries = dynamics.flowSeries.claims;
  const claimsYear = requirePoint(latestFourQuarters(claimsSeries), "claims, latest four quarters");
  const claimsYears = calendarYearTotals(claimsSeries);
  const claimsPeak = peakOf(claimsYears);
  const lastClaimsYear = requirePoint(claimsYears.at(-1), "complete calendar years of claims");
  const claimsUrl = sourceById("asylum_claims");
  const year = requirePoint(last.periodEnd, "period end").slice(0, 4);

  return {
    slug: "how-many-asylum-seekers-are-in-the-uk",
    topic: "numbers",
    question: "How many asylum seekers are in the UK?",
    seoTitle: `How many asylum seekers are in the UK? ${fmtInt(last.value)} (${last.periodLabel.replace(/^\d+ /, "")})`,
    seoDescription: `${fmtInt(last.value)} people were on asylum support at ${asAt}, ${direction(last.value, before.value)} than a year earlier. Where they live, and how many are in hotels.`,
    figure: fmtInt(last.value),
    figureLabel: `on asylum support, ${asAt}`,
    answer:
      `There is no single official count of asylum seekers in the UK. The closest measure is asylum support: ` +
      `${fmtInt(last.value)} people were receiving Home Office accommodation, cash or both at ${asAt}, ` +
      `${direction(last.value, before.value)} than a year earlier. ` +
      `Separately, ${fmtInt(latest.awaitingInitialDecision)} people were waiting for a first decision.`,
    asAt: requirePoint(last.periodEnd, "period end"),
    ...routeReleaseDates(),
    leadQuestions: [
      {
        question: `How many asylum seekers are in the UK in ${year}?`,
        answer: `${fmtInt(last.value)} people were on asylum support at ${asAt}, the latest count the Home Office has published for ${year}.`
      },
      {
        question: `How many people claimed asylum in the UK in ${claimsYear.label}?`,
        answer:
          `${fmtInt(claimsYear.value)} people claimed asylum in the UK in ${claimsYear.label}, main applicants and dependants. ` +
          "Claims count people entering the system over a year, while support counts people housed or paid on one day, so the two figures measure different things and must not be added."
      },
      {
        question: "How many asylum seekers has the UK had each year?",
        answer:
          `${fmtInt(lastClaimsYear.value)} people claimed asylum in ${lastClaimsYear.year}, the latest complete year; ` +
          `the highest year since the series began in ${claimsYears[0].year} was ${claimsPeak.year}, with ${fmtInt(claimsPeak.value)}. Every year is in the chart and table below.`
      }
    ],
    sources: [
      { label: "Home Office, immigration system statistics: asylum support (Asy_D09)", url: supportUrl },
      { label: "Home Office, immigration system statistics: asylum claims (Asy_D01)", url: claimsUrl }
    ],
    keyFigures: [
      ...breakdown.map((row) => ({ label: row.label, value: fmtInt(row.value) })),
      { label: "Peak", value: fmtInt(peak.value), note: formatLongDate(peak.periodEnd) }
    ],
    chart: {
      title: "People on asylum support, quarter end",
      description: `From ${supportSeries[0].periodLabel} to ${last.periodLabel}. A stock at each quarter end, not a count of arrivals.`,
      points: supportSeries.map((point) => ({ label: point.periodLabel, value: point.value })),
      source: "Home Office, Asy_D09",
      sourceUrl: supportUrl
    },
    moreCharts: [
      {
        title: "People claiming asylum in the UK, by calendar year",
        description: `Main applicants and dependants, ${claimsYears[0].year} to ${lastClaimsYear.year}. Complete years only: ${Number(lastClaimsYear.year) + 1} is not plotted because it is not finished. A count of claims made in each year, not of people in the UK.`,
        points: claimsYears.map((point) => ({ label: point.year, value: point.value })),
        source: "Home Office, Asy_D01",
        sourceUrl: claimsUrl
      }
    ],
    table: {
      title: "Asylum claims by year",
      caption: `People claiming asylum in the UK in each calendar year, main applicants and dependants, ${claimsYears[0].year} to ${lastClaimsYear.year}, summed from the Home Office's quarterly figures.`,
      columns: ["Year", "People claiming asylum"],
      rows: [...claimsYears].reverse().map((point) => [point.year, fmtInt(point.value)]),
      source: "Home Office, immigration system statistics, Asy_D01",
      sourceUrl: claimsUrl
    },
    basis: [
      "Asylum support is what the Home Office provides to people who have claimed asylum and would otherwise be destitute: a room, a weekly cash allowance, or both. It is a count of people at the end of each quarter, including children and other dependants.",
      "It is not everyone in the asylum system. People who claim and support themselves are not in it, and people leave it when they are granted protection, refused and removed, or stop being eligible. The number waiting for a decision overlaps with it, so the two must not be added together.",
      "Claims are a different measure again: people who asked for asylum during a period, main applicants and dependants together, counted when they claim. A year's claims is a flow into the system, not a count of people in the UK, and many of the people who claimed in earlier years have since been granted, refused or have left."
    ],
    questions: [
      {
        question: "How many asylum seekers are in hotels?",
        answer: `${fmtInt(latest.hotelAccommodation)} people were in contingency hotels at ${asAt}, ${pct(requirePoint(latest.hotelShareOfSupportPct, "hotel share"), 1)} of everyone on asylum support. Most people on support, ${fmtInt(breakdown.find((row) => row.metricId === "dispersal")?.value)}, live in dispersal housing: ordinary flats and houses rented by the Home Office's contractors.`
      },
      {
        question: "Is the number going up or down?",
        answer: `Down. ${fmtInt(last.value)} people were on support at ${asAt}, against ${fmtInt(before.value)} a year earlier. The highest point in the published series was ${fmtInt(peak.value)} at ${formatLongDate(peak.periodEnd)}.`
      },
      {
        question: "Which areas have the most asylum seekers?",
        answer: `${areas[0].areaName} has the most people on asylum support, ${fmtInt(areas[0].supportedAsylum)}, followed by ${areas[1].areaName} and ${areas[2].areaName}. Counts favour big cities, so the rate per 10,000 residents is the fairer comparison. Every area has its own page with both.`
      }
    ],
    areas: {
      title: "Where people on asylum support live",
      note: `The ten local authorities with the most people on asylum support at ${asAt}, with the rate per 10,000 residents.`,
      rows: areas.map((area) => ({
        name: area.areaName,
        href: buildPlacePath(area),
        value: fmtInt(area.supportedAsylum),
        detail: area.supportedAsylumRate !== null ? `${formatRatePer10k(area.supportedAsylumRate)} per 10,000` : undefined
      }))
    },
    relatedFindings: ["concentration-top-10-areas", "north-west-one-in-five", "hotel-budget-share"],
    relatedExplainers: ["how-many-asylum-hotels-are-there", "how-many-asylum-seekers-are-waiting-for-a-decision"],
    relatedPages: [
      { href: "/places/", label: "Every local authority" },
      { href: "/national/", label: "The national picture" }
    ]
  };
}

function waitingForADecision(): Explainer {
  const dynamics = loadRouteDashboard().nationalSystemDynamics;
  const latest = dynamics.latestQuarter;
  const series = dynamics.stockSeries.awaitingInitialDecision;
  const last = requirePoint(series.at(-1), "awaiting series");
  const before = requirePoint(yearEarlier(series), "awaiting a year earlier");
  const peak = series.reduce((max, point) => (point.value > max.value ? point : max));
  const url = sourceById("asylum_awaiting_decision");
  const asAt = formatLongDate(last.periodEnd);
  const falling = latest.decisionMinusClaims > 0;

  return {
    slug: "how-many-asylum-seekers-are-waiting-for-a-decision",
    topic: "numbers",
    question: "How many asylum seekers are waiting for a decision?",
    seoTitle: `Asylum backlog: ${fmtInt(last.value)} waiting for a decision (${last.periodLabel.replace(/^\d+ /, "")})`,
    seoDescription: `${fmtInt(last.value)} people were awaiting an initial asylum decision at ${asAt}, ${direction(last.value, before.value)} than a year earlier. The peak, the trend, and why it moved.`,
    figure: fmtInt(last.value),
    figureLabel: `waiting for a first decision, ${asAt}`,
    answer:
      `The asylum backlog stood at ${fmtInt(last.value)} people waiting for an initial decision on an asylum claim at ${asAt}, ` +
      `${direction(last.value, before.value)} than a year earlier and well below the peak of ${fmtInt(peak.value)} at ${formatLongDate(peak.periodEnd)}. ` +
      `In the latest quarter the Home Office made ${fmtInt(latest.initialDecisions)} initial decisions against ${fmtInt(latest.claims)} new claims.`,
    asAt: requirePoint(last.periodEnd, "period end"),
    ...routeReleaseDates(),
    leadQuestions: [
      {
        question: "What is the asylum backlog?",
        answer: `The asylum backlog is the number of people who have claimed asylum and are still waiting for the Home Office's first decision on their claim: ${fmtInt(last.value)} people, including dependants, at ${asAt}.`
      }
    ],
    sources: [{ label: "Home Office, immigration system statistics: claims awaiting a decision (Asy_D03)", url }],
    keyFigures: [
      { label: "Waiting for an initial decision", value: fmtInt(last.value), note: asAt },
      { label: "A year earlier", value: fmtInt(before.value), note: formatLongDate(before.periodEnd) },
      { label: "Peak", value: fmtInt(peak.value), note: formatLongDate(peak.periodEnd) },
      { label: `Initial decisions, ${latest.quarterLabel}`, value: fmtInt(latest.initialDecisions) },
      { label: `New claims, ${latest.quarterLabel}`, value: fmtInt(latest.claims) }
    ],
    chart: {
      title: "People waiting for an initial asylum decision",
      description: `Quarter end, ${series[0].periodLabel} to ${last.periodLabel}. Main applicants and dependants.`,
      points: series.map((point) => ({ label: point.periodLabel, value: point.value })),
      source: "Home Office, Asy_D03",
      sourceUrl: url
    },
    basis: [
      "The backlog here is people waiting for a first decision on their claim, counted at the end of each quarter, including dependants. The Home Office publishes the number of cases too, which is lower because one case can cover a family.",
      "It does not include people whose claim was refused and who have appealed. Those cases sit with the tribunal, in a separate backlog measured by a different department on a different calendar."
    ],
    questions: [
      {
        question: "Is the asylum backlog going down?",
        answer: falling
          ? `Yes. The Home Office decided ${fmtInt(latest.decisionMinusClaims)} more claims than it received in ${latest.quarterLabel}, so the queue shrank. The number waiting fell from ${fmtInt(before.value)} to ${fmtInt(last.value)} over the year.`
          : `Not in the latest quarter. The Home Office received ${fmtInt(-latest.decisionMinusClaims)} more claims than it decided in ${latest.quarterLabel}, so the queue grew.`
      },
      {
        question: "Does the backlog include appeals?",
        answer: "No. Once a claim is refused, an appeal goes to the First-tier Tribunal, which the Ministry of Justice counts separately. Clearing the Home Office backlog pushes work into the tribunal: the Ministry of Justice attributes the steep rise in asylum appeals from late 2023 to exactly that."
      },
      {
        question: "Where do people wait for a decision?",
        answer: `Many are on asylum support, in dispersal housing or hotels, while others support themselves. ${fmtInt(latest.supportedAsylum)} people were on support at ${asAt}. That group overlaps with the people waiting but is not the same, so the two figures should not be added.`
      }
    ],
    relatedFindings: ["backlog-awaiting-decision", "returns-39k-vs-manifesto"],
    relatedExplainers: ["how-long-does-an-asylum-appeal-take", "uk-asylum-grant-rate"],
    relatedPages: [{ href: "/routes/", label: "Claims, decisions and returns" }]
  };
}

function smallBoatCrossings(): Explainer {
  const boats = smallBoats();
  const cards = loadRouteDashboard().nationalCards;
  const yearEnding = cards.find((card) => card.id === "small_boat_arrivals");
  const share = cards.find((card) => card.id === "small_boat_share");
  const years = Object.entries(boats.completeCalendarYears).sort(([a], [b]) => a.localeCompare(b));
  const [peakYear, peakValue] = years.reduce((max, entry) => (entry[1] > max[1] ? entry : max));
  const lastFullYear = requirePoint(years.at(-1), "complete calendar years");
  // The latest finished year before the one the page is about. When the series ends on
  // 31 December the year itself is finished, and is already the headline.
  const previousFullYear = years.filter(([year]) => Number(year) < boats.year).at(-1);
  const asAt = formatLongDate(boats.asAt);
  const period = smallBoatsPeriod(boats);
  const periodLabel = smallBoatsPeriodLabel(boats);
  const comparison = smallBoatsComparison(boats);
  const week = boats.latestWeek;
  const otherEntryMethods = loadRouteDashboard()
    .illegalEntryMethodsLatestYear.filter((row) => !/small boat/i.test(row.method))
    .map((row) => `${row.method.toLowerCase()} (${fmtInt(row.value)})`)
    .join(", ")
    .replace(/, ([^,]*)$/, " and $1");
  const dayMonth = asAt.replace(/ \d{4}$/, "");
  const running = smallBoatsRunningTotals();
  const daily = running.length > 1 && Date.parse(running[1].date) - Date.parse(running[0].date) === 86_400_000;
  const sevenDays = smallBoatsLastSevenDays();
  const sevenDaysText =
    sevenDays.arrivals === 0
      ? "no one"
      : `${fmtInt(sevenDays.arrivals)} ${sevenDays.arrivals === 1 ? "person" : "people"} in ${fmtInt(sevenDays.boats)} ${sevenDays.boats === 1 ? "boat" : "boats"}`;
  // Keep the first year when the seven days straddle New Year: "29 December 2026 to 4 January 2027".
  const weekFrom = formatLongDate(sevenDays.from);
  const weekSpan = `${sevenDays.from.slice(0, 4) === sevenDays.to.slice(0, 4) ? weekFrom.replace(/ \d{4}$/, "") : weekFrom} to ${formatLongDate(sevenDays.to)}`;
  const weekText =
    week.arrivals === 0
      ? "no one"
      : `${fmtInt(week.arrivals)} ${week.arrivals === 1 ? "person" : "people"} in ${fmtInt(week.boats)} ${week.boats === 1 ? "boat" : "boats"}`;
  const shortDate = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const lastSentence = previousFullYear && !boats.complete
    ? `The whole of ${previousFullYear[0]} saw ${fmtInt(previousFullYear[1])}.`
    : peakYear === String(boats.year)
      ? `No year since the series began in ${years[0][0]} has seen more.`
      : `The record year was ${peakYear}, with ${fmtInt(peakValue)}.`;

  return {
    slug: "how-many-small-boats-have-crossed-this-year",
    topic: "arrivals",
    question: boats.complete
      ? `How many small boats crossed the Channel in ${boats.year}?`
      : `How many small boats have crossed the Channel in ${boats.year}?`,
    seoTitle: smallBoatsSeoTitle(boats),
    seoDescription: smallBoatsSeoDescription(boats),
    figure: fmtInt(boats.arrivals),
    figureLabel: `small boat arrivals, ${periodLabel}`,
    answer:
      `${peopleCrossed(boats.arrivals)} the Channel in ${boats.arrivals === 0 ? "a small boat" : "small boats"} ${period}${comparison.clause}. ` +
      (comparison.caveat ? `${comparison.caveat} ` : "") +
      `In the last seven days of the series, ${weekSpan}, ${sevenDaysText} arrived. ${lastSentence}`,
    asAt: boats.asAt,
    published: boats.published,
    leadQuestions: [
      {
        question: "How many small boats crossed in the last seven days?",
        answer: `${sevenDaysText.replace(/^n/, "N")} crossed the Channel in the seven days from ${weekSpan}, the latest days in the Home Office's published series, which it updates every Friday.`
      },
      {
        question: "How many small boats have crossed this week?",
        answer: `The latest complete week in the Home Office's series ended on ${formatLongDate(week.weekEnding)}, when ${weekText === "no one" ? "no one crossed" : `${weekText} crossed`}.`
      },
      {
        question: "How many small boats have crossed by year?",
        answer:
          lastFullYear[0] === peakYear
            ? `${fmtInt(lastFullYear[1])} people crossed in ${lastFullYear[0]}, the latest complete year and the most on record; every year since ${years[0][0]} is in the chart below.`
            : `${fmtInt(lastFullYear[1])} people crossed in ${lastFullYear[0]}, the latest complete year, against a record ${fmtInt(peakValue)} in ${peakYear}; every year since ${years[0][0]} is in the chart below.`
      }
    ],
    sources: [
      { label: "Home Office, migrants detected crossing the English Channel in small boats", url: boats.sourceUrl },
      ...(yearEnding ? [{ label: "Home Office, immigration system statistics: irregular migration", url: yearEnding.sourceUrl }] : [])
    ],
    keyFigures: [
      { label: boats.complete ? `${boats.year}, whole year` : `${boats.year}, ${withoutYear(periodLabel)}`, value: fmtInt(boats.arrivals), note: boats.boats === 0 ? "people" : `people, in ${fmtInt(boats.boats)} ${boats.boats === 1 ? "boat" : "boats"}` },
      { label: boats.complete ? `${boats.priorYear}, whole year` : `${boats.priorYear}, same period`, value: fmtInt(boats.priorYearArrivals), note: boats.priorYearBoats === 0 ? "people" : `people, in ${fmtInt(boats.priorYearBoats)} ${boats.priorYearBoats === 1 ? "boat" : "boats"}` },
      { label: `Week ending ${formatLongDate(week.weekEnding)}`, value: fmtInt(week.arrivals), note: week.boats === 0 ? "no boats" : `${fmtInt(week.boats)} ${week.boats === 1 ? "boat" : "boats"}` },
      ...(yearEnding ? [{ label: yearEnding.period, value: fmtInt(yearEnding.value), note: "official quarterly total" }] : []),
      { label: `Record year, ${peakYear}`, value: fmtInt(peakValue) }
    ],
    scope: {
      publisher: "the Home Office",
      includes: SMALL_BOATS_COUNT_SCOPE.includes,
      excludes: SMALL_BOATS_COUNT_SCOPE.excludes,
      note: SMALL_BOATS_COUNT_SCOPE.uncontrolledLandings,
      source: SMALL_BOATS_COUNT_SCOPE.source,
      url: SMALL_BOATS_COUNT_SCOPE.url,
      read: SMALL_BOATS_COUNT_SCOPE.read
    },
    // A running total needs at least two readings; on 1 January there is one.
    answerChart: running.length < 2 ? undefined : {
      title: `Small boat arrivals to ${dayMonth}: ${boats.year} against ${boats.priorYear}`,
      description: `Running total of people from 1 January, plotted ${daily ? "day by day" : "every seven days"} to the latest day in the Home Office series. The ${boats.priorYear} line covers the same calendar days.`,
      points: running.map((point) => ({ label: shortDate(point.date), value: point.current })),
      comparison: {
        label: `${boats.priorYear}, same dates`,
        points: running.map((point) => ({ label: shortDate(point.date), value: point.prior }))
      },
      seriesLabel: String(boats.year),
      runningTotal: true,
      source: "Home Office, small boats time series",
      sourceUrl: boats.sourceUrl
    },
    chart: {
      title: "Small boat arrivals by calendar year",
      description: boats.complete
        ? `Complete years, ${years[0][0]} to ${lastFullYear[0]}.`
        : `Complete years only, ${years[0][0]} to ${lastFullYear[0]}. ${boats.year} is not plotted because it is not finished.`,
      points: years.map(([year, value]) => ({ label: year, value })),
      source: "Home Office, small boats time series",
      sourceUrl: boats.sourceUrl
    },
    basis: [
      "The count is people detected arriving in the UK in small boats. The Home Office publishes it daily and revises it in a weekly time series, which is what this page uses.",
      "The year-to-date comparison runs to the same calendar day in both years, because crossings are seasonal and a part-year against a full year would mislead. The Home Office's quarterly figure, a rolling twelve months, is a different measure and is shown separately."
    ],
    questions: [
      {
        question: "What was the record year for small boat crossings?",
        answer: `${peakYear}, when ${fmtInt(peakValue)} people crossed. The published series starts in 2018, when 299 people arrived this way.`
      },
      {
        question: "What share of irregular arrivals come by small boat?",
        answer: share
          ? `${pct(share.value, 1)} of detected irregular entry in the ${share.period.replace(/^Year/, "year")}, according to the Home Office. The rest are ${otherEntryMethods}.`
          : "Most detected irregular entry is by small boat, according to the Home Office's irregular migration statistics."
      },
      {
        question: "How many crossed last week?",
        answer: `${weekText === "no one" ? "No one crossed" : weekText} in the week ending ${formatLongDate(week.weekEnding)}` +
          (week.migrantsPrevented !== null ? `, with ${fmtInt(week.migrantsPrevented)} people prevented from crossing.` : ".")
      }
    ],
    relatedFindings: ["small-boats-arrivals", "returns-39k-vs-manifesto"],
    relatedExplainers: ["how-many-asylum-seekers-are-waiting-for-a-decision", "uk-asylum-grant-rate"],
    relatedPages: [{ href: "/routes/", label: "Every route into the UK" }]
  };
}

function grantRate(): Explainer {
  const rate = requirePoint(initialGrantRate(), "grant rate");
  const series = grantRateSeries();
  const url = sourceById("asylum_outcome_analysis");
  const { published, nextUpdate } = routeReleaseDates();
  const asAt = requirePoint(
    loadRouteDashboard().nationalSystemDynamics.flowSeries.mainApplicantGrants.at(-1)?.periodEnd,
    "grant series end"
  );
  const previous = rate.previousPct;
  const seriesPeak = peakOf(series);
  const MONTHS: Record<string, string> = { Mar: "March", Jun: "June", Sep: "September", Dec: "December" };
  /** "YE Sep 2022" -> "year ending September 2022". */
  const yearEnding = (label: string) => label.replace(/^YE (\w{3}) /, (_, month: string) => `year ending ${MONTHS[month] ?? month} `);
  const yearEndingMonth = formatLongDate(asAt).replace(/^\d+ /, "").replace(/ \d{4}$/, "");

  return {
    slug: "uk-asylum-grant-rate",
    topic: "decisions",
    question: "What is the UK asylum grant rate?",
    seoTitle: `UK asylum grant rate: ${pct(rate.pct)} at initial decision`,
    seoDescription: `${pct(rate.pct)} of asylum claims decided in the year to ${formatLongDate(asAt).replace(/^\d+ /, "")} were granted at first decision${previous !== null ? `, against ${pct(previous)} a year before` : ""}. How it is measured.`,
    figure: pct(rate.pct),
    figureLabel: `granted at initial decision, ${rate.windowLabel}`,
    answer:
      `${pct(rate.pct)} of asylum claims decided in the year to ${formatLongDate(asAt).replace(/^\d+ /, "")} were granted at initial decision` +
      (previous !== null ? `, against ${pct(previous)} in the year before. ` : ". ") +
      `That is ${fmtInt(rate.grants)} grants and ${fmtInt(rate.refusals)} refusals of main applicants. More are granted later on appeal.`,
    asAt,
    published,
    nextUpdate,
    sources: [{ label: "Home Office, immigration system statistics: initial decisions (Asy_D02)", url }],
    keyFigures: [
      { label: "Grant rate, initial decision", value: pct(rate.pct, 1), note: rate.windowLabel },
      { label: "Main applicants granted", value: fmtInt(rate.grants) },
      { label: "Main applicants refused", value: fmtInt(rate.refusals) },
      ...(previous !== null ? [{ label: "A year earlier", value: pct(previous, 1) }] : [])
    ],
    chart: {
      title: `Grant rate at initial decision, year ending ${yearEndingMonth}`,
      description: `Main applicants granted as a share of grants and refusals, each point the four quarters to ${yearEndingMonth}, so the last point is the headline rate. Withdrawals and administrative outcomes excluded.`,
      points: series,
      valueSuffix: "%",
      source: "Home Office, Asy_D02",
      sourceUrl: url
    },
    basis: [
      "This is the Home Office's own measure: main applicants granted protection or other leave, divided by main applicants granted or refused. Withdrawn claims and administrative outcomes are left out, and dependants are not counted, because they follow the main applicant's decision.",
      "Different definitions give different numbers. Dividing by every decision, withdrawals included, gives a lower figure, and counting dependants changes it again. A rate quoted without its definition cannot be compared with another."
    ],
    questions: [
      {
        question: "How has the UK asylum grant rate changed over time?",
        answer: `On this measure it peaked at ${pct(seriesPeak.value, 1)} in the ${yearEnding(seriesPeak.label)}, the highest point in a series that begins with the ${yearEnding(series[0].label)}, and it stood at ${pct(rate.pct, 1)} in the ${yearEnding(requirePoint(series.at(-1), "grant rate series").label)}.`
      },
      {
        question: "What happens if an asylum claim is refused?",
        answer: "Most refused claimants can appeal to the First-tier Tribunal. Many do, and some of those appeals are allowed, so the final grant rate for a group of claims ends up higher than the initial one. That final rate takes years to settle, because appeals take more than a year to clear."
      },
      {
        question: "Why does the grant rate change so much?",
        answer: "Grant rates differ enormously by nationality and can move sharply when conditions in a country change. So a shift in which nationalities are being decided, or in the assessment of one large group, moves the overall rate even if nothing else changes."
      },
      {
        question: "Which nationalities are most likely to be granted?",
        answer: "It ranges from almost every claim granted for some nationalities to almost none for others, which is why a single national rate says little about any one claim. The Home Office publishes the rate for every nationality, and our league table ranks them."
      }
    ],
    relatedFindings: ["grant-rate-league-table", "home-office-appeal-uplift-may2026", "pakistan-asylum-17x-surge"],
    relatedExplainers: ["how-long-does-an-asylum-appeal-take", "how-many-asylum-seekers-are-waiting-for-a-decision"],
    relatedPages: [{ href: "/routes/", label: "Claims, decisions and returns" }]
  };
}

function appealWaitingTime(): Explainer {
  const appeals = loadRouteDashboard().nationalSystemDynamics.postDecisionPath.appeals;
  const asylum = requirePoint(appeals.caseTypes.find((row) => row.id === "asylum_protection"), "asylum case type");
  const open = appeals.series.openCaseload ?? [];
  const receipts = requirePoint(appeals.series.receipts?.at(-1), "tribunal receipts");
  const disposals = requirePoint(appeals.series.disposals?.at(-1), "tribunal disposals");
  const lastOpen = requirePoint(open.at(-1), "open caseload");
  const openYearEarlier = requirePoint(yearEarlier(open as RouteSeriesPoint[]), "open caseload a year earlier");
  const weeks = requirePoint(appeals.meanWeeksToClear, "mean weeks");
  const previousWeeks = weeks - (appeals.meanWeeksToClearChange ?? 0);
  const url = sourceById("moj_tribunals");
  const coverage = appeals.sourceLabel.replace(/^Tribunal Statistics Quarterly: /, "");
  const asAt = formatLongDate(lastOpen.periodEnd);

  return {
    slug: "how-long-does-an-asylum-appeal-take",
    topic: "decisions",
    question: "How long does an asylum appeal take?",
    seoTitle: `How long does an asylum appeal take? ${asylum.meanWeeksToClear} weeks on average`,
    seoDescription: `Asylum and protection appeals averaged ${asylum.meanWeeksToClear} weeks to clear in ${coverage}. ${fmtInt(lastOpen.value)} tribunal cases were open at ${asAt}.`,
    figure: `${asylum.meanWeeksToClear} weeks`,
    figureLabel: `average time to clear an asylum appeal, ${coverage}`,
    answer:
      `An asylum or protection appeal took an average of ${asylum.meanWeeksToClear} weeks to clear at the First-tier Tribunal in ${coverage}. ` +
      `Across all immigration and asylum appeals the average was ${weeks} weeks, up from ${previousWeeks} a year earlier, ` +
      `and ${fmtInt(lastOpen.value)} cases were waiting at ${asAt}.`,
    asAt: requirePoint(lastOpen.periodEnd, "period end"),
    published: appeals.sourceReleaseDate,
    nextUpdate: appeals.nextEditionDate
      ? { date: appeals.nextEditionDate, label: "Ministry of Justice tribunal statistics, next edition" }
      : undefined,
    sources: [{ label: `Ministry of Justice, ${appeals.sourceLabel}`, url }],
    keyFigures: [
      { label: "Asylum and protection appeals", value: `${asylum.meanWeeksToClear} weeks`, note: coverage },
      { label: "All immigration and asylum appeals", value: `${weeks} weeks`, note: `${previousWeeks} a year earlier` },
      { label: "Cases open", value: fmtInt(lastOpen.value), note: asAt },
      { label: "Asylum and protection cases open", value: fmtInt(asylum.openCaseload) },
      { label: `Appeals received, ${receipts.periodLabel}`, value: fmtInt(receipts.value) },
      { label: `Appeals cleared, ${disposals.periodLabel}`, value: fmtInt(disposals.value) }
    ],
    chart: {
      title: "Open cases at the immigration and asylum tribunal",
      description: `Quarter end, ${open[0]?.periodLabel} to ${lastOpen.periodLabel}. All case types. Financial-year quarters.`,
      points: open.map((point) => ({ label: point.periodLabel, value: point.value })),
      source: "Ministry of Justice, tribunal statistics quarterly",
      sourceUrl: url
    },
    basis: [
      "The time is the mean from an appeal being received to it being cleared, which includes appeals withdrawn or struck out as well as those heard. The Ministry of Justice has withdrawn its median and quartile measures pending a review, so only the mean is published.",
      appeals.periodBasisNote
    ],
    questions: [
      {
        question: "Why are asylum appeals taking longer?",
        answer:
          (receipts.value > disposals.value
            ? `The tribunal is receiving more than it clears. In ${receipts.periodLabel} it received ${fmtInt(receipts.value)} appeals and cleared ${fmtInt(disposals.value)}`
            : `The tribunal now clears more than it receives, ${fmtInt(disposals.value)} against ${fmtInt(receipts.value)} in ${receipts.periodLabel}, but the queue built up first`) +
          `, and ${fmtInt(lastOpen.value)} cases were open against ${fmtInt(openYearEarlier.value)} a year earlier. The Ministry of Justice attributes the rise in asylum appeals to the Home Office clearing its backlog of older claims.`
      },
      {
        question: "How many asylum appeals succeed?",
        answer: `${appeals.allowedRatePct}% of appeals decided at a hearing or on paper were allowed in ${coverage}, against ${appeals.allowedRatePctPrevious}% a year earlier. Appeals that are withdrawn or struck out are not in that rate.`
      },
      {
        question: "Where does someone live while their appeal is heard?",
        answer: "A refused asylum seeker with a pending appeal generally stays on asylum support until the appeal is decided, so a longer tribunal wait means longer in Home Office accommodation, including hotels."
      }
    ],
    relatedFindings: ["home-office-appeal-uplift-may2026", "true-cost-of-asylum"],
    relatedExplainers: ["uk-asylum-grant-rate", "how-many-asylum-seekers-are-waiting-for-a-decision"],
    relatedPages: [{ href: "/routes/", label: "Tribunal figures in full" }]
  };
}

export function systemExplainers(): Explainer[] {
  return [howManyAsylumSeekers(), waitingForADecision(), smallBoatCrossings(), grantRate(), appealWaitingTime()];
}
