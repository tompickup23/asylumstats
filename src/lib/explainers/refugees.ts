/**
 * What happens after a grant: refugee employment, from the Home Office's Refugee
 * Integration Outcomes (RIO) tables (HMRC PAYE records linked to Home Office refugee data).
 * Every figure is a published cell read by scripts/transform/transform-rio.mjs; nothing
 * here derives a new one, and no fiscal or tax figure is built on these rates.
 */
import { fmtInt } from "../headline-figures";
import { atYears, loadRioEmployment, type RioRatePoint } from "../rio-employment";
import type { Explainer, ExplainerChart } from "./types";

const pct = (value: number) => `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)}%`;
const pounds = (value: number) => `£${fmtInt(value)}`;
const yearLabel = (years: number) => (years === 0 ? "Year of grant" : `${years} year${years === 1 ? "" : "s"} after`);

function rateChart(title: string, description: string, series: RioRatePoint[], url: string): ExplainerChart {
  return {
    title,
    description,
    points: series.map((point) => ({ label: yearLabel(point.yearsSinceStatus), value: point.employedPct.value })),
    valueSuffix: "%",
    source: "Home Office, RIO employment data tables",
    sourceUrl: url
  };
}

function refugeeEmploymentExplainer(): Explainer {
  const rio = loadRioEmployment();
  const rate = rio.employmentRate;
  const last = Math.max(...rate.all.map((point) => point.yearsSinceStatus));
  const first = atYears(rate.all, 0, "all refugees");
  const two = atYears(rate.all, 2, "all refugees");
  const lastAll = atYears(rate.all, last, "all refugees");
  const lastAsylum = atYears(rate.asylum, last, "asylum refugees");
  const lastResettled = atYears(rate.resettled, last, "resettled refugees");
  const lastWomen = atYears(rate.women, last, "women");
  const lastMen = atYears(rate.men, last, "men");
  const fullTime = atYears(rio.medianAnnualEarnings.fullTime, last, "full-time earnings");
  const partTime = atYears(rio.medianAnnualEarnings.partTime, last, "part-time earnings");
  const irregular = atYears(rio.medianAnnualEarnings.noRegularPattern, last, "no regular pattern earnings");
  const hoursLast = atYears(rio.hoursOfEmployed, last, "hours");
  const hoursFirst = atYears(rio.hoursOfEmployed, 0, "hours");
  const plateau = rate.all.filter((point) => point.yearsSinceStatus >= 2).map((point) => point.employedPct.value);
  const employmentUrl = rio.sources.employment.url;
  const earningsUrl = rio.sources.earnings.url;
  const people = rio.people;
  const resettledPeople = people.vprsVcrs.value + people.ukrs.value + people.acrs.value;
  // People behind a rate: the two published counts it is worked out from, added together.
  const behind = (point: RioRatePoint) => point.employed.value + point.notEmployed.value;

  return {
    slug: "do-refugees-work-in-the-uk",
    topic: "afterGrant",
    question: "Do refugees work in the UK?",
    seoTitle: `Do refugees work in the UK? ${pct(lastAll.employedPct.value)} employed after ${last} years`,
    seoDescription:
      `${pct(lastAll.employedPct.value)} of refugees followed for ${last} years after their grant had a payroll job. In the year of the grant it was ${pct(first.employedPct.value)}. ` +
      "Home Office and HMRC records.",
    figure: pct(lastAll.employedPct.value),
    figureLabel: `of refugees followed for ${last} years after their grant had a payroll job`,
    answer:
      `${pct(lastAll.employedPct.value)} of the ${fmtInt(behind(lastAll))} refugees in England and Wales who could be followed for ${last} years after their grant had a payroll job, on linked Home Office and HMRC records. ` +
      `In the year of the grant it was ${pct(first.employedPct.value)} of ${fmtInt(behind(first))}: a larger, different group, not the same people over time. ` +
      `At ${last} years it was ${pct(lastAsylum.employedPct.value)} on the asylum route and ${pct(lastResettled.employedPct.value)} for resettled refugees (${fmtInt(behind(lastResettled))} people).`,
    asAt: "2023-12-31",
    asAtLabel: "2015 to 2023",
    published: rio.published,
    leadQuestions: [
      {
        question: "What share of refugees are in work?",
        answer:
          `${pct(first.employedPct.value)} had a payroll job in the year they were granted status and ${pct(two.employedPct.value)} two years later. ` +
          `From two years on the rate stayed between ${pct(Math.min(...plateau))} and ${pct(Math.max(...plateau))}. ` +
          "These are refugees aged 16 to 64 granted status or resettled from 2015 to 2023."
      },
      {
        question: "How much do refugees earn?",
        answer:
          `Among refugees in payroll work ${last} years after their grant, the median for a year's earnings was ${pounds(fullTime.medianEarnings.value)} for those working 30 hours or more a week, ` +
          `${pounds(partTime.medianEarnings.value)} for those working fewer and ${pounds(irregular.medianEarnings.value)} for those with no regular pattern of hours, which includes zero-hours contracts.`
      },
      {
        question: "Do refugee women and men work at the same rate?",
        answer: `No. ${last} years after their grant, ${pct(lastMen.employedPct.value)} of refugee men and ${pct(lastWomen.employedPct.value)} of refugee women had a payroll job.`
      }
    ],
    sources: [
      { label: `${rio.publisher}, ${rio.release} (published 27 November 2025)`, url: rio.landing },
      { label: "Home Office, How many refugees are in employment: data tables (Tables A, D, E and G)", url: employmentUrl },
      { label: "Home Office, How many hours do refugees work: data tables (Table A)", url: rio.sources.hours.url },
      { label: "Home Office, How much do refugees earn from employment: data tables (Table B)", url: earningsUrl }
    ],
    keyFigures: [
      { label: "Payroll job in the year of the grant", value: pct(first.employedPct.value), note: "all refugees aged 16 to 64" },
      { label: "Two years after the grant", value: pct(two.employedPct.value), note: "all refugees aged 16 to 64" },
      { label: `${last} years after, asylum route`, value: pct(lastAsylum.employedPct.value) },
      { label: `${last} years after, resettled`, value: pct(lastResettled.employedPct.value), note: `rests on ${fmtInt(behind(lastResettled))} people` },
      { label: `Median earnings, full time, ${last} years after`, value: pounds(fullTime.medianEarnings.value), note: "30 hours or more a week" },
      { label: "Refugees in the study", value: fmtInt(people.all.value), note: "granted status or resettled, 2015 to 2023" }
    ],
    chart: rateChart(
      "Share of refugees with a payroll job, by years since their grant",
      `Refugees aged 16 to 64 in England and Wales granted status or resettled from 2015 to 2023. Each point is the share with an HMRC PAYE record in that year. Later years rest on fewer people, because only the earliest grants have reached them.`,
      rate.all,
      employmentUrl
    ),
    moreCharts: [
      rateChart(
        "Refugees who claimed asylum",
        "Share with a payroll job, by years since being granted refugee status after an asylum claim.",
        rate.asylum,
        employmentUrl
      ),
      rateChart(
        "Resettled refugees",
        "Share with a payroll job, by years since arrival on a resettlement scheme (VPRS, VCRS, UKRS and ACRS).",
        rate.resettled,
        employmentUrl
      )
    ],
    table: {
      title: "Share with a payroll job, by years since the grant",
      caption:
        "Refugees aged 16 to 64, England and Wales, granted status or resettled from 2015 to 2023. Percentages as published by the Home Office, from counts rounded to the nearest 5.",
      columns: ["Years since grant", "All", "Asylum route", "Resettled", "Women", "Men"],
      rows: rate.all.map((point) => {
        const y = point.yearsSinceStatus;
        return [
          String(y),
          pct(point.employedPct.value),
          pct(atYears(rate.asylum, y, "asylum").employedPct.value),
          pct(atYears(rate.resettled, y, "resettled").employedPct.value),
          pct(atYears(rate.women, y, "women").employedPct.value),
          pct(atYears(rate.men, y, "men").employedPct.value)
        ];
      }),
      source: "Home Office, RIO employment data tables D, E and G",
      sourceUrl: employmentUrl
    },
    basis: [
      `The figures cover ${fmtInt(people.all.value)} refugees aged 16 to 64 living in England and Wales: ${fmtInt(people.asylum.value)} granted refugee status after an asylum claim, and ${fmtInt(resettledPeople)} resettled to the UK on a scheme. They do not cover people still waiting for an asylum decision, people granted other forms of protection, or Scotland and Northern Ireland. The Home Office says the findings "should not be used to make inferences about the wider refugee population".`,
      "\"Employed\" means HMRC holds a PAYE payroll record for the person in that year. Self-employment is not in PAYE, so a refugee working for themselves counts as not employed. The Home Office notes that people without a PAYE record may include those unable to work through disability or long-term illness.",
      `Many refugees in payroll work had no regular pattern of hours, as reported by employers: ${pct(hoursFirst.noRegularPatternPct.value)} in the year of the grant and ${pct(hoursLast.noRegularPatternPct.value)} ${last} years on. Earnings are for the year. A year in which someone started work part way through would therefore read low; that is this site's reading of the measure, not a statement by the Home Office.`,
      "The Home Office suppressed counts under 10, rounded the rest to the nearest 5 and computed percentages and medians from the rounded counts, with earnings rounded to the nearest £1,000. Later years rest on fewer people: only refugees granted status in 2015 can be followed for eight years.",
      "The Home Office's own page sets these rates beside the ONS Labour Market Statistics rate for everyone aged 16 to 64, which it gives as between 73% and 74% over the period. That is a different source measured a different way (a survey, which counts self-employment), so the two are a comparison, not one series.",
      "The release is Official Statistics in Development, the Home Office's label for new statistics still being tested with users."
    ],
    questions: [
      {
        question: "Can asylum seekers work while they wait for a decision?",
        answer:
          "These figures do not answer that: they cover only people who have already been granted refugee status or resettled. People waiting for an asylum decision are not in them."
      },
      {
        question: "Why is the rate so much lower for resettled refugees?",
        answer: `The tables show the gap (${pct(lastResettled.employedPct.value)} against ${pct(lastAsylum.employedPct.value)} after ${last} years) but not its causes. The resettled figure at ${last} years rests on ${fmtInt(behind(lastResettled))} people, against ${fmtInt(behind(lastAsylum))} on the asylum route, so it is the less sturdy of the two. Resettlement schemes select people for need and vulnerability, which the Home Office notes when it compares the two groups.`
      },
      {
        question: "Does this show what refugees pay in tax?",
        answer:
          "No. The tables give employment, hours and earnings bands, not tax paid. Any tax figure built on them would be an estimate, and this site does not publish one."
      }
    ],
    relatedFindings: ["true-cost-of-asylum"],
    relatedExplainers: ["uk-asylum-grant-rate", "how-many-asylum-seekers-are-in-the-uk"],
    relatedPages: [
      { href: "/national/", label: "The national picture" },
      { href: "/sources/", label: "Sources" }
    ]
  };
}

export function refugeeExplainers(): Explainer[] {
  return [refugeeEmploymentExplainer()];
}
