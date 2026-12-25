---
headline: "A University of Leeds projection for 2021 put the White British and Irish share too high in 74% of areas"
date: "2026-04-11"
corrected: "2026-12-25"
category: demographics
stat_value: "1.73pp"
stat_label: "NEWETHPOP mean absolute error against Census 2021, White British and Irish share, 316 areas in England and Wales"
verdict: alert
source_url: "https://reshare.ukdataservice.ac.uk/852508/"
source_label: "NEWETHPOP (University of Leeds)"
summary: "Corrected 25 December 2026. NEWETHPOP, a University of Leeds projection of ethnic groups from the 2011 Census, put the White British and Irish share too high in 235 of 316 areas in England and Wales when its figures for 2021 are set against Census 2021. Its mean absolute error is 1.73 percentage points, by our own computation from its published file."
seo_title: "How accurate was the NEWETHPOP ethnic projection?"
seo_description: "NEWETHPOP put the White British and Irish share too high in 235 of 316 areas. Mean absolute error against Census 2021: 1.73 points."
---

> **Correction, 25 December 2026.** This piece said NEWETHPOP over-predicted the White
> British share in 282 of 296 areas (95%), with a mean absolute error of 3.95
> percentage points. Both figures were wrong. Our script left out the projection's three
> Black groups, which pushed up every other group's share, and it set a group that also
> counts White Irish and Gypsy or Irish Traveller against White British alone. Like for
> like, the projection was too high in **235 of 316 areas (74%)**, with a mean absolute
> error of **1.73 points**. The largest misses and the accuracy list came from the same
> fault and are replaced.
>
> These statements are withdrawn too. NEWETHPOP's error was set against that of the
> model this site uses, though the two score different groups. The misses were put down
> to migration, including a visa surge after 2021; that was untested, and the Census was
> taken on 21 March 2021. A [2025 report](https://zenodo.org/records/18151364) (Goodwin,
> 2025) was said to take its rates from this family of models; its appendix takes them
> from Census, births and ONS projection data. The error was said to be smaller than in
> the Leeds team's earlier projection, with no figures given. And the piece said nobody
> else had compared the projection with Census 2021, when the Leeds team had done so for
> England as a whole in 2024.
>
> The video, which carried the same wrong figures, is removed. NEWETHPOP was published
> in January 2017, not 2016, and "most cited" had no source. The older notices below are
> left as they were published.

**In about three areas in four, the White British and Irish share in 2021 was lower than the projection expected.**

NEWETHPOP is a set of ethnic population projections for UK local authorities, built by Wohland, Rees, Norman, Lomax and Clark in a University of Leeds project and published through the UK Data Service in January 2017 (ESRC grant ES/L013878/1). It projected ethnic composition from Census 2011 to 2061 using a bi-regional cohort-component model with age-specific fertility, mortality, and migration rates by ethnic group. Two scenarios were published: a Brexit variant (Leeds1) and an ONS-aligned variant (Leeds2). The full dataset (2 × 1GB) is freely available under CC BY 4.0.

Census 2021 gave us the answer. We took the projected 2021 population of every council in England and Wales from the Leeds2 (ONS-aligned) file and compared it with ONS Census 2021 table TS021.

**What is compared.** NEWETHPOP projects twelve ethnic groups. Its largest, coded WBI, is not White British alone. It also counts White Irish and White Gypsy or Irish Traveller. The Leeds team label it "White British & Irish" (Rees, Norman, Price and Webb, 2024, Table 1, page 2), and in its starting year, 2011, its share matches those three Census categories added together to within 0.2 percentage points in all 338 councils with the same code (ONS, Census 2011, table KS201EW). So we set the group's projected share of all twelve groups against the Census 2021 share of usual residents in the same three categories. As a check, the file gives England 57,452 thousand people in 2021, 75.13% of them in this group, the figures the Leeds team publish in the same table.

The file uses 2011 boundaries. Councils formed by merger since then are scored on the sum of their old districts. NEWETHPOP projects the City of London with Westminster, and Cornwall with the Isles of Scilly, as one area each. That makes 316 areas covering all 318 councils. The projection is for mid-2021 (Rees, Norman, Price and Webb, 2024, Table 1, page 2) and the Census was taken on 21 March 2021. We have not adjusted for the gap.

**Result: the projection put the White British and Irish share too high in 235 of 316 areas (74%) and too low in 81.** Mean absolute error: 1.73 percentage points. Mean error: 1.3 points too high, counting each area once. RMSE: 2.33pp. 42% of areas were accurate to within 1 percentage point.

For England as a whole the gap is smaller: the Leeds team give 75.13% projected against 74.73% in the Census, adjusted to mid-2021 (Rees, Norman, Price and Webb, 2024, Table 1, page 2).

**The five largest misses were all over-predictions:**

- **Havering**: projected 76.4%, actual 67.7%, error of +8.7pp
- **Dartford**: projected 76.8%, actual 68.2%, error of +8.5pp
- **Thurrock**: projected 74.8%, actual 67.0%, error of +7.8pp
- **Pendle**: projected 73.6%, actual 66.6%, error of +7.0pp
- **Swindon**: projected 81.0%, actual 75.0%, error of +6.0pp

Errors are worked out before rounding. The largest miss the other way was Waltham Forest: projected 30.8%, actual 35.6%, which is 4.8 points too low.

Havering, Dartford and Thurrock are close together on London's eastern edge. We have not tested why any one council was missed. For England as a whole, the Leeds team put the difference in this group down to deaths: the projection assumed life expectancy would go on improving, but it levelled off in the middle of the decade and fell in 2020 and 2021 with Covid-19 (Rees, Norman, Price and Webb, 2024, page 3).

**This is not the first time.** The UK Data Service record for NEWETHPOP says the 2011 Census showed that both the Office for National Statistics and the Leeds team had over-estimated the growth of the White British population in their earlier estimates. NEWETHPOP set out to produce fresh estimates and projections. In most areas its White British and Irish share was also too high.

**What it means for later years.** NEWETHPOP runs to 2061, and a projection that takes its fertility, mortality and migration rates from it takes on its assumptions too. After ten years NEWETHPOP's White British and Irish share was 1.3 percentage points too high, averaged over the 316 areas. This test cannot say how far out the later years will be. It says nothing about projections built another way, including the one this site uses.

**The model this site uses.** Our projections come from UK Demographics' model v8.1. It projects each ethnic group from the changes observed between Censuses, not from separate rates of birth, death and migration, and holds each council's population by age and sex to totals built from ONS and Welsh Government estimates and projections. UK Demographics has published [a back-test of it](https://ukdemographics.co.uk/methodology/). Ratios fitted on Census 2001 to Census 2011 and projected one decade forward miss the 2021 White British share by 1.41 percentage points on average (mean absolute error) across all 318 councils in England and Wales. That is a best case, because the test holds each council to its actual 2021 population by age and sex, which no projection knows in advance. The ratio settings were chosen on an earlier test across 285 English areas, with a mean absolute error of 1.56 points. Neither figure should be set against NEWETHPOP's 1.73. They score White British alone; NEWETHPOP's group is wider, and it was projected without knowing the 2021 population.

> **Correction, 19 December 2026.** Model v8.1 replaced model v8.0 on 14
> December 2026. It keeps the ratio settings chosen on the out-of-sample test
> this piece quotes, so the 1.56pp still describes them. The data line said the
> model ran 1,000 Monte Carlo simulations; model v8.1 withdraws those simulations
> and gives ranges built from a back-test of 2021 projected from 2011 instead.

> **Correction, 23 August 2026.** This article previously reported NEWETHPOP's error as 2.58pp and our own as 1.71pp, a 33 per cent improvement. Both figures are withdrawn. The 2.58pp had no backing in our published validation data, which records NEWETHPOP at 3.95pp across 296 areas, four paragraphs above where the 2.58pp appeared. The 1.71pp came from a backcast that fitted its ratios on the same two Censuses it was then tested against, so it measured the model's own guardrails rather than its accuracy, and it had the direction of the bias backwards. The claim to be the most accurate model publicly available is withdrawn with it. The head-to-head above is the replacement, on out-of-sample figures for both models. Full limitations are documented on our methodology page, and only a one-decade horizon has been validated.

**Accuracy distribution across 316 areas:**
- Within 1pp: 134 areas (42%)
- Within 2pp: 206 areas (65%)
- Within 5pp: 305 areas (97%)
- Over 10pp error: none

**Other comparisons.** The council figures above are our own computation. The Leeds team compared the projection with Census 2021 for England as a whole, for all twelve groups, in a 2024 conference abstract (Rees, Norman, Price and Webb, 2024).

**Data:** NEWETHPOP Leeds2 projection, file Population2021_LEEDS2.csv (UK Data Service ReShare record 852508, DOI: 10.5255/UKDA-SN-852508) vs ONS Census 2021 table TS021, Ethnic group, counts of usual residents by council. Rees, P., Norman, P., Price, G. and Webb, S. (2024) Estimating ethnic populations between censuses, extended abstract, European Population Conference 2024. Available at: [epc2024.eaps.nl/uploads/240663](https://epc2024.eaps.nl/uploads/240663) (Accessed 25 December 2026). Methodology of the model this site uses: Hamilton-Perry v8.1 single-year-of-age model (UK Demographics, published 14 December 2026), 19 ethnic groups, Census 2011 DC2101EW (18 groups, observed) + Census 2021 custom dataset (19 groups, direct for 302 councils; bases for the other 16 fitted to Census tables RM032 and TS009), DfE School Census calibration, shrinkage toward the national ratio (K=25), growth ceiling of 1.65 per decade, ranges built from a back-test of 2021 projected from 2011.
