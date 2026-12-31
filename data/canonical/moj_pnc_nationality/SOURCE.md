# Convictions by nationality: the analysis export

`convictions-nationality-export.json` is the site export of an analysis of the Ministry of Justice
release *PNC conviction data by Nationality Adhoc 2020-2025*, published on GOV.UK on 18 December 2026:
https://www.gov.uk/government/publications/pnc-conviction-data-by-nationality-adhoc-2020-2025

- **Built:** 18 December 2026, outside this repository, from the Ministry of Justice workbook
  `PNC-Convictions-by-Nationality-Data-2020-2025.ods`, sha256
  `6ee6a41a0d9c2e43cb5a30b1b90187422e6a81dae63d224014d70f8c6f6bab41`, with the Ministry's courts
  data (Criminal Justice Statistics Quarterly, December 2025, Outcomes by Offence), ONS mid-year
  estimates, Census 2021 custom tables and a modelled annual population series. Each input is listed,
  with its sha256, in the export's own `meta.sources`.
- **This file's sha256:** `0b754d079a9b91bdfefe9ffcd8eeca1a79df239261a725fd758f39f89bff94ef`.
  `tests/convictions.test.ts` fails if the file changes without this line changing with it.
- **What it holds:** the published counts and shares (recomputed here from the workbook by
  `scripts/transform/transform-convictions-nationality.mjs`, which refuses to write if any of them
  differs), and the derived results: age and sex benchmarks, per head trends, the nationality
  ratios, the faults found in the release, and the provenance of the release. Every quotable figure
  carries `basis` (`published_statistic` or `derived`) and `checked` (`reproduced_twice` when a
  second, independent calculation agreed within 3 per cent; otherwise `single_run`).
- **Not in the refresh job.** The derived benchmarks need the courts file (1.39 GB), the Census
  custom tables and the population model, none of which CI holds. `npm run ingest:convictions` reads
  this file and the public workbook; it is run by hand and is not wired into `refresh-data.yml`.
- **Unit:** conviction occasions on the Police National Computer, primary offence, by first recorded
  nationality, England and Wales. Not people, and not offences committed. The workbook holds no age,
  sex, place or immigration status.
- **Licence:** the information sheet carries "© Crown copyright". The GOV.UK publication page states
  that all content is available under the Open Government Licence v3.0, except where otherwise
  stated. The workbook itself carries no licence statement. Checked 18 December 2026.
- **Not published from this file:** the ethnicity strand, and nationality ratios for single detailed
  offence codes other than 20A.2 and 19C (codes 39, 46, 92A.10, 28.2 and 30A.2 are dropped by the
  transform). See CLAUDE.md, "Convictions by nationality section".

## workbook-extract.csv (the cells the nationality pages use)

- **What it holds:** from Tables 1A to 6A (2020 to 2025) of `PNC-Convictions-by-Nationality-Data-2020-2025.ods`, the
  rows for Albania, Algeria, India, Nigeria, Poland, Romania, United Kingdom, Unknown and the total, every offence
  group, as published. `[c]` is a suppressed cell. Workbook sha256
  `6ee6a41a0d9c2e43cb5a30b1b90187422e6a81dae63d224014d70f8c6f6bab41`.
- **Built by** `node scripts/build/convictions-workbook-extract.mjs`, which refuses any other workbook. CI does not
  hold the workbook, so `tests/convictions.test.ts` holds the pages' recorded counts and ranges to this file.
- **This file's sha256:** `6d8950f7b2b39d170643be092244e03bc5d83d244cb2fac4ea75e9d5778838bb`.
- **Licence:** © Crown copyright, Open Government Licence v3.0 (GOV.UK publication page).

## nationality_public.json (the nationality results)

- **Built:** 18 December 2026, outside this repository, by a second, independent computation written
  without reading the first export's nationality code or results; every pair was then compared with the
  first export. All 259 nationality and offence pairs are `reproduced_twice` (central ratios identical,
  range ends within 3 per cent). It replaces the first export's `nationalities` section, whose
  passport-counted verdict and range let an unusable passport basis into the published range.
- **This file's sha256:** `10445e0e0b8934d769d335996549edd4469f7debd0a29301fc926776520a3e3d`.
- **What the site takes from it:** each pair's observed occasions, its usable bases (with the expected
  occasions, the Census 2021 count and category of each, never those of an unusable basis), `range_usable`,
  `public_verdict` (five states), which side of 1 an unusable passport basis falls on (never its number),
  the flags, `checked`, the stress test figures of sensitivities (iii) and (iv), and the pairs with no
  usable basis. Everything else in the section still comes from `convictions-nationality-export.json`.
- **The stricter step:** the transform widens each pair's usable range with those stress figures. Where
  the widened range crosses 1 and the usable range did not, the published state is "not distinguishable",
  the widened range is shown, and the pair is marked as calculated once.
