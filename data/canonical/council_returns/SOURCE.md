# Council returns: sources

Built by `scripts/transform/transform-council-returns.mjs` from the files fetched by `scripts/fetch/fetch-council-returns.mjs`.
The CSV files here hold only the rows and columns the mart uses, as published (values in £ thousand for money, children for counts).

| Id | Publisher | Title | Edition | File | sha256 | URL |
|---|---|---|---|---|---|---|
| ro_multi_year | Ministry of Housing, Communities and Local Government | Revenue Outturn time series data | version 4.1 | Revenue_Outturn_time_series_data_v4.1.csv | dba48c8324fb286a0485e06eeb2c53815be63784d99304a6c019f5e6110c903b | https://assets.publishing.service.gov.uk/media/6b1963d0aa474bcabefc4493/Revenue_Outturn_time_series_data_v4.1.csv |
| ro_multi_year_guidance | Ministry of Housing, Communities and Local Government | Revenue Outturn multi-year data set guidance | 2026-12-10 | ro-multi-year-guidance.json | cfb8be28534bba0974173b4dca9473a019036ef346918d0d1b9a4dfc31c0ee62 | https://www.gov.uk/api/content/government/statistics/local-authority-revenue-expenditure-and-financing-england-revenue-outturn-multi-year-data-set/revenue-outturn-multi-year-data-set-guidance |
| rg_detailed_2022-23 | Ministry of Housing, Communities and Local Government | Revenue outturn specific and special revenue grants (RG) - detailed grants 2022-23 | 2022-23 | RG_2022-23_Other_Grants_July.ods | d9eb6f0865e1163e2d355b45c49bc78a83b453649e65e46c72f64ed7f14729f0 | https://assets.publishing.service.gov.uk/media/686be4a02cfe301b5fb6781d/RG_2022-23_Other_Grants_July.ods |
| rg_detailed_2023-24 | Ministry of Housing, Communities and Local Government | Revenue outturn specific and special revenue grants (RG) - detailed grants 2023 to 2024 | 2023-24 | RG_2023-24_Other_Grants_data_by_LA.ods | 98d7b538317830c329dc4e27501406f24b9627707c9f2f217d460d796b0da9b3 | https://assets.publishing.service.gov.uk/media/6a291258f553ec1112221866/RG_2023-24_Other_Grants_data_by_LA.ods |
| rg_detailed_2024-25 | Ministry of Housing, Communities and Local Government | Revenue outturn specific and special revenue grants (RG) - detailed grants 2024 to 2025 | 2024-25 | RG_Other_LA_Data_2024-25_data_by_LA.ods | 9cbc5d79a35d8a0f0e1b5b2c17153baae24452620e1a92194ca9109a7b6cab14 | https://assets.publishing.service.gov.uk/media/6b193feaaa474bcabefc4458/RG_Other_LA_Data_2024-25_data_by_LA.ods |
| rg_detailed_2025-26 | Ministry of Housing, Communities and Local Government | Revenue outturn specific and special revenue grants (RG) - detailed grants 2025 to 2026 | 2025-26 | RG_Other_LA_Data_2025-26_data_by_LA.ods | 51bd7d623a2c843fe6ef3178099733b0b4a3cf94d72bf64fe179f17f73522e99 | https://assets.publishing.service.gov.uk/media/6b19621825203e1d16fc4491/RG_Other_LA_Data_2025-26_data_by_LA.ods |
| ra_budget_2026-27 | Ministry of Housing, Communities and Local Government | Revenue Account Budget (RA) data 2026-27 (part 1) | 2026-27 | RA_2026-27_data_Part_1.ods | 3ea4d4c2218bc9f49bbf59a6fc82481acb6a3494d5b0f4e114cdb945730653db | https://assets.publishing.service.gov.uk/media/6a2962166d178a6fb7e32089/RA_2026-27_data_Part_1.ods |
| ro_specific_guidance | Ministry of Housing, Communities and Local Government | General fund revenue account outturn: specific guidance notes | 2026-04-24 | ro-specific-guidance-notes.json | 6ed05b6d10e8b1e8fb668c30c28db43e5733cc6b28708471c3e52e40dc8c131c | https://www.gov.uk/api/content/government/publications/general-fund-revenue-account-outturn/general-fund-revenue-account-outturn-specific-guidance-notes |
| dfe_cla_characteristics | Department for Education | CLA on 31 March - characteristics - by local authority | Reporting year 2026 | la_cla_on_31_march_by_characteristics.csv | fc07508c455fad6912b18613ff445f634e410250baf49c550f1af1aba79f3bc0 | https://explore-education-statistics.service.gov.uk/data-catalogue/data-set/0ccea146-b4a9-4e36-a05e-f9163e40f2cb |

Extracts:

- `outturn-lines.csv`: every row of the multi-year Revenue Outturn file (councils, class total rows, England), the RO3 asylum line columns and the Homes for Ukraine RG column.
- `rg-asylum-seekers-lines.csv`: every row of each RG detailed grants file named "Asylum Seekers" (the pre-filled line), including authorities that are not councils.
- `ra-budget-lines.csv`: RA 2026-27 lines 326 and 349 for every council, the England row and the class rows.
- `dfe-uasc-looked-after.csv`: national and council rows where characteristic and breakdown are both "Unaccompanied asylum-seeking children".
