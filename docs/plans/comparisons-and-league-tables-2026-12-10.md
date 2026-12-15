# Comparisons and league tables: plan, 10 December 2026

Status: working plan, untracked in this repo. Its home is the Reports estate pack
(`Website_Audits/`), with register rows, once Tom has agreed the order.

## 1. What this adds

Asylum Stats holds every council's asylum support count but shows no single sortable table
of them, and sets them beside no other measure. This plan adds:

- a `/tables/` section: one search-shaped league table per page, every council on each;
- an area comparisons mart that sets support, dispersal housing and hotels beside income,
  deprivation, Homes for Ukraine and homelessness after asylum support;
- five findings drawn from that mart.

UK Demographics keeps anything that is not about the asylum system (section 8).

## 2. What the first pass showed (not fact-checked, not for publication)

English councils, Home Office local authority table at 30 September 2026.

| Test | Result |
|---|---|
| Median taxpayer income (HMRC table 3.14, 2023 to 2024), councils in fifths | Dispersal 19.5 per 10,000 in the lowest fifth, 2.5 in the highest. Hotels 0.8 and 3.4. Homes for Ukraine 14.6 and 39.7 |
| Rank correlation, dispersal rate with income | -0.54. Hotels with income +0.32. Homes for Ukraine with dispersal -0.60 |
| Deprivation, 2019 indices, 287 of 296 councils matched | Most deprived fifth: 45.8% of supported people, 27.3% of population, 51.3% of dispersal, 27.9% of hotels |
| Top 15 most deprived against top 15 by support rate | 7 on both lists. Blackpool, Knowsley and Hull are 72nd to 91st on the rate |
| Homelessness duties owed after leaving asylum accommodation, share of all duties | Mid Sussex 27.1%, Hillingdon 20.4%, Hounslow 20.1% (councils with 100 or more duties) |
| Weak links, no page | Temporary accommodation rate 0.00, population growth since 2011 0.01, Afghan schemes 0.12 |

Known traps found on the way:

1. **The area series breaks at December 2022.** The local table total goes from 61,574
   (30 September 2022) to 107,092 (31 December 2022): hotels joined the table. A trend across
   that date is two series, not one.
2. **Homes for Ukraine is cumulative arrivals; asylum support is a snapshot.** Any table
   that shows both says so in the column head and the caption.
3. **Nine English councils did not match the 2019 deprivation file** (recoded or merged
   councils, Sheffield and Barnsley among them). The 2025 indices are needed anyway.
4. **Deprivation has several council summaries** (average score, average rank, share of
   areas in the most deprived tenth). The page names the one used and why.

## 3. Accuracy rules for this work

These sit on top of the repo's own rules (CLAUDE.md) and the fact-check skill.

1. **One mart, one loader.** `scripts/transform/transform-area-comparisons.mjs` writes
   `data/marts/area_comparisons/area-comparisons.json` (synced to `src/data/live/`).
   `src/lib/area-comparisons.ts` is the only reader. Pages, findings, cards and tables read
   the lib. The file goes in the guarded list of `tests/shared-figure-sources.test.ts`.
2. **Every value carries its source.** Publisher, title, table, cell or row, edition and
   date, copied from the input marts. A comparison value is `derived` and names its inputs.
3. **No silent joins.** One code resolver for every input. The transform fails, by name, on
   any council in the Home Office table that an input does not hold, unless the council is in
   a written exceptions list with the reason (for example HMRC publishes no figure).
4. **Reconcile before publishing.** Fifths sum to the England total the Home Office
   publishes (`publishedEnglandTotals`); shares sum to 100; every rank is recomputed in a
   test from the values.
5. **Two implementations.** A second agent recomputes every headline figure from the raw
   workbooks in Python (`uv run`), not from the mart. A finding ships only when both agree
   to the last digit shown.
6. **Tests check shape and agreement, never a pinned release value.**
7. **Fair comparison.** Per-head tables carry a population floor, stated on the page, or a
   funnel plot (idea I046), so a small council does not top a table by chance.
8. **Wording.** Correlation is described as "tends to", never as cause. Nothing sets asylum
   beside crime. Findings aim at procurement and Home Office placement, not at people or
   towns. "People on asylum support" in body text; "asylum seekers" only where a title needs
   the search term, as the existing concentration finding does.
9. **Fact-check and present-check** run on every finding before it leaves draft, and
   design-check on every template.

## 4. The tables

Registry in `src/lib/league-tables/` (the `getExplainers()` pattern): the route, the hub,
the sitemap, the search index, llms.txt and the OG cards all read `getLeagueTables()`.

| Order | Page | Search term | Data | Register |
|---|---|---|---|---|
| 1 | Asylum seekers by council: number and per 10,000 | which councils have the most asylum seekers | held | new |
| 2 | Asylum hotels by council: people, never addresses | asylum hotels by area | held | new |
| 3 | Asylum, Homes for Ukraine and Afghan schemes by council | Ukrainian refugees by council | held | new |
| 4 | Councils with nobody on asylum support | areas with no asylum seekers | held | new |
| 5 | Fair share: share of support against share of population | asylum seekers per head | held | R745 |
| 6 | Homeless after asylum support, by council | refugee homelessness by council | PRs 190, 192 | R744 |
| 7 | Asylum support by council income and deprivation | asylum seekers deprived areas | mart (section 5) | new |
| 8 | Biggest rises and falls since the last release | asylum seekers increase | held | R750 |
| 9 | By region over time | asylum seekers by region | held | new |
| 10 | By constituency | asylum seekers in my constituency | held weights missing | R187, held |

Each page: an answer sentence written from the data, the table, a region filter, a CSV of
exactly the view shown, the source as the table caption, a cite line, the next release date,
and a link from every row to the council's page. Each council page gains one generated
sentence per table ("7th highest of 296 English councils"), linked back.

## 5. The findings

| Order | Working headline | Needs |
|---|---|---|
| 1 | Asylum housing goes to the poorest towns, asylum hotels to richer ones | mart, verification |
| 2 | Two refugee schemes, two maps: Ukraine and asylum | mart, verification |
| 3 | Where people become homeless after asylum support | PRs 190 and 192 merged |
| 4 | The most deprived councils that take few asylum seekers | 2025 indices |
| 5 | Has full dispersal worked? | 2025 indices; two series either side of December 2022 |

## 6. Beautiful data

- **One `LeagueTable` component.** Server-rendered and readable with no script; a small
  inline script adds sort, region filter and search. Tabular numerals, right-aligned
  numbers, a bar from zero inside the value cell, sticky council column, the source as the
  caption. Under 820px each row becomes a card. Light and dark.
- **Fifths chart.** Three zero-based bar panels (dispersal, hotels, Homes for Ukraine) by
  income fifth, same scale stated, table twin under it.
- **Two-list chart.** Top 15 on each measure as two ranked columns with lines joining the
  councils on both. This is the share card.
- **Cards.** One OG card per table and per finding from the existing card route.
- **Sentence, list, table under every chart** (idea I033), and the chart footer (I031):
  updated, next due, download, cite.

## 7. Estate Kit

Asylum Stats has taken the kit's token block only. R741 (Tom's decision on 32 parts) gates
vendoring, and kit decision X1 names UK Council Tax and UK Councils as the first sites for
RankedBars.

- **Now:** build to the kit's contract without vendoring. Tables follow the base table
  recipe (scrolling region, aligned numeric columns, source as caption). Charts take figure
  keys with publisher, title, table and edition, do not sort or clamp, draw null as Unknown,
  and carry a table twin. Colours come from the adopted token block only.
- **Ask of Tom, five parts of the 32:** adopt `ranked-bars`, `base-tables`, `figures`,
  `figure-check` and `vendor-guard` for this site. With a yes, the local components are
  swapped for the vendored ones at one tag in one PR, and R581 closes with it.
- **Kit candidates from this work:** the two-list chart and the sortable league table are
  not kit forms. Build them here first; propose them to the kit once a second site wants
  them (UK Councils and UK Food Hygiene both rank within a class).

## 8. What goes to UK Demographics

UKD bars ordering areas by value, so it holds context, not tables.

- Income, deprivation, median age and single-person households as place page context,
  drawn as a distribution with the place marked.
- Asylum support against net international migration (rank correlation 0.66 on the first
  pass): a migration page on UKD that links to the Asylum Stats tables.
- Ethnicity, language, schools and national insurance registrations stay on UKD with no
  asylum ranking beside them.
- Sister links both ways through the kit's sister link generator (kit PR 36) once merged.

## 9. Order of work

| Phase | Work | Runs on | Gate |
|---|---|---|---|
| A | Comparisons mart, loader, tests: income, schemes, dispersal and hotels | Opus 5.5 agent, own worktree, draft PR | none |
| B | League table component, `/tables/` registry and hub, tables 1 to 4 | Opus 5.5 agent, own worktree, draft PR | none |
| C | Independent recomputation of phase A from raw workbooks | Opus 5.5 agent, read only | A done |
| D | Findings 1 and 2, fifths chart, two-list chart | agent | C agrees; Tom fact-checks |
| E | 2025 deprivation fetch and columns; table 7; findings 4 and 5 | agent | Tom's yes to the download |
| F | Tables 5, 6, 8, 9; council page sentences | agent | PRs 190 and 192 merged for table 6 |
| G | Kit swap; UKD context panel and links | agent | R741 five parts; kit PR 36 |

Nothing merges or deploys without Tom's yes. Every PR is a draft until its figures are
verified.

## 10. Decisions for Tom

1. Ordering by value on Asylum Stats for official counts in one edition: yes or no
   (recommended yes; it is the open item 1 of the 2 December money plan, narrowed).
2. The five kit parts in section 7.
3. Fetching the 2025 indices of deprivation, File 10, from GOV.UK into `data/raw/`.
4. `/tables/` as the section name and a ninth menu item, or under `/findings/`.
5. Register rows and idea rows for this plan in the Reports pack.
