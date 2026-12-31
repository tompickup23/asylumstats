/**
 * /llms.txt in the llmstxt.org format: a short map of the site for language-model agents.
 *
 * Stated plainly, because it is easy to oversell: no search engine documents reading this
 * file, and Google says Search ignores it and that it neither helps nor harms ranking. It
 * is here for agents and tools that fetch it when a user points them at the site. It costs
 * one prerendered file, and the explainer list is built from getExplainers(), so it stays
 * current without anyone editing it. tests/engine-llms-txt.test.ts checks that it lists
 * every explainer, that every link resolves to a built page or file, and that it uses no
 * dashes as punctuation.
 */
import { ASYLUM_CRIME_HUB_PATH } from "../lib/asylum-crime-register";
import type { APIRoute } from "astro";
import { SITE_NAME, SITE_URL, buildAbsoluteUrl } from "../lib/site";
import { explainerPath, getExplainers } from "../lib/explainers";
import { getLeagueTables, tableCsvPath, tablePath } from "../lib/league-tables";
import { NATIONALITY_PAGES, nationalityPagePath } from "../lib/convictions-section";
import { PRISONERS_PATH } from "../lib/prison-nationality";
import { HUB_HEADING, NATIONALITIES_PATH, nationalityProfiles } from "../lib/nationality-pages";
import { iwScopePages } from "../lib/league-tables/kit-illegal-working";

export const prerender = true;

const link = (label: string, path: string, note: string) => `- [${label}](${buildAbsoluteUrl(path)}): ${note}`;

function buildLlmsTxt(): string {
  const explainers = getExplainers();
  const tables = getLeagueTables();
  return [
    `# ${SITE_NAME}`,
    "",
    "> An independent UK site that tracks asylum support, hotel use, Home Office spending and local area " +
      "pressure from official statistics. Every figure is read from a published source (Home Office, Ministry " +
      "of Justice, ONS, National Audit Office and others), carries that source and its date, and is refreshed " +
      "when a new release comes out.",
    "",
    "## Main pages",
    "",
    link("Places", "/places/", "asylum support and resettlement figures for local authorities across the UK, with a page for each."),
    link("National picture", "/national/", "UK totals from the latest Home Office immigration statistics release."),
    link("Regions", "/regional/", "the same figures by English region and nation."),
    link("Questions answered", "/explained/", "short answers to the questions people search for, each with its figure, source and date."),
    link("What asylum costs", "/findings/true-cost-of-asylum/", "the annual cost of the asylum system, built from audited accounts and published estimates."),
    link("Cost by area", "/cost/", "each area's asylum support priced at published Home Office rates."),
    link("What the Home Office publishes", "/what-the-home-office-publishes/", "Home Office spending over £25,000 on asylum, set against the audited total."),
    link(HUB_HEADING, NATIONALITIES_PATH, "asylum claims, initial grant rates, people awaiting a decision, people on asylum support and returns for every nationality the Home Office names, from Immigration system statistics. Counts of events in the asylum system, not of people living in the UK."),
    ...nationalityProfiles().map((p) => link(`${p.displayName}: asylum claims, decisions and returns`, p.path, "claims, route recorded before the claim, initial decisions and grant rate, people waiting, support, returns, detention, age disputes and resettlement for this recorded nationality.")),
    link("Illegal working penalties", "/illegal-working/", "illegal working penalties the Home Office named, by council, beside penalties issued and collected, each with its source."),
    link("Convictions by nationality", "/convictions-by-nationality/", "conviction occasions on the Police National Computer by recorded nationality, 2020 to 2025, from the Ministry of Justice release of 18 December 2026: shares with ranges, an age and sex benchmark and the faults in the release. Occasions, not people; the data hold no immigration status."),
    link("Convictions by recorded nationality and offence, 2020 to 2025", "/tables/convictions-by-nationality/", "every recorded nationality, listed alphabetically, with its conviction occasions, the number expected from age and sex, and its ratio to the age and sex benchmark on the usable population measures."),
    ...NATIONALITY_PAGES.map((p) => link(`Convictions recorded under ${p.demonym} nationality`, nationalityPagePath(p.slug), "conviction occasions in England and Wales, 2020 to 2025, by offence group, against the number expected from age and sex.")),
    link("Asylum seeker crime", ASYLUM_CRIME_HUB_PATH, "this site's own record of UK court cases where a source says the offender had claimed asylum or was a refugee before they were convicted, by type of crime and by nationality. Cases found, not an official count and not a rate."),
    link("Foreign prisoners by nationality", PRISONERS_PATH, "people held in custody in England and Wales on one day, by recorded nationality, from the Ministry of Justice quarterly tables."),
    "",
    "## Questions answered",
    "",
    ...explainers.map((e) => link(e.question, explainerPath(e.slug), e.seoDescription)),
    "",
    "## League tables",
    "",
    link("League tables", "/tables/", "every UK council in the Home Office local authority table, one list per measure, and four council money tables from the grants register, council returns and Home Office payment files."),
    ...tables.map((t) => link(t.title, tablePath(t.slug), t.seoDescription)),
    "",
    "## Illegal working penalties by region and nation",
    "",
    ...iwScopePages("group").map((p) => link(p.title, p.path, p.description)),
    "",
    "## Illegal working penalties: each council and the councils either side of it",
    "",
    ...iwScopePages("near").map((p) => link(p.title, p.path, p.description)),
    "",
    "## Method and sources",
    "",
    link("Methodology", "/methodology/", "how each figure is read, and the rules that keep different measures apart."),
    link("Sources", "/sources/", "every publication the site reads, with its scope."),
    link("Corrections", "/corrections/", "every correction, dated."),
    link("About", "/about/", "who runs the site, how figures are checked, licences and contact."),
    link("News", "/news/", "dated pieces on new releases and announcements, newest first."),
    "",
    "## Data downloads",
    "",
    link("figures.json", "/figures.json", "figures printed on the site, each with its page, value, basis and source."),
    link("local-authority-asylum-support.csv", "/data/local-authority-asylum-support.csv", "people on asylum support in each local authority by accommodation type, from the Home Office release, with rates per 10,000 people."),
    ...tables.filter((t) => t.csvPath).map((t) => link(`${t.slug}.csv`, tableCsvPath(t.slug), `the ${t.title.toLowerCase()} table as a file, in its default order.`)),
    link("area-cost.csv", "/data/area-cost.csv", "the cost model behind /cost/, one row per area."),
    link("area-cost-metadata.json", "/data/area-cost-metadata.json", "sources, notes and UK totals for area-cost.csv."),
    link("ho-asylum-entities.json", "/data/ho-asylum-entities.json", "organisations paid against an asylum classification in Home Office spending over £25,000."),
    link("RSS feed", "/feed.xml", "new findings and data releases."),
    "",
    "## Licence",
    "",
    "Home Office and other government figures are Crown copyright, reused under the Open Government Licence v3.0 " +
      "(https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). National Audit Office figures " +
      "are National Audit Office copyright, not Open Government Licence; cite them and link the report. " +
      `Please cite ${SITE_NAME} (${SITE_URL}) and the original source when reusing a figure.`,
    ""
  ].join("\n");
}

export const GET: APIRoute = () =>
  new Response(buildLlmsTxt(), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8"
    }
  });
