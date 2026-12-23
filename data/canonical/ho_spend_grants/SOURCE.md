# Home Office grant lines: extract

`grant-lines.csv` is written by `scripts/transform/transform-ho-spend.mjs` (through
`scripts/lib/ho-grant-lines.mjs`) on every `npm run transform:hospend`. One row per grant line
(expense type GRANT or GRANTS) from August 2026 onward whose scheme reference is in
`data/manual/grant-references.csv`, after the transform's dedupe on the parsed date.

Source: Home Office, "Home Office spending over £25,000" files, published on GOV.UK under the
Open Government Licence v3.0. Each row names its file title and URL; the raw files are listed with
their URLs in `data/raw/ho_spend/_manifest.json`.

Columns: payment date (ISO), payee as published, matched council code (blank for a body that is
not a council, or an unmatched name), recipient type, expense area as published, reference,
scheme group, financial year tag from the transaction number, amount in pounds, transaction number,
source file title and URL.

Payments under £25,000 are not published in these files. The files do not give the period a
payment covers. Basis: published transaction.
