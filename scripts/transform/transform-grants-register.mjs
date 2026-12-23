#!/usr/bin/env node
/**
 * Build the council grants mart from the Cabinet Office government grants registers.
 *
 *   node scripts/transform/transform-grants-register.mjs
 *
 * Reads the registers fetched by scripts/fetch/fetch-grants-register.mjs
 * (data/raw/grants_register/, gitignored), keeps only the awards of schemes marked in scope in
 * data/manual/grant-schemes.csv, places each recipient with scripts/lib/council-names.mjs, and
 * writes:
 *
 *   data/canonical/grants_register/awards-in-scope.csv   every in-scope award, one row each
 *   data/canonical/grants_register/SOURCE.md             each register's URL and sha256
 *   data/marts/grants_register/council-grants.json       by council, edition and scheme group
 *
 * The mart is copied to src/data/live/council-grants.json by scripts/build/sync-live.mjs.
 *
 * Register amounts are "awarded": the field notes call Amount Awarded the value of the award
 * as per the funding agreement, and the Home Office says its figures are budgeted values.
 * They are never labelled paid or received, and never summed with a figure on another basis.
 *
 * Refuses to write anything if:
 *   1. any award's scheme title, or the description of its scheme code, matches the keyword
 *     list and the (edition, code, title) is not in grant-schemes.csv, so a renamed or new
 *     scheme is noticed by a person and never silently dropped or let in;
 *   2. for any in-scope scheme and edition, council + unmatched + not a council does not equal
 *     the file's own total for that scheme to the penny.
 *
 * A yearly release, run by hand. It is not in refresh-data.yml.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { odsRows } from "../lib/ods-stream.mjs";
import { readCsv } from "../lib/csv-parser.mjs";
import {
  NON_COUNCIL_TYPES,
  UNMATCHED_TYPES,
  createCouncilMatcher,
  loadCouncilAliases,
  loadSiteCouncils
} from "../lib/council-names.mjs";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "data/raw/grants_register");
const CANONICAL_DIR = path.join(ROOT, "data/canonical/grants_register");
const MART_DIR = path.join(ROOT, "data/marts/grants_register");
const SHEET = "#Awards";

/** Words that mark a scheme as one a person must decide on. */
export const SCHEME_KEYWORDS =
  /asylum|refugee|resettle|afghan|\bARAP\b|\bACRS\b|ukrain|\bUASC\b|unaccompanied|leaving care|dispersal|migra|accommodation programme/i;

export const GROUPS = {
  dispersal: "Asylum dispersal",
  unaccompanied_children: "Unaccompanied asylum seeking children",
  leaving_care: "Care leavers who came as unaccompanied children",
  afghan_schemes: "Afghan resettlement and relocation",
  resettlement: "Refugee resettlement",
  homes_for_ukraine: "Homes for Ukraine",
  large_sites: "Large asylum accommodation sites",
  regional_partnership: "Strategic Migration Partnerships",
  other: "Other asylum and refugee grants"
};

const TIERS = {
  E06: "unitary",
  E07: "district",
  E08: "metropolitan_district",
  E09: "london_borough",
  E10: "county",
  S12: "scottish_council",
  W06: "welsh_council",
  N09: "northern_ireland_district"
};

/**
 * Figures checked by hand at the raw files on 23 December 2026, printed beside what this run
 * found so a person can compare. Never enforced and never a test value: a register can be
 * revised.
 */
const HAND_CHECKS = [
  { edition: "2024-25", title: "Asylum Dispersal", awards: 304, total: 119_145_750 },
  { edition: "2024-25", title: "Asylum Dispersal", area: "E07000117", total: 474_750, label: "Burnley" },
  { edition: "2024-25", title: "Asylum Dispersal", area: "S12000049", total: 3_550_250, label: "Glasgow City" },
  { edition: "2023-24", title: "Asylum Dispersal", awards: 342, totalAbout: "114.3m" },
  { edition: "2023-24", title: "Asylum Dispersal", area: "E07000117", total: 734_500, label: "Burnley" },
  { edition: "2022-23", title: "Unaccompanied Asylum Seeking Children (UASC) - ENGLAND", awards: 147, totalAbout: "319.0m" },
  { edition: "2022-23", title: "Leaving Care (LC) - ENGLAND", awards: 153, totalAbout: "145.8m" },
  { edition: "2024-25", title: "Homes for Ukraine", awards: 1535, totalAbout: "196.7m", negativeAwards: 38 }
];

function fail(message) {
  console.error(`\nREFUSED: ${message}\nNothing was written.`);
  process.exit(1);
}

const pounds = (pence) => Math.round(pence) / 100;
const gbp = (pence) =>
  `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const key = (edition, code, title) => `${edition}|${code}|${title}`;

function loadSchemes() {
  const rows = readCsv(path.join(ROOT, "data/manual/grant-schemes.csv"));
  const byKey = new Map();
  for (const row of rows) {
    const k = key(row.edition, row.grant_programme_code, row.grant_programme_title);
    if (byKey.has(k)) fail(`grant-schemes.csv lists ${k} twice`);
    if (!(row.group in GROUPS)) fail(`grant-schemes.csv: ${k} has group "${row.group}", not one of ${Object.keys(GROUPS).join(", ")}`);
    if (row.in_scope !== "true" && row.in_scope !== "false") fail(`grant-schemes.csv: ${k} in_scope must be true or false`);
    if (!row.reason) fail(`grant-schemes.csv: ${k} has no reason`);
    byKey.set(k, row);
  }
  return byKey;
}

async function readEdition(entry) {
  const file = path.join(RAW_DIR, entry.file);
  if (!existsSync(file)) fail(`${entry.file} is not held; run npm run fetch:grantsregister`);
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (hash !== entry.sha256) fail(`${entry.file} sha256 ${hash} differs from the manifest (${entry.sha256}); fetch again`);

  let schemeHead = null;
  let awardHead = null;
  const schemeDescriptionHit = new Set(); // codes whose scheme description matches
  const schemeValue = new Map(); // code|title -> FY value text
  const awards = [];
  for await (const { sheet, cells } of odsRows(file)) {
    if (sheet === "#Schemes") {
      if (!schemeHead) {
        schemeHead = cells;
        continue;
      }
      const row = Object.fromEntries(schemeHead.map((h, i) => [h, cells[i] ?? ""]));
      if (SCHEME_KEYWORDS.test(row.Description ?? "")) schemeDescriptionHit.add(row["Grant Programme:Code"]);
      schemeValue.set(`${row["Grant Programme:Code"]}|${row["Grant Programme:Title"]}`, row["FY value"]);
    } else if (sheet === SHEET) {
      if (!awardHead) {
        awardHead = cells;
        for (const needed of ["Amount Awarded", "Grant Programme:Code", "Grant Programme:Title", "Recipient Org:Name", "Funding Org:Name"]) {
          if (!awardHead.includes(needed)) fail(`${entry.file}: ${SHEET} has no "${needed}" column`);
        }
        continue;
      }
      awards.push(Object.fromEntries(awardHead.map((h, i) => [h, cells[i] ?? ""])));
    }
  }
  if (!awards.length) fail(`${entry.file}: no rows in ${SHEET}`);
  return { awards, schemeDescriptionHit, schemeValue };
}

function addTo(map, k, init) {
  if (!map.has(k)) map.set(k, init());
  return map.get(k);
}

async function main() {
  const manifest = JSON.parse(readFileSync(path.join(RAW_DIR, "_manifest.json"), "utf8"));
  const schemes = loadSchemes();
  const councils = loadSiteCouncils(ROOT);
  const matcher = createCouncilMatcher({ areas: councils, aliases: loadCouncilAliases(ROOT) });
  if (matcher.ambiguousKeys.length) {
    console.warn(`Note: ${matcher.ambiguousKeys.length} normalised council names are shared by two codes and match nothing: ${JSON.stringify(matcher.ambiguousKeys)}`);
  }

  const source = new Map(
    manifest.map((entry) => [
      entry.edition,
      { publisher: entry.publisher, title: entry.title, edition: entry.edition, sheet: SHEET, url: entry.url }
    ])
  );
  const figure = (edition) => ({ basis: "awarded", source: source.get(edition) });

  const canonical = [];
  const national = new Map();
  const councilRows = new Map();
  const unmatched = new Map();
  const nonCouncil = new Map();
  const unlisted = new Map();
  const schemeValues = new Map();
  const seenInScope = new Set();

  for (const entry of manifest) {
    const { awards, schemeDescriptionHit, schemeValue } = await readEdition(entry);
    console.log(`${entry.edition}: ${awards.length.toLocaleString("en-GB")} award rows in ${entry.file}`);
    for (const award of awards) {
      const code = award["Grant Programme:Code"];
      const title = award["Grant Programme:Title"];
      const k = key(entry.edition, code, title);
      const scheme = schemes.get(k);
      if (!scheme) {
        if (SCHEME_KEYWORDS.test(title) || schemeDescriptionHit.has(code)) {
          addTo(unlisted, k, () => ({ awards: 0, department: award["Funding Org:Name"] })).awards += 1;
        }
        continue;
      }
      if (scheme.in_scope !== "true") continue;
      seenInScope.add(k);
      schemeValues.set(k, schemeValue.get(`${code}|${title}`) ?? "");

      const amount = Number(award["Amount Awarded"]);
      if (!Number.isFinite(amount) || award["Amount Awarded"] === "") fail(`${k}: award ${award.Identifier} has amount "${award["Amount Awarded"]}"`);
      const pence = Math.round(amount * 100);
      const negative = pence < 0;
      const recipient = award["Recipient Org:Name"];
      const placed = matcher.match(recipient, { schemeCode: code });

      let destination;
      let recipientType = placed.recipientType;
      if (scheme.group === "regional_partnership") {
        // Partnership money is awarded to the council or association that hosts a region's
        // Strategic Migration Partnership. It is regional, so it is never put on the host.
        destination = "nonCouncil";
        recipientType = "strategic_migration_partnership";
      } else if (placed.areaCode) {
        destination = "council";
      } else if (NON_COUNCIL_TYPES.has(placed.recipientType)) {
        destination = "nonCouncil";
      } else {
        destination = "unmatched";
      }

      const nat = addTo(national, k, () => ({
        edition: entry.edition,
        group: scheme.group,
        schemeCode: code,
        schemeTitle: title,
        department: scheme.department,
        awards: 0,
        negativeAwards: 0,
        pence: 0,
        negativePence: 0,
        councilPence: 0,
        councilAwards: 0,
        unmatchedPence: 0,
        unmatchedAwards: 0,
        nonCouncilPence: 0,
        nonCouncilAwards: 0
      }));
      nat.awards += 1;
      nat.pence += pence;
      if (negative) {
        nat.negativeAwards += 1;
        nat.negativePence += pence;
      }
      nat[`${destination}Pence`] += pence;
      nat[`${destination}Awards`] += 1;

      if (destination === "council") {
        const row = addTo(councilRows, `${placed.areaCode}|${entry.edition}|${scheme.group}`, () => ({
          areaCode: placed.areaCode,
          areaName: placed.areaName,
          tier: TIERS[placed.areaCode.slice(0, 3)] ?? "other",
          edition: entry.edition,
          group: scheme.group,
          awards: 0,
          negativeAwards: 0,
          pence: 0,
          negativePence: 0,
          schemes: new Map(),
          recipientNames: new Set()
        }));
        row.awards += 1;
        row.pence += pence;
        if (negative) {
          row.negativeAwards += 1;
          row.negativePence += pence;
        }
        row.recipientNames.add(recipient);
        const bit = addTo(row.schemes, `${code}|${title}`, () => ({ schemeCode: code, schemeTitle: title, awards: 0, pence: 0 }));
        bit.awards += 1;
        bit.pence += pence;
      } else {
        const target = destination === "unmatched" ? unmatched : nonCouncil;
        const row = addTo(target, `${k}|${recipient}`, () => ({
          edition: entry.edition,
          group: scheme.group,
          schemeCode: code,
          schemeTitle: title,
          recipient,
          ...(destination === "unmatched"
            ? { reason: placed.note || "No council on this site matched the recipient name" }
            : { recipientType, ...(scheme.group === "regional_partnership" && placed.areaCode ? { hostAreaCode: placed.areaCode } : {}) }),
          awards: 0,
          pence: 0
        }));
        row.awards += 1;
        row.pence += pence;
      }

      canonical.push({
        edition: entry.edition,
        identifier: award.Identifier,
        grant_programme_code: code,
        grant_programme_title: title,
        scheme_group: scheme.group,
        funding_org_name: award["Funding Org:Name"],
        amount_awarded: (pence / 100).toFixed(2),
        award_date: award["Award Date"],
        recipient_org_identifier: award["Recipient Org:Identifier"],
        recipient_org_name: recipient,
        recipient_postal_code: award["Recipient Org:Postal Code"],
        recipient_country: award["Recipient Org:Country"],
        allocation_method: award["Allocation Method"],
        award_type: award["Award type"],
        number_of_recipients: award["Number of recipients"],
        last_modified: award["Last modified"],
        area_code: destination === "council" ? placed.areaCode : "",
        recipient_type: destination === "council" ? "council" : recipientType ?? "",
        placed_as: destination,
        match_method: placed.method
      });
    }
  }

  if (unlisted.size) {
    const list = [...unlisted].map(([k, v]) => `  ${k}  (${v.department}, ${v.awards} awards)`).join("\n");
    fail(
      `${unlisted.size} scheme title(s) in the awards match the keyword list and are not in data/manual/grant-schemes.csv:\n${list}\n` +
        `Read each one and add a row, in scope or out with a reason.`
    );
  }
  for (const [k, row] of schemes) {
    if (row.in_scope === "true" && !seenInScope.has(k) && manifest.some((m) => m.edition === row.edition)) {
      console.warn(`Note: ${k} is marked in scope and has no awards in the register.`);
    }
  }

  // Reconciliation, to the penny, before anything is written.
  const table = [];
  for (const nat of national.values()) {
    const placedSum = nat.councilPence + nat.unmatchedPence + nat.nonCouncilPence;
    if (placedSum !== nat.pence || nat.councilAwards + nat.unmatchedAwards + nat.nonCouncilAwards !== nat.awards) {
      fail(`${nat.edition} ${nat.schemeTitle}: council + unmatched + not a council is ${gbp(placedSum)}, the file's total is ${gbp(nat.pence)}`);
    }
    table.push(nat);
  }
  table.sort((a, b) => a.group.localeCompare(b.group) || a.schemeTitle.localeCompare(b.schemeTitle) || a.edition.localeCompare(b.edition));

  console.log("\nReconciliation (amounts awarded; council share is the council amount over the scheme total)\n");
  console.log(["Group", "Scheme", "Edition", "Awards", "Negative", "Total awarded", "Council", "Unmatched", "Not a council", "Council share", "Scheme FY value"].join(" | "));
  for (const nat of table) {
    const share = nat.pence ? `${((nat.councilPence / nat.pence) * 100).toFixed(1)}%` : "";
    console.log(
      [
        nat.group,
        nat.schemeTitle,
        nat.edition,
        nat.awards,
        nat.negativeAwards,
        gbp(nat.pence),
        gbp(nat.councilPence),
        gbp(nat.unmatchedPence),
        gbp(nat.nonCouncilPence),
        share,
        schemeValues.get(key(nat.edition, nat.schemeCode, nat.schemeTitle)) || "none"
      ].join(" | ")
    );
  }

  console.log("\nHand checks from 23 December 2026, for a person to compare (not enforced)\n");
  for (const check of HAND_CHECKS) {
    const nats = table.filter((n) => n.edition === check.edition && n.schemeTitle === check.title);
    if (check.area) {
      const rows = [...councilRows.values()].filter((r) => r.areaCode === check.area && r.edition === check.edition);
      const found = rows.flatMap((r) => [...r.schemes.values()]).filter((s) => s.schemeTitle === check.title).reduce((t, s) => t + s.pence, 0);
      console.log(`  ${check.edition} ${check.title}, ${check.label}: expected ${gbp(check.total * 100)}, found ${gbp(found)}  ${found === check.total * 100 ? "agrees" : "DIFFERS"}`);
      continue;
    }
    const nat = nats[0];
    if (!nat) {
      console.log(`  ${check.edition} ${check.title}: expected ${check.awards} awards, NOT FOUND`);
      continue;
    }
    const parts = [`awards expected ${check.awards}, found ${nat.awards}`];
    if (check.total) parts.push(`total expected ${gbp(check.total * 100)}, found ${gbp(nat.pence)}`);
    if (check.totalAbout) parts.push(`total expected about £${check.totalAbout}, found ${gbp(nat.pence)}`);
    if (check.negativeAwards !== undefined) parts.push(`negative awards expected ${check.negativeAwards}, found ${nat.negativeAwards}`);
    console.log(`  ${check.edition} ${check.title}: ${parts.join("; ")}`);
  }

  // Build outputs.
  const byEditionThenAmount = (a, b) => a.edition.localeCompare(b.edition) || b.pence - a.pence || (a.recipient ?? "").localeCompare(b.recipient ?? "");
  const mart = {
    dataset: "council-grants",
    basis: "awarded",
    description:
      "Grants awarded to councils for asylum and refugee schemes, by council, financial year and scheme group, from the Cabinet Office government grants registers.",
    amountNote:
      "Amounts are awarded: the register defines Amount Awarded as the value of the award in the financial year, as per the funding agreement, and the Home Office describes its figures as budgeted values. They are not amounts paid, and are never added to a figure on another basis.",
    negativeNote:
      "Negative awards are kept as published. A council's amount is the sum of its awards, negatives included; negativeAwards and negativeAmount count them separately.",
    regionalNote:
      "Strategic Migration Partnership grants are awarded to the council or association that hosts each region's partnership. They are listed under nonCouncil and never added to the host council.",
    gapsNote:
      "The main grants for unaccompanied asylum seeking children and for care leavers are in the 2021-22 and 2022-23 registers only; 2023-24 and 2024-25 hold a Kent scheme alone. Move On Grant Funding is one award with the International Organisation for Migration as recipient. The register lists awards, not every payment: a council absent from a scheme here is not shown to have had nothing from it.",
    editions: manifest.map((entry) => ({
      edition: entry.edition,
      publisher: entry.publisher,
      title: entry.title,
      page: entry.page,
      pageUrl: entry.pageUrl,
      url: entry.url,
      sheet: SHEET,
      sha256: entry.sha256,
      updated: entry.updated
    })),
    groups: GROUPS,
    schemes: [...schemes.values()]
      .filter((row) => row.in_scope === "true")
      .map((row) => ({
        edition: row.edition,
        schemeCode: row.grant_programme_code,
        schemeTitle: row.grant_programme_title,
        department: row.department,
        group: row.group,
        reason: row.reason
      })),
    national: table.map((nat) => ({
      edition: nat.edition,
      group: nat.group,
      schemeCode: nat.schemeCode,
      schemeTitle: nat.schemeTitle,
      department: nat.department,
      awards: nat.awards,
      negativeAwards: nat.negativeAwards,
      amountAwarded: pounds(nat.pence),
      negativeAmount: pounds(nat.negativePence),
      councilAwards: nat.councilAwards,
      councilAmount: pounds(nat.councilPence),
      unmatchedAwards: nat.unmatchedAwards,
      unmatchedAmount: pounds(nat.unmatchedPence),
      nonCouncilAwards: nat.nonCouncilAwards,
      nonCouncilAmount: pounds(nat.nonCouncilPence),
      ...figure(nat.edition)
    })),
    councils: [...councilRows.values()]
      .sort((a, b) => a.areaCode.localeCompare(b.areaCode) || a.edition.localeCompare(b.edition) || a.group.localeCompare(b.group))
      .map((row) => ({
        areaCode: row.areaCode,
        areaName: row.areaName,
        tier: row.tier,
        edition: row.edition,
        group: row.group,
        awards: row.awards,
        negativeAwards: row.negativeAwards,
        amountAwarded: pounds(row.pence),
        negativeAmount: pounds(row.negativePence),
        schemes: [...row.schemes.values()]
          .sort((a, b) => a.schemeTitle.localeCompare(b.schemeTitle))
          .map((s) => ({ schemeCode: s.schemeCode, schemeTitle: s.schemeTitle, awards: s.awards, amountAwarded: pounds(s.pence) })),
        recipientNames: [...row.recipientNames].sort(),
        ...figure(row.edition)
      })),
    unmatched: [...unmatched.values()].sort(byEditionThenAmount).map(({ pence, ...row }) => ({ ...row, amountAwarded: pounds(pence), ...figure(row.edition) })),
    nonCouncil: [...nonCouncil.values()].sort(byEditionThenAmount).map(({ pence, ...row }) => ({ ...row, amountAwarded: pounds(pence), ...figure(row.edition) }))
  };

  const columns = Object.keys(canonical[0]);
  const esc = (v) => (/[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  canonical.sort((a, b) => a.edition.localeCompare(b.edition) || a.grant_programme_code.localeCompare(b.grant_programme_code) || a.identifier.localeCompare(b.identifier));
  const csv = `${[columns.join(","), ...canonical.map((row) => columns.map((c) => esc(row[c])).join(","))].join("\n")}\n`;
  const csvHash = createHash("sha256").update(csv).digest("hex");

  const sourceMd = [
    "# Government grants register: in-scope awards",
    "",
    "`awards-in-scope.csv` holds every award in the Cabinet Office government grants registers whose",
    "scheme is marked in scope in `data/manual/grant-schemes.csv`, one row per award, with the",
    "council it was placed on. Built by `npm run transform:grantsregister`; do not edit by hand.",
    "",
    "Publisher: Cabinet Office, \"Government grants statistics\", one page per financial year on GOV.UK.",
    "Sheet: `#Awards` of each register. Licence: Open Government Licence v3.0.",
    "",
    "| Edition | File | sha256 |",
    "|---|---|---|",
    ...manifest.map((entry) => `| ${entry.edition} | [${entry.title}](${entry.url}) | \`${entry.sha256}\` |`),
    "",
    `This file's sha256: \`${csvHash}\` (${canonical.length.toLocaleString("en-GB")} rows).`,
    "",
    "- **Amounts are awarded**, as per the funding agreement, not paid. `amount_awarded` is the",
    "  register's value rounded to the penny (the file stores some as binary fractions such as",
    "  327.08999999999997).",
    "- **placed_as**: `council` (with `area_code`), `unmatched` (a council that could not be placed,",
    "  such as one abolished in a reorganisation) or `nonCouncil`. `match_method` says whether the",
    "  plain normaliser or a checked row of `data/manual/council-name-aliases.csv` placed it.",
    "- Strategic Migration Partnership grants are `nonCouncil` whatever the recipient: they are",
    "  awarded to the body that hosts a region's partnership.",
    "- Not in the refresh job: a yearly release, run by hand.",
    ""
  ].join("\n");

  mkdirSync(CANONICAL_DIR, { recursive: true });
  mkdirSync(MART_DIR, { recursive: true });
  writeFileSync(path.join(CANONICAL_DIR, "awards-in-scope.csv"), csv);
  writeFileSync(path.join(CANONICAL_DIR, "SOURCE.md"), sourceMd);
  writeFileSync(path.join(MART_DIR, "council-grants.json"), `${JSON.stringify(mart, null, 1)}\n`);

  const bigUnmatched = mart.unmatched.filter((row) => row.amountAwarded >= 100_000);
  console.log(`\nUnmatched recipients with £100,000 or more awarded (${bigUnmatched.length}):`);
  for (const row of bigUnmatched) console.log(`  ${row.edition} | ${row.schemeTitle} | ${row.recipient} | ${gbp(row.amountAwarded * 100)} | ${row.reason}`);
  console.log(
    `\nWrote ${canonical.length.toLocaleString("en-GB")} awards, ${mart.councils.length} council rows, ` +
      `${mart.unmatched.length} unmatched and ${mart.nonCouncil.length} not a council.`
  );
}

await main();
