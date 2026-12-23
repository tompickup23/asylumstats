/**
 * Home Office grant lines from the "spending over £25,000" files, by scheme reference.
 *
 * Called by scripts/transform/transform-ho-spend.mjs with the deduplicated rows, so the four
 * traps of that transform (two asylum fields, lying extensions, odd headers, dedupe on the
 * parsed date) are already dealt with before a row reaches this module.
 *
 * WHAT A GRANT LINE IS
 * --------------------
 * Expense type GRANT or GRANTS. These ran in the files from April 2010 to November 2018 with
 * only a directorate name, are absent for councils from December 2018 to July 2026, and come
 * back in the August 2026 file with a transaction number of this form:
 *
 *   <batch>-FY<yy-yy>_<yyyy-mm-dd>_<reference>_<id>-<payee id>-<amount>-<month>-<year>
 *   1406976-FY26-27_2026-09-28_474_4355196-59313-128128-9-2026
 *
 * The three-digit reference is the number printed on the Home Office funding instruction for
 * the scheme; data/manual/grant-references.csv records where each one was read. Only lines from
 * August 2026 onward are built here: the earlier lines carry no reference.
 *
 * RULES
 *   - basis "published_transaction". Never added to awarded, outturn or audited figures.
 *   - A missing line is not a missing payment: payments under £25,000 are not published, a
 *     month may not be out yet, a council may be paid on another cycle.
 *   - The files do not give the claim period. Nothing here turns an amount into a number of
 *     children, nights, weeks or people, and nothing may downstream.
 *   - Regional partnership references are never placed on a council, even a host council.
 */

import { readCsv } from "./csv-parser.mjs";
import { NON_COUNCIL_TYPES, UNMATCHED_TYPES } from "./council-names.mjs";

export const GRANT_TYPE_RE = /^GRANTS?$/i;
/** Expense areas whose grant lines must parse and carry a known reference. */
export const WATCHED_AREA_RE = /asylum|immigration|citizenship|resettle|refugee/i;
/** First month in which grant lines carry a scheme reference. */
export const FIRST_REFERENCED_MONTH = "2026-08";

export const GROUPS = [
  "unaccompanied_children",
  "leaving_care",
  "afghan_schemes",
  "resettlement",
  "dispersal",
  "regional_partnership"
];

const TXN_RE = /^(\d+)-FY(\d{2})-(\d{2})_(\d{4})-(\d{2})-(\d{2})_(\d{3})_(\d+)-(\d+)-(\d+)-(\d{1,2})-(\d{4})$/;

/**
 * Parse a grant line's transaction number. Returns null for anything that is not exactly the
 * form above: a bad financial year pair, an impossible date or month, a missing part.
 */
export function parseGrantTransaction(txn) {
  const match = String(txn ?? "").trim().match(TXN_RE);
  if (!match) return null;
  const [, batch, fyStart, fyEnd, y, mo, d, reference, id, payeeId, amountToken, month, year] = match;
  if ((Number(fyStart) + 1) % 100 !== Number(fyEnd)) return null;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(mo) - 1 || date.getUTCDate() !== Number(d)) return null;
  if (Number(month) < 1 || Number(month) > 12) return null;
  return {
    batch,
    yearTag: `20${fyStart}-${fyEnd}`,
    transactionDate: `${y}-${mo}-${d}`,
    reference,
    id,
    payeeId,
    amountToken,
    month: Number(month),
    year: Number(year)
  };
}

/* ------------------------------------------------------------------ reference table */

const truthy = (value) => String(value ?? "").trim().toLowerCase() === "true";

export function loadReferenceTable(csvPath, outOfScopePath) {
  const rows = readCsv(csvPath);
  const byReference = new Map();
  for (const row of rows) {
    if (!/^\d{3}$/.test(row.reference)) throw new Error(`grant-references.csv: bad reference "${row.reference}"`);
    if (!GROUPS.includes(row.scheme_group)) throw new Error(`grant-references.csv: ${row.reference} has unknown group "${row.scheme_group}"`);
    const inferred = truthy(row.inferred);
    if (!inferred && !(row.url && row.printed_number && row.printed_label)) {
      throw new Error(`grant-references.csv: ${row.reference} ${row.financial_year} is not inferred, so it needs a URL and the printed words`);
    }
    if (inferred && !row.inferred_reason) throw new Error(`grant-references.csv: ${row.reference} is inferred and gives no reason`);
    const entry = byReference.get(row.reference) ?? { reference: row.reference, group: row.scheme_group, name: row.scheme_name, inferred, inferredReason: row.inferred_reason || null, editions: [] };
    if (entry.group !== row.scheme_group) throw new Error(`grant-references.csv: ${row.reference} is in two groups`);
    if (entry.inferred !== inferred) throw new Error(`grant-references.csv: ${row.reference} is inferred in one row and not another`);
    if (row.financial_year) entry.editions.push(row);
    byReference.set(row.reference, entry);
  }
  const outOfScope = { references: new Map(), areas: new Map() };
  for (const row of readCsv(outOfScopePath)) {
    if (!row.reason) throw new Error(`grant-references-out-of-scope.csv: "${row.value}" gives no reason`);
    if (row.kind === "reference") outOfScope.references.set(row.value, row.reason);
    else if (row.kind === "expense_area") outOfScope.areas.set(row.value, row.reason);
    else throw new Error(`grant-references-out-of-scope.csv: unknown kind "${row.kind}"`);
    if (row.kind === "reference" && byReference.has(row.value)) throw new Error(`reference ${row.value} is both in and out of scope`);
  }
  return { byReference, outOfScope };
}

export const instructionId = (row) => `${row.reference}-${row.financial_year}`;

/* ------------------------------------------------------------------ rate fit */

const pence = (amount) => Math.round(amount * 100);

/**
 * Classify one amount against the published rate and incentives of the instruction for its
 * year. Returns "exact", "incentive" or "neither". Never returns a count.
 *   nightly rate: a whole multiple of the rate.
 *   weekly rate:  a whole multiple of the rate divided by seven, to within £1 (the files round
 *                 each claim to the penny, so a sum of claims can sit a few pence off).
 *   incentive:    a whole multiple of the smaller published incentive amount; every sum of the
 *                 two published incentives is one.
 */
export function rateFit(amount, edition) {
  const p = pence(amount);
  const rate = Number(edition.rate_gbp) * 100;
  if (edition.rate_basis === "nightly" && p % rate === 0) return "exact";
  if (edition.rate_basis === "weekly") {
    const whole = Math.round((p * 7) / rate);
    if (whole > 0 && Math.abs(p - (whole * rate) / 7) <= 100) return "exact";
  }
  const incentives = String(edition.incentives_gbp ?? "").split(";").filter(Boolean).map((v) => Number(v) * 100);
  if (incentives.length && p % Math.min(...incentives) === 0) return "incentive";
  return "neither";
}

export const RATE_FIT_TESTS = {
  nightly: "A whole multiple of the published nightly rate.",
  weekly: "A whole multiple of the published weekly rate divided by seven, to within £1.",
  incentive: "A whole multiple of the smaller published transfer incentive amount."
};

/* ------------------------------------------------------------------ build */

const round2 = (value) => Math.round(value * 100) / 100;
const monthOf = (isoDay) => isoDay.slice(0, 7);
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function sourceIdFor(entry) {
  const m = (entry.title ?? "").match(/^Home Office: (\w+) (\d{4})$/);
  if (m) {
    const month = MONTH_NAMES.indexOf(m[1]) + 1;
    if (month) return `ho-spend-${m[2]}-${String(month).padStart(2, "0")}`;
  }
  return `ho-spend-${entry.file.replace(/\.[a-z]+$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

/** Months of the main department file from FIRST_REFERENCED_MONTH onward, from the manifest. */
export function publishedMonths(manifest) {
  const months = new Set();
  for (const entry of manifest) {
    const m = (entry.title ?? "").match(/^Home Office: (\w+) (\d{4})$/);
    if (!m) continue;
    const month = MONTH_NAMES.indexOf(m[1]) + 1;
    if (!month) continue;
    const key = `${m[2]}-${String(month).padStart(2, "0")}`;
    if (key >= FIRST_REFERENCED_MONTH) months.add(key);
  }
  return [...months].sort();
}

export const CAUTIONS = [
  "Each figure is a payment line as the Home Office published it in its spending over £25,000 files. Payments under £25,000 are not published, so a council with no line may still have been paid.",
  "A missing line is not a missing payment: a month may not be published yet, and a council may be paid on another cycle.",
  "The files do not give the period a payment covers. The financial year tag in the transaction number says which year's claim it belongs to, not when the support was given.",
  "Scheme names come from matching the reference in the transaction number to the number printed on a Home Office funding instruction. Where no instruction prints the number, the scheme is marked inferred.",
  "These are published transactions. They are never added to amounts awarded in the grants register, to what councils reported in their returns, or to audited accounts.",
  "Regional partnership grants are paid to regional bodies, some of them hosted by a council. They are never placed on the host council.",
  "The children's and leaving care references are printed as ranges covering the UK. Which number in a range is which nation is not printed, so no split by nation is published."
];

export const NOT_PUBLISHED_CAUTION = "Not published is not unpaid: payments under £25,000 do not appear in these files, so no line here does not mean no payment.";

/**
 * Build the grant lines mart and its line extract.
 *
 * @param {object} options
 * @param {Array} options.rows        deduplicated rows from transform-ho-spend
 * @param {(raw: string) => Date | null} options.parseDate
 * @param {Array} options.manifest    data/raw/ho_spend/_manifest.json
 * @param {object} options.references loadReferenceTable() result
 * @param {{ match: Function }} options.matcher council-names matcher
 * @returns {{ mart: object, lines: Array, problems: string[], report: object }}
 */
export function buildGrantLines({ rows, parseDate, manifest, references, matcher }) {
  const fileEntry = new Map(manifest.map((entry) => [entry.file, entry]));
  const problems = [];
  const lines = [];
  const outOfScope = new Map();
  const sources = {};

  for (const row of rows) {
    if (!GRANT_TYPE_RE.test(row.expenseType.trim())) continue;
    if (!WATCHED_AREA_RE.test(row.expenseArea)) continue;
    const parsedDate = parseDate(row.date);
    if (!parsedDate) {
      problems.push(`unreadable payment date "${row.date}" on a grant line in ${row.file}`);
      continue;
    }
    const day = parsedDate.toISOString().slice(0, 10);
    if (monthOf(day) < FIRST_REFERENCED_MONTH) continue;

    const areaReason = references.outOfScope.areas.get(row.expenseArea);
    if (areaReason) {
      const key = `area:${row.expenseArea}`;
      const seen = outOfScope.get(key) ?? { kind: "expense_area", value: row.expenseArea, reason: areaReason, lines: 0, pence: 0 };
      seen.lines += 1;
      seen.pence += pence(row.amount);
      outOfScope.set(key, seen);
      continue;
    }

    const txn = parseGrantTransaction(row.txn);
    if (!txn) {
      problems.push(`cannot parse transaction number "${row.txn}" (${row.expenseArea}, ${row.supplier}, ${row.file})`);
      continue;
    }
    const scheme = references.byReference.get(txn.reference);
    if (!scheme) {
      const reason = references.outOfScope.references.get(txn.reference);
      if (reason) {
        const key = `ref:${txn.reference}`;
        const seen = outOfScope.get(key) ?? { kind: "reference", value: txn.reference, reason, lines: 0, pence: 0 };
        seen.lines += 1;
        seen.pence += pence(row.amount);
        outOfScope.set(key, seen);
      } else {
        problems.push(`reference ${txn.reference} is not in data/manual/grant-references.csv or its out-of-scope list (${row.expenseArea}, ${row.supplier}, £${row.amount}, ${row.file})`);
      }
      continue;
    }

    const entry = fileEntry.get(row.file);
    if (!entry) {
      problems.push(`${row.file} is not in the manifest`);
      continue;
    }
    const sourceId = sourceIdFor(entry);
    sources[sourceId] = { publisher: "Home Office", title: entry.title, publication: entry.publication, url: entry.url };

    let areaCode = null;
    let recipientType;
    let reason = null;
    let placement;
    const found = matcher.match(row.supplier);
    if (scheme.group === "regional_partnership") {
      recipientType = found.recipientType && NON_COUNCIL_TYPES.has(found.recipientType) ? found.recipientType : "strategic_migration_partnership";
      placement = "nonCouncil";
    } else if (found.recipientType === "council" && found.areaCode) {
      areaCode = found.areaCode;
      recipientType = "council";
      placement = "council";
    } else if (found.recipientType && NON_COUNCIL_TYPES.has(found.recipientType)) {
      recipientType = found.recipientType;
      placement = "nonCouncil";
    } else {
      recipientType = found.recipientType ?? "not_matched";
      reason = UNMATCHED_TYPES.has(found.recipientType) ? found.note : found.note || "no council name matched";
      placement = "unmatched";
    }

    const edition = scheme.editions.find((e) => e.financial_year === txn.yearTag) ?? null;
    lines.push({
      date: day,
      month: monthOf(day),
      payee: row.supplier,
      areaCode,
      recipientType,
      placement,
      reason,
      expenseArea: row.expenseArea,
      reference: txn.reference,
      group: scheme.group,
      yearTag: txn.yearTag,
      instruction: edition ? instructionId(edition) : null,
      fit: edition?.rate_gbp ? rateFit(row.amount, edition) : null,
      fitBasis: edition?.rate_basis || null,
      amount: round2(row.amount),
      pence: pence(row.amount),
      transactionNumber: row.txn,
      source: sourceId,
      sourceTitle: entry.title,
      sourceUrl: entry.url
    });
  }

  lines.sort((a, b) => a.date.localeCompare(b.date) || a.reference.localeCompare(b.reference) || a.payee.localeCompare(b.payee) || a.pence - b.pence || a.transactionNumber.localeCompare(b.transactionNumber));

  /* ------- aggregates, all in pence until the end */
  const add = (map, key, init, line) => {
    const item = map.get(key) ?? { ...init, lines: 0, pence: 0, sources: new Set() };
    item.lines += 1;
    item.pence += line.pence;
    item.sources.add(line.source);
    map.set(key, item);
    return item;
  };
  const finish = (item) => {
    const { pence: p, sources: s, ...rest } = item;
    return { ...rest, amountGbp: p / 100, basis: "published_transaction", sources: [...s].sort() };
  };

  const byReference = new Map();
  const byMonth = new Map();
  const councils = new Map();
  const nonCouncil = new Map();
  const unmatched = new Map();
  for (const line of lines) {
    const ref = add(byReference, line.reference, { key: line.reference, reference: line.reference, group: line.group }, line);
    ref.yearTags ??= {};
    ref.yearTags[line.yearTag] ??= { lines: 0, pence: 0 };
    ref.yearTags[line.yearTag].lines += 1;
    ref.yearTags[line.yearTag].pence += line.pence;
    ref.byPlacement ??= { council: { lines: 0, pence: 0 }, nonCouncil: { lines: 0, pence: 0 }, unmatched: { lines: 0, pence: 0 } };
    ref.byPlacement[line.placement].lines += 1;
    ref.byPlacement[line.placement].pence += line.pence;
    add(byMonth, line.month, { key: line.month, month: line.month }, line);
    if (line.placement === "council") {
      const key = `${line.areaCode}|${line.group}|${line.yearTag}`;
      const item = add(councils, key, { key, areaCode: line.areaCode, group: line.group, yearTag: line.yearTag }, line);
      item.references ??= new Set();
      item.references.add(line.reference);
    } else if (line.placement === "nonCouncil") {
      const key = `${line.payee}|${line.reference}`;
      add(nonCouncil, key, { key, payee: line.payee, recipientType: line.recipientType, reference: line.reference, group: line.group }, line);
    } else {
      const key = `${line.payee}|${line.reference}`;
      add(unmatched, key, { key, payee: line.payee, reason: line.reason, reference: line.reference, group: line.group }, line);
    }
  }

  /* ------- reconciliation: council + not a council + unmatched = reference total, to the penny */
  for (const ref of byReference.values()) {
    const parts = ref.byPlacement.council.pence + ref.byPlacement.nonCouncil.pence + ref.byPlacement.unmatched.pence;
    if (parts !== ref.pence) problems.push(`reference ${ref.reference}: council + not a council + unmatched = ${parts / 100}, reference total ${ref.pence / 100}`);
    const yearSum = Object.values(ref.yearTags).reduce((t, y) => t + y.pence, 0);
    if (yearSum !== ref.pence) problems.push(`reference ${ref.reference}: year tags sum to ${yearSum / 100}, reference total ${ref.pence / 100}`);
  }
  const councilPence = [...councils.values()].reduce((t, c) => t + c.pence, 0);
  const placedPence = lines.filter((l) => l.placement === "council").reduce((t, l) => t + l.pence, 0);
  if (councilPence !== placedPence) problems.push(`council rows sum to ${councilPence / 100}, council lines to ${placedPence / 100}`);

  /* ------- rate fit, counts only */
  const fits = new Map();
  for (const line of lines) {
    if (!line.fit) continue;
    const key = `${line.group}|${line.yearTag}`;
    const item = fits.get(key) ?? { key, group: line.group, financialYear: line.yearTag, test: RATE_FIT_TESTS[line.fitBasis], incentiveTest: null, lines: 0, exactMultiple: 0, incentive: 0, neither: 0 };
    item.lines += 1;
    if (line.fit === "exact") item.exactMultiple += 1;
    else if (line.fit === "incentive") item.incentive += 1;
    else item.neither += 1;
    const edition = references.byReference.get(line.reference).editions.find((e) => e.financial_year === line.yearTag);
    if (edition.incentives_gbp) item.incentiveTest = RATE_FIT_TESTS.incentive;
    fits.set(key, item);
  }

  /* ------- schemes and instructions */
  const instructions = {};
  const schemes = [];
  for (const scheme of references.byReference.values()) {
    for (const e of scheme.editions) {
      instructions[instructionId(e)] = {
        reference: e.reference,
        financialYear: e.financial_year,
        title: e.instruction_title,
        issued: e.issued,
        version: e.version,
        pageUrl: e.page_url,
        url: e.url,
        urlKind: e.url_kind,
        printedWhere: e.printed_where,
        printedNumber: e.printed_number,
        rateParagraph: e.rate_paragraph || null,
        incentiveParagraph: e.incentive_paragraph || null
      };
    }
    schemes.push({
      key: scheme.reference,
      reference: scheme.reference,
      group: scheme.group,
      name: scheme.name,
      inferred: scheme.inferred,
      inferredReason: scheme.inferredReason,
      instructions: scheme.editions.map(instructionId)
    });
  }
  schemes.sort((a, b) => a.reference.localeCompare(b.reference));

  const months = [...new Set(lines.map((l) => l.month))].sort();
  const filesMonths = publishedMonths(manifest);
  const sortBy = (fn) => (a, b) => fn(a).localeCompare(fn(b));

  const nationalByReference = [...byReference.values()].sort(sortBy((r) => r.reference)).map((r) => {
    const { yearTags, byPlacement, ...rest } = r;
    return {
      ...finish(rest),
      yearTags: Object.fromEntries(Object.entries(yearTags).sort().map(([k, v]) => [k, { lines: v.lines, amountGbp: v.pence / 100 }])),
      council: { lines: byPlacement.council.lines, amountGbp: byPlacement.council.pence / 100 },
      nonCouncil: { lines: byPlacement.nonCouncil.lines, amountGbp: byPlacement.nonCouncil.pence / 100 },
      unmatched: { lines: byPlacement.unmatched.lines, amountGbp: byPlacement.unmatched.pence / 100 }
    };
  });

  const mart = {
    dataset: "ho-grant-lines",
    basis: "published_transaction",
    licence: "Open Government Licence v3.0 (Crown copyright)",
    description:
      "Home Office grant payment lines to councils and regional bodies, from its spending over £25,000 files from August 2026, by the scheme reference in each transaction number.",
    coverage: {
      firstMonth: months[0] ?? null,
      lastMonth: months.at(-1) ?? null,
      monthsWithLines: months,
      filesFrom: filesMonths[0] ?? null,
      filesTo: filesMonths.at(-1) ?? null,
      monthsWithoutLines: filesMonths.filter((m) => !months.includes(m)),
      threshold: "Payments under £25,000 are not published in these files.",
      history:
        "Grant lines ran in these files from April 2010 to November 2018 with only a directorate name and no scheme reference, and are not built here. No grant line to a council appears from December 2018 to July 2026. They return in the August 2026 file with a scheme reference in the transaction number."
    },
    cautions: CAUTIONS,
    notPublishedCaution: NOT_PUBLISHED_CAUTION,
    groups: GROUPS,
    sources,
    instructions,
    schemes,
    national: {
      byReference: nationalByReference,
      byMonth: [...byMonth.values()].sort(sortBy((m) => m.month)).map(finish)
    },
    councils: [...councils.values()]
      .sort(sortBy((c) => c.key))
      .map((c) => {
        const { references: refs, ...rest } = c;
        return { ...finish(rest), references: [...refs].sort() };
      }),
    nonCouncil: [...nonCouncil.values()].sort(sortBy((c) => c.key)).map(finish),
    unmatched: [...unmatched.values()].sort(sortBy((c) => c.key)).map(finish),
    rateFit: [...fits.values()].sort(sortBy((f) => f.key)),
    outOfScope: [...outOfScope.values()].map(({ pence: p, ...rest }) => ({ ...rest, amountGbp: p / 100, basis: "published_transaction" }))
  };

  return { mart, lines, problems };
}

/** The committed extract: one row per kept line. */
export const EXTRACT_COLUMNS = [
  "date",
  "payee",
  "area_code",
  "recipient_type",
  "expense_area",
  "reference",
  "scheme_group",
  "year_tag",
  "amount_gbp",
  "transaction_number",
  "source_title",
  "source_url"
];

export function extractRows(lines) {
  return lines.map((l) => ({
    date: l.date,
    payee: l.payee,
    area_code: l.areaCode ?? "",
    recipient_type: l.recipientType,
    expense_area: l.expenseArea,
    reference: l.reference,
    scheme_group: l.group,
    year_tag: l.yearTag,
    amount_gbp: (l.pence / 100).toFixed(2),
    transaction_number: l.transactionNumber,
    source_title: l.sourceTitle,
    source_url: l.sourceUrl
  }));
}

/** Plain text table for the console. Counts and totals only. */
export function reconciliationTable(mart) {
  const fmt = (n) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const name = new Map(mart.schemes.map((s) => [s.reference, s.group]));
  const out = ["ref  group                   lines  total              year tags                                   matched share"];
  for (const r of mart.national.byReference) {
    const tags = Object.entries(r.yearTags).map(([k, v]) => `${k} ${v.lines}/${fmt(v.amountGbp)}`).join(", ");
    const share = r.amountGbp ? `${((r.council.amountGbp / r.amountGbp) * 100).toFixed(1)}% council` : "";
    out.push(`${r.reference}  ${String(name.get(r.reference)).padEnd(22)} ${String(r.lines).padStart(5)}  ${fmt(r.amountGbp).padEnd(17)}  ${tags.padEnd(42)}  ${share}`);
  }
  const total = mart.national.byReference.reduce((t, r) => t + Math.round(r.amountGbp * 100), 0);
  const count = mart.national.byReference.reduce((t, r) => t + r.lines, 0);
  out.push(`all  ${"".padEnd(22)} ${String(count).padStart(5)}  ${fmt(total / 100)}`);
  return out.join("\n");
}
