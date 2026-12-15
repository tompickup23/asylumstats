---
headline: "{{f1dispersalShare}} of people in asylum dispersal accommodation in England are in the most deprived fifth of councils, home to {{f1PopShare}} of residents"
date: "2026-12-12"
draft: true
category: routes
stat_value: "{{f1dispersalShare}}"
stat_label: "Share of people in dispersal accommodation in England who are in the {{mostDeprivedCount}} most deprived councils, {{hoDate}}"
verdict: info
source_url: "{{hoUrl}}"
source_label: "Home Office, regional and local authority dataset, table {{hoTable}}, {{hoDate}}; MHCLG, {{iodTitle}}, File 10"
summary: "At {{hoDate}}, {{f1dispersalCount}} of the {{englandDispersal}} people in Home Office dispersal accommodation in England were in the {{mostDeprivedCount}} councils ranked most deprived by the {{iodTitle}}. That is {{f1dispersalShare}}, in councils with {{f1PopShare}} of England's residents. Contingency accommodation, which includes hotels, shows no clear pattern by deprivation."
seo_title: "Asylum dispersal housing and deprivation in England"
seo_description: "{{f1dispersalShare}} of people in asylum dispersal accommodation in England are in the most deprived fifth of councils, home to {{f1PopShare}} of residents."
---

**{{f1dispersalCount}} of the {{englandDispersal}} people in Home Office dispersal accommodation in England** at {{hoDate}} were in the fifth of English councils ranked most deprived. That is **{{f1dispersalShare}}**. Those {{mostDeprivedCount}} councils have {{f1PopShare}} of England's residents. The least deprived fifth has {{f5PopShare}} of residents and {{f5dispersalShare}} of the people in dispersal accommodation. Per 10,000 residents, that is {{f1dispersalRate}} people in the most deprived fifth and {{f5dispersalRate}} in the least deprived.

Dispersal accommodation is the longer term housing the Home Office provides once a claim for asylum support is agreed. The Home Office provides it through companies it contracts. It awarded seven regional Asylum Accommodation and Support Contracts to three suppliers, Serco, Mears Group and Clearsprings Ready Homes ({{contractsAwardSource}}), and those suppliers are required to provide dispersal accommodation up to a cap set in the contracts ({{contractsNaoSource}}). [GOV.UK's guide to asylum support](https://www.gov.uk/asylum-support/what-youll-get) tells people given housing: "You cannot choose where you live." The table records where people were on one date. It does not say why.

| Deprivation fifth (councils) | Share of residents | Share of people on asylum support | Share in dispersal accommodation | Share in contingency accommodation |
|---|--:|--:|--:|--:|
| Most deprived ({{f1Councils}}) | {{f1PopShare}} | {{f1supportedShare}} | {{f1dispersalShare}} | {{f1contingencyShare}} |
| Second ({{f2Councils}}) | {{f2PopShare}} | {{f2supportedShare}} | {{f2dispersalShare}} | {{f2contingencyShare}} |
| Middle ({{f3Councils}}) | {{f3PopShare}} | {{f3supportedShare}} | {{f3dispersalShare}} | {{f3contingencyShare}} |
| Fourth ({{f4Councils}}) | {{f4PopShare}} | {{f4supportedShare}} | {{f4dispersalShare}} | {{f4contingencyShare}} |
| Least deprived ({{f5Councils}}) | {{f5PopShare}} | {{f5supportedShare}} | {{f5dispersalShare}} | {{f5contingencyShare}} |

Shares are of the England total of each column, summed from the {{englandCouncils}} councils, and may not add to 100 because of rounding.

**Across all {{englandCouncils}} councils, the pattern holds as a tendency.** More deprived councils tend to have more people in dispersal accommodation per 10,000 residents. Spearman's rank correlation is {{deprivation_dispersalRho}} (n = {{deprivation_dispersalN}}, {{deprivation_dispersalP}}, {{deprivation_dispersalSig}}). For everyone on asylum support it is {{deprivation_supportedRho}} ({{deprivation_supportedP}}). This describes councils taken together. It does not show a cause, and it does not describe any one council. [{{belowCount}} of the {{mostDeprivedCount}} most deprived councils have fewer people on support per head than England as a whole](/findings/deprivation-and-asylum-support-council-by-council/).

**Hotels and other contingency accommodation show no clear pattern.** Contingency accommodation is temporary housing, hotels included, used when there is not enough initial or dispersal accommodation. The local authority table gives one figure for all of it and does not separate hotels. Against deprivation its rate per 10,000 residents gives a rank correlation of {{deprivation_contingencyRho}} ({{deprivation_contingencyP}}): weak, and {{deprivation_contingencySig}}. Against HMRC median taxpayer income it is {{income_contingencyRho}} (n = {{income_contingencyN}}, {{income_contingencyP}}). That is {{income_contingencySig}} but weak. It leans slightly towards councils with higher incomes. Neither result supports saying that hotels go to richer or to poorer places. Dispersal against income is {{income_dispersalRho}} ({{income_dispersalP}}), the same pattern as deprivation seen from the other side.

The income results are less sturdy than the deprivation ones. Every median in HMRC's table is a whole number of hundreds of pounds, and {{incomeTied}} of the {{incomeN}} English councils with a figure share their median with at least one other council; tied values share a rank. The medians are estimates from HMRC's sample of tax records and cover taxpayers only, not all residents. {{incomeMissing}} has no HMRC median and is left out of the income results.

### What is compared

- **Asylum figures:** people on asylum support, in dispersal accommodation and in contingency accommodation, by council, as at {{hoDate}}. Home Office, Immigration system statistics, [regional and local authority data]({{hoUrl}}), table {{hoTable}}, {{hoEdition}} edition ([this edition's file]({{hoFileUrl}})), published {{hoPublished}}. Rates per 10,000 residents use the population column of the same table, which is the {{populationBasis}}.
- **Deprivation:** MHCLG, [{{iodTitle}}]({{iodUrl}}), {{iodFile}}, rank of average score, where 1 is the most deprived of {{englandCouncils}} councils. Published {{iodPublished}}, reissued {{iodReissued}}. The rank is used as published. Councils are grouped by it into fifths: the {{fifthLargest}} most deprived, then four groups of {{fifthSmallest}}. The dates of the indicators behind the indices are set out in Annex A of MHCLG's technical report.
- **Income:** HMRC, [{{hmrcTitle}}]({{hmrcUrl}}), {{hmrcTable}}, median total income of taxpayers, published {{hmrcPublished}}.
- **Coverage:** England only, {{englandCouncils}} councils, because the indices of deprivation cover England only.
- **Basis:** the counts, populations, incomes and ranks are published figures. The shares, rates, fifths and correlations are derived by this site from them. Rank correlations use average ranks for ties, and significance is the two-sided t test on n minus 2 degrees of freedom.
