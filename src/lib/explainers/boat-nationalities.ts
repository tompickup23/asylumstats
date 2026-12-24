/**
 * Which nationalities cross the Channel in small boats: built on the quarterly mart behind the
 * charts on /routes/ (src/lib/small-boat-nationalities.ts), so each refresh rewrites it. Counts
 * are arrivals by recorded nationality, never claims, grants or people still in the UK.
 */
import { fmtInt, routesRelease } from "../headline-figures";
import {
  boatNationalitySummary,
  leaderRunsText,
  leaderSentence,
  listOf,
  loadBoatNationalities,
  partYearLabel
} from "../small-boat-nationalities";
import type { Explainer } from "./types";

function boatNationalities(): Explainer {
  const { source, quarters } = loadBoatNationalities();
  const s = boatNationalitySummary();
  const { window, partYear, completeYears } = s;
  const [first, ...rest] = window.ranked;
  const next = listOf(rest.slice(0, 4).map((row) => row.name));
  const share = ((first.value / window.total) * 100).toFixed(0);
  const lastYear = completeYears.at(-1)!;
  const nextDue = routesRelease().nextEditionDueBy;
  const sourceLabel = `${source.publisher}, ${source.title}, table ${source.table}`;

  return {
    slug: "which-nationalities-cross-the-channel-in-small-boats",
    topic: "arrivals",
    question: "Which nationalities cross the Channel in small boats?",
    seoTitle: "Which nationalities cross the Channel in small boats?",
    seoDescription: `${first.name} was recorded for ${fmtInt(first.value)} of ${fmtInt(window.total)} small boat arrivals in the ${window.label}. The main nationalities, and how they changed.`,
    figure: fmtInt(first.value),
    figureLabel: `arrivals recorded as ${first.name}, ${window.label}`,
    answer:
      `${first.name} was the largest recorded nationality among people detected arriving in small boats in the ${window.label}: ` +
      `${fmtInt(first.value)} of ${fmtInt(window.total)}, or ${share}%. Next were ${next}. ` +
      `The largest nationality in each complete year was ${leaderRunsText(s)}.`,
    asAt: window.periodEnd,
    published: source.releaseDate,
    nextUpdate: nextDue ? { date: nextDue, label: "Home Office quarterly statistics, next edition due by" } : undefined,
    sources: [{ label: sourceLabel, url: source.sourceUrl }],
    keyFigures: [
      ...window.named.map((row) => ({ label: row.name, value: fmtInt(row.value) })),
      { label: "All other nationalities", value: fmtInt(window.other), note: `includes ${fmtInt(window.withoutCountry)} recorded without a country` },
      { label: "All small boat arrivals detected", value: fmtInt(window.total), note: window.label }
    ],
    table: {
      title: "The largest recorded nationality, year by year",
      caption:
        `People detected arriving in small boats in each complete calendar year, ${completeYears[0].year} to ${lastYear.year}.` +
        (partYear ? ` ${partYear.year} is left out because it is not finished.` : ""),
      columns: ["Year", "Largest nationality", "Its arrivals", "All arrivals"],
      rows: [...completeYears].reverse().map((y) => [y.year, y.ranked[0].name, fmtInt(y.ranked[0].value), fmtInt(y.total)]),
      source: sourceLabel,
      sourceUrl: source.sourceUrl
    },
    basis: [
      "The count is people detected on arrival, or detected in the Channel and brought to the UK, after crossing in a small boat. Nationality is the one recorded in the latest information the Home Office held when it drew the data, and can differ from the one first given.",
      "These are arrivals. They are not asylum claims, not decisions or grants, and not a count of people still in the UK.",
      `Some people have no country recorded. In the ${window.label} that was ${fmtInt(window.withoutCountry)} people, ${fmtInt(window.notRecorded)} of them listed as "Not currently recorded". They are in every total here but are never named as the largest nationality.`,
      "The Home Office also publishes a daily count of small boat arrivals. It is a separate publication, its totals for a year can differ slightly, and it does not give nationality, so the two are not mixed on this page."
    ],
    questions: [
      {
        question: "Has the main nationality in small boats changed?",
        answer: `${leaderSentence(s)}. By complete calendar year the largest was ${leaderRunsText(s)}.`
      },
      {
        question: "How many nationalities arrive by small boat?",
        answer: `${fmtInt(window.ranked.length)} nationalities were recorded among small boat arrivals in the ${window.label}. The ${window.named.length} largest account for ${fmtInt(window.total - window.other)} of the ${fmtInt(window.total)} people.`
      },
      ...(partYear
        ? [{
            question: `Which nationalities have arrived by small boat in ${partYear.year}?`,
            answer: `In ${partYearLabel(partYear)}, part of a year, the largest recorded nationalities were ${listOf(partYear.ranked.slice(0, 5).map((row) => `${row.name} (${fmtInt(row.value)})`))}, out of ${fmtInt(partYear.total)} people. A part year should not be set against a whole one.`
          }]
        : []),
      {
        question: "Where do these figures come from?",
        answer: `The Home Office's quarterly immigration statistics, table ${source.table}, which gives small boat arrivals by nationality for every quarter from ${quarters[0]} to ${quarters.at(-1)}.`
      }
    ],
    relatedFindings: ["small-boats-arrivals", "grant-rate-league-table"],
    relatedExplainers: ["how-many-small-boats-have-crossed-this-year", "uk-asylum-grant-rate"],
    relatedPages: [{ href: "/routes/#small-boat-nationalities", label: "The nationalities as charts" }]
  };
}

export function boatNationalityExplainers(): Explainer[] {
  return [boatNationalities()];
}
