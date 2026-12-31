/**
 * Which sheets the nationality mart reads, and what each count is.
 *
 * Category names in `where` are the Home Office's own, as printed in the sheet. A renamed
 * category makes a measure empty, and then its check against the pivot sheet fails, so a
 * rename stops the transform instead of quietly dropping a column.
 */

/** sourceId is the id fetch-routes.mjs records; section is the part of the release that documents the table. */
export const WORKBOOKS = {
  asylumClaims: { sourceId: "asylum_claims", section: "how-many-people-claim-asylum-in-the-uk" },
  awaitingDecision: { sourceId: "asylum_awaiting_decision", section: "how-many-people-are-in-the-uk-asylum-system" },
  support: { sourceId: "asylum_support", section: "how-many-people-are-in-the-uk-asylum-system" },
  returns: { sourceId: "returns", section: "how-many-people-are-returned-from-the-uk" },
  detention: { sourceId: "detention", section: "how-many-people-are-detained-under-immigration-powers-in-the-uk" },
  // The release has no section for age assessments: the citation is the data tables page.
  ageAssessments: { sourceId: "age_assessments", section: null },
  resettlement: { sourceId: "resettlement_scheme", section: "how-many-people-come-to-the-uk-via-safe-and-legal-humanitarian-routes" }
};

const is = (column, ...values) => (get) => values.includes(get(column));
const both = (...tests) => (get) => tests.every((test) => test(get));
const lower = (column, value) => (get) => get(column).toLowerCase() === value;

const ROUTES = [
  ["smallBoat", "Small Boat", "Illegal Entry Routes"],
  ["clandestine", "Clandestine", "Illegal Entry Routes"],
  ["withoutDocuments", "Entered Without Relevant Documentation", "Illegal Entry Routes"],
  ["studyVisa", "Study Visa", "Visas and Other Leave"],
  ["workVisa", "Work Visa", "Visas and Other Leave"],
  ["visitorVisa", "Visitor Visa", "Visas and Other Leave"],
  ["otherLeave", "Other Leave", "Visas and Other Leave"],
  ["other", "Other", "Other"]
];
const WORK_VISAS = [
  ["workGraduate", "Graduate"],
  ["workHealthAndCare", "Health and Care Worker"],
  ["workSkilled", "Skilled Worker"],
  ["workSeasonal", "Temporary Worker - Seasonal Worker"],
  ["workTemporaryOther", "Temporary Worker - Other"],
  ["workOther", "Other Work Visas"]
];
const OUTCOMES = [
  ["GrantsOfProtection", "Grant of Protection", "grants of protection"],
  ["GrantsOfOtherLeave", "Grant of Other Leave", "grants of other leave"],
  ["Refusals", "Refused", "refusals"],
  ["Withdrawals", "Withdrawn", "withdrawals"],
  // Note on the sheet: the administrative outcome group exists from 2020; before that some of
  // these cases were counted as withdrawals.
  ["AdministrativeOutcomes", "Administrative Outcome", "administrative outcomes", 2020]
];
const RETURN_TYPES = [
  ["enforced", "Enforced return", "Enforced returns"],
  ["voluntary", "Voluntary return", "Voluntary returns"],
  ["refusedAtPort", "Refused entry at port and subsequently departed", "Refused entry at port and subsequently departed"]
];
const returnTypeMeasures = RETURN_TYPES.map(([id, value, label]) => ({ id, label, where: is("Return type group", value) }));
const returnTypeChecks = [
  ...RETURN_TYPES.map(([id, value]) => ({ pivotRow: value, measures: [id] })),
  { pivotRow: "Grand Total", measures: RETURN_TYPES.map(([id]) => id) }
];
const notAtPort = (get) => get("Return type group") !== "Refused entry at port and subsequently departed";
const LEAVING = [
  ["returned", "Returned", "Returned from the UK"],
  ["bailedSecretaryOfState", "Bailed (SoS)", "Bailed by the Secretary of State"],
  ["bailedImmigrationJudge", "Bailed (IJ)", "Bailed by an immigration judge"],
  ["grantedLeave", "Granted LTE/LTR", "Granted leave to enter or remain"],
  ["otherReason", "Other", "Other reason"]
];
const SCHEMES = [
  ["afghanProgramme", "Afghan Resettlement Programme"],
  ["ukResettlementScheme", "UK Resettlement Scheme"],
  ["mandateScheme", "Mandate Scheme"],
  ["vulnerablePersonsScheme", "Vulnerable Persons Resettlement Scheme"],
  ["vulnerableChildrenScheme", "Vulnerable Children Resettlement Scheme"],
  ["gatewayProgramme", "Gateway Protection Programme"]
];
const ACCOMMODATION = [
  ["hotel", "Contingency Accommodation - Hotel"],
  ["otherContingency", "Contingency Accommodation - Other"],
  ["dispersal", "Dispersal Accommodation"],
  ["initial", "Initial Accommodation"],
  ["otherAccommodation", "Other Accommodation"],
  ["subsistenceOnly", "Subsistence Only"]
];

export const SERIES = [
  {
    id: "claims",
    workbook: "asylumClaims",
    table: "Asy_D01",
    sheet: "Data_Asy_D01",
    title: "Asylum claims",
    counts: "Asylum claims by main applicants, and the people named on a claim as dependants, by the quarter the claim was made. Initial claims only.",
    unit: "claims (main applicants); people (dependants)",
    period: "quarter",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "Claims",
    columns: ["Applicant type", "UASC"],
    measures: [
      { id: "mainApplicants", label: "Main applicants", where: is("Applicant type", "Main Applicant") },
      // Sheet note: 2001 relates to main applicants only; dependants begin in 2002.
      { id: "dependants", label: "Dependants", where: is("Applicant type", "Dependant"), publishedFrom: 2002 },
      // Sheet note: unaccompanied children are not split out before 2006 ("Total (pre-2006)").
      { id: "unaccompaniedChildren", label: "Unaccompanied asylum-seeking children", where: is("UASC", "UASC"), marker: "UASC" }
    ],
    checks: [
      { pivotRow: "Main Applicant", measures: ["mainApplicants"] },
      { pivotRow: "Dependant", measures: ["dependants"] },
      { pivotRow: "Grand Total", measures: ["mainApplicants", "dependants"] }
    ]
  },
  {
    id: "entryRoutes",
    workbook: "asylumClaims",
    table: "Asy_D01a",
    sheet: "Data_Asy_D01a",
    title: "People claiming asylum, by how they entered or what leave they last held",
    counts: "People claiming asylum (main applicants and dependants), by the route recorded before the claim, by the quarter the claim was made. For visas it is the most recent leave held, which may not be the one the person first entered on.",
    unit: "people",
    status: "Official statistics in development",
    period: "quarter",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "Claims",
    columns: ["Route prior to claim group", "Route prior to claim", "Route prior to claim subgroup"],
    measures: [
      ...ROUTES.map(([id, route, group]) => ({ id, label: route, group, where: both(is("Route prior to claim group", group), is("Route prior to claim", route)) })),
      ...WORK_VISAS.map(([id, subgroup]) => ({
        id,
        label: subgroup,
        group: "Work Visa",
        where: both(is("Route prior to claim", "Work Visa"), is("Route prior to claim subgroup", subgroup)),
        marker: "Route prior to claim subgroup"
      }))
    ],
    checks: [
      ...ROUTES.filter(([id]) => id !== "other").map(([id, route]) => ({ pivotRow: route, measures: [id] })),
      ...WORK_VISAS.map(([id, subgroup]) => ({ pivotRow: subgroup, measures: [id] })),
      { pivotRow: "Illegal Entry Routes", measures: ["smallBoat", "clandestine", "withoutDocuments"] },
      { pivotRow: "Visas and Other Leave", measures: ["studyVisa", "workVisa", "visitorVisa", "otherLeave"] },
      { pivotRow: "Other", measures: ["other"] },
      { pivotRow: "Grand Total", measures: ROUTES.map(([id]) => id) }
    ]
  },
  {
    id: "initialDecisions",
    workbook: "asylumClaims",
    table: "Asy_D02",
    sheet: "Data_Asy_D02",
    title: "Initial decisions on asylum claims",
    counts: "Initial decisions on asylum claims, by the quarter of the decision, which may be years after the claim. Main applicants are decisions; dependants are people. Outcomes can change on appeal.",
    unit: "decisions (main applicants); people (dependants)",
    period: "quarter",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "Decisions",
    columns: ["Applicant type", "Case outcome group"],
    measures: [
      ...OUTCOMES.map(([id, group, words, from]) => ({
        id: `main${id}`,
        label: `Main applicants: ${words}`,
        where: both(is("Applicant type", "Main Applicant"), is("Case outcome group", group)),
        ...(from ? { publishedFrom: from } : {})
      })),
      ...OUTCOMES.map(([id, group, words, from]) => ({
        id: `dependant${id}`,
        label: `Dependants: ${words}`,
        where: both(is("Applicant type", "Dependant"), is("Case outcome group", group)),
        publishedFrom: from ?? 2002
      }))
    ],
    checks: [
      ...OUTCOMES.map(([id, group]) => ({ pivotRow: group, measures: [`main${id}`, `dependant${id}`] })),
      { pivotRow: "Grand Total", measures: OUTCOMES.flatMap(([id]) => [`main${id}`, `dependant${id}`]) }
    ]
  },
  {
    id: "awaitingInitialDecision",
    workbook: "awaitingDecision",
    table: "Asy_D03",
    sheet: "Data_Asy_D03",
    title: "People awaiting an initial decision on an asylum claim",
    counts: "People (main applicants and dependants, kept apart) whose asylum claim was awaiting an initial decision on the last day of each quarter. People, not claims, and not the number over the whole quarter.",
    unit: "people",
    period: "date",
    dateColumn: "Date (as at...)",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "Claims",
    columns: ["Applicant type", "Application stage", "Duration"],
    measures: [
      { id: "mainApplicants", label: "Main applicants", where: both(is("Application stage", "Pending initial decision"), is("Applicant type", "Main Applicant")) },
      { id: "dependants", label: "Dependants", where: both(is("Application stage", "Pending initial decision"), is("Applicant type", "Dependant")) },
      {
        id: "mainApplicantsOverTwelveMonths",
        label: "Main applicants waiting 12 months or more",
        where: both(is("Application stage", "Pending initial decision"), is("Applicant type", "Main Applicant"), is("Duration", "12 months or more"))
      }
    ],
    checks: [{ pivotRow: "Pending initial decision", measures: ["mainApplicants", "dependants"] }]
  },
  {
    id: "onSupport",
    workbook: "support",
    table: "Asy_D09",
    sheet: "Data_Asy_D09",
    title: "Asylum seekers receiving Home Office support",
    counts: "People (main applicants and dependants) receiving asylum support on the last day of each quarter. Unaccompanied children looked after by councils are not in it.",
    unit: "people",
    period: "date",
    dateColumn: "Date (as at...)",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "People",
    columns: ["Support Type", "Accommodation Type"],
    measures: [
      { id: "total", label: "All support" },
      { id: "section95", label: "Section 95", where: is("Support Type", "Section 95") },
      { id: "section4", label: "Section 4", where: is("Support Type", "Section 4") },
      { id: "section98", label: "Section 98", where: is("Support Type", "Section 98") },
      ...ACCOMMODATION.map(([id, type]) => ({ id, label: type, group: "Accommodation type", where: is("Accommodation Type", type), recentOnly: true }))
    ].map((m) => ({ where: () => true, ...m })),
    checks: [
      ...ACCOMMODATION.map(([id, type]) => ({ pivotRow: type, measures: [id] })),
      { pivotRow: "Grand Total", measures: ["total"] },
      { pivotRow: "Grand Total", measures: ["section95", "section4", "section98"] }
    ]
  },
  {
    id: "returns",
    workbook: "returns",
    table: "Ret_D01",
    sheet: "Data_Ret_D01",
    title: "Returns from the UK",
    counts: "Returns of people with no right to stay (main applicants and dependants), by the quarter of the return. Enforced, voluntary and refused entry at port are kept apart. Not only people who claimed asylum. The destination is the first country of the journey.",
    unit: "returns",
    period: "quarter",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "Number of returns",
    columns: ["Return type group", "Return destination group"],
    measures: [
      ...returnTypeMeasures,
      { id: "toHomeCountry", label: "Enforced and voluntary returns to the home country", group: "First destination", where: both(notAtPort, lower("Return destination group", "home country")) },
      { id: "toEuMemberState", label: "Enforced and voluntary returns to an EU member state", group: "First destination", where: both(notAtPort, lower("Return destination group", "eu member state")) },
      { id: "toOtherCountry", label: "Enforced and voluntary returns to another country, or destination unknown", group: "First destination", where: both(notAtPort, lower("Return destination group", "other country")) }
    ],
    checks: returnTypeChecks
  },
  {
    id: "returnsToCountry",
    workbook: "returns",
    table: "Ret_D02",
    sheet: "Data_Ret_D02",
    title: "Returns from the UK, by the country people were returned to",
    counts: "Returns by first destination country, whatever the nationality of the person returned. The sheet has no nationality column.",
    unit: "returns",
    keyedBy: "return destination",
    period: "quarter",
    keyColumn: "Return destination",
    regionColumn: "Return destination region",
    valueColumn: "Number of returns",
    columns: ["Return type group"],
    measures: returnTypeMeasures,
    checks: [{ pivotRow: "Grand Total", measures: RETURN_TYPES.map(([id]) => id) }]
  },
  {
    id: "asylumRelatedReturns",
    workbook: "returns",
    table: "Ret_D05",
    sheet: "Data_Ret_D05",
    title: "Asylum-related returns from the UK",
    counts: "Returns where the person had made an asylum claim or further submission at some stage before the return, whatever became of the claim.",
    unit: "returns",
    period: "quarter",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "Number of asylum-related returns",
    columns: ["Return type group"],
    measures: returnTypeMeasures,
    checks: [{ pivotRow: "Grand Total", measures: RETURN_TYPES.map(([id]) => id) }]
  },
  {
    id: "enteringDetention",
    workbook: "detention",
    table: "Det_D01",
    sheet: "Data_Det_D01",
    title: "People entering immigration detention",
    counts: "Entries into detention under immigration powers, by quarter. A person who enters twice is counted twice.",
    unit: "entries",
    period: "quarter",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "Entering",
    measures: [{ id: "entering", label: "Entering detention", where: () => true }],
    checks: [{ pivotRow: "Grand Total", measures: ["entering"] }]
  },
  {
    id: "inDetention",
    workbook: "detention",
    table: "Det_D02",
    sheet: "Data_Det_D02",
    title: "People in immigration detention",
    counts: "People held under immigration powers on the last day of each quarter.",
    unit: "people",
    period: "date",
    dateColumn: "Date (as at…)",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "People",
    measures: [{ id: "people", label: "In detention", where: () => true }],
    checks: [{ pivotRow: "Grand Total", measures: ["people"] }]
  },
  {
    id: "leavingDetention",
    workbook: "detention",
    table: "Det_D03",
    sheet: "Data_Det_D03",
    title: "People leaving immigration detention, by reason",
    counts: "Occasions of leaving detention, by quarter and reason. 'Returned' means removed from the UK directly from detention.",
    unit: "occasions of leaving",
    period: "quarter",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "Leaving",
    columns: ["Reason for leaving detention"],
    measures: LEAVING.map(([id, value, label]) => ({ id, label, where: is("Reason for leaving detention", value) })),
    checks: [
      ...LEAVING.map(([id, value]) => ({ pivotRow: value, measures: [id] })),
      { pivotRow: "Grand Total", measures: LEAVING.map(([id]) => id) }
    ]
  },
  {
    id: "ageDisputes",
    workbook: "ageAssessments",
    table: "Age_D01",
    sheet: "Data_Age_D01",
    title: "People whose claimed age was assessed",
    counts: "Asylum claimants whose claim to be a child was doubted. 'Raised' counts each person once, in the quarter their first assessment was raised. 'Closed' counts people with at least one assessment closed, by the age they were found to be.",
    unit: "people",
    period: "quarter",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "People",
    columns: ["Raised / Closed", "Assessed age"],
    measures: [
      { id: "raised", label: "Age assessments raised", where: is("Raised / Closed", "Raised") },
      { id: "closedUnder18", label: "Closed: found to be 17 or under", where: both(is("Raised / Closed", "Closed"), is("Assessed age", "17 and under")) },
      { id: "closed18AndOver", label: "Closed: found to be 18 or over", where: both(is("Raised / Closed", "Closed"), is("Assessed age", "18 and over")) }
    ],
    checks: [
      { pivotRow: "Raised", measures: ["raised"] },
      { pivotRow: "Closed", measures: ["closedUnder18", "closed18AndOver"] },
      { pivotRow: "17 and under", measures: ["closedUnder18"] },
      { pivotRow: "18 and over", measures: ["closed18AndOver"] }
    ]
  },
  {
    id: "resettlement",
    workbook: "resettlement",
    table: "Res_D02",
    sheet: "Data_Res_D02",
    title: "People resettled or relocated to the UK, by scheme",
    counts: "People arriving under a resettlement or relocation scheme, by quarter of arrival. They did not claim asylum in the UK.",
    unit: "people",
    period: "quarter",
    keyColumn: "Nationality",
    regionColumn: "Region",
    valueColumn: "Persons",
    columns: ["Resettlement Scheme"],
    measures: SCHEMES.map(([id, scheme]) => ({ id, label: scheme, where: is("Resettlement Scheme", scheme) })),
    checks: [
      ...SCHEMES.map(([id, scheme]) => ({ pivotRow: scheme, measures: [id], optional: true })),
      { pivotRow: "Grand Total", measures: SCHEMES.map(([id]) => id) }
    ]
  }
];
