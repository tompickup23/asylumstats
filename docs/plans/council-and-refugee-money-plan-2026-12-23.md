# Council and refugee money: improved plan

23 December 2026. Replaces the six-step plan in the hand-over from the archived session
(`~/tompickup.co.uk/docs/research/pipeline/scans/asylum-grants-2026-12-23/HANDOVER.md`).
Nothing on the site has been changed. Every figure here is from one run on 23 December and
must be re-derived in a transform before it is published.

How each fact was checked is marked: **[raw]** read in the raw file or document text,
**[fit]** inferred from arithmetic on the raw rows, **[fetch]** read through a fetch tool's
quotes (one step weaker, re-read before publishing), **[unverified]** not opened.

## 1. What changed since the hand-over

1. **The 2026 "asylum grants to councils" are not dispersal money.** Each Home Office grant
   line carries a scheme reference inside its transaction number, and the references match the
   numbers printed on the funding instructions. Of 207 lines under "UK Asylum Group"
   (£98,385,862), 104 are for unaccompanied asylum-seeking children, 94 are for care leavers
   who arrived as unaccompanied children, and 9 go to regional migration partnerships. None is
   the Asylum Grant (reference 395). The first-pass table of "grant per person on asylum
   support" divided children's money by adult asylum numbers and must not be used.
2. **"Only in 2026" is a publishing change.** The expense type GRANT first appears in the
   files on 3 August 2026. Before then the Home Office did not itemise grants at all [raw].
3. **There is an official, multi-year, per-council source the hand-over did not know about.**
   Councils' Revenue Outturn returns to MHCLG carry a pre-filled grant line called "Asylum
   Seekers" for every English council for 2022-23 to 2025-26, and three asylum spending lines
   back to 2017-18 [raw]. That is money in and money out on one publisher's forms, with no
   need for name matching or payment-file keywords.
4. **A live finding is wrong** (section 7). It should be corrected before anything new is built.
5. **A per-council cost page already exists** (`/cost/`, `src/lib/area-cost.ts`). It models what
   the Home Office spends in each area. It already holds an empty slot, `actualGrant: null`,
   for a real grant figure. The new work fills that slot and adds the council side; it does not
   start a second cost model.

## 1a. Gaps closed in a second pass (23 December)

Each of these was opened as a raw file. File hashes are in section 9a.

1. **The Cabinet Office grants register holds awards by scheme and council, four years read.**
   The 2024-25 register has 204,203 award rows with scheme title, recipient and amount. Home
   Office recipient names carry the same "(G)" spellings as the Home Office payment files, so
   one name table serves both. Awards and totals by year (rows / £ million):

   | Scheme (department) | 2021-22 | 2022-23 | 2023-24 | 2024-25 |
   |---|---|---|---|---|
   | Asylum Dispersal (Home Office) | none | none | 342 / 114.3 | 304 / 119.1 |
   | Unaccompanied children, England (Home Office) | 150 / 228.4 | 147 / 319.0 | none | none |
   | Leaving care, England (Home Office) | 149 / 127.7 | 153 / 145.8 | none | none |
   | Unaccompanied children, Scotland, Wales, Northern Ireland | 52 / 14.6 | 52 / 28.6 | none | none |
   | Unaccompanied children, Kent only | none | none | 1 / 2.5 | 1 / 14.3 |
   | Afghan citizens and relocation schemes | 227 / 44.6 | 146 / 92.2 | 170 / 283.0 | 204 / 186.5 |
   | Afghan Resettlement, Relocation and Integration | none | none | none | 196 / 20.4 |
   | Afghan schemes hotel wraparound | 54 / 69.1 | 49 / 137.3 | 56 / 27.7 | 42 / 7.1 |
   | Resettlement Programme, post arrival support | 252 / 97.1 | 255 / 77.2 | 255 / 33.6 | 190 / 18.0 |
   | Homes for Ukraine (housing department) | 1 / 0.3 | 225 / 1,008.0 | 1,179 / 279.1 | 1,535 / 196.7 |
   | Local Authority Housing Fund | none | 145 / 121.6 | 445 / 610.1 | 342 / 209.4 net |
   | Hong Kong welcome programme | 62 / 6.6 | 101 / 8.4 | 275 / 10.9 | 442 / 19.0 |

   So the dispersal grant by council exists for 2023-24 and 2024-25, and the children's and
   care leaver grants by council exist for 2021-22 and 2022-23. The main children's grant is
   absent from the 2023-24 and 2024-25 registers; why is not known. The Home Office payment
   files pick it up again from August 2026, leaving 2023-24 to mid 2026 uncovered at council
   level except through councils' own returns.
2. **Who gets the dispersal grant: districts, directly.** Of 304 awards in 2024-25, 183 are to
   district or borough councils and 15 to county councils. Burnley Borough Council: £474,750
   (2024-25), £734,500 (2023-24). Every 2024-25 award is a multiple of £250; 38 are under
   £25,000 and would never appear in the payment files.
3. **Dispersal grant rates for 2024-25 read in the instructions** (recovered from the Internet
   Archive; GOV.UK has removed them): Grant 6, "£750 per asylum seeker"; Grant 7, "£3,500 based
   on net growth per new and occupied bedspace". The 2023-24 instructions (Grants 3 and 4) were
   not recoverable.
4. **The 2025-26 children's and care leaver instructions read in full text.** "Grant Reference
   Number 474-477", "£143 per child per night" (para 3.1). Leaving care "478-481", "£270 per
   week" (para 2.1). So the scheme references in section 2 are the Home Office's own printed
   numbers, and both rates held in both years.
5. **The round sums are mostly transfer incentives.** 2025-26 pays £10,000 (transfer within two
   working days) or £5,000 (within five); 2026-27 pays £8,000 or £4,000. Six of the eight round
   lines fit; £77,500 (Croydon, 2025-26) and £167,000 (Hillingdon, 2026-27) do not, and stay
   unexplained.
6. **What the "Asylum Seekers" grant line in council returns means.** The guidance defines it
   (line 839, "Asylum Seekers - Home Office") as the grant for unaccompanied children plus the
   leaving care grant. In practice some councils also put the dispersal grant there: 48 shire
   districts report £12.4m on it in 2024-25, and Burnley's £475,000 is its dispersal award to
   the pound. Treat it as "Home Office asylum grants as the council reported them", not as one
   scheme. A cross-check holds: the register's England children's plus leaving care awards for
   2022-23 come to £464.8m, and the council rows on line 839 for 2022-23 sum to £457.2m.
   The guidance still quotes rates of £95 and £71 a night, which are years out of date.
7. **What the spending lines mean** (same guidance). Line 18 is spending on looked-after
   asylum-seeking children "not recorded under residential care or foster care". Line 26 is
   services to unaccompanied children and families who are not looked after. Line 49 is adult
   "services or interventions for registered asylum seekers". Foster and residential placements
   for unaccompanied children sit in the general fostering and residential lines and cannot be
   separated. **So no grant shortfall can be computed from these returns**: the spending lines
   are a floor.
8. **England totals, net current expenditure, from the multi-year file** (£ million, the
   published England row): line 26: 152.4 (2017-18), 176.0, 191.6, 182.4, 186.8, 237.5, 287.6,
   269.5 (2024-25), 228.9 (2025-26). Line 18: 207.3 (2022-23), 289.3, 301.2, 290.6. Line 49:
   29.4 (2017-18), 33.5, 35.9, 33.3, 45.3, 149.5 (2022-23), 126.8, 122.2, 105.7. The file has
   2,586 columns and one row per authority per year, 2017-18 to 2025-26.
9. **Unaccompanied children looked after, by council.** Department for Education data set
   "CLA on 31 March, characteristics, by local authority": characteristic and breakdown are
   both "Unaccompanied asylum-seeking children"; 156 councils a year, 2022 to 2026; England
   5,670, 7,410, 7,440, 6,570, 6,000. Example 2026: Kent 432, Birmingham 140, Lancashire 30.
10. **Large sites were funded separately.** The register lists "Accommodation Programme
    Non-Detained Grant for Local Authorities": Braintree £2,240,000 and Dorset £1,479,500 in
    2023-24, Dorset £294,000 in 2024-25, plus grants to three police and crime commissioners.
11. **Northern Ireland.** Children's and leaving care grants went to the Health and Social Care
    Board (£1.7m and £1.1m in 2021-22), not to councils.

Three cautions from this pass:

- The register is not clean. "Move On Grant Funding" is one £2.8m row with the International
  Organisation for Migration as recipient, though the instruction pays named councils. The
  housing fund has negative rows. Amounts are "as per the funding agreement" and the Home
  Office says its figures are budgeted values. Label register figures "awarded", not "paid".
- The dispersal figures do not reconcile yet: £119.1m awarded in the register, £121.84m
  "allocated" in the written answer, "around £247 million" in the National Audit Office
  analysis for the same year. The first two are close; the third is a different measure or
  includes something else. Publish the register figure with its name and do not explain the
  gap until it is found.
- Implied numbers from the August and September 2026 lines cannot be set against the March
  count without knowing the claim period. Lancashire's £937,794 is 6,558 child-nights; its
  count at 31 March 2026 was 30.

## 1b. Third pass: fact-check of the corrected finding (23 December)

- **Grant lines are not new in August 2026. They came back.** The repository's own corpus
  (2010 to 2026) shows expense types GRANT and GRANTS on 2,900 to 5,400 lines a year from
  April 2010 to November 2018 (November 2018: 972 lines), including asylum grants to named
  councils in 2013-14 to 2016-17. From December 2018 to July 2026 there is no grant line to a
  council. They return in August 2026. The earlier statement in this plan that grant lines
  "appear only from 3 August 2026" came from a store that starts in April 2019 and is wrong.
  This gives a council grant series for 2010 to 2018 that nobody has built.
- HM Treasury guidance on these files says grants should be included (para 2.7). No official
  explanation for the gap was found.
- Written answer 71464 (10 September 2025): the Home Office "does not publicly publish grant
  payment levels by local authority"; £121,840,400 allocated under Grants 6 and 7 in 2024/25.
- Kent has no children's or leaving care grant line in August or September 2026. Unexplained.
- The tracked `data/raw/ho_spend/_manifest.json` was six files behind the committed marts
  (August and September 2026). The refresh job is not committing it. Fixed on the branch;
  the cause in `refresh-data.yml` is not yet looked at.
- The £883m has one independent repeat of its £636m part (LGC, 10 December 2025); none found
  for £883m or £247m.

## 2. The grant lines, decoded

Source: Home Office, "Home Office spending over £25,000: 2026", files for August and September
2026 (GOV.UK, Open Government Licence). Transaction number pattern:
`<batch>-FY<year>_<date>_<scheme reference>_<id>-<payee id>-<amount>-<month>-<year>` [raw].

| Reference | Lines | Payees | Total | Reading | Evidence |
|---|---|---|---|---|---|
| 474 (England), 476 (Scotland), 477 (Wales) | 104 | 90 | £64,961,893 | Unaccompanied children | 96 of 104 amounts divide exactly by £143 [fit]; £143 a night is the 2026-27 rate, instruction para 3.1 [raw]. The other 8 are round sums (£30,000 to £167,000), probably transfer incentives; unconfirmed |
| 478 (England), 480 (Scotland), 481 (Wales) | 94 | 87 | £33,032,418 | Former unaccompanied children, care leavers | All 94 amounts are whole days at £270 a week [fit]; £270 a week is the 2026-27 rate, instruction para 2.1 [raw] |
| 372, 373, 375, 377, 379 | 9 | 5 | £391,552 | Regional migration partnerships | Payees are the regional bodies [raw]; reading inferred |
| 551 | 31 | 18 | £2,357,256 | Afghan Resettlement Programme | Reference printed on the instruction [raw]; filed under "Immigration and Citizenship Service" |
| 392 | 6 | 4 | £242,850 | Afghan citizens and relocation schemes (earlier cohort) | Reference printed on the instruction [raw] |
| 447 | 3 | 3 | £80,088 | UK Resettlement Scheme | Reference printed on the instruction [raw] |
| 395 | 0 | 0 | £0 | Asylum Grant | The 2026-27 baseline was due by 30 June 2026, before grant lines began to appear. First growth payment was due by 30 September 2026, so watch the October to December files |

Other things the lines give:

- A financial year tag. 122 lines are tagged 2025-26 and 85 are tagged 2026-27, all paid in
  August and September 2026, so they are quarterly claims paid in arrears [raw].
- An implied count. Amount divided by £143 is child-nights; amount times 7 divided by £270 is
  care-leaver days. Example: Blackburn with Darwen's £80,730 is 2,093 days, which is 23 people
  for a 91-day quarter. This is a derived figure and must be labelled so.
- Lancashire County Council: £937,794 and £30,000 (reference 474), £518,322.86 (reference
  478), all tagged 2025-26, plus £187,740 under reference 392.

Caveats: the 2025-26 rate was not read (GOV.UK has replaced the old instruction), though 60 of
63 lines tagged 2025-26 also divide by £143; the country split of the references is inferred
from the payees; nothing under £25,000 is published; two months only.

## 3. Sources, ranked

| # | Source | What it gives per council | Years | Status |
|---|---|---|---|---|
| 1 | MHCLG Revenue Outturn, "RG detailed grants" file | Grant income on the pre-filled line "Asylum Seekers"; "Homes for Ukraine" pre-filled from 2025-26; other schemes only as free text | 2022-23 to 2025-26, England, all tiers | [raw]. About 175 councils non-zero, council rows sum to about £540m a year. Guidance read [raw]: children's and leaving care grants, though some councils add the dispersal grant (section 1a) |
| 2 | MHCLG Revenue Outturn, RO3 | Spending: row 18 looked-after asylum-seeking children (from 2022-23), row 26 "Children's social care, Asylum Seekers", row 49 adult "Asylum seeker support" (both from 2017-18). Seven columns each, including net current expenditure | 2017-18 to 2025-26 | [raw], yearly file and multi-year CSV. A floor, not total spending (section 1a) |
| 3 | Home Office spending over £25,000, GRANT lines | Payments by scheme reference, dated | August 2026 onwards | [raw]. Already fetched by `ingest:hospend`, but the local raw copy stops at July 2026 |
| 4 | Cabinet Office, Government grants register (scheme and award data) | Awards by scheme and recipient: dispersal grant, children's and leaving care grants, Afghan schemes, resettlement, Homes for Ukraine, housing fund, Hong Kong | 2021-22 to 2024-25 read; 2017-18 on published; 2025-26 due about March 2027 | [raw], four years. Coverage by scheme varies by year (section 1a). The Home Office pointed an MP to it (UIN 7441, 11 June 2026) [fetch] |
| 5 | MHCLG, Homes for Ukraine funding, Annex A | Guests claimed, thank you payments, tariff, total, by upper-tier council | Quarterly, March 2022 to June 2026 | [raw] for April to June 2026 (153 councils, £24,854,350); 17 pages to read |
| 6 | Home Office, Move On grant instruction, Annex A | One payment per named council | 2024-25 only | [fetch]. £2.8m in total; recount the annex |
| 7 | MHCLG, Local Authority Housing Fund determinations | Capital and revenue grant by council | 2022-23 on | [fetch]. No split between Afghan, Ukrainian and temporary accommodation homes |
| 8 | DfE, children looked after, by local authority | Unaccompanied children looked after at 31 March, rounded to 10 | 2022 to 2026 | [raw]. 156 councils a year |
| 9 | Welsh Government social services outturn | Six asylum spending lines, 22 councils | 2001-02 to 2025-26 | [raw] labels; licence not stated |
| 10 | Council payment files (the 138 million row store) | Rows a council chose to label asylum, refugee, Ukraine and so on | 2010 to 2026, about 280 councils, uneven | Held. Research use only: see section 5 |
| 11 | FCDO, Statistics on International Development 2025, Table S1 | National refugee costs counted as aid, by department | 2021 to 2025 | [raw]. Home Office £2,053m, total £2,403m in 2025. Calendar years, first 12 months of stay only |

Not available anywhere: Asylum Grant payments by council for 2025-26 and 2026-27 (the Home
Office answered on 4 February 2026 that it "does not publicly publish grant payment levels by
local authority, and we have no plans to do so", UIN 108225 [fetch]); resettlement tariff
payments by council before August 2026; any Scottish council line; Northern Ireland.

## 4. Options

**A. Correct the live finding.** Small, owed now. Section 7.

**B. Grants by scheme from the Home Office files.** Extend `transform-ho-spend.mjs` to keep the
scheme reference and financial year tag, join payees to councils by a hand-checked name table
(102 payees so far), and write a mart of payments by council, scheme and quarter. Publishes as
a table ("What the Home Office paid each council for unaccompanied children") and a place page
row. Refreshes itself each month. Strong because the label is the Home Office's own reference
number and the arithmetic can be shown. Weak for now because it is two months deep.

**C. Council returns: money in against money out.** Fetch the Revenue Outturn RG detailed files
and RO3, build a mart with grant income on the "Asylum Seekers" line and spending on the three
asylum lines, by council and year. This is the backbone: four to nine years, every English
council, one publisher, both sides reported by the council itself. It answers the hand-over's
steps 4 and 6 without name matching. Do not net one against the other into a single "shortfall"
number until the form guidance confirms that the grant line and the spending lines cover the
same things; show them side by side first.

**D. The refugee side.** Homes for Ukraine allocations by council by quarter (exact, 17
releases). A rate card of what each scheme pays (Asylum Grant, unaccompanied children, care
leavers, Afghan, UK Resettlement, Homes for Ukraine including the cut to £3,300 and £100 from
1 January 2027) as an explainer and a table: all read at source on 23 December. Move On grant
annex as a one-off table. Resettlement arrivals by council are already held.

**E. Council payment files: what the grant was spent on.** Revised 23 December after Tom's
challenge: this is the only source that shows where the dispersal grant goes, and it is
stronger than first rated. Where a council's own file carries a cost centre for the grant, the
spending is ascertainable line by line. Burnley Borough Council's "Spending of £500 and over"
files (nine quarters, April 2024 to June 2026, read from the council's own CSVs, not the
AI DOGE layer) carry the organisational units ASYLUM SEEKERS, DISPERSAL FUND, CONTROLLING
MIGRATION and HOMES FOR UKRAINE:

| Year | ASYLUM SEEKERS | DISPERSAL FUND | Dispersal grant awarded (register) |
|---|---|---|---|
| 2023-24 | file not held | file not held | £734,500 |
| 2024-25 | £173,099.49 (16 payments) | none | £474,750 |
| 2025-26 | £152,280.91 (40) | £114,892.27 (12) | register due about March 2027 |
| 2026-27, April to June | none | £186,323.15 (10) | not published |

Awarded and spent are different bases and different years, so they sit side by side and are
never subtracted. Payments under £500 and staff costs are not in the file, so labelled spending
is a floor. 44 councils in the store have a label containing "dispersal" and 101 have an asylum
label on payments since April 2024, so this scales to a table of "councils whose files show
where the grant went", not just one case. Still never a national total or a ranking, because a
council with no label is not a council with no spending. Each council's rows are cited to that
council's own published file by URL, and payees that are individuals or sole traders are not
named.

**F. The grants register.** Confirmed. It gives the dispersal grant by council for 2023-24
and 2024-25, which fills `actualGrant` on `/cost/` with an awarded figure, and it gives every
other scheme by council for up to four years. It becomes the second backbone beside the council
returns, and the larger one for the refugee side: Afghan, resettlement, Homes for Ukraine and
housing fund awards are all there by council. The dispersal totals still need reconciling
(section 1a).

**G. The national cost model.** Add nothing to the £7,106m: the audited Home Office line already
contains the grants and the resettlement schemes, so any council grant added on top would be
counted twice. Two uses only. First, test the weakest line, "local authority unfunded" (£125m
central), against option C once it is built. Second, put the aid-statistics figure (source 11)
beside the others on `/what-the-home-office-publishes/` as a named, separate basis.

**Recommendation.** A at once. Then F as the first mart, because it is the only source with
scheme names across years and it covers both asylum and refugee schemes. Then C beside it, with
its spending lines labelled as a floor. Then B, which carries the children's grants forward
from August 2026. Then D. E stays a research tool. G last.

## 5. Rules this work has to meet

1. **No AI DOGE on any built surface.** `tests/no-aidoge.test.ts` scans every built HTML, JSON
   and CSV. Options B, C, D and F never touch that data, which is the main reason to prefer
   them. For E, a case study cites the council's own published payment file by URL. The store
   records the server path of each file, not the council's URL, so each case study needs the
   URL found and the rows re-read in the council's file first.
2. **Scope.** Council finance may be published only where "a row is explicitly tied to a route
   or scheme". A scheme reference (B), a named return line (C) and a named allocation (D) meet
   that. A keyword match in a description does not on its own: "resettlement" is mostly prisons
   and housing, and Kent sits in the store twice.
3. **Basis.** Four new kinds of figure arrive and none may be added to another:
   `published_transaction` (B), council-reported return (C, needs a new value such as
   `council_return`), central allocation (D, `published_allocation`), and aid estimate (G). The
   site already has three separate basis vocabularies; pick one place to add these.
4. **Like with like in every ratio.** Children's grant against children looked after (source
   8). Asylum Grant against people in asylum accommodation at the 30 March baseline. Homes for
   Ukraine tariff against guests claimed. Never a grant for one group over a count of another.
5. **A missing line is not a missing payment**: under £25,000, a month not yet published, or a
   different payee spelling. No "received nothing" claim about any council.
6. **Tiers.** Children's and Ukraine money goes to upper-tier councils. The site has no county
   council pages and league rows must link to a place page. Use the existing SEND and adult
   social care pattern: a district page shows its county's figure, labelled as the county's.
7. **Code traps.** Barnsley and Sheffield codes differ between Home Office and MHCLG files
   (`projectionCode()` resolves them). Revenue Outturn is in £ thousand. MHCLG says to use its
   published England totals, not sums of councils, because missing returns are grossed up.
8. **Licences.** GOV.UK sources are Open Government Licence. National Audit Office figures are
   not: cite and link, never reproduce tables. The Welsh licence is not stated.
9. **League tables have no currency column kind.** Add one to `league-tables/types.ts`.
10. **Children.** Counts of unaccompanied children are small in many councils. Keep the
    Department for Education's rounding and suppression, and publish implied counts from grant
    arithmetic only above a floor (suggest 10).

## 6. Build order, one pull request each

1. Correction to the live finding (section 7).
2. Grants register fetch and mart (F): four editions to start, scheme table with a reviewed
   list of which schemes are in scope, council name table shared with step 4, basis "awarded".
3. Revenue Outturn fetch and mart (C), with tests for shape, units and cross-year agreement,
   and the new basis value. No page yet.
4. Home Office grant lines mart (B): scheme reference, year tag, council join, rate-fit test
   that fails loudly if a new instruction changes a rate. Refresh the raw copy first.
5. Surfaces: one table per scheme with a currency column, a place page block reading the table
   rows, CSV downloads, and a hub page under the existing cost section.
6. Homes for Ukraine allocations and the rate card explainer (D).
7. Findings, after `/fact-check` and `/present-check`. Candidates: "The Home Office said it had
   no plans to publish grants by council. Since August its own files do"; "What councils say
   asylum costs them, against what they say they are paid" (England, from C); the January 2027
   cut to Homes for Ukraine funding, by council.
8. Fill `actualGrant` on `/cost/` if step 2 succeeds.

Not wired into the refresh job until steps 3 and 4 have run clean twice by hand.

## 6a. Build plan as run (23 December, supersedes the order in section 6)

Tom's instruction: build it, in separate sessions. Step 1 of section 6 is done (pull request
247). The rest runs as a chain of sessions, one at a time, each in its own worktree, each
branch cut from the one before so the last session has every mart. Each ends in a draft pull
request. Nothing is merged or deployed by a session.

Checked before starting:

- **Name matching works.** A plain normaliser matches 297 of 304 dispersal recipients in
  2024-25 to the site's council list, none ambiguous. The seven misses are spelling variants
  ("RB OF WINDSOR & MAIDENHEAD", "BURY METROPOLITAN BOROUGH COUNCIL1") and one county. So a
  short hand-reviewed alias table is enough, and unmatched rows are listed, never dropped.
- **Counties.** The site's 361 areas have no county councils, and the children's and Ukraine
  money goes to counties. `getParentUtla()` in `src/lib/area-hierarchy.ts` and the `viaCounty`
  pattern in `src/lib/asc-data.ts` already show a county figure on a district page, labelled.
  The marts carry county rows; the place page reuses that pattern.
- **Codes.** The Revenue Outturn file covers 296 English councils on the site plus 21
  counties. Barnsley and Sheffield need `projectionCode()`.
- **UK Councils already holds the 2026-27 budget lines** (RA lines 326 and 349) with the MHCLG
  file URL. CI cannot see a sister repository, so the session fetches the same GOV.UK file.
- **The 2010 to 2018 grant lines carry no scheme name**, only a directorate ("UKVI"). They
  cannot be split into dispersal, children or resettlement, so they are not built now.

| Session | Builds | Cut from | Pages? |
|---|---|---|---|
| 1 | Grants register: fetch, in-scope extract, scheme table, council alias table, mart, loader, tests | PR 247 branch | No |
| 2 | Council returns: outturn spending lines, grants-received line, 2026-27 budget lines, children looked after counts | session 1 | No |
| 3 | Home Office grant lines from August 2026 by scheme reference | session 2 | No |
| 4 | Tables with a currency column, place page block, `/cost/` awarded grant, methodology, sources, wiring | session 3 | Yes |

Held for Tom after session 4: findings; the "who was paid from the grant" table from council
payment files (needs each council's own file URL); the 2010 to 2018 series.

Defaults taken where section 8 was unanswered: no new hub, tables live under `/tables/` and
the place page; county figures on district pages, labelled; no implied numbers of children.

## 7. Correction owed now

`src/content/findings/council-asylum-grants-barely-published.md`, headline "£883 million went
to councils for asylum. £1.6 million of it is findable". The same figure is on
`src/pages/what-the-home-office-publishes.astro` and in `asylum-cost-reconciliation.json`
(`councilTest`).

- The £1,595,281.49 is every Home Office payment over £25,000 to a council in 2024-25 for any
  purpose: 29 rows [raw, reproduced in a second copy of the files].
- One row carries an asylum code: £44,072.90, Camden. The rest is business rates paid by the
  Disclosure and Barring Service (£412,230), "other government departments" (£412,908),
  citizenship ceremony payments (£360,710), salaries and smaller items.
- "The largest single council payment is Liverpool City Council at £438,960" is £412,230 of
  those business rates plus £26,730 of ceremony payments.
- So the accurate statement for 2024-25 is stronger than the published one: of about £883m, the
  files show £44,073 with an asylum code. And from August 2026 it is out of date: grants are
  now itemised.

- The finding's third paragraph says the grant "appears in no council spend file either". That
  is wrong too. The grant as income is in councils' Revenue Outturn returns, and what it is
  spent on is in the payment files of councils that keep a cost centre for it (Burnley, above).
  The corrected piece should say the money is traceable at the council end, council by council,
  and was not traceable at the Home Office end until August 2026.

This changes a published figure, so it goes through `/fact-check` with a dated correction note,
as the 12 October and 13 December corrections did.

## 8. Decisions for Tom

1. Go-ahead for the correction in section 7.
2. Whether a draft of the grant-lines table may show implied numbers of children and care
   leavers by council, and the floor.
3. County councils: the county-figure-on-district-page pattern, or new county council pages.
4. Whether council payment-file case studies (Kent, Portsmouth, Harrow) are wanted on Asylum
   Stats at all, or stay with tompickup.co.uk.
5. Whether this becomes a named section with its own hub, or sits under `/cost/`.

## 9. Still unverified

Why the main children's grant is absent from the 2023-24 and 2024-25 registers. Why the
National Audit Office's "around £247 million" for dispersal grants is double the register and
the written answer. Two round-sum lines (£77,500 and £167,000). The 2023-24 dispersal grant
instructions (Grants 3 and 4; not in the Internet Archive). The claim period behind each August
and September 2026 payment. The 2017-18 to 2020-21 registers (published, not opened). Homes for
Ukraine annexes before April to June 2026. Written answers were read through the Parliament
API, not the pages. The National Archives copy of GOV.UK needs a browser and was not used.

## 9a. Files opened in the second pass

Fetched from GOV.UK on 23 December 2026 to a scratch folder, not the repository. SHA-256:

- Government grants register 2024 to 2025: `5ce9644ea38fc6ebeb12066c326a4d1aeff7006fa4af89e56da4070c73ed738c`
- Government grants register 2023 to 2024: `0ecbe788ec4627add48937c72e6193d0c998e7f97514a4350a9e8a803a23fd58`
- Government grants register 2022 to 2023: `0857d0e1c733aae4d5a684a725e77eb24d5e17479c709e756d81b099732db409`
- Government grants register 2021 to 2022: `55da8985a9876d0b699d6ef1b0a2ae852fa2bca11b96f91e14c9eb1521e57339`
- Revenue Outturn multi-year data set v4.1: `dba48c8324fb286a0485e06eeb2c53815be63784d99304a6c019f5e6110c903b`
- RG detailed grants 2024 to 2025: `9cbc5d79a35d8a0f0e1b5b2c17153baae24452620e1a92194ca9109a7b6cab14`

Also read: "General fund revenue account outturn: specific guidance notes" (MHCLG, updated 24
April 2026); the 2025-26 children's and leaving care instructions and the 2024-25 dispersal
Grant 6 and Grant 7 instructions (Internet Archive copies of GOV.UK files); the Department for
Education children looked after data set.

## References

Home Office (2026a) *Home Office spending over £25,000: 2026*. Files for August and September
2026. Available at: https://www.gov.uk/government/publications/home-office-spending-over-25000-2026
(Accessed 23 December 2026).

Home Office (2026b) *Funding Instruction for Local Authorities: Asylum Grant, Financial Year
2026-2027, Scheme Reference 395*, Version 1.0, 31 March 2026, Schedule 1 paras 1.2 to 1.4,
p. 13. Available at: https://www.gov.uk/government/publications/asylum-dispersal-grant-funding-instruction
(Accessed 23 December 2026).

Home Office (2026c) *UASC funding instructions to local authorities 2026 to 2027*, Version 1.0,
para 3.1; and *Leaving care funding instructions to local authorities 2026 to 2027*, Version
1.0, para 2.1. Available at:
https://www.gov.uk/government/publications/unaccompanied-asylum-seeking-children-uasc-grant-instructions
(Accessed 23 December 2026).

Home Office (2026d) *Afghan schemes funding instructions 2026 to 2027* (Grant References 551
and 392). Available at:
https://www.gov.uk/government/publications/afghan-schemes-funding-instructions-2026-to-2027
(Accessed 23 December 2026).

Home Office (2026e) *Funding Instruction for Local Authorities in the Support of the United
Kingdom's Resettlement Scheme, Grant Reference 447, 2026-2027*. Available at:
https://www.gov.uk/government/publications/uk-resettlement-programmes-funding-instruction-2026-to-2027
(Accessed 23 December 2026).

MHCLG (2026a) *Local authority revenue expenditure and financing England: 2024 to 2025
individual local authority data, outturn* (RG detailed grants; RO3), updated 10 December 2026.
Available at:
https://www.gov.uk/government/statistics/local-authority-revenue-expenditure-and-financing-england-2024-to-2025-individual-local-authority-data-outturn
(Accessed 23 December 2026).

MHCLG (2026b) *Homes for Ukraine funding: April to June 2026*, Annex A (England), 28 October
2026. Available at: https://www.gov.uk/government/collections/homes-for-ukraine-funding
(Accessed 23 December 2026).

MHCLG (2026c) *Funding for councils: Homes for Ukraine*, updated 11 November 2026. Available at:
https://www.gov.uk/guidance/funding-for-councils-homes-for-ukraine (Accessed 23 December 2026).

Cabinet Office (2026) *Government grants statistics 2024 to 2025*, 24 March 2026. Available at:
https://www.gov.uk/government/statistics/government-grants-statistics-2024-to-2025 (Accessed
23 December 2026; data file not opened).

FCDO (2026) *Statistics on International Development: final UK ODA spend 2025*, Table S1.
Available at:
https://www.gov.uk/government/statistics/statistics-on-international-development-final-uk-oda-spend-2025
(Accessed 23 December 2026).

House of Commons (2026) Written questions UIN 108225 (answered 4 February 2026), UIN 7441
(answered 11 June 2026) and UIN 71464 (answered 10 September 2025). Read through
https://questions-statements-api.parliament.uk (Accessed 23 December 2026).

National Audit Office (2025) *An analysis of the asylum system*, December 2025. Available at:
https://www.nao.org.uk/wp-content/uploads/2025/12/an-analysis-of-the-asylum-system.pdf
(National Audit Office copyright; cited, not reproduced).
