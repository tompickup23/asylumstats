/**
 * Official figures that arrive as prose rather than as a dataset: ministerial letters,
 * statutory instruments, press releases. Each one is typed in here once, with the date it
 * applies to, the date it was published, the source and its basis, and read from here by
 * every page that prints it.
 *
 * Initial values were read off primary sources on 27 Sep 2026. Later additions
 * record their own retrieval dates. Three press-reported
 * versions were wrong and are recorded so they are not reintroduced:
 *   - the catered support rate is £9.95, not £8.86 (raised 2 June 2025);
 *   - the Home Office's £144 hotel figure, repeated undated in its 30 June 2026 press
 *     release, is the end of June 2025 cost, from a letter of 8 October 2025;
 *   - there is no official count of 160 hotels at the end of June 2026. "Less than 160"
 *     is dated 12 August 2026;
 *   - "around 140" hotels was said on 19 November 2026 without a date; a written answer
 *     of 23 November (UIN 41698) dated it to 19 November. It comes only from the Home
 *     Office and its ministers. No independent body has published a hotel count.
 *
 * Basis rule (see CLAUDE.md): these may be set beside the quarterly statistics with both
 * named, never summed with them or drawn as one series.
 */

export interface OfficialFigure {
  value: number;
  /** What the figure is, in a phrase a reader can check against the source. */
  label: string;
  /** The date or period the figure describes, as the source states it. */
  appliesTo: string;
  /** ISO date the source was published. */
  published: string;
  source: string;
  url: string;
}

const HAC_LETTER_AUG_2026 = {
  source: "Anna Turley MP, letter to the Home Affairs Committee, 26 August 2026",
  url: "https://committees.parliament.uk/publications/55072/documents/305271/default/",
  published: "2026-09-17"
};
const HAC_LETTER_OCT_2025 = {
  source: "Alex Norris MP, letter to the Home Affairs Committee, 8 October 2025",
  url: "https://committees.parliament.uk/publications/49663/documents/265736/default/",
  published: "2025-10-14"
};

/**
 * Cost per person per night. The August 2026 letter (page 2) gives the April 2026 rates
 * "inclusive of VAT and based on latest 3-month averages" and calls the £199 figure
 * "contingency accommodation"; written answer UIN 41698 (HOTEL_COST_2026_RESTATED) gives
 * the same £199 for hotels. The October 2025 letter (page 11) gives the end of June 2025
 * rates for "Contingency hotels" and does not say whether they include VAT.
 */
export const COST_PER_NIGHT = {
  hotel2026: { value: 199, label: "Contingency hotel, per person per night", appliesTo: "April 2026", ...HAC_LETTER_AUG_2026 },
  hotelPerBed2026: { value: 95, label: "Contingency hotel, per bed per night", appliesTo: "April 2026", ...HAC_LETTER_AUG_2026 },
  dispersal2026: { value: 25, label: "Dispersal housing, per person per night", appliesTo: "April 2026", ...HAC_LETTER_AUG_2026 },
  hotel2025: { value: 144.98, label: "Contingency hotel, per person per night", appliesTo: "end of June 2025", ...HAC_LETTER_OCT_2025 },
  dispersal2025: { value: 23.25, label: "Dispersal housing, per person per night", appliesTo: "end of June 2025", ...HAC_LETTER_OCT_2025 },
  wethersfield2025: { value: 132, label: "Wethersfield, per person per night", appliesTo: "end of June 2025", ...HAC_LETTER_OCT_2025 }
} satisfies Record<string, OfficialFigure>;

/**
 * The £199 restated, for hotels, in a written answer read from the Parliament written
 * questions API on 13 December 2026. Home Office again, so a restatement, not corroboration.
 */
export const HOTEL_COST_2026_RESTATED = {
  source: "Anna Turley MP, written answer UIN 41698, answered 23 November 2026",
  url: "https://questions-statements.parliament.uk/written-questions/detail/2026-11-10/41698",
  published: "2026-11-23",
  quote: "As we close hotels, average daily costs have risen to £199 per person per night as a result of low utilisation."
};

/** The reason the April 2026 letter gives for the per-person rise, verbatim. */
export const HOTEL_COST_RISE_REASON =
  "As occupancy falls ahead of full site closure, the department continues to incur costs for some unoccupied rooms";

const SUPPORT_PAGE = {
  source: "GOV.UK, Asylum support: what you'll get",
  url: "https://www.gov.uk/asylum-support/what-youll-get",
  published: "2026-09-09"
};

/** Weekly asylum support, per person. */
export const SUPPORT_RATES = {
  standard: {
    value: 49.18,
    label: "Standard weekly allowance, per person",
    appliesTo: "since 15 January 2024 (SI 2023/1372)",
    ...SUPPORT_PAGE
  },
  catered: {
    value: 9.95,
    label: "Full-board accommodation, per person",
    appliesTo: "since 2 June 2025, up from £8.86",
    source: "Home Office, 2024 asylum support rate review",
    url: "https://www.gov.uk/government/publications/report-on-review-of-cash-allowance-paid-to-asylum-seekers",
    published: "2025-11-13"
  },
  pregnant: { value: 5.25, label: "Extra weekly payment, pregnant", appliesTo: "since 15 January 2024", ...SUPPORT_PAGE },
  underOne: { value: 9.5, label: "Extra weekly payment, baby under 1", appliesTo: "since 15 January 2024", ...SUPPORT_PAGE },
  oneToThree: { value: 5.25, label: "Extra weekly payment, child aged 1 to 3", appliesTo: "since 15 January 2024", ...SUPPORT_PAGE },
  maternity: { value: 300, label: "One-off maternity payment", appliesTo: "since 15 January 2024", ...SUPPORT_PAGE }
} satisfies Record<string, OfficialFigure>;

/**
 * What was paid before the standard rate became £49.18 on 15 January 2024. The regulations
 * said £40.85 (SI 2022/78), but the Home Office paid more by interim policy decision: £45.00
 * from 21 December 2022 and £47.39 from 17 July 2023. Read on 13 December 2026 from the
 * Explanatory Memorandum to SI 2023/1372, paragraph 7.5 (pages 2 to 3); the Home Office's
 * 2023 rate review says "increased from £47.39 to £49.18". Independent corroboration:
 * Migration Observatory, "Deprivation and the no recourse to public funds (NRPF) condition",
 * 15 November 2023, page 4 ("£47.39 per week").
 */
export const SUPPORT_RATE_BEFORE_2024 = {
  value: 47.39,
  statutory: 40.85,
  label: "Standard weekly allowance paid, per person",
  appliesTo: "17 July 2023 to 14 January 2024",
  paidFrom: "17 July 2023",
  source: "Explanatory Memorandum to the Asylum Support (Amendment) Regulations 2023 (SI 2023/1372), paragraph 7.5",
  url: "https://www.legislation.gov.uk/uksi/2023/1372/pdfs/uksiem_20231372_en_001.pdf",
  published: "2023-12-11"
} satisfies OfficialFigure & Record<string, string | number>;

/**
 * Home Office funding instructions, read on GOV.UK on 25 October 2026.
 * Schedule 1 paragraphs 1.2 to 1.4, verbatim below. Crown copyright, reused
 * under the Open Government Licence v3.0. URLs are in ASYLUM_DISPERSAL_GRANT.
 *
 * 2025 to 2026:
 * 1.2. This payment is intended to recognise the existing contribution and longstanding support from local authorities. Each Recipient accommodating Asylum Seekers determined by a report run by the Authority on 30 March 2025 will receive a £1200 payment per Asylum Seeker in all accommodation types across Dispersal Accommodation (DA), Overflow Dispersal Accommodation (ODA), Initial Accommodation (IA), and Contingency Accommodation (CA). This Funding will be paid by 30 June 2025.
 * 1.3. A payment of £100 per Month, for each additional occupied bed space between 01 April 2025 and 31 March 2026 (should occupancy increase above the 31 March 2025 figure).
 * 1.4. This Funding is payable for all Asylum Accommodation types (DA, ODA, IA, CA, Medium Sites and in LA-led asylum accommodation through pilots). For Medium Sites and LA-led accommodation, payments will be calculated for additional bedspaces over the occupancy figure of zero. Funding eligibility will be assessed Monthly, and the Funding will be paid quarterly in arrears throughout the Financial Year.
 *
 * 2026 to 2027:
 * 1.2 This payment is intended to recognise the existing contribution and longstanding support from local authorities. Each Recipient accommodating Asylum Seekers determined by a report run by the Authority on 30 March 2026 will receive a £1200 payment per Asylum Seeker in all accommodation types across Dispersal Accommodation (DA), Overflow Dispersal Accommodation (ODA), Initial Accommodation (IA), and Contingency Accommodation (CA). This Funding will be paid by 30 June 2026.
 * 1.3 A payment of £100 per Month, for each additional occupied bed space between 01 April 2026 and 31 March 2027 (should occupancy increase above the 30 March 2026 figure).
 * 1.4 This Funding is payable for all Asylum Accommodation types (DA, ODA, IA, CA). Funding eligibility will be assessed Monthly, and the Funding will be paid quarterly in arrears throughout the Financial Year.
 *
 * The older instruction has conflicting 30/31 March baseline wording. Do not
 * resolve that by guessing. The current instruction uses 30 March throughout.
 * Definition 1.2 excludes Large Sites CA; clause 3.2 covers England, Scotland
 * and Wales. Current quarterly stocks cannot establish the actual grant paid.
 */
export const ASYLUM_DISPERSAL_GRANT = {
  value: 1200,
  label: "Annual grant per eligible person at the baseline",
  appliesTo: "2026 to 2027",
  baselineDate: "2026-03-30",
  published: "2026-03-31",
  retrieved: "2026-10-25",
  additionalBedMonthly: 100,
  source: "Home Office, Asylum Dispersal Grant funding instruction, Schedule 1 paragraphs 1.2 to 1.4",
  url: "https://www.gov.uk/government/publications/asylum-dispersal-grant-funding-instruction/funding-instruction-for-local-authorities-asylum-dispersal-grant-2026-2027-accessible-version",
  previousUrl: "https://www.gov.uk/government/publications/asylum-dispersal-grant-funding-instruction/funding-instruction-for-local-authorities-asylum-grant-2025-2026",
  previousIssued: "2025-03-31",
  previousPageUpdated: "2026-03-31",
  licence: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
} satisfies OfficialFigure & Record<string, string | number>;

/** A later statement of the same figure, kept so a reader can trace it. */
export interface Restatement {
  source: string;
  url: string;
  /** ISO date of the restatement. */
  published: string;
  /** The words used, verbatim. */
  quote: string;
}

export interface HotelSiteCount extends OfficialFigure {
  /** "over", "fewer than", "around" or empty, as the source words it. */
  qualifier: string;
  /** Who said it, as the explainer attributes it. */
  saidBy: string;
  /**
   * True only where the source, or a later statement recorded in `asAtSource`, names the
   * date the count applies to. Where neither does, `appliesTo` is the day the figure was
   * said, and the explainer says so.
   */
  asAtGiven: boolean;
  /**
   * The later statement that dated the count, where the original source did not. It is
   * also listed in `restatedBy`, so the explainer links it.
   */
  asAtSource?: Restatement;
  /** The source's own words for the figure, where read and recorded. */
  quote?: string;
  /**
   * Later statements of the same figure. All from the Home Office or its ministers, so
   * none of them is independent corroboration.
   */
  restatedBy?: Restatement[];
}

/**
 * Hotels in use: sites, not people. The Home Office publishes no series of hotel counts,
 * so each row is a separate statement with its own source, oldest first.
 */
/**
 * The news story of 19 November 2026 gave "around 140" with no date. This written answer,
 * four days later, dated it. Read from the Parliament written questions API on
 * 12 December 2026.
 */
const HOTELS_140_DATED: Restatement = {
  source: "Home Office, written answer UIN 41698, answered 23 November 2026",
  url: "https://questions-statements.parliament.uk/written-questions/detail/2026-11-10/41698",
  published: "2026-11-23",
  quote: "As of the 19 November, there are around 140 hotels in use."
};

export const HOTEL_SITE_COUNTS: HotelSiteCount[] = [
  {
    value: 400,
    qualifier: "over",
    label: "Hotels in use at the peak",
    appliesTo: "summer 2023",
    saidBy: "the Government",
    asAtGiven: true,
    source: "Government response to the Home Affairs Committee, HC 1642",
    url: "https://committees.parliament.uk/publications/51202/documents/284170/default/",
    published: "2026-01-22"
  },
  {
    value: 200,
    qualifier: "fewer than",
    label: "Hotels in use",
    appliesTo: "17 November 2025",
    saidBy: "the Home Secretary",
    asAtGiven: false,
    source: "Home Secretary, House of Commons, 17 November 2025",
    url: "https://hansard.parliament.uk/commons/2025-11-17/debates/527CB714-58DE-4B8E-8CFD-3C166FFE0D9D/ChannelCrossings",
    published: "2025-11-17"
  },
  {
    value: 197,
    qualifier: "",
    label: "Hotels in use",
    appliesTo: "5 January 2026",
    saidBy: "the Government",
    asAtGiven: true,
    source: "Government response to the Home Affairs Committee, HC 1642",
    url: "https://committees.parliament.uk/publications/51202/documents/284170/default/",
    published: "2026-01-22"
  },
  {
    value: 160,
    qualifier: "fewer than",
    label: "Hotels in use",
    appliesTo: "12 August 2026",
    saidBy: "the Home Office",
    asAtGiven: false,
    quote: "meaning less than 160 now remain in use",
    source: "Home Office, 13 asylum hotels exited and returned to local communities",
    url: "https://www.gov.uk/government/news/13-asylum-hotels-exited-and-returned-to-local-communities",
    published: "2026-08-12",
    restatedBy: [
      {
        source: "Anna Turley MP, House of Commons, 16 November 2026",
        url: "https://hansard.parliament.uk/commons/2026-11-16/debates/481B46BC-52A2-4A98-B45D-A1F3C527BBFB/MODBicesterAsylumAccommodation",
        published: "2026-11-16",
        quote: "fewer than 160 hotels in operation today"
      }
    ]
  },
  {
    value: 140,
    qualifier: "around",
    label: "Hotels in use",
    appliesTo: "19 November 2026",
    saidBy: "the Home Office",
    asAtGiven: true,
    asAtSource: HOTELS_140_DATED,
    quote: "a total of 52 hotels have closed so far this year, leaving around 140 open",
    source: "Home Office, More asylum hotels closed as reforms ease pressure on communities",
    url: "https://www.gov.uk/government/news/more-asylum-hotels-closed-as-reforms-ease-pressure-on-communities",
    published: "2026-11-19",
    restatedBy: [
      HOTELS_140_DATED,
      {
        source: "Home Office, How the government has gripped the migration system in 6 charts",
        url: "https://www.gov.uk/government/news/how-the-government-has-gripped-the-migration-system-in-6-charts",
        published: "2026-11-26",
        quote: "closed around 70 asylum hotels, leaving around 140 in use"
      },
      {
        source: "Anna Turley MP, oral answer, House of Commons, 7 December 2026",
        url: "https://hansard.parliament.uk/commons/2026-12-07/debates/3DADFA47-8B67-4A62-9C26-A893DD4910EB/AsylumHotels",
        published: "2026-12-07",
        quote: "around 140 hotels are still in use"
      },
      {
        source: "Anna Turley MP, written answer UIN 49570, 11 December 2026",
        url: "https://questions-statements.parliament.uk/written-questions/detail/2026-12-03/49570",
        published: "2026-12-11",
        quote: "In total, there are around 140 hotels in use."
      }
    ]
  }
];

/** Hotels closed in 2026, by the month the Home Office announced the exits. */
export const HOTEL_EXITS_2026 = { april: 11, june: 20, august: 13, november: 8 };

/** The Home Office's own running total of 2026 closures, to check the months against. */
export const HOTEL_EXITS_2026_STATED = {
  value: 52,
  quote: "a total of 52 hotels have closed so far this year",
  source: "Home Office, More asylum hotels closed as reforms ease pressure on communities",
  url: "https://www.gov.uk/government/news/more-asylum-hotels-closed-as-reforms-ease-pressure-on-communities",
  published: "2026-11-19"
};

/**
 * Large sites. Occupancy is from the year ending September 2026 statistics release,
 * "How many people are in the UK asylum system?", section 3, published 26 November 2026.
 * Read on 13 Dec 2026 from the GOV.UK content API copy of that page:
 *
 *   "At the end of September 2026, 728 people were in Wethersfield, Braintree, and 467
 *   people were in Crowborough Training Camp, Wealden."
 *
 * The year ending June 2026 edition gave 744 and 418 at the end of June 2026. Both are
 * counts of people accommodated on the site at the quarter end, not bedspaces.
 *
 * This does NOT refresh itself: update it from the same section of each quarterly
 * release. occupancyUrl is the source for these site figures only. The hotel population
 * series links to its own release through asylumSupportReleaseUrl() in explainers/cost.ts.
 */
export const LARGE_SITES = {
  occupancyDate: "30 September 2026",
  occupancySource: "Home Office, immigration system statistics, year ending September 2026, section 3",
  occupancyPublished: "2026-11-26",
  occupancyUrl:
    "https://www.gov.uk/government/statistics/immigration-system-statistics-year-ending-september-2026/how-many-people-are-in-the-uk-asylum-system",
  wethersfield: {
    people: 728,
    bedspaces: 1245,
    factsheet: "https://www.gov.uk/government/publications/asylum-accommodation-at-military-sites-factsheets/wethersfield-essex-factsheet"
  },
  crowborough: {
    people: 467,
    capacity: 540,
    opened: "22 January 2026",
    factsheet:
      "https://www.gov.uk/government/publications/asylum-accommodation-at-military-sites-factsheets/crowborough-training-camp-east-sussex-factsheet"
  },
  proposedCapacity: 3750
};

/** The flat-rate support charge in the Immigration and Asylum Bill 2026. */
export const SUPPORT_CHARGE = {
  value: 10000,
  pressRelease: "https://www.gov.uk/government/news/asylum-seekers-will-pay-towards-costs-of-accommodation",
  pressReleaseDate: "2026-06-30",
  impactAssessment: "https://www.gov.uk/government/publications/immigration-and-asylum-bill-2026-impact-assessment",
  bill: "https://bills.parliament.uk/bills/4254"
};

/**
 * Asylum-related returns: the Home Office count of returns where there had been an asylum
 * claim or further submission at some stage before the return. Enforced and voluntary
 * only, as in the Home Office's own headline; port returns are left out.
 *
 * Read on 2 Dec 2026 from section 6 of the release chapter ("there were 13,039
 * asylum-related returns") and checked against the detailed returns datasets, table
 * Data_Ret_D05, summed for 2025 Q4 to 2026 Q3 (4,210 enforced and 8,829 voluntary).
 *
 * The series is not in the route marts, so this does NOT refresh itself. `periodEnd`
 * lets a page tell when the quarterly marts have moved on, and stop leading with it.
 * Replace with a mart series read from Data_Ret_D05 when the routes transform carries it.
 */
export const ASYLUM_RELATED_RETURNS = {
  value: 13039,
  enforced: 4210,
  voluntary: 8829,
  label: "Asylum-related returns from the UK, enforced and voluntary",
  appliesTo: "the year ending September 2026",
  periodEnd: "2026-09-30",
  published: "2026-11-26",
  source:
    "Home Office, Immigration system statistics, year ending September 2026: How many people are returned from the UK?, section 6; detailed returns datasets, table Ret_D05",
  url: "https://www.gov.uk/government/statistics/immigration-system-statistics-year-ending-september-2026/how-many-people-are-returned-from-the-uk"
};

/**
 * UK-France returns agreement, 6 August 2025 to 30 June 2026.
 *
 * The extension ran to 1 October 2026 and was not renewed. Home Office written answer
 * HL4426, answered 3 November 2026: "The UK-France Treaty has ended and there are no
 * current plans for the scheme to resume once operational activity has concluded."
 * Written answer 32156 (19 October 2026) gives "Over 1,500" returned over the whole
 * pilot: rounded and undated, so it is not held here as a figure.
 */
export const UK_FRANCE = {
  returned: 1087,
  transferredToUk: 1117,
  periodStart: "2025-08-06",
  periodEnd: "2026-06-30",
  returnsByMonth: [
    ["Sep 2025", 17], ["Oct 2025", 58], ["Nov 2025", 78], ["Dec 2025", 64], ["Jan 2026", 88],
    ["Feb 2026", 49], ["Mar 2026", 109], ["Apr 2026", 142], ["May 2026", 218], ["Jun 2026", 264]
  ] as Array<[string, number]>,
  source: "Home Office, transfers into and returns from the UK under the UK-France agreement",
  url: "https://www.gov.uk/government/publications/the-border-security-commanders-annual-report-data/transfers-into-and-returns-from-the-united-kingdom-under-the-uk-france-agreement-on-the-prevention-of-dangerous-journeys-between-6-august-2025-and-30",
  published: "2026-07-16",
  extensionEnds: "1 October 2026",
  ended: true,
  endedSource: "Home Office, written answer HL4426, answered 3 November 2026",
  endedUrl: "https://questions-statements.parliament.uk/written-questions/detail/2026-10-22/HL4426",
  extensionUrl:
    "https://www.gov.uk/government/publications/ukfrance-exchange-of-letters-amending-and-extending-the-agreement-on-the-prevention-of-dangerous-journeys-ts-no252026"
};

/**
 * What the small boats arrivals count includes and leaves out, in the Home Office's words.
 *
 * Copied character for character from the "About the data" section of the GOV.UK page,
 * read on 18 November 2026 (the page said "Updated 18 November 2026"). The time series
 * file's Notes sheet (edition of 25 September 2026, note 4) gives the first, second and
 * fourth exclusions in the same words; the third, people stopped in France, is on the
 * page only. The page is updated daily, so `read` is the day these words were checked,
 * not the day they were written. Crown copyright, reused under the Open Government
 * Licence v3.0.
 *
 * In the source, the first exclusion joins its two clauses with a dash, which the house
 * style does not print. It is held as two quotations with the three words between them
 * ("although these are") outside the marks, so every quoted word is the Home Office's
 * and in its order, and nothing is reworded.
 */
export interface QuotedItem {
  quote: string;
  /** Where the source's own dash joined a second clause: plain words, then that clause quoted. */
  then?: { joiner: string; quote: string };
}

export const SMALL_BOATS_COUNT_SCOPE: {
  includes: QuotedItem[];
  excludes: QuotedItem[];
  uncontrolledLandings: string;
  source: string;
  url: string;
  read: string;
  licence: string;
} = {
  includes: [
    { quote: "are detected on arrival in the UK" },
    { quote: "are detected in the Channel by UK authorities and subsequently brought to the UK" }
  ],
  excludes: [
    {
      quote:
        "arrive in the UK on larger vessels, such as go-fast craft, yachts (except those arriving in the area of operations of small boats), motor cruisers, tugs and fishing vessels",
      then: { joiner: "although these are", quote: "rarely used by people arriving via illegal routes at present" }
    },
    { quote: "arrive in the UK clandestinely on larger vessels not referenced above, including where hidden in a vehicle on a ferry" },
    { quote: "are prevented from departing France, or those intercepted by French authorities and returned to France" },
    { quote: "arrive in the UK undetected, or where there have been reports of people making the crossing, but no actual encounters" }
  ],
  uncontrolledLandings:
    "Uncontrolled landings are boats which have been recorded as arriving in the UK without interception. Any people detected in uncontrolled landings are counted in ‘migrants arrived’.",
  source: "Home Office, Small boat arrivals: last 7 days, About the data",
  url: "https://www.gov.uk/government/publications/migrants-detected-crossing-the-english-channel-in-small-boats/migrants-detected-crossing-the-english-channel-in-small-boats-last-7-days",
  read: "2026-11-18",
  licence: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
};

/**
 * Illegal working: rules and figures that arrive as prose. Every one was read in the primary
 * document on 14 December 2026. None refreshes itself; the quarterly series (penalties
 * issued, visits, arrests, sponsor action) are in the illegal-working-enforcement mart.
 *
 * Basis. Penalties issued (CP_02) are a gross value at the point of issue, before
 * objections, appeals and the faster payment discount. Debt collected (UIN 48370) is cash
 * received in each quarter, for penalties issued in any year. They are different
 * measures: shown side by side with both named, never summed, subtracted or turned into a
 * collection rate (tests/illegal-working.test.ts).
 */
export const PENALTY_DEBT_COLLECTED = {
  basis: "written_answer" as const,
  label: "Illegal working civil penalty debt collected",
  unit: "£ million",
  /** As the answer's table prints them, quarter by quarter. */
  quarters: [
    ["2025 Q1", 6.6],
    ["2025 Q2", 7],
    ["2025 Q3", 6.7],
    ["2025 Q4", 6.8],
    ["2026 Q1", 7],
    ["2026 Q2", 6.5],
    ["2026 Q3", 6.6]
  ] as Array<[string, number]>,
  /** The answer's own total row, kept to check the quarters against. */
  statedTotal: 47.2,
  appliesTo: "January 2025 to September 2026",
  quote: "payments received in any given year may relate to penalties issued in previous years",
  source: "Home Office answer to written question UIN 48370, 4 December 2026",
  url: "https://questions-statements.parliament.uk/written-questions/detail/2026-12-01/48370",
  published: "2026-12-04",
  read: "2026-12-14"
};

/**
 * The question before UIN 48370 asked how much of each quarter's penalties had been
 * collected. The Home Office answer of 1 December 2026, read in full through the Parliament
 * written questions API on 14 December 2026, ends: "We are unable to provide cohort data on
 * how many and what proportion of the penalties issued in each quarter have been paid."
 */
export const COHORT_ANSWER = {
  quote: "unable to provide cohort data",
  source: "Home Office answer to written question UIN 47091, 1 December 2026",
  url: "https://questions-statements.parliament.uk/written-questions/detail/2026-11-26/47091",
  published: "2026-12-01",
  read: "2026-12-14"
};

/**
 * The statutory maximum per illegal worker. SI 2024/82, article 2, substitutes "£60,000" for
 * "£20,000" in the 2008 Maximum Penalty Order. Made 23 January 2024; article 1(2) brings it
 * into force on 22 January 2024 "or, if later, on the twenty-first day after the day on
 * which it is made", which is 13 February 2024. Article 2(2): the new maximum does not apply
 * where the breach happened only before that date.
 */
export const ILLEGAL_WORKING_MAXIMUM_PENALTY = {
  value: 60000,
  previous: 20000,
  label: "Maximum civil penalty per illegal worker",
  inForce: "2024-02-13",
  appliesTo: "breaches from 13 February 2024",
  source:
    "The Immigration (Employment of Adults Subject to Immigration Control) (Maximum Penalty) (Amendment) Order 2024 (SI 2024/82), article 2",
  url: "https://www.legislation.gov.uk/uksi/2024/82/made",
  published: "2024-01-23"
} satisfies OfficialFigure & Record<string, string | number>;

/**
 * Where the Home Office starts the calculation, per worker, from the code of practice of
 * 1 October 2026, section 5, page 32: £45,000 for a first breach within three years and
 * £60,000 for a repeat breach within three years. The previous starting points, £15,000 and
 * £20,000, are from note 2 to table CP_02 (Immigration Enforcement data, July to September
 * 2026). The faster payment option is on page 29 of the code: 30 per cent off if paid within
 * 21 days, first penalty only, not by instalments.
 */
export const ILLEGAL_WORKING_PENALTY_LEVELS = {
  firstBreach: 45000,
  repeatBreach: 60000,
  previousFirstBreach: 15000,
  previousRepeatBreach: 20000,
  repeatWindowYears: 3,
  fasterPaymentPct: 30,
  fasterPaymentDays: 21,
  source: "Home Office, Code of practice on preventing illegal working: Right to Work Scheme for employers, 1 October 2026, section 5 (page 32) and page 29",
  url: "https://assets.publishing.service.gov.uk/media/6abe1532943e890cb55e5d97/Code_of_practice_on_preventing_illegal_working_-_Right_to_Work_Scheme_for_employers.pdf",
  landing: "https://www.gov.uk/government/publications/illegal-working-penalties-codes-of-practice-for-employers",
  codeDate: "1 October 2026",
  published: "2026-11-20",
  previousSource: "Home Office, Immigration Enforcement data: July to September 2026, table CP_02, note 2"
};

/**
 * The criminal offence, which is separate from the civil penalty: section 21 of the
 * Immigration, Asylum and Nationality Act 2006, for an employer who knows or has reasonable
 * cause to believe the worker has no right to work. The code of practice (page 11) says it
 * covers the civil scheme only. The sentence is from GOV.UK's own page.
 */
export const ILLEGAL_WORKING_OFFENCE = {
  maxYears: 5,
  fine: "an unlimited fine",
  section: "section 21 of the Immigration, Asylum and Nationality Act 2006",
  sectionUrl: "https://www.legislation.gov.uk/ukpga/2006/13/section/21",
  source: "GOV.UK, Penalties for employing illegal workers",
  url: "https://www.gov.uk/penalties-for-employing-illegal-workers",
  read: "2026-12-14"
};

/**
 * Section 48 of the Border Security, Asylum and Immigration Act 2025 extends the illegal
 * working provisions of the 2006 Act beyond contracts of employment, to other working
 * arrangements. Commenced on 1 October 2026 by SI 2026/683, regulation 2 (made 24 June 2026).
 */
export const SECTION_48_COMMENCEMENT = {
  date: "2026-10-01",
  dateLabel: "1 October 2026",
  section: "Border Security, Asylum and Immigration Act 2025, section 48",
  source: "The Border Security, Asylum and Immigration Act 2025 (Commencement No. 4) Regulations 2026 (SI 2026/683), regulation 2",
  url: "https://www.legislation.gov.uk/uksi/2026/683/made",
  published: "2026-06-24"
};

/**
 * Who the Home Office names. Its quarterly list on GOV.UK covers employers who have not
 * paid, or are not paying regularly, 28 days after exhausting objection and appeal rights,
 * and employers served with a second or further penalty once those rights are exhausted,
 * paid or not. Read from the publication page on 14 December 2026; the list then covered
 * 1 April to 30 June 2026. So the list is a subset of penalties issued, never the total.
 */
export const NAMING_RULE = {
  unpaidDays: 28,
  latestListPeriod: "1 April to 30 June 2026",
  source: "Home Office, Illegal working civil penalties for UK employers",
  url: "https://www.gov.uk/government/publications/illegal-working-penalties-uk-report",
  published: "2026-11-30",
  read: "2026-12-14"
};

/**
 * Permission to work for people seeking asylum. Immigration Rules Part 11B, paragraphs 360
 * to 360E, read on GOV.UK on 14 December 2026 (page updated 26 March 2026): an applicant may
 * apply if there is no first decision "within one year" of the claim being recorded, and
 * only where the delay "cannot be attributed to the applicant". 360A: jobs in Appendix
 * Skilled Occupations at RQF level 6 or above, no self-employment, no setting up a
 * business. Caseworker guidance version 18.0 (26 March 2026) says applications made on or
 * after 26 March 2026 are held to that list, and earlier ones to the Immigration Salary
 * List; the change came in Statement of Changes HC 1691.
 */
export const PERMISSION_TO_WORK = {
  waitMonths: 12,
  changed: "2026-03-26",
  changedLabel: "26 March 2026",
  rule: "Appendix Skilled Occupations at RQF level 6 or above",
  ruleBefore: "the Immigration Salary List",
  statementOfChanges: "HC 1691",
  rulesSource: "Immigration Rules, Part 11B, paragraphs 360 to 360E",
  rulesUrl: "https://www.gov.uk/guidance/immigration-rules/immigration-rules-part-11b",
  guidanceSource: "Home Office, Permission to work and volunteering for asylum seekers, version 18.0, 26 March 2026",
  guidanceUrl:
    "https://www.gov.uk/government/publications/handling-applications-for-permission-to-take-employment-instruction/permission-to-work-and-volunteering-for-asylum-seekers-accessible",
  published: "2026-03-26",
  read: "2026-12-14",
  /**
   * The guidance's stated reasons for the restriction, under "Policy intention", in our
   * words. Its first reason, quoted: "ensure a clear distinction between economic migration
   * and asylum".
   */
  policyQuote: "ensure a clear distinction between economic migration and asylum"
};

/**
 * No count of asylum seekers granted permission to work was found in the Home Office's
 * published statistics. Checked on 14 December 2026, every sheet of: Immigration and
 * protection data, Asylum Support data and Visas, status and immigration data (migration
 * transparency data, July to September 2026), and the asylum summary tables, year ending
 * September 2026. Searched for "permission to work", "right to work", "permission to take"
 * and "employment": no matches. If a count is published, replace this with it.
 */
export const PERMISSION_TO_WORK_COUNT_SEARCH = {
  checked: "2026-12-14",
  publications: [
    {
      label: "Home Office, migration transparency data, July to September 2026",
      url: "https://www.gov.uk/government/statistical-data-sets/migration-transparency-data"
    },
    {
      label: "Home Office, immigration system statistics data tables, year ending September 2026",
      url: "https://www.gov.uk/government/statistical-data-sets/immigration-system-statistics-data-tables"
    }
  ]
};

/**
 * Visits and arrests in 2025 as the Home Office Annual Report and Accounts 2025 to 2026
 * (HC 440) states them, page 31: 12,831 visits and 9,008 arrests. They match the sector note
 * of 4 February 2026 and the half-years in the June 2026 note; the regional note of
 * 12 January 2026 gives 12,791 and 8,971.
 */
export const ANNUAL_REPORT_ILLEGAL_WORKING_2025 = {
  visits: 12831,
  arrests: 9008,
  year: 2025,
  source: "Home Office, Annual Report and Accounts 2025 to 2026 (HC 440), page 31",
  url: "https://www.gov.uk/government/publications/home-office-annual-report-and-accounts-2025-to-2026",
  published: "2026-07-14"
};

/**
 * Civil penalties in the Home Office Trust Statement, Annual Report and Accounts 2025 to 2026
 * (HC 440), read in the PDF (36.54_HO_ARA_25-26_WEB.pdf, sha256 c8cda7ee...1350, the file in
 * data/raw/manifests/home_office_ara.json) on 14 December 2026. Pages are as printed; the PDF
 * page is five higher. £ thousands as printed.
 *
 * Note 2.2 (page 357) is illegal working alone: revenue from illegal workers' civil penalties.
 * Revenue is recognised "when a penalty is issued" (note 1.4, page 352), and illegal worker
 * figures are "net of discounts for prompt payment" (note 1, page 350).
 *
 * Notes 3.1 (page 358) and 3.3 (page 359) cover every immigration civil penalty: illegal
 * workers, right to rent, clandestine entrants and carriers (note 1.5, page 353). They are
 * never shown as illegal working figures.
 */
export const TRUST_STATEMENT_CIVIL_PENALTIES_2025_26 = {
  basis: "audited_account" as const,
  year: "2025 to 2026",
  yearEnd: "2026-03-31",
  illegalWorkersRevenueGbpThousand: 96594,
  illegalWorkersRevenuePage: 357,
  allPenaltiesReceivablesBeforeImpairmentGbpThousand: 201064,
  allPenaltiesImpairmentGbpThousand: 144723,
  receivablesPage: 358,
  allPenaltiesWrittenOffGbpThousand: 34280,
  writtenOffPage: 359,
  scopeNote: "Receivables, impairment and write-offs cover all immigration civil penalties, not only illegal working.",
  publisher: "Home Office",
  title: "Annual Report and Accounts 2025 to 2026 (HC 440)",
  url: "https://assets.publishing.service.gov.uk/media/6a58e9953ae256c99b702f50/36.54_HO_ARA_25-26_WEB.pdf",
  landing: "https://www.gov.uk/government/publications/home-office-annual-report-and-accounts-2025-to-2026",
  published: "2026-07-14",
  read: "2026-12-14"
};

/**
 * The "move on" period: how long a person keeps Home Office asylum support and
 * accommodation after a decision in their favour. Every entry was read from the original
 * document on 31 December 2026 (legislation.gov.uk, the Parliament written questions API
 * and GOV.UK), not from a report of it.
 *
 * The statutory period has not changed: the 56 and 42 day periods are Home Office policy
 * and are not in the Regulations. From 9 March 2026 the 42 days run from the day the
 * person is told of the decision, with at least 28 days from the letter ending support.
 * Not found in a primary source, so not stated anywhere: the Home Office's own
 * announcement of 27 August 2025, and how the pilot ran for families between the end of
 * December 2025 and 8 March 2026 (UIN 76589 says only "until the end of December").
 * Check this when a written answer or a new "Ceasing section 95 support" instruction lands.
 */
export const MOVE_ON_PERIOD = {
  read: "2026-12-31",
  statutory: {
    days: 28,
    otherCasesDays: 21,
    source: "Asylum Support Regulations 2000 (SI 2000/704), regulation 2(2) and (2A), as substituted on 8 April 2002 by the Asylum Support (Amendment) Regulations 2002 (SI 2002/472)",
    quote: "is 28 days where paragraph (2A) applies, and 21 days in any other case",
    url: "https://www.legislation.gov.uk/uksi/2000/704/regulation/2"
  },
  pilotStart: {
    date: "2024-12-09",
    days: 56,
    source: "Mike Tapp MP, written answer UIN 88530, answered 17 November 2025",
    quote: "On 9 December 2024, the Home Office operationalised a pilot to extend the grace period to 56 days",
    url: "https://questions-statements.parliament.uk/written-questions/detail/2025-11-05/88530"
  },
  pilotPausedForSingleAdults: {
    date: "2025-09-01",
    days: 28,
    exceptions: "pregnant, over the age of 65 or have a known/evidenced disability",
    source: "Lord Hanson of Flint, written answer HL10007, answered 15 September 2025",
    quote: "On 1 September, the 56 day move on pilot implemented in December 2024 was paused for all single adults in receipt of a positive asylum decision",
    url: "https://questions-statements.parliament.uk/written-questions/detail/2025-09-01/HL10007"
  },
  current: {
    date: "2026-03-09",
    days: 42,
    minimumFromDiscontinuationLetterDays: 28,
    pilotEnded: "2026-03-08",
    source: "Alex Norris MP, written answer UIN 116100, answered 11 March 2026",
    quote: "set the notice period for all individuals granted leave exiting the asylum accommodation estate at 42 days, from the point they are notified of a positive asylum decision",
    url: "https://questions-statements.parliament.uk/written-questions/detail/2026-02-25/116100"
  },
  /** The only sentence found in which MHCLG says who is in the homelessness category. */
  mhclgOnTheCategory: {
    source: "MHCLG, Statutory homelessness in England: financial year 2023-24, section 1, published 3 October 2024",
    quote: "households becoming eligible for homelessness assistance if they are granted refugee status",
    url: "https://www.gov.uk/government/statistics/statutory-homelessness-in-england-financial-year-2023-24/statutory-homelessness-in-england-financial-year-2023-24"
  }
} as const;

export const gbp = (value: number) =>
  `£${value.toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })}`;
