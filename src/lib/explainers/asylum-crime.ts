/**
 * "Asylum seeker crime statistics": says that no official national figure exists, what is published
 * instead, and which circulating claims failed checking (Tom, 28 December 2026).
 *
 * It carries no conviction figure, no prison figure, no ratio and no count of asylum seekers, and links to
 * none of the convictions pages: the data behind them hold no immigration status. tests/asylum-crime.test.ts
 * holds this. Every source was read on CHECKED_ON; read them again before changing the date.
 */
import type { Explainer } from "./types";

export const ASYLUM_CRIME_SLUG = "asylum-seeker-crime-statistics";
const CHECKED_ON = "2026-12-28";
const FOI = "https://www.ons.gov.uk/aboutus/transparencyandgovernance/freedomofinformationfoi";

export function asylumCrimeExplainers(): Explainer[] {
  return [
    {
      slug: ASYLUM_CRIME_SLUG,
      topic: "asylumCrime",
      question: "Are there crime statistics for asylum seekers in the UK?",
      seoTitle: "Asylum seeker crime statistics: what is and is not published",
      seoDescription: "No official national figure counts crimes by asylum seekers in the UK. What is published, why it cannot say, and which claims are wrong.",
      figure: "None",
      figureLabel: "official national figures found that count crimes by asylum seekers in the UK",
      answer:
        "No. As of 28 December 2026 we have found no official national figure for crimes, charges or convictions of asylum seekers in the UK. " +
        "The Office for National Statistics says it holds no such breakdown, and the Ministry of Justice's convictions data record nationality but not immigration status. Be wary of any national percentage: we found none from an official source.",
      asAt: CHECKED_ON,
      published: CHECKED_ON,
      sources: [
        { label: "Office for National Statistics, reply FOI-2026-3772, 21 October 2026", url: `${FOI}/immigrationasylumstatusnationalitycountryofbirthandcriminaljusticeoutcomes1january2020tooctober2026` },
        { label: "Office for National Statistics, reply FOI-2026-3358, 30 January 2026", url: `${FOI}/crimebynationalityandimmigrationstatus2025` },
        { label: "Office for National Statistics, reply FOI-2025-3227, 24 November 2025", url: `${FOI}/asylumseekersaccusedofcrimes2023to2025` },
        { label: "Ministry of Justice, Conviction data by nationality: fact sheet, 18 December 2026", url: "https://www.gov.uk/government/news/conviction-data-by-nationality-fact-sheet" },
        { label: "Full Fact, on Google's search results, 18 December 2024", url: "https://fullfact.org/online/google-shows-misleading-asylum-seekers-crime-data/" },
        { label: "Full Fact, on a claim about Dorset Police, 26 May 2026", url: "https://fullfact.org/immigration/dorset-police-44-per-cent-sex-offences-aslyum-seekers-false/" },
        { label: "Migration Observatory, Migrants and crime in the UK, 18 August 2026", url: "https://migrationobservatory.ox.ac.uk/resources/briefings/migrants-and-crime-in-the-uk/" },
        { label: "Home Office, written answer UIN 38664, 3 November 2026", url: "https://questions-statements.parliament.uk/written-questions/detail/2026-10-27/38664" },
        { label: "Home Office, written answer UIN 43775, 19 November 2026", url: "https://questions-statements.parliament.uk/written-questions/detail/2026-11-16/43775" },
        { label: "Ministry of Justice, written answer UIN 47645, 3 December 2026", url: "https://questions-statements.parliament.uk/written-questions/detail/2026-11-30/47645" },
        { label: "Ministry of Justice, Guide to Offender Management Statistics", url: "https://assets.publishing.service.gov.uk/media/6ae13d9a16428df537606276/Guide_to_Offender_Management_Statistics.pdf" }
      ],
      table: {
        title: "What is published, and why it does not answer the question",
        caption: "Official sources on crime that record something about where a person is from. None records whether someone has claimed asylum.",
        columns: ["Source", "What it records", "What is missing"],
        rows: [
          ["Convictions by nationality, Ministry of Justice", "First nationality recorded by the police", "Immigration status; the nationality is not independently verified"],
          ["Prison population, Ministry of Justice", "Nationality given by the prisoner", "Immigration status; the nationality is not checked"],
          ["Crime Survey for England and Wales, Office for National Statistics", "Country of birth of people who were victims", "Asylum or migrant status; only limited detail on who committed a crime"]
        ],
        source: "Ministry of Justice fact sheet, 18 December 2026, and Guide to Offender Management Statistics; written answer UIN 38664; ONS replies FOI-2026-3358 and FOI-2025-3227",
        sourceUrl: "https://www.gov.uk/government/news/conviction-data-by-nationality-fact-sheet"
      },
      basis: [
        "Asked for the number of asylum seekers accused or convicted of crimes, the Office for National Statistics replied that it has no information by asylum seeker or migrant status. Asked again in October 2026, it said it does not hold criminal justice outcomes and has never linked Home Office immigration and asylum data to criminal justice data.",
        "Nationality cannot stand in for asylum status. People of the same nationality come to the UK to work, to study, to join family or to claim asylum, and some are also British. A figure for a nationality is therefore not a figure for asylum seekers from that country.",
        "No official figure does not mean no crime, and it does not mean a high rate being hidden. It means the question cannot be answered from what is published.",
        "Parliament has asked. On 3 November 2026 the Home Office said the information is not available from published statistics and could only be collated and verified at disproportionate cost. On 19 November it said its commitment to publish more on foreign national offenders does not extend to statistics on those in the asylum system. On 3 December the Ministry of Justice said it is not possible to identify an offender's immigration status, though court records may hold it.",
        "The nearest thing we found is a Home Office count, released under freedom of information and reported by the Migration Observatory, of foreign national offenders in asylum accommodation after a refused claim. It counts people housed on one date. It does not say how many asylum seekers were convicted, or of what."
      ],
      questions: [
        {
          question: "Where did the percentages in Google's results come from?",
          answer:
            "Germany, in 2017. Full Fact found in December 2024 that Google had been showing German figures, for a group that included asylum seekers, as if they described the UK. It found no evidence for them as UK figures. They appeared to stop showing after Full Fact got in touch."
        },
        {
          question: "Did Dorset Police say a large share of sexual offences were committed by asylum seekers?",
          answer:
            "No. Full Fact rated that claim false in May 2026: the force said the figure was incorrect and had not come from it. The force did give Full Fact its own count of reports linked to asylum hotels in Bournemouth. That was a small share of the total, covered one town, and counted reports, not convictions."
        },
        {
          question: "Can a police force publish its own figure?",
          answer:
            "Yes, as Dorset Police did. A local figure like that covers one area and one kind of accommodation. It may count reports or charges, not convictions, so it cannot be scaled up into a national one."
        },
        {
          question: "What does research say?",
          answer:
            "There are few UK studies, and they are old. The Migration Observatory at the University of Oxford says most found no measurable effect of migration on average crime rates. One found that areas with more asylum seekers had more property crime. None found an effect on violent crime."
        }
      ],
      relatedFindings: [],
      relatedExplainers: [],
      relatedPages: [
        { href: "/asylum-seeker-crime/", label: "The court cases this site has found" },
        { href: "/methodology/", label: "How this site checks and labels its figures" },
        { href: "/sources/", label: "Every source this site uses" }
      ]
    }
  ];
}
