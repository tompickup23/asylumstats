/**
 * Three explainers on work and illegal working: whether people seeking asylum may work,
 * illegal working visits and arrests, and the civil penalty for employers.
 *
 * Rules and prose figures come from official-figures.ts; counts come from the illegal
 * working enforcement mart through src/lib/illegal-working.ts, so a refresh moves them.
 *
 * Two rules shape every line here. The Home Office does not publish the immigration status
 * of anyone arrested or of the workers behind a penalty, so no sentence links an arrest or a
 * penalty to people seeking asylum. And penalties issued (gross, CP_02) and debt collected
 * (cash, a written answer) are two bases: shown side by side, both named, never divided.
 */
import { fmtInt, formatLongDate } from "../headline-figures";
import {
  ANNUAL_REPORT_ILLEGAL_WORKING_2025,
  ILLEGAL_WORKING_MAXIMUM_PENALTY,
  ILLEGAL_WORKING_OFFENCE,
  ILLEGAL_WORKING_PENALTY_LEVELS,
  NAMING_RULE,
  PENALTY_DEBT_COLLECTED,
  PERMISSION_TO_WORK,
  PERMISSION_TO_WORK_COUNT_SEARCH,
  SECTION_48_COMMENCEMENT,
  SUPPORT_RATES,
  gbp
} from "../official-figures";
import { gbpMillion, issuedBesideCollected, loadEnforcement, quarterLabel, type BreakdownRow } from "../illegal-working";
import type { Explainer } from "./types";

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Explainer data missing: ${what}`);
  return value;
}

/** "January to June 2026" -> "Jan to Jun 2026", short enough for a chart axis. */
const shortHalf = (period: string) => period.replace("January to June", "Jan to Jun").replace("July to December", "Jul to Dec");

/** A list read as prose: "a, b and c". */
const listOf = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

const S48 = `From ${SECTION_48_COMMENCEMENT.dateLabel}, section 48 of the Border Security, Asylum and Immigration Act 2025 extended the illegal working rules beyond contracts of employment to other working arrangements.`;

function canAsylumSeekersWork(): Explainer {
  const ptw = PERMISSION_TO_WORK;
  const standard = gbp(SUPPORT_RATES.standard.value);
  const catered = gbp(SUPPORT_RATES.catered.value);
  const searched = PERMISSION_TO_WORK_COUNT_SEARCH.publications;
  return {
    slug: "can-asylum-seekers-work",
    topic: "work",
    question: "Can asylum seekers work in the UK?",
    seoTitle: `Can asylum seekers work in the UK? Only after ${ptw.waitMonths} months`,
    seoDescription: `Only after waiting ${ptw.waitMonths} months for a decision, and since ${ptw.changedLabel} only in degree-level jobs. Meanwhile support is ${standard} a week.`,
    figure: `${ptw.waitMonths} months`,
    figureLabel: "waiting for a first decision before an asylum seeker can apply for permission to work",
    answer:
      `Not usually. People seeking asylum can apply for permission to work only after waiting ${ptw.waitMonths} months for a first decision, where the delay is not their fault. ` +
      `For applications from ${ptw.changedLabel}, the jobs allowed are those on Appendix Skilled Occupations at degree level (RQF 6) or above, with no self-employment. ` +
      `Meanwhile, asylum support is ${standard} a week, or ${catered} where meals are provided.`,
    asAt: ptw.changed,
    asAtLabel: `the rules in force since ${ptw.changedLabel}`,
    published: ptw.published,
    leadQuestions: [
      {
        question: "What jobs can asylum seekers do?",
        answer:
          `For applications made on or after ${ptw.changedLabel}, only jobs that are on the Home Office's Appendix Skilled Occupations list, and skilled to RQF level 6 or above on the Skilled Worker route, when the offer is accepted. ` +
          `Earlier applications were held to ${ptw.ruleBefore}. Self-employment and setting up a business are not allowed. Volunteering for a charity or a public sector organisation is allowed at any stage without permission.`
      },
      {
        question: "Why are asylum seekers not allowed to work?",
        answer:
          `The Home Office's caseworker guidance says the restriction is meant to "${ptw.policyQuote}". ` +
          "It also says the aim is to discourage people who do not need protection from claiming asylum to get work they could not otherwise get, to prevent illegal migration for economic reasons, and to protect the asylum system so that protection can be given more quickly. " +
          "People who would otherwise be destitute are given accommodation and a weekly allowance instead."
      }
    ],
    sources: [
      { label: ptw.rulesSource, url: ptw.rulesUrl },
      { label: ptw.guidanceSource, url: ptw.guidanceUrl },
      { label: SUPPORT_RATES.standard.source, url: SUPPORT_RATES.standard.url },
      { label: SUPPORT_RATES.catered.source, url: SUPPORT_RATES.catered.url },
      ...searched.map((pub) => ({ label: pub.label, url: pub.url }))
    ],
    keyFigures: [
      { label: "Wait before applying for permission to work", value: `${ptw.waitMonths} months`, note: "with no first decision, through no fault of the applicant" },
      { label: `Jobs allowed, applications from ${ptw.changedLabel}`, value: "RQF 6 and above", note: "on Appendix Skilled Occupations" },
      { label: "Standard asylum support", value: standard, note: "a week, per person" },
      { label: "Where meals are provided", value: catered, note: "a week, per person" },
      { label: "Asylum seekers granted permission to work", value: "Not published", note: "we found no count in the Home Office's statistics" }
    ],
    table: {
      title: "Which jobs, by date of application",
      caption: `The rule changed on ${ptw.changedLabel} (Statement of Changes ${ptw.statementOfChanges}). The caseworker guidance gives the date of the application, not the date of the decision, as the dividing line.`,
      columns: ["Application made", "Jobs allowed", "Self-employment"],
      rows: [
        [`On or after ${ptw.changedLabel}`, "Appendix Skilled Occupations, RQF level 6 or above", "Not allowed"],
        [`Before ${ptw.changedLabel}`, "Jobs on the Immigration Salary List", "Not allowed"]
      ],
      source: ptw.guidanceSource,
      sourceUrl: ptw.guidanceUrl
    },
    basis: [
      "Permission to work is set by paragraphs 360 to 360E of Part 11B of the Immigration Rules. A person may apply if there has been no first decision on their claim within a year of it being recorded, and the Home Office considers the application only if it judges the delay is not the applicant's fault. The same applies to fresh asylum submissions waiting more than a year. Permission ends when the claim is finally decided and any appeal rights are used up.",
      `We found no published count of asylum seekers granted permission to work. We looked, on ${formatLongDate(PERMISSION_TO_WORK_COUNT_SEARCH.checked)}, in the Home Office's migration transparency data (July to September 2026) and its immigration system statistics data tables (year ending September 2026), and found none in either.`,
      `Asylum support is for people who would otherwise be destitute. The standard allowance is ${standard} a week per person; people in full-board accommodation, such as hotels, get ${catered}. People granted refugee status can work in any job.`
    ],
    questions: [
      {
        question: "How many asylum seekers have permission to work?",
        answer: "No figure is published that we could find. The Home Office's quarterly statistics and transparency data count claims, decisions and people on support, but not grants of permission to work."
      },
      {
        question: "Can asylum seekers volunteer?",
        answer: "Yes. The Home Office's guidance says people seeking asylum can volunteer at any stage, without permission to work, for a charity or a public sector organisation, as long as it is unpaid and does not amount to being an employee or a worker."
      },
      {
        question: "Can refugees work in the UK?",
        answer: "Yes. Once someone is granted refugee status or another form of leave, they can work in any job, as the Home Office's guidance puts it, with unrestricted access to the labour market."
      }
    ],
    relatedFindings: [],
    relatedExplainers: ["how-much-do-asylum-seekers-get-a-week", "do-refugees-work-in-the-uk", "how-many-asylum-seekers-are-waiting-for-a-decision", "illegal-working-fine"],
    relatedPages: [{ href: "/illegal-working/", label: "Illegal working: what the Home Office publishes, and what it does not" }, { href: "/explained/", label: "Every question we answer" }]
  };
}

/** Rows by name, in the order given, with the value for one column. */
const column = (rows: BreakdownRow[], index: number) => (name: string) => must(rows.find((row) => row.name === name)?.values[index], name);

function illegalWorkingArrests(): Explainer {
  const { activity, regionYears, disagreements } = loadEnforcement();
  const latest = must(activity.halfYears.at(-1), "latest half-year");
  const latestYear = Number(latest.periodEnd.slice(0, 4)) - (latest.periodEnd.endsWith("12-31") ? 0 : 1);
  const yearHalves = activity.halfYears.filter((h) => h.periodStart.startsWith(String(latestYear)));
  if (yearHalves.length !== 2) throw new Error(`Half-year series lacks both halves of ${latestYear}`);
  const year = { visits: yearHalves[0].visits + yearHalves[1].visits, arrests: yearHalves[0].arrests + yearHalves[1].arrests };
  const source = activity.source;
  const published = formatLongDate(source.published);

  // The published disagreement for that year: the regional note against the later figures.
  const clash = disagreements.filter((d) => d.year === latestYear);
  const regional = (measure: "visits" | "arrests") => clash.find((d) => d.measure === measure)?.values.find((v) => v.source === "regionYears")?.value;
  const otherYears = [...new Set(disagreements.filter((d) => d.year !== latestYear).map((d) => d.year))];

  const regions = activity.regions;
  const latestIndex = regions.periods.length - 1;
  const [before, now] = regions.periods;
  const arrestsNow = column(regions.arrests, latestIndex);
  const visitsNow = column(regions.visits, latestIndex);
  const order = [
    ...regions.arrests.filter((r) => r.level === "region").sort((a, b) => (b.values[latestIndex] ?? 0) - (a.values[latestIndex] ?? 0)),
    ...regions.arrests.filter((r) => r.level === "country" && r.name !== "England")
  ].map((r) => r.name);
  const topRegion = must(order[0], "region with most arrests");
  const sectorRows = activity.sectors.arrests.filter((r) => r.level === "sector" && r.name !== "All others");
  const topSectors = [...sectorRows].sort((a, b) => (b.values[latestIndex] ?? 0) - (a.values[latestIndex] ?? 0)).slice(0, 3);
  const url = source.url;
  const period = latest.period;

  return {
    slug: "illegal-working-arrests",
    topic: "work",
    question: "How many illegal working arrests are there?",
    seoTitle: `Illegal working arrests: ${fmtInt(latest.arrests)} in the first half of ${latest.periodEnd.slice(0, 4)}`,
    seoDescription: `${fmtInt(latest.arrests)} arrests on ${fmtInt(latest.visits)} illegal working visits, ${period}, Home Office figures. Every half-year since 2019, by region and sector.`,
    figure: fmtInt(latest.arrests),
    figureLabel: `illegal working arrests, ${period}`,
    answer:
      `Immigration Enforcement made ${fmtInt(latest.arrests)} arrests on ${fmtInt(latest.visits)} illegal working visits in ${period}, according to the Home Office. ` +
      `In ${latestYear} it made ${fmtInt(year.arrests)} arrests on ${fmtInt(year.visits)} visits. ` +
      "Visits are to businesses suspected of employing people with no right to work; the Home Office does not publish the immigration status of the people arrested.",
    asAt: latest.periodEnd,
    asAtLabel: period,
    published: source.published,
    leadQuestions: [
      {
        question: `How many illegal working arrests were there in ${latestYear}?`,
        answer:
          `${fmtInt(year.arrests)} arrests on ${fmtInt(year.visits)} visits, adding the two half-years in the Home Office's note of ${published}. ` +
          (regional("visits") !== undefined
            ? `The Home Office has published a second total for the same year: its regional note of ${formatLongDate(regionYears.source.published)} gives ${fmtInt(regional("visits"))} visits and ${fmtInt(regional("arrests"))} arrests.`
            : "")
      },
      {
        question: "Which region has the most illegal working arrests?",
        answer: `${topRegion}, with ${fmtInt(arrestsNow(topRegion))} arrests on ${fmtInt(visitsNow(topRegion))} visits in ${now.period}. The table below gives every English region and the other three nations, beside the same months a year earlier.`
      },
      {
        question: "Which sectors have the most illegal working arrests?",
        answer: `In ${now.period}: ${topSectors.map((row) => `${row.name.toLowerCase()}, ${fmtInt(row.values[latestIndex])}`).join("; ")}. Sectors are the Home Office's visit categories.`
      }
    ],
    sources: [
      { label: `Home Office, ${source.title}`, url },
      { label: `Home Office, ${regionYears.source.title}`, url: regionYears.source.url },
      { label: ANNUAL_REPORT_ILLEGAL_WORKING_2025.source, url: ANNUAL_REPORT_ILLEGAL_WORKING_2025.url }
    ],
    keyFigures: [
      { label: `Arrests, ${period}`, value: fmtInt(latest.arrests) },
      { label: `Visits, ${period}`, value: fmtInt(latest.visits) },
      { label: `Arrests, ${latestYear}`, value: fmtInt(year.arrests), note: "both half-years added" },
      { label: `Visits, ${latestYear}`, value: fmtInt(year.visits), note: "both half-years added" }
    ],
    chart: {
      title: "Illegal working arrests, by half-year",
      description: `Arrests on Immigration Enforcement illegal working visits, UK, ${activity.halfYears[0].period} to ${period}. Provisional figures from the Home Office's note of ${published}. ${S48} The figures here end before that date.`,
      points: activity.halfYears.map((h) => ({ label: shortHalf(h.period), value: h.arrests })),
      source: `Home Office, ${source.title}`,
      sourceUrl: url
    },
    moreCharts: [
      {
        title: "Illegal working visits, by half-year",
        description: `Immigration Enforcement visits to businesses suspected of employing people with no right to work, UK, ${activity.halfYears[0].period} to ${period}.`,
        points: activity.halfYears.map((h) => ({ label: shortHalf(h.period), value: h.visits })),
        source: `Home Office, ${source.title}`,
        sourceUrl: url
      }
    ],
    table: {
      title: `Visits and arrests by region, ${now.period}`,
      caption: `Each English region and the other three nations, beside ${before.period}. Regions follow where the visit took place, not which enforcement team made it.`,
      columns: ["Region or nation", `Visits, ${shortHalf(before.period)}`, `Visits, ${shortHalf(now.period)}`, `Arrests, ${shortHalf(before.period)}`, `Arrests, ${shortHalf(now.period)}`],
      rows: [...order, "United Kingdom"].map((name) => [
        name,
        fmtInt(column(regions.visits, 0)(name)),
        fmtInt(visitsNow(name)),
        fmtInt(column(regions.arrests, 0)(name)),
        fmtInt(arrestsNow(name))
      ]),
      source: `Home Office, ${source.title}`,
      sourceUrl: url
    },
    basis: [
      `Visits are Immigration Enforcement visits to businesses suspected of employing people illegally; arrests are arrests made on those visits. The Home Office calls the figures provisional, taken from live operational systems, and says they may be revised. It does not publish the nationality or immigration status of the people arrested.`,
      ...(regional("visits") !== undefined
        ? [
            `The Home Office has published two totals for ${latestYear}. Its regional note of ${formatLongDate(regionYears.source.published)} gives ${fmtInt(regional("visits"))} visits and ${fmtInt(regional("arrests"))} arrests. ` +
              `The half-years in its note of ${published} add to ${fmtInt(year.visits)} and ${fmtInt(year.arrests)}, the same as its sector note and its Annual Report and Accounts 2025 to 2026 (page 31). This page uses the later figures.` +
              (otherYears.length ? ` The two notes also differ by one or two for ${listOf(otherYears.map(String))}.` : "")
          ]
        : []),
      "Civil penalties for employers are counted separately, and are not a subset of these visits. The Home Office says a penalty in one period may follow a visit in an earlier one, and some follow referrals from other departments or data shared with HMRC rather than a visit.",
      `${S48} The maximum civil penalty for employers rose on ${formatLongDate(ILLEGAL_WORKING_MAXIMUM_PENALTY.inForce)}. Both are changes of rule, marked here so a step in the series is not read as a trend.`
    ],
    questions: [
      {
        question: "Does an arrest mean the employer was fined?",
        answer: "Not necessarily. The fine is a separate civil penalty decided later, and it can be cancelled or reduced on objection or appeal. The Home Office publishes penalties issued each quarter; see how much the fine is."
      },
      {
        question: "Where do the figures come from?",
        answer: `From notes the Home Office publishes on GOV.UK under "Returns from the UK and enforcement activity". The half-year series and the regional and sector tables are from the note of ${published}; the calendar-year regional figures are from the note of ${formatLongDate(regionYears.source.published)}.`
      }
    ],
    relatedFindings: ["illegal-working-penalties-issued-and-collected", "illegal-working-penalties-2008-2026"],
    relatedExplainers: ["illegal-working-fine", "can-asylum-seekers-work", "how-many-asylum-seekers-are-deported-from-the-uk"],
    relatedPages: [{ href: "/illegal-working/", label: "Illegal working: what the Home Office publishes, and what it does not" }, { href: "/explained/", label: "Every question we answer" }]
  };
}

function illegalWorkingFine(): Explainer {
  const { penalties } = loadEnforcement();
  const levels = ILLEGAL_WORKING_PENALTY_LEVELS;
  const max = ILLEGAL_WORKING_MAXIMUM_PENALTY;
  const latest = must(penalties.quarters.at(-1), "latest CP_02 quarter");
  const paired = issuedBesideCollected();
  const lastPaired = must(paired.rows.at(-1), "quarter with both bases");
  const sumIssued = paired.rows.reduce((total, row) => total + row.issuedGrossGbpMillion, 0);
  const firstPaired = must(paired.rows[0], "first paired quarter");
  // "January to March 2025" and "July to September 2026" -> "January 2025 to September 2026".
  const [firstMonth, , firstYear] = quarterLabel(firstPaired.quarter).split(" ");
  const window = `${firstMonth} ${firstYear} to ${quarterLabel(lastPaired.quarter).split(" to ")[1]}`;
  const cp02 = penalties.source;
  const cp02Label = `Home Office, ${cp02.title}, table ${cp02.table}`;
  const inForce = formatLongDate(max.inForce);

  return {
    slug: "illegal-working-fine",
    topic: "work",
    question: "How much is the fine for employing an illegal worker?",
    seoTitle: `Fine for employing an illegal worker: up to ${gbp(max.value)} each`,
    seoDescription: `Up to ${gbp(max.value)} per illegal worker since ${inForce}, with ${gbp(levels.firstBreach)} the starting point for a first breach. Penalties issued and collected.`,
    figure: gbp(max.value),
    figureLabel: "maximum civil penalty per illegal worker",
    answer:
      `Up to ${gbp(max.value)} per illegal worker, the maximum since ${inForce}. The Home Office starts at ${gbp(levels.firstBreach)} for a first breach and ${gbp(levels.repeatBreach)} for a repeat within ${levels.repeatWindowYears} years. ` +
      `In ${quarterLabel(latest.quarter)} it issued ${fmtInt(latest.penaltiesIssued)} penalties with a gross value of ${gbpMillion(latest.grossValueGbpMillion)}. ` +
      `It collected ${gbpMillion(lastPaired.collectedGbpMillion)} of penalty debt ${lastPaired.quarter === latest.quarter ? "in the same quarter" : `in ${quarterLabel(lastPaired.quarter)}`}, from penalties of any year.`,
    asAt: latest.periodEnd,
    asAtLabel: quarterLabel(latest.quarter),
    published: cp02.published,
    nextUpdate: loadEnforcement().nextEdition ? { date: loadEnforcement().nextEdition!, label: "Home Office migration transparency data, next edition" } : undefined,
    leadQuestions: [
      {
        question: "Is a civil penalty a criminal offence?",
        answer:
          "No. A civil penalty is a fine the Home Office imposes on an employer who cannot show it made the prescribed right to work checks; there is no prosecution, and the employer can object and appeal. " +
          `Knowingly employing someone with no right to work, or having reasonable cause to believe it, is a separate criminal offence under ${ILLEGAL_WORKING_OFFENCE.section}, with up to ${ILLEGAL_WORKING_OFFENCE.maxYears} years in prison and ${ILLEGAL_WORKING_OFFENCE.fine}.`
      },
      {
        question: "What is classed as illegal working?",
        answer:
          "Under section 15 of the Immigration, Asylum and Nationality Act 2006, employing an adult subject to immigration control who has no permission to be in the UK, whose permission is invalid or has ended, or whose permission does not allow that work. " +
          `${S48} An employer who carried out the prescribed checks has a statutory excuse and does not pay.`
      }
    ],
    sources: [
      { label: max.source, url: max.url },
      { label: levels.source, url: levels.landing },
      { label: cp02Label, url: cp02.url },
      { label: PENALTY_DEBT_COLLECTED.source, url: PENALTY_DEBT_COLLECTED.url },
      { label: ILLEGAL_WORKING_OFFENCE.source, url: ILLEGAL_WORKING_OFFENCE.url },
      { label: "Immigration, Asylum and Nationality Act 2006, section 15", url: "https://www.legislation.gov.uk/ukpga/2006/13/section/15" },
      { label: SECTION_48_COMMENCEMENT.source, url: SECTION_48_COMMENCEMENT.url },
      { label: NAMING_RULE.source, url: NAMING_RULE.url }
    ],
    keyFigures: [
      { label: "Maximum per illegal worker", value: gbp(max.value), note: `since ${inForce}, up from ${gbp(max.previous)}` },
      { label: "Starting point, first breach", value: gbp(levels.firstBreach), note: `per worker, up from ${gbp(levels.previousFirstBreach)}` },
      { label: "Starting point, repeat breach", value: gbp(levels.repeatBreach), note: `per worker, within ${levels.repeatWindowYears} years` },
      { label: `Penalties issued, ${quarterLabel(latest.quarter)}`, value: fmtInt(latest.penaltiesIssued), note: `gross value ${gbpMillion(latest.grossValueGbpMillion)}, ${cp02.table}` },
      { label: `Gross value issued, ${window}`, value: gbpMillion(sumIssued), note: `${paired.rows.length} quarters of ${cp02.table} added; published statistic` },
      { label: `Penalty debt collected, ${window}`, value: gbpMillion(PENALTY_DEBT_COLLECTED.statedTotal), note: "the written answer's own total; cash received, for penalties of any year" }
    ],
    chart: {
      title: "Illegal working civil penalties issued, by quarter",
      description: `Civil penalty notices served on employers, UK, ${penalties.quarters[0].quarter} to ${latest.quarter}. One penalty can cover several workers. The penalty levels rose for breaches from ${inForce}, so counts and values either side of that date were set under different rules.`,
      points: penalties.quarters.map((q) => ({ label: q.quarter, value: q.penaltiesIssued })),
      source: cp02Label,
      sourceUrl: cp02.url
    },
    moreCharts: [
      {
        title: "Gross value of penalties issued, by quarter (£ million)",
        description: `The value of penalties at the point of issue, before objections, appeals and the faster payment discount, ${penalties.quarters[0].quarter} to ${latest.quarter}. Higher penalty levels apply to breaches from ${inForce}. This is not money received.`,
        points: penalties.quarters.map((q) => ({ label: q.quarter, value: q.grossValueGbpMillion })),
        source: cp02Label,
        sourceUrl: cp02.url
      }
    ],
    table: {
      title: "Penalties issued beside penalty debt collected, by quarter",
      caption:
        `Two different measures, from two sources, side by side. Issued is the gross value of penalties served in the quarter (${cp02.table}). Collected is cash received in the quarter (written answer UIN 48370), which can be for penalties issued in earlier years. ` +
        "Dividing one by the other would not give a collection rate, so this page does not.",
      columns: ["Quarter", "Penalties issued", "Gross value issued", "Debt collected"],
      rows: [...paired.rows].reverse().map((row) => [quarterLabel(row.quarter), fmtInt(row.issuedCount), gbpMillion(row.issuedGrossGbpMillion), gbpMillion(row.collectedGbpMillion)]),
      source: `${cp02Label}; ${PENALTY_DEBT_COLLECTED.source}`,
      sourceUrl: cp02.url
    },
    basis: [
      `Penalties issued counts civil penalty notices served on employers in each quarter. The value is gross: the Home Office says it is subject to adjustment after objections and appeals, and may be cut by the faster payment option, which takes ${levels.fasterPaymentPct} per cent off a first penalty paid within ${levels.fasterPaymentDays} days.`,
      `Debt collected is cash the Home Office received in each quarter, from a written answer of ${formatLongDate(PENALTY_DEBT_COLLECTED.published)}. It says payments "${PENALTY_DEBT_COLLECTED.quote}", and some employers pay by instalments over several years. The two figures are shown together and never divided into a rate.`,
      `Rules changed during the series. For breaches from ${inForce} the maximum rose from ${gbp(max.previous)} to ${gbp(max.value)} per worker and the first-breach starting point from ${gbp(levels.previousFirstBreach)} to ${gbp(levels.firstBreach)}. ${S48}`,
      `Not every penalised employer is named. The Home Office's quarterly list on GOV.UK names employers who have not paid, or are not paying regularly, ${NAMING_RULE.unpaidDays} days after their objection and appeal rights are used up, and employers served with a second or further penalty once those rights are used up. The list is part of the penalties counted here, not all of them.`,
      "The Home Office does not publish the immigration status of the workers behind these penalties."
    ],
    questions: [
      {
        question: "Can the fine be reduced?",
        answer: `Yes. The code of practice cuts it where the employer reported its suspicion before the Home Office found the worker, or actively co-operated; the faster payment option takes ${levels.fasterPaymentPct} per cent off a first penalty paid within ${levels.fasterPaymentDays} days; and an objection or an appeal to the courts can cancel or reduce it.`
      },
      {
        question: "Are employers who are fined named?",
        answer: `Some are. The Home Office lists employers who have not paid ${NAMING_RULE.unpaidDays} days after their appeal rights end, or who have had a second or further penalty, on GOV.UK each quarter. Its latest list covered ${NAMING_RULE.latestListPeriod}. This site does not reproduce the names.`
      }
    ],
    relatedFindings: ["illegal-working-penalties-issued-and-collected", "illegal-working-penalties-2008-2026"],
    relatedExplainers: ["illegal-working-arrests", "can-asylum-seekers-work"],
    relatedPages: [{ href: "/illegal-working/", label: "Illegal working: what the Home Office publishes, and what it does not" }, { href: "/explained/", label: "Every question we answer" }]
  };
}

export function workExplainers(): Explainer[] {
  return [canAsylumSeekersWork(), illegalWorkingArrests(), illegalWorkingFine()];
}
