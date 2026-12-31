/**
 * Three explainers on convictions by recorded nationality, from the Ministry of Justice's
 * release of 18 December 2026. Every figure comes from src/lib/convictions-figures.ts through
 * headline(), which refuses any figure the analysis did not reproduce twice.
 *
 * Copy rules (tests/convictions.test.ts): counts are conviction occasions recorded on the
 * Police National Computer, never people; "recorded under a foreign nationality", never
 * migrants or foreigners as the subject of a count; a ratio is a ratio to the age and sex
 * benchmark and always carries its range and both population bases; nothing here links a
 * count or ratio to asylum or any immigration status; no rank number, no order by occasions.
 */
import {
  APPEAL_SENTENCE,
  BOTH_BASES,
  ICO,
  VERDICT_LABEL,
  VERDICT_ORDER,
  PNC_PAGE,
  PNC_PUBLISHED,
  PNC_TITLE,
  benchmarkReading,
  headline,
  range,
  show,
  withRange
} from "../convictions-figures";
import { CONVICTIONS_FINDINGS, CONVICTIONS_HUB_PATH, CONVICTIONS_TABLE_PATH, offenceView } from "../convictions-section";
import { buildAbsoluteUrl } from "../site";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Explainer, ExplainerSource } from "./types";

/**
 * The section's findings are drafts until Tom publishes them, and an explainer may not link to a
 * draft (ExplainerRelated refuses). So each explainer lists a finding only once its frontmatter no
 * longer says `draft: true`, and the links appear on the build after the flag comes off.
 */
const published = (...slugs: string[]) =>
  slugs.filter((slug) => !/^draft:\s*true\s*$/m.test(readFileSync(join(process.cwd(), "src/content/findings", `${slug}.md`), "utf8")));

/** Reads a figure for an answer: refuses one not reproduced twice. */
const h = (key: string) => {
  headline(key);
  return show(key);
};
const hr = (key: string) => {
  headline(key);
  return withRange(key);
};
const hrange = (key: string) => {
  headline(key);
  return range(key);
};

const PNC_SOURCE: ExplainerSource = { label: `Ministry of Justice, ${PNC_TITLE}, Tables 1A to 6A and 1C to 6C, 18 December 2026`, url: PNC_PAGE };
const COURTS_SOURCE: ExplainerSource = {
  label: "Ministry of Justice, Criminal Justice Statistics Quarterly: December 2025, Outcomes by Offence data (csv), updated 29 June 2026",
  url: "https://www.gov.uk/government/statistics/criminal-justice-statistics-quarterly-december-2025"
};
const ONS_SOURCE: ExplainerSource = {
  label: "ONS, mid-year population estimates, and Census 2021 custom tables by age, sex, country of birth and passports held, among other inputs listed in the method",
  url: "https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates"
};
const METHOD_SOURCE: ExplainerSource = {
  label: "Asylum Stats, How the figures are built: every input to the age and sex benchmark",
  url: buildAbsoluteUrl(`${CONVICTIONS_HUB_PATH}#cv-method`)
};

const SECTION_LINKS = [
  { href: CONVICTIONS_HUB_PATH, label: "Convictions by nationality: what the Ministry of Justice's figures show" },
  { href: CONVICTIONS_TABLE_PATH, label: "Every nationality, every offence group, with ranges" }
];

const RELEASE_DATE = PNC_PUBLISHED;

/** Explainer 2's slug: conviction occasions, not people, are its subject. */
export const BENCHMARK_SLUG = "conviction-occasions-under-a-foreign-nationality-against-age-and-sex";

/** The Commissioner's decision, worded as ruled: what it found, that the Ministry withdrew its appeal, and the release's own threshold. */
const ICO_SENTENCE =
  `The Information Commissioner's decision of ${ICO.date} (${ICO.reference}) found that section 40(2), the personal information exemption, applied only to numbers below ${show("ico.threshold")}. ` +
  `${APPEAL_SENTENCE} The release suppresses every count below ${show("release.threshold")}.`;

/** The lowest and highest yearly share of sexual offence occasions with no recorded nationality. */
const UNKNOWN_SEXUAL = (() => {
  const years = [2020, 2021, 2022, 2023, 2024, 2025].map((y) => ({ key: `fault.unknown.sexual.${y}`, v: headline(`fault.unknown.sexual.${y}`).value! }));
  const lo = years.reduce((a, b) => (b.v < a.v ? b : a));
  const hi = years.reduce((a, b) => (b.v > a.v ? b : a));
  return `${show(lo.key)} to ${show(hi.key)}`;
})();

/** The explainer that answers "crime statistics by nationality"; its page also draws the chart and the picker. */
export const SHARE_SLUG = "share-of-convictions-recorded-under-a-foreign-nationality";

function shareOfConvictions(): Explainer {
  const share = hr("share.all7.2025");
  return {
    slug: SHARE_SLUG,
    topic: "crime",
    // The question is the label beside the figure on other pages' "Read next" cards, so it carries the seven-group wording too.
    question: "What share of convictions in the seven published offence groups are recorded under a foreign nationality?",
    seoTitle: "Crime statistics by nationality: convictions, 2020 to 2025",
    seoDescription: `${h("share.all7.2025")} of 2025 conviction occasions in the seven published offence groups with a recorded nationality were recorded under a foreign one.`,
    figure: h("share.all7.2025"),
    figureLabel: "of 2025 conviction occasions in the seven published offence groups with a recorded nationality, recorded under a foreign nationality",
    answer:
      `In the seven published offence groups, ${share} of 2025 conviction occasions in England and Wales with a recorded nationality were recorded under a foreign nationality: ` +
      `${h("count.all7.2025.foreign")} of ${h("count.all7.2025.known")} (Ministry of Justice, Table 6A). ` +
      `The range counts the ${h("count.all7.2025.unknown")} with no recorded nationality as all United Kingdom, then as all foreign. A share is not a rate.`,
    asAt: "2025-12-31",
    asAtLabel: "2025",
    published: RELEASE_DATE,
    sources: [PNC_SOURCE],
    keyFigures: [
      { label: "Recorded under a foreign nationality, 2025", value: h("count.all7.2025.foreign"), note: "conviction occasions in the seven published offence groups, not people (Table 6A)" },
      { label: "Recorded as United Kingdom, 2025", value: h("count.all7.2025.uk"), note: "conviction occasions in the seven published offence groups" },
      { label: "No nationality recorded, 2025", value: h("count.all7.2025.unknown"), note: "conviction occasions in the seven published offence groups" },
      { label: "Sexual offences, 2025", value: hr("share.sexual.2025"), note: "share recorded under a foreign nationality" },
      { label: "Sexual assault on a female (code 20A.2), 2025", value: hr("share.20A.2.2025"), note: `${h("count.20A.2.2025.foreign")} of ${h("count.20A.2.2025.known")} conviction occasions` }
    ],
    table: {
      title: "Share recorded under a foreign nationality, pooled periods",
      caption: "Recorded reading, with the low to high range in brackets. Low counts every Unknown as United Kingdom; high counts every Unknown as foreign. Violence is left out because the police computer count breaks in 2023.",
      columns: ["Offences", "2020 to 2022", "2023 to 2025"],
      rows: [
        ["Six groups, without violence", hr("share.six.2020-2022"), hr("share.six.2023-2025")],
        ["Sexual offences", hr("share.sexual.2020-2022"), hr("share.sexual.2023-2025")],
        ["Sexual assault on a female (code 20A.2)", hr("share.20A.2.2020-2022"), hr("share.20A.2.2023-2025")],
        ["Rape of a female aged 16 or over (code 19C)", hr("share.19C.2020-2022"), hr("share.19C.2023-2025")]
      ],
      source: PNC_SOURCE.label,
      sourceUrl: PNC_SOURCE.url
    },
    basis: [
      "The count is of conviction occasions on the Police National Computer for the seven offence groups the Ministry of Justice published, by the primary offence and the first nationality recorded. One person convicted twice is counted twice, and the data hold no age, sex, place or immigration status.",
      "The foreign recorded count is the total less United Kingdom less Unknown, so it includes the Ministry's row \"Other\". A share of all occasions with a recorded nationality is not a rate: it says nothing about how many people of any nationality live in England and Wales, or of what age.",
      "The police computer count of violence against the person falls from 2023 while the courts count rises. The 2025 share for the seven published groups is the figure the Ministry published and carries that break; the pooled table leaves violence out. The section's faults block shows the break year by year."
    ],
    questions: [
      {
        question: "Does a higher share mean foreign nationals offend more?",
        answer:
          `Not on its own. A share says nothing about population size or age. The population born abroad is younger than the rest, with a larger share of young men, and conviction rates are highest among young men, so the share has to be set against an age and sex benchmark before anything can be said. ` +
          `Against it, the six groups without violence sit at ${hrange("bench.six.2020-2025")} on the main model, 2020 to 2025, and ${hrange("benchAll.six.2020-2025")} across every sensitivity, which straddles 1.`
      },
      {
        question: "Why is the range so wide for sexual offences?",
        answer: `Because more of those conviction occasions have no recorded nationality. The 2025 sexual offences share is ${hr("share.sexual.2025")}, and the high end assumes every Unknown was foreign.`
      }
    ],
    relatedFindings: published(CONVICTIONS_FINDINGS[0].slug, CONVICTIONS_FINDINGS[1].slug),
    relatedExplainers: [BENCHMARK_SLUG, "why-nationality-crime-league-tables-are-unreliable"],
    relatedPages: [...SECTION_LINKS, { href: offenceView("sexual"), label: "Sexual offences, by recorded nationality" }]
  };
}

function againstBenchmark(): Explainer {
  const six = benchmarkReading("six");
  if (six.main !== "below 1" || six.all !== "straddles 1" || benchmarkReading("20A.2").all !== "above 1" || benchmarkReading("theft").all !== "below 1") throw new Error("A benchmark verdict this explainer states has changed; rewrite it");
  return {
    slug: BENCHMARK_SLUG,
    topic: "crime",
    question: "Are conviction occasions recorded under a foreign nationality above what age and sex predict?",
    seoTitle: "Foreign nationality conviction occasions, against age and sex",
    seoDescription: `Not on the main model: in six offence groups without violence, 2020 to 2025, ${hrange("bench.six.2020-2025")} times the age and sex benchmark.`,
    figure: hrange("bench.six.2020-2025"),
    figureLabel: `ratio to the age and sex benchmark, six offence groups without violence, 2020 to 2025, main model, ${BOTH_BASES}`,
    answer:
      `Not on the main model: in six offence groups without violence, 2020 to 2025, foreign recorded conviction occasions ran at ${hrange("bench.six.2020-2025")} times the benchmark ` +
      `on the ${BOTH_BASES}, and ${hrange("benchAll.six.2020-2025")} across every sensitivity, straddling 1. ` +
      `Sexual assault on a female was above the age and sex benchmark on every basis tested for usual residents; not tested against people not usually resident.`,
    asAt: "2025-12-31",
    asAtLabel: "2020 to 2025",
    published: RELEASE_DATE,
    sources: [PNC_SOURCE, COURTS_SOURCE, ONS_SOURCE, METHOD_SOURCE],
    keyFigures: [
      { label: "Six groups without violence, main model", value: hrange("bench.six.2020-2025"), note: BOTH_BASES },
      { label: "Six groups without violence, every sensitivity", value: hrange("benchAll.six.2020-2025"), note: "straddles 1" },
      { label: "Theft, every sensitivity", value: hrange("benchAll.theft.2020-2025"), note: "below on every construction" },
      { label: "Sexual offences, every sensitivity", value: hrange("benchAll.sexual.2020-2025"), note: "not distinguishable from 1" },
      { label: "Sexual assault on a female (20A.2), every sensitivity", value: hrange("benchAll.20A.2.2020-2025"), note: "above for usual residents; not tested against people not usually resident" }
    ],
    table: {
      title: "Ratio to the age and sex benchmark, 2020 to 2025",
      caption: `Low to high, on the ${BOTH_BASES}. 1 means the share recorded under a foreign nationality matches what age and sex predict. Violence is left out because the police computer count breaks in 2023.`,
      columns: ["Offences", "Main model", "Every sensitivity"],
      rows: [
        ["Six groups, without violence", hrange("bench.six.2020-2025"), hrange("benchAll.six.2020-2025")],
        ["Theft", hrange("bench.theft.2020-2025"), hrange("benchAll.theft.2020-2025")],
        ["Robbery", hrange("bench.robbery.2020-2025"), hrange("benchAll.robbery.2020-2025")],
        ["Criminal damage and arson", hrange("bench.cda.2020-2025"), hrange("benchAll.cda.2020-2025")],
        ["Drug offences", hrange("bench.drugs.2020-2025"), hrange("benchAll.drugs.2020-2025")],
        ["Possession of weapons", hrange("bench.weapons.2020-2025"), hrange("benchAll.weapons.2020-2025")],
        ["Sexual offences", hrange("bench.sexual.2020-2025"), hrange("benchAll.sexual.2020-2025")],
        ["Rape of a female aged 16 or over (19C)", hrange("bench.19C.2020-2025"), hrange("benchAll.19C.2020-2025")],
        ["Sexual assault on a female (20A.2)", hrange("bench.20A.2.2020-2025"), hrange("benchAll.20A.2.2020-2025")]
      ],
      source: "Asylum Stats analysis of Ministry of Justice, ONS and other official data, 18 December 2026",
      sourceUrl: PNC_PAGE
    },
    basis: [
      "The benchmark asks what share of conviction occasions the non-UK population would have if every age and sex band, ages 10 and over, had the whole population's conviction rate for that offence in the courts data. The ratio of the recorded share to that expected share is a ratio to the age and sex benchmark, not a rate of offending.",
      `It is given on two population measures, the ${BOTH_BASES}: people born outside the UK, and people holding a non-UK passport and no UK one. Naturalised British citizens pull the two in opposite directions and which is nearer the truth is not known, so both are always shown.`,
      `The figure for sexual assault on a female assumes the people convicted are usually resident. The data cannot test that. The ratio would reach 1 if about ${h("breakeven.lowestMain")} of those occasions, from the lowest main-model ratio, involved people not usually resident; no source measures the real share.`
    ],
    questions: [
      {
        question: "Is the six-group result settled?",
        answer: `No. It is below 1 on the main model, which uses annual population estimates. Across every sensitivity, including Census 2021 populations held fixed, the range is ${hrange("benchAll.six.2020-2025")}, which straddles 1.`
      },
      {
        question: "Can the data say anything about asylum?",
        answer: "No. The Police National Computer data hold no immigration status, so no figure here says anything about any immigration route."
      }
    ],
    relatedFindings: published(CONVICTIONS_FINDINGS[1].slug, CONVICTIONS_FINDINGS[2].slug),
    relatedExplainers: ["share-of-convictions-recorded-under-a-foreign-nationality", "why-nationality-crime-league-tables-are-unreliable"],
    relatedPages: [...SECTION_LINKS, { href: offenceView("theft"), label: "Theft offences, by recorded nationality" }]
  };
}

function leagueTables(): Explainer {
  return {
    slug: "why-nationality-crime-league-tables-are-unreliable",
    topic: "crime",
    question: "Why are nationality league tables of crime unreliable?",
    seoTitle: "Why nationality league tables of crime are unreliable",
    seoDescription: `The expected foreign share of conviction occasions is ${h("expected.six.2020-2025.birth")} or ${h("expected.six.2020-2025.passport")}, depending on which population is counted. A ranking hides that.`,
    figure: `${h("expected.six.2020-2025.birth")} or ${h("expected.six.2020-2025.passport")}`,
    figureLabel: "expected foreign share of conviction occasions, six offence groups without violence, 2020 to 2025, on the country of birth and passport bases",
    answer:
      `Because the answer depends on which population is counted. On age and sex alone, ${h("expected.six.2020-2025.birth")} of conviction occasions in six offence groups without violence, 2020 to 2025, would be expected under a foreign nationality counting people born abroad, ` +
      `or ${h("expected.six.2020-2025.passport")} counting people holding a non-UK passport and no UK one. A single-number ranking picks one and hides the other, along with unknown nationality and suppressed counts.`,
    asAt: "2025-12-31",
    asAtLabel: "2020 to 2025",
    published: RELEASE_DATE,
    sources: [PNC_SOURCE, COURTS_SOURCE, ONS_SOURCE, METHOD_SOURCE, { label: `${ICO.publisher}, decision notice ${ICO.reference}, ${ICO.date}`, url: ICO.url }, { label: `Ministry of Justice, ${ICO.withdrawal.title}, ${ICO.withdrawal.date}`, url: ICO.withdrawal.url }],
    keyFigures: [
      { label: "Expected share, country of birth basis", value: h("expected.six.2020-2025.birth"), note: "six offence groups without violence, 2020 to 2025" },
      { label: "Expected share, passport basis", value: h("expected.six.2020-2025.passport"), note: "six offence groups without violence, 2020 to 2025" },
      { label: "Recorded share, same groups and period", value: hr("share.six.2020-2025"), note: "conviction occasions with a recorded nationality" },
      { label: "Counts below this suppressed in the release", value: h("release.threshold"), note: "the Ministry's own threshold" }
    ],
    basis: [
      `Four things can move a nationality's position whatever the real difference. Which population is counted: born in the country, or holding its passport. How many conviction occasions have no recorded nationality, which for sexual offences runs from ${UNKNOWN_SEXUAL} a year. Suppression of every count below ${h("release.threshold")}. And the police computer's break in violence counts from 2023.`,
      `This section gives each nationality a result and its range on the usable population measures, lists nationalities alphabetically, and prints no rank number. The full table can be grouped by result or ordered by range; a range order uses the end of each range nearest 1 and keeps the whole range beside it. A result is above or below only if it holds on every test, including the strictest, and an unreliable passport measure enters no range. The full table is at ${CONVICTIONS_TABLE_PATH}.`,
      ICO_SENTENCE
    ],
    questions: [
      {
        question: "Does this section rank nationalities?",
        answer: `No. Each nationality with enough conviction occasions has a result for each offence group (${VERDICT_ORDER.map((v) => VERDICT_LABEL[v].toLowerCase()).join(", ").replace(/, ([^,]+)$/, ", or $1")}) with its range on the usable population measures. They are listed alphabetically, and no rank number is printed. The full table can be grouped by result or ordered by the end of each range nearest 1; results that cannot be told from the benchmark are not ordered against each other, and nothing is ordered by conviction occasions.`
      },
      {
        question: "Why not just divide convictions by population?",
        answer: "Because conviction rates differ sharply by age and sex, and the population from each country has its own age and sex profile. A crude rate compares a group of young men with a whole population. The age and sex benchmark corrects for that."
      }
    ],
    relatedFindings: published(CONVICTIONS_FINDINGS[3].slug, CONVICTIONS_FINDINGS[0].slug),
    relatedExplainers: ["share-of-convictions-recorded-under-a-foreign-nationality", BENCHMARK_SLUG],
    relatedPages: SECTION_LINKS
  };
}

export function crimeExplainers(): Explainer[] {
  return [shareOfConvictions(), againstBenchmark(), leagueTables()];
}
