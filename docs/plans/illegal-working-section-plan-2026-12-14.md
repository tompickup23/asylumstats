# Asylum Stats: an illegal working section. Plan, 14 December 2026

> **Status at close of 14 December 2026.** Built as draft pull requests 215, 216, 217, 219 and 218, all fact-checked, fixed and passing CI; none merged. Merge order: 215, 216, 217, 219, then 218. One rule here is superseded: counts are **penalties on the Home Office's named lists**, not "employers named" (an employer penalised more than once counts each time). October 2024 was a change of format (one national list for six regional ones), not of the naming rule.


Local working copy (untracked). Nothing here is built, published or written to the register.
Inputs read today: the penalty store (`~/observatory-data/raw/illegal_working_penalties/`), the research
folder (`~/tompickup.co.uk/docs/research/sponsor-licences/`), the estate pack (`Website_Audits/` in Reports:
`ideas.csv`, `idea_fits.csv`, `kit_adoption.csv`, `roadmap.csv`, `Traffic/seo/`), the Estate Kit README and
parts list, and this site at `main` 5d42b25. Two research agents read the public web: official sources and the
search results. **Every external figure below was read by an agent, not by me. Each needs `/fact-check`
against the primary document before it is published.**

## 1. The one-line case

The Home Office overwrites its named list every quarter, publishes national totals only, and told Parliament
on 14 December 2026 (written answer UIN 49894) that it holds no local authority breakdown because penalties
are recorded "by postcode rather than by local authority". The store holds every list from July 2008 to June
2026 with postcodes. So the site can publish the one thing nobody has: **the whole record, by council, with
its gaps stated.**

## 2. What changed since the first outline

| Finding | Consequence |
|---|---|
| The named list is a subset. GOV.UK's publication rule: an employer is named if it has not paid 28 days after appeal rights end, or on any second or later penalty | Every count is "employers named by the Home Office", never "penalties issued". This must be in the title of the table and the first line of the finding |
| Table CP_02 (Home Office, Immigration Enforcement data, July to September 2026) gives all penalties issued and gross value by quarter from 2016 | A second, official basis. Named list and CP_02 sit side by side under the `basis` rule; they are never summed or divided into one rate without the label `derived` |
| Written answer UIN 48370 (4 December 2026) gives cash collected per quarter: £47.2m over 2025 Q1 to 2026 Q3. CP_02 gross value issued over the same quarters sums to £243.0m | The strongest accountability line available: issued beside collected. Different bases (cash received in any issue year against gross value before appeals and discounts), so shown as two columns, not a collection rate |
| Home Office Annual Report and Accounts 2025 to 2026 (HC 440), Trust Statement: civil penalty receivables £201.1m before impairment, impairment £144.7m, £34.3m written off | Audited account basis. Covers all immigration civil penalties, not only illegal working. Say so |
| No count of asylum seekers granted permission to work is published anywhere found | A line for `/what-the-home-office-publishes/`, and a Freedom of Information request for Tom to file |
| The permitted jobs for asylum seekers narrowed on 26 March 2026 to graduate-level roles (guidance version 18.0) | The explainer's main news; most ranking pages predate it or bury it |
| Section 48 of the Border Security, Asylum and Immigration Act 2025 extended right to work checks to gig and other arrangements from 1 October 2026 | Second explainer hook; also a rule-change marker on every chart |
| Sponsor guidance Part 3, Annex C2 row a: the Home Office "will normally revoke" a licence after a first-breach penalty | Strengthens the 159 still-licensed finding. It stays held (section 9) |
| Two rivals exist. deported.co.uk: one quarter of names, visits and arrests by region. A pages.dev site: map and penalties per 1,000 businesses by council, latest list only, undated | Neither has history, gaps, method or a per-council page. That is the lane |

## 3. Shape: a section, not one article

Hub at `/illegal-working/`, in the menu under the existing research group. Everything below hangs off it.

| # | Page | URL | Built from |
|---|---|---|---|
| 1 | Hub: what is published, what is not, the four headline figures each with its basis | `/illegal-working/` | new page, under 200 lines, components extracted |
| 2 | League table: employers named for illegal working, by council, 2009 to 2026 | `/tables/illegal-working-penalties-by-council/` | existing `src/lib/league-tables/` builder, CSV at `/data/tables/` |
| 3 | Finding: the whole record, with the reel | `/findings/illegal-working-penalties-2008-2026/` | findings collection, `rendered.html` template |
| 4 | Finding: issued beside collected | `/findings/illegal-working-penalties-issued-and-collected/` | CP_02, UIN 48370, HC 440 |
| 5 | Explainer: Can asylum seekers work in the UK? | `/explained/can-asylum-seekers-work/` | `src/lib/explainers/`, new topic "work" |
| 6 | Explainer: How many illegal working arrests are there? | `/explained/illegal-working-arrests/` | Home Office enforcement activity note, visits and arrests by region and sector, half-years from 2019 |
| 7 | Explainer: How much is the fine for employing an illegal worker? | `/explained/illegal-working-fine/` | SI 2024/82, code of practice, CP_02 |
| 8 | News: the Home Office says it cannot count penalties by council | `/findings/` with `content_type: news` | UIN 49894, links to page 2 |
| 9 | Place page row: this council's named employers, all years and last four quarters, linked to the table | `places/[code]` | one small component reading the mart |
| 10 | Glossary entries: civil penalty, right to work check, permission to work, closure notice, sponsor licence | `/glossary/` | existing page |

Order of value: 2 and 9 first (place pages are 67% of loads and the local query is the winnable one), then 3,
8, 5, 4, 6, 7.

## 4. Search

**Observed 14 December 2026, Google UK, no volume data.**

| Query group | Who ranks | Verdict |
|---|---|---|
| "businesses fined illegal working [town]", "full list of [county] businesses fined" (a related search on four queries) | Local papers, one quarter per article; GOV.UK latest quarter | **Winnable.** No cumulative per-council answer exists |
| "illegal working fines by area", "illegal working map uk" | A GOV.UK regional page that ended in 2024; a 2019 infographic | **Winnable** |
| "companies fined for illegal workers" (all years) | GOV.UK, overwritten each quarter | Winnable as a dataset and a count; searchers who want names will bounce (section 8) |
| "how many illegal working arrests" | GOV.UK, news | Winnable for the long series by region and sector |
| "can asylum seekers work in the uk" | AI Overview, GOV.UK, Commons Library, charities | Hard. Build it as the bridge page and for internal links, not for rank |
| "how much is the fine for employing illegal workers" | GOV.UK, law firms, paid ads | Saturated. Short explainer only, for People also ask |

**What to do about it.**

- **Titles in the Home Office's own words.** Its page is "Illegal working civil penalties for UK employers:
  1 April to 30 June 2026". Table title: "Illegal working penalties by council: employers named, 2009 to
  June 2026". The period in the title moves with each list, as the small boats title does.
- **Place pages carry the local answer.** One sentence built from data: "The Home Office has named N employers
  in Burnley for illegal working since 2009, M of them in lists covering the last year." No new thin page per
  council; the 361 that exist already rank. Add the phrase to the place description only if the pixel budget
  test allows.
- **County and region rollups** for the "full list of Sussex businesses" pattern: the table filters by county
  and region, and `places/counties/[county]` gets the same row.
- **People also ask, answered where shown** (as observed): what jobs can asylum seekers do; why are they not
  allowed to work; how much do employers get fined; is a civil penalty a criminal offence; what is classed as
  illegal working. Each is a short section on explainer 5 or 7, with FAQ markup only if the site already uses
  it on explainers.
- **Dataset markup.** `Dataset` and `DataDownload` JSON-LD on the table and the hub, through `src/lib/datasets.ts`,
  with `temporalCoverage` 2008/2026 and the licence (Open Government Licence v3.0 for the Home Office lists).
  An all-years file is the citeable asset nobody else has.
- **Video.** The reel on finding 3 with a poster frame, a text transcript of every on-screen figure and
  `VideoObject` markup.
- **Registries.** New pages enter `getExplainers()`, the league table index, the sitemap, the search index,
  `llms.txt`, the feed and the OG card route. `tests/explainers.test.ts` and the link guard then cover them.
- **Release day.** The next named list (July to September 2026) is not out; the last came on 30 November.
  Transparency data for the fourth quarter is due 25 February 2027, 09:30. Add both to
  `Traffic/seo/calendar.csv`. The table, the place rows and the titles refresh the same day, then IndexNow.
- **Internal links.** Hotels explainer and cost finding link to explainer 5 (support of £49.18 a week is the
  context for the work ban); explainer 5 links to the table; the table links to each place page.
- **Outreach, counts only.** Local papers already write this story each quarter. A per-council history is the
  line they lack. Record pick-ups on `/cited-by/` under its existing rules.

## 5. Estate Kit

The site has only the token block; R741 (the 32 undecided parts) is still with Tom. The kit's stop rule (R682)
says no new own version of a part the kit has built. So this section should be **the first feature drawn on
kit forms**, which is what section 6 of the 18 November plan already recommended for new work.

| Need | Kit part | Note |
|---|---|---|
| Named employers by list year | `zeroBar` | Bars from zero. Missing list periods drawn as gaps with a label, never interpolated. Not `line`: the lists are not a trend |
| Council ranking | `rankedBars` | Recommended on 18 November for the fair share table; `/tables/` was then built without it. Use the existing table builder now and swap both tables together when the kit is vendored |
| Four headline figures on the hub | `statTile` | Replaces a new use of `KpiCard.astro` |
| Issued beside collected | `zeroBar`, two panels | Two bases, so two panels with their own source lines. Never one stacked bar. `billAnatomy` stays waived for the same reason |
| Map by council | `areaMap` | Rate per 10,000 businesses, script free, a link per area. Needs the parity check the November plan asked for. Until then, the reel's final frame as a still |
| A council's place among all councils | `positionStrip` | Replaces `BenchmarkStrip.astro` when swapped |
| Every figure once, with its source line | figure record | Start here: about a dozen figures, all new, none typed in a page. The same record feeds the page, the OG card and the reel end card |
| Sentence, list and table under each chart | comes with kit charts | Idea I033; do not hand build |
| Reel colours and type | `python/estate_kit/tokens.py` | The reel uses the tompickup card palette and Big Shoulders. Re-render from the Asylum Stats skin so film and page match |

**If Tom has not decided R741 when the build starts:** build pages 2, 8, 9 and 10 (no chart needed) and hold
the charts. Do not write a new chart component.

## 6. Ideas pipeline

**Existing ideas this uses** (checked against Asylum Stats on 18 November unless noted):

| Idea | Use here |
|---|---|
| I014 Say the record is not complete | The gap notes: no lists October 2010 to June 2011, three quarters of 2012 and 2013, one list for October 2019 to December 2020 |
| I006 Print the limitation on the tool | On the table itself: "named employers, not all penalties; the worker's status is not published" |
| I600 Share against share | A council's share of named employers beside its share of UK businesses, 1.0 as even |
| I601 Everything that moved, on the day | A list-day view: each council's new named employers this quarter |
| I604 One table, three dropdowns | Region, period, measure; download of exactly that view |
| I055 Show the revision | Six rows later removed or changed by the Home Office; the anonymous national report prints a value that reads as thousands |
| I607 Last confirmed on | UIN 49894 and 48370 carry answer dates beside publication dates |
| I031 Chart footer, I033, I052 | Through the kit parts above |
| I035 Dot-density map (held: "placement implies knowledge the site lacks") | Its `revive_if` is met here: each dot is one listed penalty at its published postcode. Note that on the row; the reel is the prototype |

**New rows to add to `ideas.csv`** (ids assigned when the Reports pull request is opened; `origin` Asylum Stats):

| Name | Pattern | Status |
|---|---|---|
| Keep what the publisher overwrites | Where a body replaces each edition with the next, hold every edition and publish the series with its gaps named | open |
| Answer the refused question | Where a body tells Parliament it cannot give a breakdown, build it from the body's own published rows and cite the answer beside it | open |
| The subset beside the total | Where a published list is only part of a total published elsewhere, show both and the rule that decides who is listed | open |
| Issued beside collected | Set what a body levied beside what it collected, as two bases, without a rate | open |
| Rule marks on the series | Draw each change of rule as a marked line on the chart so a step is not read as a trend | open |
| Two registers that should talk | Match a body's sanction list to its own licence list and count the overlap, names withheld | held: waits on Tom, section 9 |
| The edition in the title | Put the period of the latest edition in the page title and move it on each release | shipped elsewhere (small boats); record the pattern |
| Named employer search | Let a reader search the named list across all years | refused unless Tom changes the people rule: individuals, and names the Home Office has since taken down |
| Row-level open file | Publish each penalty with postcode and value | refused: one join to GOV.UK restores the name |
| Owner nationality of penalised firms | Count penalised firms by owner's declared nationality | refused: no nationality-to-crime claims |
| Food hygiene overlap | Match named premises to hygiene ratings | held: a rival does it; premises-level means names |
| Repeat premises | Count postcodes named more than once (2,023 postcodes appear twice or more) | held: a postcode is not a premises; needs address matching |

Register rows for `roadmap.csv` follow the same pull request: one per page in section 3, one for the pipeline,
one for the kit adoption, each with its source and target date.

## 7. Data and pipeline

- **Mart, committed; store stays outside the repo.** A script in `scripts/transform/` reads
  `penalties_all.csv` and the ONS Postcode Directory (November 2026) and writes `src/data/live/illegal-working-penalties.json`:
  council by list year, count and published value, plus the national year table and the coverage notes. The same
  route as the deprivation extract, because CI cannot see `~/observatory-data`.
- **No names in the repo.** A test fails if the mart or any file under `src/data` carries `liable_party`,
  `business_name`, `address` or a full postcode.
- **Counts as already checked in the store:** 14,513 distinct penalties, £317.7m as published; 13,302 from
  September 2009, 13,197 placeable (105 dropped: 27 with no usable postcode, 78 not in the directory, none
  guessed). Median named penalty £15,000 in every list year 2018 to 2023, £40,000 in 2024, £45,000 in 2025.
- **Denominator.** Businesses per council from ONS "UK business: activity, size and location" (the workbook, not
  the Nomis API, which the guard blocks). Not yet fetched. Without it the table shows counts and value only.
- **Official series, fetched by script:** CP_02 (penalties issued and gross value, quarterly from 2016); the
  enforcement activity note (visits and arrests by region and sector, half-years from 2019); SC_01 (sponsor
  licences suspended and revoked, from 2012). Figures from written answers go in `official-figures.ts` with
  their dates, since they do not refresh.
- **Refresh.** `npm run ingest:penalties` reads the GOV.UK content API for the list page; a new period appends
  to the store and rebuilds the mart. Tests check shape and cross-source agreement (for example, named
  employers in a year never exceed CP_02 penalties issued for the matching quarters by more than the timing
  lag allows). No pinned figures.
- **Known disagreement to state, not fix:** visits and arrests for 2025 are 12,791 and 8,971 in the regional note
  and 12,831 and 9,008 in the annual report narrative. Cite one, name the other.

## 8. Rules that shape the copy

1. **Status of the worker is not published.** No sentence may link a penalty count to asylum seekers. The only
   published asylum figure found is 53 asylum support reviews from Operation Equalize (Home Office, 22 July 2025).
2. **Named, not all.** Section 2, row one.
3. **Not a trend.** Listing rules changed in 2012 and October 2024; the maximum rose on 13 February 2024. Year
   totals appear with rule marks; no "up X per cent" headline.
4. **List period, not offence date.** A penalty is listed after appeals end.
5. **Postcode is the employer's address as published**, which can differ from where the work was done.
6. **No names at launch**, of people or businesses. The page links to the current GOV.UK list for readers who
   want them. This costs some of the "full list" searches and is the right trade until Tom rules otherwise.
7. **Hardness at the system:** uncollected penalties, unpublished counts, a register that keeps penalised
   sponsors. Not at workers.

## 9. Held, with the gate for each

| Item | Why held | Gate |
|---|---|---|
| 159 penalised companies still on the sponsor register | A work visa story, and Tom took it off the reel on 14 December. 61 licences first appear under 12 months before the list period | Tom's decision on where it runs. If here: counts only, Annex C2 quoted, SC_01 revocations beside it |
| Dormant sponsors, connected companies, council payments | Leads or no finding | tompickup.co.uk or nowhere |
| Right to rent penalties (CP_03) | Sister series, a housing angle | After this section is live |
| Asylum support stopped after illegal working | No series published | Freedom of Information request |

## 10. Decisions for Tom

1. **Scope rule.** CLAUDE.md allows `route_specific` and `local_route_relevant` only. Recommend a third label,
   `enforcement_context`, limited to this section, with the worker-status rule written beside it.
2. **Names.** Recommend none. The alternative is limited companies only, lists of the last two years, each
   linked to GOV.UK.
3. **Kit.** Recommend this section as the first kit-form build, which means deciding R741 for six parts:
   `zeroBar`, `statTile`, `rankedBars`, `areaMap`, `positionStrip`, figure record.
4. **The sponsor finding.** Here, tompickup.co.uk, or held.
5. **Freedom of Information requests** in Tom's name: asylum seekers granted permission to work by year;
   asylum support reviewed or stopped after illegal working; penalties collected by year of issue.
6. **The reel.** Settled 14 December 2026: Tom published it on the Asylum Stats YouTube channel as "Map of
   companies fined for illegal working penalties in the UK over time" (`https://www.youtube.com/shorts/O5T3df2C7QU`).
   Finding 3 embeds that video through `youtube-nocookie.com` (already allowed by the CSP), loaded on click, with
   a poster frame, a text transcript of every on-screen figure and `VideoObject` markup. No re-render.

## 11. Order of work

1. Decisions 1 and 2 (nothing ships without them).
2. One pull request: mart, the no-names test, league table, place page row, glossary, news piece on UIN 49894.
   No charts, so no kit dependency.
3. Second pull request, after decision 3: hub, findings 3 and 4, kit charts, figure records, the reel.
4. Third: explainers 5, 6 and 7; the official series fetchers; the refresh job.
5. Reports pull request: `ideas.csv` rows, `idea_fits.csv` checks, `roadmap.csv` rows, calendar dates.
6. `/fact-check`, `/present-check` and `/design-check` on each before it leaves draft.
