# asylumstats.co.uk — Agent Guide

## What This Is

UK asylum and refugee accountability site. Astro 7 static site deployed to GitHub Pages at asylumstats.co.uk. Tracks asylum support, hotel secrecy, public money, and local area pressure using official GOV.UK statistics, Companies House data, council evidence, and parliamentary scrutiny reports.

## Architecture

- **Framework:** Astro 7 static site (static HTML, with small inline scripts for search, maps and filters)
- **Language:** TypeScript data loaders, Astro components, Node.js transform scripts (.mjs)
- **Hosting:** GitHub Pages via GitHub Actions (`deploy.yml`)
- **Domain:** asylumstats.co.uk (DNS on one.com, A records + CNAME → GitHub Pages)
- **Dependencies:** see `package.json`. Production: `astro`, `xlsx`, Tailwind via `@tailwindcss/vite`, and the OG-card chain (`satori`, `@resvg/resvg-js`, `sharp`, `svgo`, fonts). Dev: `vitest`, `@playwright/test`, `@astrojs/check`

## Data Pipeline

```
data/raw/           → scripts/fetch/     → fetches from GOV.UK APIs / xlsx downloads
data/manual/        → hand-curated CSVs  → contract ledger, hotel evidence, entity links
data/canonical/     → scripts/transform/ → normalised intermediate data
data/marts/         → scripts/transform/ → aggregated analysis-ready marts
src/data/live/      → used at build time → Astro pages read these via TypeScript loaders
src/data/site/      → editorial content  → releases.json (diary), citations.json (cited-by record)
```

### 4 Data Pipelines

| Pipeline | Fetch | Transform | Live Output |
|----------|-------|-----------|-------------|
| Routes | `fetch-routes.mjs` (GOV.UK xlsx) | `transform-routes.mjs` | `route-dashboard.json`, `local-route-latest.json` |
| Hotels | Manual CSVs | `transform-hotel-entities.mjs` | `hotel-entity-ledger.json`, `hotel-area-sightings.json` |
| Money | Manual CSV + live hotel data | `transform-money-ledger.mjs` | `money-ledger.json` |
| HO spend | `fetch-ho-spend.mjs` (GOV.UK Content API) | `transform-ho-spend.mjs` | `ho-asylum-entities.json`, `ho-asylum-by-year.json`, `asylum-cost-reconciliation.json` |
| LCC | `fetch-lancashire-cc.mjs` | `transform-lancashire-cc.mjs` | Council marts (context only, not public) |

### Shared Utilities

- `scripts/lib/csv-parser.mjs` — RFC 4180 CSV parser, `readCsv()`, `fileSha256()`, `hashId()`. Used by both transform scripts.
- `scripts/sync/sync-from-ukd.mjs`: `src/data/live/ethnic-projections.json` is a byte-for-byte copy of UK Demographics' file at a named commit (`npm run sync:ukd -- --commit <sha>`), recorded with its sha256 in `data/sync/ukd-ethnic-projections.json`. Never edit it here or run the model scripts in `scripts/model/` against it: fix it in UKD and sync. `npm run sync:ukd:check`, `scripts/audit/projection-integrity.mjs` (check 0) and `tests/ukd-sync.test.ts` check identity. Barnsley and Sheffield are keyed E08000016 and E08000019 in that file and E08000038 and E08000039 in the Home Office data; `projectionCode()` in `src/lib/ethnic-projections.ts` resolves either.
- `scripts/lib/nomis-guard.mjs`: `refuseNomisDatasetApi()`. Nomis's robots.txt disallows `nomisweb.co.uk/api/` for all agents, so since 12 Oct 2026 the four scripts that called it (`fetch-census-ethnicity`, `fetch-census-2011-ethnicity-age`, `fetch-census-2011-migration`, `fetch-economic-data`) stop there before any request and print the raw files already held and the ONS download for the same table, where one is identified. `tests/nomis-guard.test.ts` fails if any other file under `scripts/` mentions the dataset API.
- `src/vendor/estate-kit/`: the Estate Kit at tag v0.10.1 (charts, tokens, family, league and site-header), guarded by `npm run verify:vendor` in pretest, prebuild and deploy. New charts use kit forms; no new chart component of the site's own. Never edit the copy. Refresh steps and what is not yet applied: `src/vendor/README.md`.

## Key File Locations

### Pages (src/pages/)
| File | Purpose |
|------|---------|
| `index.astro` | Homepage: KPIs, route cards, top areas, hotel sites, money preview |
| `routes.astro` | Route dashboard: national snapshot, route families, illegal entry methods |
| `hotels.astro` | Hotel tracker: entity resolution, named sites, secrecy gap analysis |
| `spending.astro` | Money ledger: contract records, supplier profiles, integrity techniques |
| `compare.astro` | Area comparison: side-by-side local authority metrics |
| `places/[slug].astro` | Per-area pages, one for each area in the live data (see "Current counts") |
| `councils/[body].astro` | Council detail (LCC only, context infrastructure) |
| `councils/index.astro` | Council catalog |
| `sources.astro` | Source ledger with scope labels |
| `methodology.astro` | Methodology and editorial rules |
| `releases.astro` | Release diary |

### Data Loaders (src/lib/)
| File | Purpose |
|------|---------|
| `route-data.ts` | `loadRouteDashboard()`, `loadLocalRouteLatest()` — typed interfaces for every area |
| `hotel-data.ts` | `loadHotelEntityLedger()` — sites, areas, entity links, integrity signals |
| `money-data.ts` | `loadMoneyLedger()` — records, supplier profiles, investigative leads |
| `council-data.ts` | `getCouncilSnapshots()` — LCC spending/budget analysis |

### Components
| File | Purpose |
|------|---------|
| `KpiCard.astro` | Reusable KPI card with label, value, context, source link |
| `SiteHeader.astro` | Navigation header: four groups built from `NAV_GROUPS`, which feeds both the desktop menu and the phone drawer |
| `BaseLayout.astro` | Base HTML layout with fonts, prototype banner |
| `kit/LineCard.astro` | A card around one Estate Kit `Line` (place, compare and routes trend charts), with the linked source; styles in `src/styles/kit-forms.css`, figure records in `src/lib/place-kit.ts` and `src/lib/routes-kit.ts` |

### Styles
- `src/styles/global.css` — Warm cream/earth tones, glassmorphism panels, responsive at 820px

## Build Commands

```bash
# Dev server
npm run dev

# Production build
npm run build

# Unit and data tests (vitest; guards that need dist skip until a build exists)
npm test

# Type check
npm run check

# Data ingestion
npm run ingest:routes      # Fetch + transform routes
npm run ingest:hotels      # Transform hotel entities
npm run ingest:money       # Transform money ledger
npm run ingest:lancashirecc # Fetch + transform LCC data
```

## Tests

- **Framework:** Vitest v4
- **Config:** `vitest.config.ts`
- **Location:** `tests/`
- **Current:** vitest files are `tests/*.test.ts` and Playwright specs are `tests/*.spec.ts` (count them; the numbers written here went stale). Built-site guards (`support-vs-accommodation`, `rendered-text-runons`, `rendered-text-dashes`, `datasets`, `internal-links`) read `dist/` and run after the build in CI
- **Run:** `npm test` or `npx vitest run`

## Deployment

Push to `main` triggers `.github/workflows/deploy.yml`: `npm ci`, `npm test`, `npm run check`, build, the built-site guards, the Playwright mobile, desktop and search specs, IndexNow, then deploy to GitHub Pages. A failed deploy opens a `deploy-failed` issue, and `live-freshness.yml` opens one if the live build falls more than three days behind `main`.

Data refresh: `.github/workflows/refresh-data.yml` (Monday 08:00, Thursday 12:00 and 16:00, and Saturday 12:00 UTC, or dispatch). Those are the cron slots, not start times: in December 2026 scheduled runs started 7 to 20 hours late here and on sister repositories, whatever the minute, and `live-freshness.yml` opens a `refresh-stale` issue when no refresh has started for five days. Runs every ingest, reports figures that moved 15% or more, runs `npm test` on the new data, and only then commits to `main` and dispatches a deploy. Data that fails the tests goes to a `data/refresh-failed-*` branch with a `refresh-failed` issue. Tests must check shape and cross-source agreement, never pin a figure from one release: two pinned values held every deploy for nine days in October 2026.

## Critical Rules

1. **Scope discipline is law**: Only `route_specific` and `local_route_relevant` content on public pages. Generic council spending stays as `context_only` background infrastructure.
   `enforcement_context` (labels in `src/lib/scope-labels.ts`) is allowed for the illegal working section (Home Office named penalty lists, by council) for one UK series on `/routes/` and in one finding: foreign national offenders the Home Office is trying to remove who are living in the community (Tom, 24 and 29 Dec 2026; see that section), and for returns of foreign national offenders by offence in one finding, and for the offender tables no longer updated in one more (Tom, 30 Dec 2026). That series holds no asylum, nationality or place information, so no sentence links it to any of them. **Worker status rule:** the lists do not publish the workers' immigration status, so no sentence may link those counts to asylum seekers, and every count is "penalties on the Home Office's named lists" (an employer penalised more than once is counted each time), never "penalties issued" and never a number of employers.
   `case_register` (same file) is allowed for the asylum seeker crime section only: this site's own totals of court cases found (see "Asylum seeker crime section").
   `justice_context` (same file) is allowed for the convictions by nationality section only: Ministry of Justice conviction occasions on the Police National Computer by recorded nationality. **Status rule:** the data hold no immigration status, so no sentence may link a count or ratio there to asylum seekers or any immigration status, and every count is "conviction occasions", never people (see "Convictions by nationality section").
2. **Source provenance on every claim**: Every KPI, chart, and data point must have a `sourceUrl` linking to the original official publication.
3. **Do NOT reference AI DOGE or ECA CRM**: These are internal research tools. All published content must be self-standing. Tests enforce this.
4. **Do NOT publish Lancashire council spending as asylum data**: The LCC layer is context infrastructure only.
5. **Hand-curated data is editorial content**: `src/data/site/releases.json` is a manually curated diary and `src/data/site/citations.json` the cited-by record. Official figures that arrive as prose are in `src/lib/official-figures.ts`, each with its date and source. All are fine to keep and update. There is no `src/data/mock/` folder any more.
6. **Large data files are gitignored**: LCC spending chunks (~760MB) are excluded. Run `npm run ingest:lancashirecc` to regenerate.
7. **CSV parser is shared**: Use `scripts/lib/csv-parser.mjs` — do not duplicate.
8. **Test before push**: `npm run build && npm test` should both pass.

## Current counts

Not written here, because they rot (this section said 147 place pages when there were 361). Read them from the data: `src/data/live/local-route-latest.json` (areas), `npm run build` (pages), `npm run audit:coverage` and `npm run audit:freshness`.

## Open work

Tracked in GitHub issues and in the estate register (`Website_Audits/roadmap.csv` in the Reports repository, rows for asylumstats.co.uk). The current plan and the session prompts are `Website_Audits/asylumstats_plan_2026-11-18.md` and `Asylumstats_Opus_Prompts_2026-11-18.md` there. `docs/product/roadmap.md` and `docs/research/competitors.md` are history, not plans. Decisions waiting on Tom are in the `audit-corrections-open-items` memory: provenance badges, splitting the demographic and asylum products, the privacy-page controller identity, the author byline.

## Editorial Position

The site is an accountability product aimed at:
- Home Office secrecy and opacity
- Expensive hotel dependence
- Uneven geographic concentration
- Slow decision-making that keeps people in temporary accommodation
- Opaque contractor performance and public spending

It is NOT anti-migrant. The "scandalous" energy goes toward waste, opacity, and system failure — not toward asylum seekers.


## Home Office asylum spend (added 3 Sep 2026)

`npm run ingest:hospend` fetches all 402 Home Office "spending over £25,000" transparency
files from GOV.UK (2010-2026) into `data/raw/ho_spend/` and builds three marts. The raw
files are gitignored; `_manifest.json` is tracked, because it is the provenance chain from
every published figure back to the file it came from.

**Four traps, all of which were live during the build:**

1. **Asylum is tagged in TWO fields, not one.** `Expense Area` (the directorate: UKASRA,
   UKAP and nine other labels since 2010) and `Expense Type` (the product: INITIAL
   ACCOMMODATION, CASH SUPPORT and about forty more). Filtering on Area alone gives
   £2.85bn and misses £1.47bn. The Area label vanished entirely between 2017 and 2020;
   the Type codes did not, which is the only reason the series has no empty years.
2. **Extensions lie.** `April_2011.xls` is a CSV, `November_2012.xls` is a ZIP. Files are
   sniffed by magic bytes.
3. **Two header spellings appear once each** — `Total Line Spend` and `Transaction_ID` —
   and those two files are the ONLY main-department returns for December 2018 and
   September 2019.
4. **Dedupe on the PARSED date, never the raw string.** Eighteen months appear in more
   than one publication. Keying on raw text made the answer swing by £2.2bn depending on
   which of two valid parsers read an ODS file first.

**The `basis` rule.** Every figure carries a basis: `published_transaction`,
`audited_account`, `nao_estimate` or `derived`. Two different bases may be COMPARED side
by side with both named — that comparison is the point of `/what-the-home-office-publishes`.
They may never be summed, subtracted into one total, or drawn as one chart series. A
cross-basis ratio is itself `derived` and must name its inputs. `tests/ho-spend.test.ts`
enforces this; it exists because the repo's own history records a page carrying five
conflicting "true cost" figures, every one of them two bases treated as one measure.

**Licensing.** The Home Office data is Crown copyright under the Open Government Licence
v3.0. The NAO figures in `data/manual/asylum-cost-components.csv` are **not** OGL: they
are National Audit Office copyright, non-commercial reuse with a prescribed
acknowledgement. The licence travels on each row and must stay there. Do not reproduce
NAO tables or substantial text; cite the figures and link the report.

### Home Office grant lines (added 23 Dec 2026)

Grant payment lines (expense type GRANT or GRANTS) from the same files, by scheme. It feeds a table and the
place page block (see "Council money section"). Built by `transform-ho-spend.mjs` through `scripts/lib/ho-grant-lines.mjs`,
so it rides on `npm run ingest:hospend` and the refresh job. Mart
`data/marts/ho_spend/ho-grant-lines.json` (synced to `src/data/live/ho-grant-lines.json`, gitignored),
line extract `data/canonical/ho_spend_grants/grant-lines.csv`, loader `src/lib/home-office-grants.ts`
(`grantLinesForArea()`: own rows plus the county's with `viaCounty`; either Barnsley or Sheffield code).

- **History.** Grant lines ran from April 2010 to November 2018 with only a directorate name, so
  they cannot be split by scheme and are not built. None to a council appear from December 2018 to
  July 2026. From August 2026 the transaction number reads
  `<batch>-FY<yy-yy>_<date>_<reference>_<id>-<payee id>-<amount>-<month>-<year>`, and the three digit
  reference is the number printed on the Home Office funding instruction.
- **Reference table.** `data/manual/grant-references.csv`: one row per reference and financial year,
  with the instruction's title, URL (GOV.UK, or the Internet Archive copy of the GOV.UK file, marked
  `internet_archive_of_govuk`), where the number is printed, the printed words, and the rate and
  incentive paragraphs. `inferred: true` with a reason where no instruction prints the number (the
  regional partnership references). The children's and leaving care ranges (474 to 477, 478 to 481)
  do not say which number is which nation: never publish a nation split by reference.
- **Adding a scheme.** The transform refuses to write this mart (and exits 1, writing the other
  Home Office marts as usual) if a grant line under an asylum, immigration, citizenship, resettlement
  or refugee expense area has a transaction number it cannot parse, or a reference that is neither
  in the table nor in `grant-references-out-of-scope.csv` with a reason. Find and read the funding
  instruction (GOV.UK content API first), add a row, run `npm run transform:hospend`, `npm test`.
- **Basis `published_transaction`** (in `src/lib/council-money-basis.ts`). Never added to awarded,
  council outturn or audited figures.
- **Under £25,000 rule.** Payments under £25,000 are not published, a month may not be out, a council
  may be paid on another cycle: a missing line is not a missing payment. The loader returns an empty
  list, never zero, with `notPublishedCaution`.
- **No implied counts.** The files do not give the claim period. Never turn an amount into a number of
  children, nights, weeks or people, in data, copy, tests or console output for readers. The rate-fit
  report stores counts of lines only (exact multiple of the rate, fits an incentive, fits neither).
- **Regional partnership** references are never placed on a council, including a host council.

## Explainers and the research page (added 27 Sep 2026)

`/explained/<slug>/` pages answer one searched-for question each. They are built from
`src/lib/explainers/` (`system.ts` reads the marts, `cost.ts` reads
`src/lib/official-figures.ts`), and the page route, the `/explained/` hub, `/findings/`,
the sitemap, the search index and the OG cards all read `getExplainers()`. The answers
rewrite themselves on each refresh; `tests/explainers.test.ts` holds every title and
description inside Google's pixel budget and every link to a page that exists.

- **`official-figures.ts` does NOT refresh itself.** It holds figures that arrive as prose
  (ministerial letters, SIs, press releases), each with its date and source. Check it when
  a new letter or rate review lands. Known expiry: the UK-France pilot extension ends
  1 October 2026.
- **Grant rate = main applicants, grants / (grants + refusals).** Anything else does not
  match the Home Office's published figure. `initialGrantRate()` in
  `src/lib/headline-figures.ts` is the one implementation, and a test pins it to the
  published 38% (YE Jun 2026) and 48% (YE Jun 2025).
- **Grant rates by nationality.** `npm run ingest:grantrates`, by hand after each quarterly release and after
  `ingest:routes`; not in the refresh job, because the finding's prose is written by a person. Refuses to write
  unless it reproduces Asy_00b. Read it through `src/lib/grant-rates.ts`. After a rebuild,
  `tests/grant-rates.test.ts` names each sentence to bring into line.
- **`/findings/` order** is set by `src/lib/research-sections.ts`: Latest (newest three
  by shown date, news first on a tie), Questions answered, Investigations (`featured:`
  rank in frontmatter), then topic groups with demographics last. The homepage "Latest"
  strip reads the same helper.
- `content_type: news` is for dated pieces on this week's events; they should link on to
  the evergreen explainer.

## Illegal working section (added 14 Dec 2026)

Hub `/illegal-working/`, the council table `/tables/illegal-working-penalties-by-council/`, two
findings (`illegal-working-penalties-2008-2026`, `illegal-working-penalties-issued-and-collected`),
the news piece, three explainers (topic "work") and the place page row. Scope label
`enforcement_context` (Critical Rule 1).

**Two marts.**
- `src/data/live/illegal-working-penalties.json` (committed): penalties named in every Home Office
  list, by council and list year. Built by `npm run ingest:penalties` from a private store
  (`~/observatory-data/raw/illegal_working_penalties/`) that CI cannot see, so it is **not** in the
  refresh job. Loader `src/lib/illegal-working-data.ts`.
- `illegal-working-enforcement.json` (CP_02 penalties issued, SC_01, visits and arrests), from public
  GOV.UK files by `npm run ingest:enforcement`, which the refresh job runs. Loader `src/lib/illegal-working.ts`.
- Rate denominator: `npm run fetch:businesssites` (ONS UK business workbook, Table 16 local units,
  committed extract in `data/canonical/ons_business/`). Map outlines: `npm run fetch:ladboundaries`.
  Both yearly, by hand.

**Adding a new named list.** Add it to the store, run `npm run ingest:penalties`, check the
reconciliation it prints, `npm test`, `BUILD_OG=1 npm run build`. Titles, the year chart, the
table and the place rows move on their own. The film's figures in `src/lib/finding-videos.ts` do
not: they describe the film, which covers lists to June 2026.

**Copy rules.** Every count from the lists is "penalties on the Home Office's named lists", never "penalties
issued" and never employers: an employer is named only if unpaid 28 days after appeal rights end, or on a
second or later penalty, and one penalised more than once is counted each time. No count of distinct
employers is published: the mart counts distinct companies but not individuals (see "Who is named"), and
`tests/illegal-working-unit.test.ts` guards this. The lists do not publish the workers' immigration status, so no sentence links a count to
asylum seekers. List years are not a trend (the rule on who is named dates from a publishing policy of
January 2012 and earlier lists followed other rules; one national list replaced six regional lists from
October 2024, a format change; the maximum rose 13 February 2024): no per cent change, bars from zero, never a line. Bases (named list rows,
CP_02 published statistic, written answer cash collected, HC 440 audited account) sit side by side,
each named, and are never summed, subtracted or turned into a rate; the one cross-source figure,
named penalties per 10,000 business sites, is labelled derived. No names of people or businesses.

**Who is named** (added 24 Dec 2026; data only, no page reads it yet). The penalty mart splits every count
`byKind` (company, individual or unincorporated, no liable party printed, other body) and carries `companies`:
distinct companies by Companies House number, for penalties matched to the register with certainty only.
Both come from a private identity file in the tompickup.co.uk research folder, which the transform refuses
to use unless it has exactly the store's distinct penalties with the same liable parties.
- The company count is a floor and is always "companies identified with certainty on the Companies House
  register", never employers: probable, ambiguous and not found matches stay penalties only, and individuals
  are not counted as people.
- Council company counts do not add up to the total (a company penalised in two councils is in each).
- Kind is who the penalty was served on, not who owns or runs the business.
- No company number reaches the mart.
- **A removal after the store was read.** The penalty mart reads `penalties_all_2026-12-31.csv` and the identity
  file of the same date. When the Home Office removes an entry after the store was read, write new dated copies of
  both with that row marked or left out, record it in `removedSinceRead` in `transform-penalty-list-people.mjs`,
  recount the names, and rebuild both data files. `comparison` in the people file counts director posts, not people.

**Names and directors' nationality** (Tom, 29 Dec 2026: "Allow on the site too"; this replaces the "no name
tables" rule of 24 Dec 2026). Two findings only: `illegal-working-most-common-names` and
`illegal-working-penalties-by-director-nationality`. Data `src/data/live/illegal-working-people.json`
(committed), built by hand with `npm run transform:penaltypeople` from private totals CI cannot see.
Test `tests/illegal-working-people.test.ts`.
- Counts of names, never a person: no full name, business, company number or address, and no name with a place.
- Lists stop at ten (more only for a tie) and carry no rank number. Mohammed in its full spellings and Md or Mohd are counted apart, and said to be.
- Never a ratio of a name's share to a baseline ("three times as common"). The article says that Mohammed also
  comes first among controllers of UK companies in the same trades.
- A name shows nothing about nationality, religion or immigration status, and the article says so.
- Nationality is the one a director declared to Companies House: unverified, British includes people who became
  British, and a nationality shows nothing about right to work. Nationalities with fewer than ten directors are
  added together. It covers lists from April 2024 to June 2026 only.
- Both are about people who run businesses, never the workers. The Home Office does not publish the workers'
  nationality with the lists. No sentence links either to asylum seekers, and a civil penalty is not a conviction.

**Kit forms.** Every chart and tile in the section is an Estate Kit form reading
`src/lib/illegal-working-figures.ts` (the figure record); add a figure there, never a typed number in
a page. Components are in `src/components/illegal-working/`; findings place them through
`src/components/finding-inserts.ts` at `<span id>` anchors. ZeroBar cannot draw a gap: a year with
no list has no point, and the notes beside the chart name it.

### Foreign national offenders in the community (added 24 Dec 2026)

`/routes/#offenders-in-the-community` (`src/components/routes/FnoCommunity.astro`): one Estate Kit line of
Home Office table FNO_08a. Tom put it on the site on 24 December 2026 under `enforcement_context`
(Critical Rule 1). Mart `data/marts/home_office_enforcement/fno-community.json` (synced to
`src/data/live/`, gitignored), written last by `transform-enforcement.mjs` from the same workbook as
CP_02, so it rides on the refresh job. Loader and figure record `src/lib/fno-community.ts`.
`tests/fno-community.test.ts` fails if any file under `src/` reads it other than that component and the finding's own chart.

- **What it counts.** People, at each quarter end, UK only: not offences, not releases. No place,
  nationality or offence split exists, and no asylum or immigration route, so no sentence links a count
  to asylum seekers or sets it beside a nationality. No map, no place row, no explainer on it yet.
- **"Trying to remove", never "facing deportation".** Note 1: non-criteria cases are ones where
  deportation cannot be pursued, and the table does not split criteria from non-criteria.
- **A new edition of FNO_08a.** The community finding's typed figures belong to the edition in `FNO_FINDING`
  (`src/lib/fno-community.ts`). A later edition does not fail the tests, because that would park the whole data
  refresh: the chart prints a notice and the test run prints a warning. Rewrite or date the finding, then update
  `FNO_FINDING`.
- **Foreign offender findings** (Tom, 29 Dec 2026). `foreign-offenders-living-in-the-community` draws FNO_08a;
  `foreign-offenders-returned-by-crime` reads `src/data/live/foreign-offender-returns.json` (committed; table Ret_02d,
  `npm run ingest:foreignoffenders`, by hand each August, refuses unless Ret_02c and Ret_02d agree). A return may be
  enforced, voluntary or at port: "returned", never "removed" or "deported". No nationality in copy, data or cards.
  Each says it is not a figure about asylum seekers. The community finding sets the two
  counts side by side in words, over the same twelve months, each named (Tom, 29 Dec 2026); they are never
  subtracted from each other, divided, or drawn as one series. They have no landing page; `drawnAlone()` in `kept-apart.ts` holds them to one place in Latest
  with the kept apart sections and off asylum pages' related links. `tests/foreign-offenders.test.ts` holds this.
- **Stopped tables** (Tom, 30 Dec 2026). `foreign-offenders-figures-stopped` reads
  `src/data/live/foreign-offender-stopped-tables.json` (committed; `npm run ingest:stoppedoffendertables`, by hand after
  each quarterly edition; refuses if a table starts again, which means rewrite the finding). FNO_08 is drawn at its last
  quarter only, never as a trend (untimed cases were being reclassified) and never beside FNO_08a. Releases, not people.
  "Stopped updating", never "hidden": the Home Office's new casework system and its 2026 additions stay in the copy.
- **Two series, never joined, drawn as one line or subtracted.** `enforcementAction` is FNO_08a (from
  2022 Q4), the one drawn; `deportationAction` is FNO_08 (criteria cases only, 2012 Q1 to 2022 Q3, closed).
- **Notes 12 and 13 sit beside the chart, quoted from the mart.** The Sentencing Act 2026 widened the
  duty to deport, and the calculation changed in 2026 Q1 for the whole table. No per cent change.
- The transform throws on a changed title, header, first quarter or gap, after the enforcement mart is written.
- **No CSV download** (Tom, 24 Dec 2026): the chart passes `csv={false}` to the kit, because the series
  cannot be read without notes 12 and 13 and a file leaves them behind. The table under the chart and the
  source line stay. `tests/routes-kit-charts.test.ts` holds this, in the component and in `dist/`.
- **Source link.** The kit prints the source line as plain words, so the last note beside the chart links
  the publication from the mart's `landing` (Critical Rule 2). The same test holds it.

### News and the About page (added 14 Dec 2026)

- **What counts as news:** a dated piece on something that happened this week: a new
  official release, an announcement, a scheme's first figures. Analysis that stays true
  after the week is a finding or an explainer. News stays at `/findings/<slug>/`;
  `/news/` lists it (`arrangeNews()` in `research-sections.ts`), `/news-sitemap.xml`
  offers pieces first published in the last two days, the feed marks them `News`, and
  each emits `NewsArticle` with a headline of at most 110 characters (`newsHeadline()` in
  `src/lib/news.ts` falls back to `seo_title`). `tests/news.test.ts` requires a date, a
  headline inside the limit and at least one link to `/explained/`, `/tables/`, a place
  page or a finding.
- **Release-day rule:** `npm run news:draft` writes a draft from the two held editions of
  the council support table (`src/data/live/local-route-releases.json`) to
  `data/drafts/news/`, which is gitignored and outside the collection, so nothing is
  built from it. It refuses when the two editions are the same. A person checks every
  figure against both source files, adds the context, and moves the file into
  `src/content/findings/` by hand. It is not wired into `refresh-data.yml`.
- **No name on news.** A news piece, like every finding, explainer, place page and OG
  card, never carries the publisher's name: its author and publisher are the site.
  The name lives in `src/lib/publisher.ts` with the declared interest, and only the
  footer and `/about/` read it (`tests/anonymity.test.ts` allowlists that one file).

## Convictions by nationality section (added 18 Dec 2026)

Hub `/convictions-by-nationality/`, table `/tables/convictions-by-nationality/`, four findings (slugs in
`src/lib/convictions-section.ts`, all four published), three explainers
(`src/lib/explainers/crime.ts`), a `/methodology/` block. Scope label `justice_context` (Critical Rule 1). Tom
set the house rule against nationality and crime aside for this section on 18 December 2026, on condition
that it stays academically defensible; the rules below are that condition.

**Data.** `src/data/live/convictions-nationality.json` (committed) from `npm run ingest:convictions`: the
Ministry of Justice workbook plus two analysis files in `data/canonical/moj_pnc_nationality/` (checksums in
SOURCE.md), `convictions-nationality-export.json` for counts, shares, benchmarks, trends and faults, and
`nationality_public.json` for nationality results. The transform refuses to write if a recomputed count or
share disagrees, and prints the stress and symmetry moves and the count by state. Ad hoc release, so not in
the refresh job. Figure record `src/lib/convictions-figures.ts`: `headline()` lets only figures reproduced
twice lead. Cards: `node scripts/build/convictions-cards.mjs <folder>`.

**Wiring.** `src/data/site-frame.json` (menu), `src/lib/site.ts`, `src/lib/site-search.ts`,
`src/pages/llms.txt.ts`, the sitemap, and a row in `src/data/live/source-scope.json`. A finding appears on the
hub or any listing only once its draft flag is off. `tests/convictions-wiring.test.ts` holds this.

**Copy rules** (`tests/convictions.test.ts`, over the section's files, the card script and the built pages).
Counts are "conviction occasions", never people, offenders or crimes; "recorded under a foreign nationality",
never migrants or foreigners; a "ratio to the age and sex benchmark", never a crime rate. Nothing sets asylum
or any immigration status beside a count or ratio. Nationalities are built alphabetical and carry no rank number. On the full table only, a reader may pick one offence or one recorded nationality, group rows by result, or order them by the end of each range nearest 1 (`TABLE_ORDERS` and `nearestOne()` in `convictions-figures.ts`; Tom, 24 Dec 2026): every state other than above or below sorts as 1, so those rows stay alphabetical. Never an order by conviction occasions, never a "top" list, and the grid, cards and findings stay alphabetical. The full table also shows expected occasions (the number age and sex alone would give, central with low to high) and, in the one nationality view, the Census 2021 count behind each usable measure; an unusable passport measure contributes neither. Never occasions over population ("per 10,000" or any rate), and never the 2020 to 2022 and 2023 to 2025 counts by nationality (`blocks`), which have no change per head beside them. No CSV download of the nationality results (Tom, 24 Dec 2026). The census line's passport wording follows the ONS "Passports held variable: Census 2021" definition: counted once, UK first, then Irish, then other. The passport measure is people holding a non-UK passport and no UK one; people with no passport are not in it.
Benchmarks and trends lead with the six groups without violence; trends pool 2020 to 2022 against 2023 to
2025, each raw change beside the change per head. The 2025 seven-group share is always "in the seven
published offence groups" (Table 6A), in titles, questions and cards too.

**Nationality results.** Six states (`VERDICT_LABEL`): above; above on the country of birth measure only;
below; below on the country of birth measure only; depends on the population measure; not distinguishable.
A passport measure counts only where its Census 2021 count is at least 35 per cent of the birth count; an
unusable one enters no range, and only its side of 1 is kept, in words. The stress step: a range that
sensitivities (iii) and (iv) take across 1 is not distinguishable, shown widened and marked calculated once.
The symmetry step: above or below with no usable passport measure is "on the country of birth measure only".
Birth measure wording is `BIRTH_MEASURE_NOTE` (both directions; never "can only understate"); range wording
is `RANGE_DESCRIPTION`. Every above carries "for usual residents; not tested against people not usually
resident". Counts by state are computed (`gridSummary()`), never typed.

**The Commissioner's decision** of 22 June 2026 found section 40(2) applied only to numbers below five; the
Ministry appealed (FT/EA/2026/0269), and its fact sheet of 18 December 2026 says the Lord Chancellor decided to withdraw the
appeal (corrected 28 December 2026; the Commissioner's page still listed it as under appeal that day). Use `APPEAL_SENTENCE`. Never
call the decision an order, or say the release answers it.

**Nationality pages, the prison page and the asylum explainer** (Tom, 28 December 2026).
- "Crime statistics" is allowed in page titles and their headings only. In all other copy a count is "conviction occasions".
  Name England and Wales, never the UK, for the convictions and prison data.
- Six recorded nationalities have a page at `/convictions-by-nationality/<slug>/` (`NATIONALITY_PAGES` in
  `convictions-section.ts`; copy in `convictions-nationality-pages.ts`). They were chosen so that results fall above, below and not
  distinguishable; keep that mix when adding one, and add none until the first six have been measured in Search Console. One page per
  search, never two on the same question. Single codes stay in the full table, and a page links to them.
- `/foreign-prisoners-by-nationality/` reads `src/data/live/prison-nationality.json` (committed), built by hand four times a year with
  `npm run ingest:prisons` (Ministry of Justice, prison population, Tables 1.Q.9 and 1.Q.12; the transform refuses unless they agree).
  These counts are people on one day. On a nationality page they sit in their own `data-prison` section; never add them to, divide them
  by or chart them with conviction occasions. The prison page may name and draw the nationalities with the most people held, as the
  Ministry's bulletin does; the convictions pages may not.
- `/explained/asylum-seeker-crime-statistics/` says no official national figure exists. It carries no conviction or prison figure and
  links to neither section, and neither section links to it. Read its sources again before changing `CHECKED_ON`.
  `tests/nationality-pages.test.ts` holds all of this.

**Not published.** The ethnicity strand; nationality results for single offence codes, except 20A.2 and 19C
in the full table only; any police computer violence figure after 2022, or total, benchmark or trend
including it, outside the faults block. 20A.2 is always "above the age and sex benchmark on every basis
tested for usual residents; not tested against people not usually resident", beside the break-even shares.

## Asylum seeker crime section (added 29 Dec 2026)

Hub `/asylum-seeker-crime/`, findings `asylum-seeker-crime-by-type` and `asylum-seeker-crime-by-nationality`
(category `asylum-crime`, its own group on `/findings/`). Scope label `case_register`. Tom allowed it on 29
December 2026 ("Allow on the site"), which sets the house rule against nationality and crime aside for this
section only. The explainer `asylum-seeker-crime-statistics` (no official figure exists) links to it and still
carries no count.

**Data.** `src/data/live/asylum-crime-register.json` (committed), totals only, from `npm run transform:asylumcrime`,
which reads a private case list CI cannot see. Not in the refresh job. Case kinds:
tribunal, Court of Appeal, other courts (European Court of Human Rights, Special Immigration Appeals Commission) and reports
(news, police, prosecution, sentencing remarks, official homicide reviews); the first three are "decisions" on the type page. Helper `src/lib/asylum-crime-register.ts`,
test `tests/asylum-crime-register.test.ts` (holds the prose to the data).

**What gets in.** A conviction; a source we have opened that states an asylum claim or refugee status; the claim or
status before the conviction, and not shown to be after the offence (many tribunal decisions give no offence date, and the
type page says so: never write "before the offence"). Out: live, charged or unsentenced cases; "illegal immigrant" alone; claimed only after
conviction; order not clear; joined a refugee parent with no claim naming them (a dependant on a family's claim is in); disputed status; a claim made with the offence (a false document shown on arrival); a claim only in another country. One case is counted once, under its main offence.

**Copy rules.** The unit is a court case in the register, never a national count, a rate, a share of asylum seekers
or a trend (2025 and 2026 were searched hardest). No name, place, case number or link to a single case. No crime
type by nationality table. Nationalities with fewer than ten cases are added together. Never set beside the
Ministry of Justice convictions, prison counts, illegal working lists or support counts; the nationality page may
say which nationalities have most asylum claims, in words. No CSV download. An error found in a case means
rebuilding the list and the data, never editing a figure in prose alone.

**Repeats.** The transform refuses a list in which two rows have the same kind of source, nationality, year, type
and offence wording, unless the pair is in the private `checked_different.json` beside the list (two ids, both
sources opened). It cannot see one case entered under two wordings: on 31 December 2026 two repeats were taken out
(1,079 to 1,077), one of them an Upper Tribunal number and the First-tier number it replaced; three more came out on
a second reading of doubtful cases (`left_out_doubtful_2026-12-31.json`), which left 1,074. The list's own build
must compare appeal numbers and decision texts. Each rebuild writes a new dated case file and keeps the old ones.
`LIST` in the transform names the dated case file; a second list made on one day takes a letter.

**Order rule.** Wherever the order of offence types is given, say it comes from the years searched hardest
(`typeOrderNote()`); wherever the order of nationalities is given, say it depends on the kind of source
(`nationalityOrderNote()`).

**Chart tables.** The kit heads the value column of a bar chart's table with the label of the first row's
figure, so every figure in one RankedBars shares one label for the measure and carries its own row name in `name`.
`tests/accessibility-guards.test.ts` holds this on the built site, for every section.

## Reaching the crime and enforcement pages (added 29 Dec 2026)

Four landing pages share the "Crime and enforcement" menu: `/asylum-seeker-crime/`, `/illegal-working/`,
`/convictions-by-nationality/` and `/foreign-prisoners-by-nationality/`. `src/lib/kept-apart.ts` is the one place that says which
section a finding belongs to; the breadcrumb, `/findings/`, `/explained/`, Latest and the onward links read it.

- The site may list the four by name (menu, the homepage's "Browse by topic"), with no figure. The asylum seeker crime page never
  links to the other three, nor they to it.
- A finding in a section sits under its landing page in the breadcrumb and has its section's own group on `/findings/`.
- Latest, on the homepage and `/findings/`, shows at most one finding from the three sections, because it draws figures side by side.
- Each landing page has its own preview card in `src/lib/og/endpoint.ts`. The convictions card carries the years, never a count.
- `tests/section-navigation.test.ts` and `tests/research-sections.test.ts` hold this.

## Grants register (added 23 Dec 2026)

What central government awarded each council under asylum, refugee and Homes for Ukraine schemes,
from the Cabinet Office "Government grants register" (one ODS a year on GOV.UK, sheet `#Awards`).
It feeds tables and the place page block (see "Council money section").

- **Run by hand, once a year; not in `refresh-data.yml`.** `npm run ingest:grantsregister` =
  `fetch:grantsregister` (attachment URL from the GOV.UK content API, magic-byte sniff, refuses a
  non-ODS or bot check page, prints each sha256 against the hash checked on 23 Dec 2026) then
  `transform:grantsregister` (streams `content.xml` through `scripts/lib/ods-stream.mjs`; the files
  are too big to load whole). Raw ODS gitignored; `data/raw/grants_register/_manifest.json`,
  `data/canonical/grants_register/` (in-scope awards and `SOURCE.md`) and
  `data/marts/grants_register/council-grants.json` are committed. Loader `src/lib/council-grants.ts`
  (`grantsForArea()` adds the county's rows to a district, labelled `viaCounty`; either Barnsley or
  Sheffield code works).
- **Scope is a hand list.** `data/manual/grant-schemes.csv` has one row per (edition, code, title),
  in scope or out with a reason. A scheme not listed never reaches the mart, and the transform
  refuses to write if an award's title, or its scheme's description, matches the keyword list and
  is not listed: a renamed scheme stops the run until a person decides.
- **Names.** `scripts/lib/council-names.mjs` (shared with the Home Office payment files): checked
  alias rows in `data/manual/council-name-aliases.csv` first, then a plain normaliser. Councils
  abolished with no single successor (Cumbria, Northamptonshire, the old North Yorkshire and Somerset
  districts) and names that cannot be placed are listed as `unmatched` with a reason; charities,
  health bodies, the International Organisation for Migration and partnership hosts are `nonCouncil`.
  Strategic Migration Partnership grants are always `nonCouncil`, never added to the host council.
- **Awarded, never paid or received.** The field note says value "as per the funding agreement" and
  the Home Office calls its figures budgeted. Every figure carries `basis: "awarded"` and its
  register, sheet and URL; never add one to a published transaction or a council return.
- **To add an edition:** add it to `EDITIONS` in the fetch script, run the ingest, add the new
  keyword-matched schemes the transform names to `grant-schemes.csv`, alias the unmatched names it
  prints after checking each, then `npm test`.
- **Known gaps.** The main unaccompanied children and leaving care schemes are in 2021-22 and
  2022-23 only; 2023-24 and 2024-25 hold a Kent scheme alone. "Move On Grant Funding" (2024-25) is
  one award with the International Organisation for Migration as recipient, though it was for named
  councils. Homes for Ukraine has negative awards (24 in 2023-24, 38 in 2024-25), kept and counted
  apart. The transform refuses unless council + unmatched + not a council equals each scheme's
  file total to the penny.

## Council returns (added 23 Dec 2026)

What councils in England told central government about asylum money, and the unaccompanied children
they look after. It feeds a table and the place page block (see "Council money section"). Loader `src/lib/council-returns.ts`
(`returnsForArea()` adds the county's rows to a district with `viaCounty`; either Barnsley or Sheffield
code works). Mart `data/marts/council_returns/council-returns.json`, synced to
`src/data/live/council-returns.json` (gitignored). Extract and `SOURCE.md` in
`data/canonical/council_returns/`; `data/raw/council_returns/_manifest.json` tracked, raw files not.

| Series | Basis | Source | Unit |
|---|---|---|---|
| `outturn_spending`: RO3 lines 18, 26, 49, total expenditure, total income, net current expenditure | `council_outturn` | MHCLG Revenue Outturn multi-year CSV, 2017-18 on (line 18 from 2022-23) | £ thousand |
| `grants_reported`: RG line 839 "Asylum Seekers", line 541 "Homes for Ukraine" | `council_outturn` | RG detailed grants ODS per year from 2022-23; line 541 from the multi-year CSV (2025-26 on) | £ thousand |
| `budget`: RA lines 326 and 349 | `council_budget` | MHCLG Revenue Account budget 2026-27 part 1 | £ thousand |
| `children_looked_after`: unaccompanied asylum-seeking children on 31 March | `published_count` | Department for Education, CLA on 31 March by characteristics, by local authority | children |

The bases are listed once in `src/lib/council-money-basis.ts` (shared with the grants register);
`combinable()` throws on two bases or two series. Figures sit side by side, never summed.

- **The floor rule.** Fostering and residential placements for unaccompanied children are recorded on
  RO3 lines 16 and 17 with every other child's, so lines 18, 26 and 49 understate what councils spend
  on asylum. Never call them the cost of asylum to a council.
- **The no-shortfall rule.** Line 839 is "Home Office asylum grants as the council reported them": the
  guidance says children's and leaving care grants, yet shire districts report on it and some put their
  dispersal grant there. No shortfall, gap, deficit or "underfunded" may be computed, stated or implied
  from these returns, in copy, tables, cards or keys. Tests ban the words in the mart and loader.
- **Units.** Money is £ thousand as published (some RG cells have two decimals); the transform refuses
  a file that does not say so. Counts keep the Department for Education's markers (`c` suppressed,
  `z` not applicable) with a null count; never fill one.
- **Not submitted.** A council that had not sent its return is kept with status `not submitted` and
  null figures, never zero. England rows are MHCLG's, grossed up for those councils: use them, never a
  sum of councils.
- **Reconciliation rule** (the transform refuses otherwise): England equals the class total rows within
  one £ thousand per class; each class total equals its councils within five, unless that year's files
  say the class was grossed up for a missing return or uplifted (RO3 2022-23 note 3 uplifted lines 16 to
  19 for London Boroughs and Shire Counties). No England row exists for line 839.
- **Two rows, one name.** Some councils typed a grant with the pre-filled name, so their sheet has two
  "Asylum Seekers" rows. The file cannot say which is line 839: the figure is null and both rows are
  kept in `rowsAsPublished`. Write-in grant names are listed in `rg-write-ins.csv`, never in the mart.
- **Codes.** Abolished councils come from the Revenue Outturn metadata workbook
  (`abolished-councils.csv`) and keep the code the file used that year; nothing is back-cast.
- **Run by hand, not in `refresh-data.yml`.** The RG and RA files change name every year, the
  multi-year CSV is revised twice a year, and the plan holds every council money mart off the refresh
  job until it has run clean twice by hand. `npm run ingest:councilreturns` = `fetch:councilreturns`
  (URLs from the GOV.UK content API and the explore-education-statistics API, magic-byte sniff, bot check
  pages refused, each sha256 printed against the 23 Dec 2026 hash) then `transform:councilreturns`.
- **To add a year.** Outturn and RG: the fetch finds the next year's page on its own once GOV.UK
  publishes it; run the ingest and read the reconciliation. Budget: add the new RA page to the fetch
  script (the transform reads lines by number, so check 326 and 349 still mean the same). DfE: the
  latest release is found by title. Then `npm test`.

## Council money section (added 23 Dec 2026)

Reader-facing surfaces for the three council money data layers above. No hub and no menu entry:
four tables under `/tables/` (so the tables hub, sitemap, search index, llms.txt and OG cards
pick them up from `getLeagueTables()`), a block on every place page, a `/methodology/` block
(`MoneyMethod.astro`) and the source rows in `source-scope.json`. Scope `local_route_relevant`.

| Table | Builder in `src/lib/league-tables/` | Reads |
|---|---|---|
| `/tables/asylum-dispersal-grant-by-council/` | `dispersal-grant.ts` | register, two latest editions with dispersal; Reg_02 support count as dated context |
| `/tables/council-asylum-spending-and-grants/` | `council-returns-table.ts` | RO3 lines 26, 49, 18 (net), RG line 839, RA lines 326 and 349, England |
| `/tables/refugee-scheme-grants-by-council/` | `refugee-schemes-grants.ts` | register: Homes for Ukraine, Afghan, resettlement; latest edition only |
| `/tables/unaccompanied-asylum-seeking-children-grants-by-council/` | `children-grants.ts` | DfE count, Home Office lines by claim year, register 2021-22 and 2022-23 |

- **Table plumbing.** Column kind `currency` (whole pounds; £ thousand is converted once in the
  builder and the column's `published` names the unit). `LeagueRow.href` is
  null for a county council row (`rowKind: "county"`, drawn unlinked with "county council");
  `LeagueRow.reasons` says why a cell is empty ("Not submitted", "Suppressed", "Not in the
  register", "See county council row", "No line published") and, on a table with a download, is written to a CSV `notes` column.
  `csvOnly` columns are not drawn. `cautions` sit directly under the table.
- **No CSV download** (Tom, 23 Dec 2026). The four money tables set `csvPath: null`: no download
  button, no link, no file under `/data/tables/`, no `distribution` in the Dataset, no line in
  llms.txt. The other tables keep theirs. `tests/council-money-surfaces.test.ts` holds this.
- **Place block.** `PlaceMoney.astro` reads `placeMoney()` (`place-money.ts`), which reads the built
  table rows, never the marts, in a fixed order: awarded, reported received, reported spent,
  budgeted, Home Office lines. District pages show the county council's figures, labelled. Outside
  England only register awards and Home Office lines exist, and the block says the returns are
  England only. A council with nothing gets one sentence.
- **Copy rules** (`tests/council-money-surfaces.test.ts`, over the builders, the components and
  `dist/`): no shortfall, underfunded, gap, loss, subsidy or out of pocket about a council; no grant
  minus spending, no ratio of money to money or money to children; every figure in the block carries
  a basis word and a year in its own row; a missing figure is never drawn as £0; no dashes; no AI DOGE.
- **`/cost/` `actualGrant` stays null.** The register award is for an earlier year under that year's
  instruction and rates, and `grantEquivalent` applies the current rate to the current count, so side
  by side they read as one grant measured twice. `AREA_COST_NOTES.grant` says so and points to the
  place page block.
- **New edition or year.** Nothing here is typed: a new register edition, outturn year, DfE count or
  Home Office month moves titles, columns, answers and the block once its mart is rebuilt. Check the
  new table titles still fit the pixel budget (`tests/league-tables.test.ts`).

## Small boat arrivals by nationality (added 24 Dec 2026)

`/routes/#small-boat-nationalities` (`src/components/routes/BoatNationalities.astro`) and the explainer
`which-nationalities-cross-the-channel-in-small-boats`. Scope `route_specific`.

- **Data.** `data/marts/uk_routes/small-boat-nationalities.json` from sheet Data_IER_D01, every quarter and
  every nationality as published, built by `transform-routes.mjs` through
  `scripts/lib/small-boat-nationalities.mjs`, so it rides on `ingest:routes` and the refresh job. The
  transform refuses to write if nationalities do not add up to the small boat total in every quarter.
- **Not the daily series.** `small-boats.json` is another Home Office publication whose year totals can
  differ slightly. Never mix them.
- **Nothing is typed.** `src/lib/small-boat-nationalities.ts` computes the heading, the lines (each
  nationality that was the largest in a complete year, at most four), the bars and the explainer's words.
  Labels that name no country stay in every total and are never called the largest nationality.
- **Copy rules.** "Small boat arrivals detected" by "recorded nationality": never claims, grants or people
  still in the UK. The unfinished year is off the line and labelled a part year, with no per cent change.
  Never beside convictions, penalties or offenders. No rank numbers.
- **No CSV download** (Tom, 24 Dec 2026): both charts pass `csv={false}` to the kit, because a file of
  counts by nationality travels without the notes beside the charts. The table under each chart, its
  source line and the year by year table stay. `tests/routes-kit-charts.test.ts` holds this, in the
  component and in `dist/`.
- **Source link.** The kit prints a chart's source line as plain words, so the section's lede links the
  Home Office release from the mart's `sourceUrl` (Critical Rule 2), as the year by year table does.
  The same test holds it.
- **Phone layout** (`src/styles/boat-nationalities.css`, shared with the offenders chart): the panel runs
  from one side of the page's drawer to the other, inside the drawer's border, with 12px of padding, and
  only the drawing runs into that padding, so the kit's 343px phone drawing is not squeezed at 375px.
  Never break a panel out to the screen edge: it cuts the drawer's border.

## The asylum system by nationality (added 31 Dec 2026)

Hub `/nationalities/` (one table) and a page at `/nationalities/<slug>/` for each nationality at or above the
floor. Scope `route_specific`. A menu link under Explore; no finding and no explainer yet.

**Data.** `data/marts/nationalities/asylum-nationalities.json` (committed; the live copy is synced and
gitignored), built by `npm run transform:nationalities` from the workbooks in `data/raw/uk_routes/`. It is the
last step of `ingest:routes` by hand, and its own step in the refresh job (after `ingest:routes:core`), so a
refusal there costs no other mart. Thirteen series: Asy_D01, Asy_D01a, Asy_D02,
Asy_D03, Asy_D09, Ret_D01, Ret_D02, Ret_D05, Det_D01 to Det_D03, Age_D01 and Res_D02; specs in
`scripts/lib/nationality-series-specs.mjs`. The same run writes `src/data/live/detention.json`
(`transform-detention.mjs` is a stub that says so). Loader `src/lib/nationalities.ts`;
`npm run audit:nationalities:check` runs in the deploy and site checks.

- **A refusal in the refresh job.** The transform writes nothing until every check has passed. If it refuses a
  new edition, the mart already committed stays, the pages keep the edition they name, small boat arrivals
  drop off the pages (the two marts end in different quarters), and the run ends red at "Fail if a secondary
  source was skipped". `tests/nationalities.test.ts` and `audit:nationalities:check` accept a mart older than
  the routes manifest, with a warning, and fail on any other disagreement. Fix the spec in
  `scripts/lib/nationality-series-specs.mjs` or add the alias, then run the transform.
- **Reconciliation.** Nationality rows must equal each sheet's own totals for its latest eight periods,
  tolerance nought (whole counts from one workbook), or nothing is written. A new measure needs a check.
- **Names.** The Home Office's, through `scripts/lib/nationality-names.mjs` (one slug map, shared with the grant
  rate file). A second spelling of one country stops the run until it is in
  `data/manual/nationality-name-aliases.csv`. Never add a third list of names.
- **Null against zero.** Nought where a nationality has no row in a period the sheet covers; null, with the
  publisher's marker in `notByNationality`, where the sheet does not split by nationality. Never fill a null.
- **Flows by calendar year, snapshots by quarter end.** The unfinished year is in `partYears` and is never
  drawn on a line or compared with a whole year. "Year ending" figures are the latest four quarters.

**Pages.** `src/lib/nationality-pages.ts` (the floor, the profile, titles and answers),
`src/lib/nationality-figures.ts` (the kit figure record, one set per nationality), `src/lib/nationality-table.ts`
(the hub table), components in `src/components/nationalities/`. Nothing is typed in a page.

- **The floor.** `PAGE_FLOOR`: 100 people (main applicants and dependants) claiming in the latest four quarters.
  Labels that name no country have no page. Every named nationality with a figure is in the hub table; those
  under the floor are unlinked. Pages come and go with the data, so link through `nationalityProfileHref()`.
- **Order of a page.** Claims, how they arrived, decisions and grant rate, waiting, support, returns, detention,
  age disputes, resettlement. A group at nought is one sentence; a count the Home Office does not split is said
  to be unpublished and shows no number.
- **Grant rate** only through `nationalityGrantRate()` (main applicants, grants over grants plus refusals). It is
  placed among others, and shown in the hub table, only on `RATE_FLOOR` (50) or more grants and refusals.
- **Different counts, never joined.** Claims, decisions, people on a day, returns and entries sit side by side,
  each naming its table. Never added, subtracted or divided. Small boat arrivals (IER_D01, from the small boats
  mart) are not the small boat row of Asy_D01a (claims by people who arrived that way). Ret_D02 is returns to a
  country of people of any nationality.
- **Copy rules.** "Recorded with X nationality", never a count of people living in the UK and never a rate per
  head. No rank number, no "top" or "worst", nothing that reads as blame; the hub's default order is by people
  claiming and says so. Route and accommodation labels are the Home Office's (a dash in one is made a colon).
- **Kit forms only**, each with `csv={false}` and a source line; `NatSource` links the release and is the anchor
  the tiles' short source lines point to, so a series is named in one `NatSource` on a page. `LeagueTable.astro`
  takes `nouns` for a table that is not of councils; `csvName={null}`. The kit prints every year label on a
  Line, so the claims line holds eight years.
- **Kept apart from convictions and prisons.** No conviction, prison or case register figure on these pages and
  no asylum figure on a convictions page. No link runs either way between the asylum page and the convictions
  page for the same nationality (Tom, 31 Dec 2026). The menu link is under
  Explore, never under Crime and enforcement.
- `tests/nationalities.test.ts` (the mart), `tests/nationality-profiles.test.ts` (the pages) and
  `tests/convictions-wiring.test.ts` hold this. `/national/` and `/routes/` carry one link line each.

## Cross-repo integration

**Consumed by another repo (10 Aug 2026):**
`ukdemographics/scripts/transform/transform_asylum_bridge.py` reads
`data/raw/uk_routes/*.xlsx` in this repo directly off disk via a hardcoded
absolute path. Renaming or moving those raw files breaks that script silently on
its next manual run — it is not covered by this repo's CI.

## Cross-repo lessons (5 Jul 2026)

Hard-won gotchas for this site live in the `clawd` repo, not here:

- `~/clawd/docs/lessons/sister-sites.md` — deploy flows, CSP/Pagefind/Astro 6
  gotchas, the OG-card standard, the em-dash sweep method
- `~/clawd/docs/lessons/editorial-method.md` — fact-check protocol, factual
  anchors

Read the relevant one before major work, and append new lessons there, not here.

## Additional house rules

- British English throughout.
- Every page needs a title and meta description.
- Keep pages under 200 lines; extract components.
- Mobile-first responsive design.
- Every statistic cites its source. Data accuracy is critical — double-check
  numbers.

## Related projects

- **ukdemographics** — population demographics
- **clawd** (remote `burnleycouncil`) — council transparency + Situation Room
- **tompickup.one** — Situation Room (`clawd/situation-room`)
