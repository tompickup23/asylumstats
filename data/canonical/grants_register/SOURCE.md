# Government grants register: in-scope awards

`awards-in-scope.csv` holds every award in the Cabinet Office government grants registers whose
scheme is marked in scope in `data/manual/grant-schemes.csv`, one row per award, with the
council it was placed on. Built by `npm run transform:grantsregister`; do not edit by hand.

Publisher: Cabinet Office, "Government grants statistics", one page per financial year on GOV.UK.
Sheet: `#Awards` of each register. Licence: Open Government Licence v3.0.

| Edition | File | sha256 |
|---|---|---|
| 2021-22 | [Government grants register 2021 to 2022 - scheme and award data](https://assets.publishing.service.gov.uk/media/6436aae0cc9980000cb893d4/2023-03-28_Government_Grants_Register_2021_to_2022.ods) | `55da8985a9876d0b699d6ef1b0a2ae852fa2bca11b96f91e14c9eb1521e57339` |
| 2022-23 | [Government grants register 2022 to 2023 - scheme and award data](https://assets.publishing.service.gov.uk/media/67e3f147f356a2dc0e39b48f/2024-03-19_Government_Grants_Register_2022_to_2023.ods) | `0857d0e1c733aae4d5a684a725e77eb24d5e17479c709e756d81b099732db409` |
| 2023-24 | [Government grants register 2023 to 2024 - scheme and award data](https://assets.publishing.service.gov.uk/media/67e56dd1bb6002588a90d662/2025-03-24_Government_Grants_Register_2023_to_2024.ods) | `0ecbe788ec4627add48937c72e6193d0c998e7f97514a4350a9e8a803a23fd58` |
| 2024-25 | [Government grants register 2024 to 2025 - scheme and award data](https://assets.publishing.service.gov.uk/media/69beccae7e02b81c0d1c75cf/2026-03-23_Government_Grants_Register_2024_to_2025.ods) | `5ce9644ea38fc6ebeb12066c326a4d1aeff7006fa4af89e56da4070c73ed738c` |

This file's sha256: `fc2e0e46566e0bfe3d32bac690fdcc513fec04ea1b1f5885d296885bde07c1a6` (7,162 rows).

- **Amounts are awarded**, as per the funding agreement, not paid. `amount_awarded` is the
  register's value rounded to the penny (the file stores some as binary fractions such as
  327.08999999999997).
- **placed_as**: `council` (with `area_code`), `unmatched` (a council that could not be placed,
  such as one abolished in a reorganisation) or `nonCouncil`. `match_method` says whether the
  plain normaliser or a checked row of `data/manual/council-name-aliases.csv` placed it.
- Strategic Migration Partnership grants are `nonCouncil` whatever the recipient: they are
  awarded to the body that hosts a region's partnership.
- Not in the refresh job: a yearly release, run by hand.
