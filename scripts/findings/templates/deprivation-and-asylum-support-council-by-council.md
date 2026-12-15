---
headline: "{{belowCount}} of England's {{mostDeprivedCount}} most deprived councils have fewer people on asylum support per head than England as a whole"
date: "2026-12-12"
draft: true
category: routes
stat_value: "{{belowCount}} of {{mostDeprivedCount}}"
stat_label: "Most deprived English councils with fewer people on asylum support per 10,000 residents than England, {{hoDate}}"
verdict: info
source_url: "{{hoUrl}}"
source_label: "Home Office, regional and local authority dataset, table {{hoTable}}, {{hoDate}}; MHCLG, {{iodTitle}}, File 10"
summary: "On average, people on asylum support in England are concentrated in its most deprived councils. Council by council, the pattern is loose. Of the {{mostDeprivedCount}} councils ranked most deprived by the {{iodTitle}}, {{mostDeprivedInTopSupport}} are also in the top fifth for people on support per head, and {{belowCount}} are below the England rate of {{englandSupportRate}} per 10,000 residents."
seo_title: "Deprivation and asylum support, council by council"
seo_description: "{{belowCount}} of England's {{mostDeprivedCount}} most deprived councils had fewer people on asylum support per head than England's {{englandSupportRate}} per 10,000 at {{hoDate}}."
---

**On average, people on asylum support in England are concentrated in its most deprived councils.** [{{f1supportedShare}} of them](/findings/asylum-dispersal-most-deprived-councils/) were in the most deprived fifth of councils at {{hoDate}}. Council by council the pattern is looser.

Of the **{{mostDeprivedCount}} councils ranked most deprived** by the {{iodTitle}}, {{mostDeprivedInTopSupport}} are also in the top fifth of English councils for people on asylum support per 10,000 residents. Of the same {{mostDeprivedCount}}, **{{belowCount}} have fewer per head than England as a whole**, which had {{englandSupportRate}} per 10,000 residents, and {{mostDeprivedInBottomTwoSupport}} are in the bottom two fifths for people on support per head.

Seen from the other side, the {{topSupportCount}} councils with the most people on support per head include {{topSupportFromMostDeprived}} from the most deprived fifth and {{topSupportFromLeastDeprived}} from the least deprived.

| Deprivation fifth (councils) | Top fifth for support per head | Second | Middle | Fourth | Bottom fifth |
|---|--:|--:|--:|--:|--:|
| Most deprived ({{f1Councils}}) | {{cross11}} | {{cross12}} | {{cross13}} | {{cross14}} | {{cross15}} |
| Second ({{f2Councils}}) | {{cross21}} | {{cross22}} | {{cross23}} | {{cross24}} | {{cross25}} |
| Middle ({{f3Councils}}) | {{cross31}} | {{cross32}} | {{cross33}} | {{cross34}} | {{cross35}} |
| Fourth ({{f4Councils}}) | {{cross41}} | {{cross42}} | {{cross43}} | {{cross44}} | {{cross45}} |
| Least deprived ({{f5Councils}}) | {{cross51}} | {{cross52}} | {{cross53}} | {{cross54}} | {{cross55}} |

Each cell counts councils. Rows are fifths by MHCLG's deprivation rank; columns are fifths by people on asylum support per 10,000 residents, highest first, among the same {{englandCouncils}} councils.

The rank correlation between deprivation and people on support per head across all {{englandCouncils}} councils is {{deprivation_supportedRho}} (n = {{deprivation_supportedN}}, {{deprivation_supportedP}}, {{deprivation_supportedSig}}). That is a clear tendency, not a rule. This describes councils taken together. It does not show a cause, and it does not describe any one council.

**The most deprived councils below the England rate.** The table below is the supporting evidence for the count above, not a ranking. It records where people on asylum support were on one date. Dispersal accommodation is provided by the Home Office through the three suppliers it awarded Asylum Accommodation and Support Contracts to ({{contractsAwardSource}}; {{contractsNaoSource}}), and [GOV.UK's guide to asylum support](https://www.gov.uk/asylum-support/what-youll-get) tells people given housing: "You cannot choose where you live." Some people on support receive money only and arrange their own housing, so the last column shows how many were in dispersal accommodation. The table records where people on asylum support were, not anything these councils did.

{{belowTable}}

### What is compared

- **Asylum figures:** people on asylum support and people in dispersal accommodation, by council, as at {{hoDate}}. Home Office, Immigration system statistics, [regional and local authority data]({{hoUrl}}), table {{hoTable}}, {{hoEdition}} edition ([this edition's file]({{hoFileUrl}})), published {{hoPublished}}. The England rate is the {{englandSupported}} people on support in English councils over their summed population. Rates per 10,000 residents use the population column of the same table, which is the {{populationBasis}}.
- **Deprivation:** MHCLG, [{{iodTitle}}]({{iodUrl}}), {{iodFile}}, rank of average score, where 1 is the most deprived of {{englandCouncils}} councils. Published {{iodPublished}}, reissued {{iodReissued}}. The rank is used as published. Fifths: the {{fifthLargest}} most deprived councils, then four groups of {{fifthSmallest}}. The rank of average score is one of several council summaries MHCLG publishes, and the others can order councils differently.
- **Coverage:** England only, {{englandCouncils}} councils.
- **Basis:** counts, populations and ranks are published. Rates, fifths, the cross-tabulation and the correlation are derived by this site. Support fifths are sorted by rate, highest first, with the same group sizes as the deprivation fifths.
