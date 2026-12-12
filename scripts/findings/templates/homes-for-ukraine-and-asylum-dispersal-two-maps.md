---
headline: "Homes for Ukraine arrivals and asylum dispersal follow opposite patterns across England"
date: "2026-12-12"
draft: true
category: routes
stat_value: "{{f5ukraineRate}} v {{f5dispersalRate}}"
stat_label: "Homes for Ukraine arrivals v people in asylum dispersal accommodation, per 10,000 residents, least deprived fifth of English councils, {{hoDate}}"
verdict: info
source_url: "{{hoUrl}}"
source_label: "Home Office, regional and local authority dataset, table {{hoTable}}, {{hoDate}}; MHCLG, {{iodTitle}}, File 10"
summary: "In England's least deprived fifth of councils, Homes for Ukraine arrivals came to {{f5ukraineRate}} per 10,000 residents and people in asylum dispersal accommodation to {{f5dispersalRate}}. In the most deprived fifth the figures were {{f1ukraineRate}} and {{f1dispersalRate}}. One scheme counts arrivals at a sponsor's address; the other counts people in housing the Home Office provides."
seo_title: "Homes for Ukraine and asylum dispersal: opposite maps"
seo_description: "Least deprived English councils: {{f5ukraineRate}} Homes for Ukraine arrivals and {{f5dispersalRate}} in asylum dispersal per 10,000. Most deprived: {{f1ukraineRate}} and {{f1dispersalRate}}."
---

**Where sponsors offered homes to people from Ukraine, and where the Home Office houses people on asylum support, are different maps.** In the fifth of English councils ranked least deprived, Homes for Ukraine arrivals came to **{{f5ukraineRate}} per 10,000 residents** and people in asylum dispersal accommodation to **{{f5dispersalRate}}**. In the most deprived fifth the figures were **{{f1ukraineRate}}** and **{{f1dispersalRate}}**.

| Deprivation fifth (councils) | Homes for Ukraine arrivals per 10,000 residents | Dispersal accommodation per 10,000 residents | Share of Homes for Ukraine arrivals | Share of people in dispersal accommodation |
|---|--:|--:|--:|--:|
| Most deprived ({{f1Councils}}) | {{f1ukraineRate}} | {{f1dispersalRate}} | {{f1ukraineShare}} | {{f1dispersalShare}} |
| Second ({{f2Councils}}) | {{f2ukraineRate}} | {{f2dispersalRate}} | {{f2ukraineShare}} | {{f2dispersalShare}} |
| Middle ({{f3Councils}}) | {{f3ukraineRate}} | {{f3dispersalRate}} | {{f3ukraineShare}} | {{f3dispersalShare}} |
| Fourth ({{f4Councils}}) | {{f4ukraineRate}} | {{f4dispersalRate}} | {{f4ukraineShare}} | {{f4dispersalShare}} |
| Least deprived ({{f5Councils}}) | {{f5ukraineRate}} | {{f5dispersalRate}} | {{f5ukraineShare}} | {{f5dispersalShare}} |

The two columns are not the same kind of number, so they are set side by side and never added. Homes for Ukraine is a count of arrivals recorded up to {{hoDate}}, {{englandUkraine}} across English councils. Dispersal accommodation is the number of people in it on that one date, {{englandDispersal}}.

**Across councils the two run in opposite directions.** Councils with more Homes for Ukraine arrivals per head tend to have fewer people in dispersal accommodation per head: Spearman's rank correlation is {{ukraine_dispersalRho}} (n = {{ukraine_dispersalN}}, {{ukraine_dispersalP}}, {{ukraine_dispersalSig}}). Against deprivation, Homes for Ukraine arrivals per head give {{deprivation_ukraineRho}} ({{deprivation_ukraineP}}). Dispersal gives {{deprivation_dispersalRho}} ({{deprivation_dispersalP}}). These describe councils taken together. They do not show a cause, and they do not describe any one council.

**The schemes place people in different ways.** Homes for Ukraine arrivals are recorded at the postcode of the sponsor's address, or of the accommodation address if the person is not staying with the sponsor. Dispersal accommodation is housing the Home Office provides to people on asylum support, through the companies it contracts ([who they are](/findings/three-providers-monopoly/)). The tables record where each scheme's figures fall. They do not say why.

The Home Office says the Homes for Ukraine figure is not necessarily where a person is now, and is not wholly comparable with its asylum figures. It leaves out the Scottish and Welsh government super sponsor routes. It suppresses the count for City of London and the Isles of Scilly, for disclosure control. Those two councils are left out of the Homes for Ukraine results here, which gives {{ukraineN}} councils rather than {{englandCouncils}}. Their dispersal figures stay in the dispersal columns.

### What is compared

- **Homes for Ukraine and asylum figures:** Home Office, Immigration system statistics, [regional and local authority data]({{hoUrl}}), table {{hoTable}}, {{hoEdition}} edition, as at {{hoDate}}, published {{hoPublished}}. The scheme definitions are from the workbook's notes on Homes for Ukraine. Rates per 10,000 residents use the population column of the same table.
- **Deprivation:** MHCLG, [{{iodTitle}}]({{iodUrl}}), {{iodFile}}, rank of average score, where 1 is the most deprived of {{englandCouncils}} councils. Published {{iodPublished}}, reissued {{iodReissued}}. Fifths: the {{fifthLargest}} most deprived councils, then four groups of {{fifthSmallest}}.
- **Coverage:** England only, because the indices of deprivation cover England only.
- **Basis:** counts, populations and ranks are published. Rates, shares, fifths and correlations are derived by this site. A fifth's rate is its summed count over the summed population of its councils that have a published count. Rank correlations use average ranks for ties; significance is the two-sided t test on n minus 2 degrees of freedom.
