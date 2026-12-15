import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import {
  ACCOMMODATION_AND_SUPPORT_PER_PERSON_PER_DAY,
  COST_CATEGORIES,
  PER_TAXPAYER_GBP,
  SUPPORTED_ASYLUM_POPULATION,
  SUPPORTED_ASYLUM_MEAN_OVER_ASRA_YEAR,
  ASRA_FY_OPENS,
  ASRA_FY_CLOSES,
  SYSTEM_TOTAL_PER_SUPPORTED_PERSON_PER_DAY_DO_NOT_USE_PER_AREA,
  TOTAL_GBP_M,
  TOTAL_GBP_M_PER_DAY,
  DAYS_IN_COST_YEAR,
  BY_BASIS,
  BY_KIND,
  TRACEABLE_TO_ACCOUNTS_PCT,
  UK_TAXPAYERS,
  UK_TAXPAYERS_SOURCE,
  assertNoDoubleCount
} from "../src/lib/true-cost";
import araCosts from "../data/marts/home_office_ara/asylum-costs.json";
import { parseCorrections } from "../src/lib/corrections-parse";

/**
 * True Cost had one job to fix: stop the same quantity being written down in five
 * places. The module is now the single source, but the finding is markdown and cannot
 * import it, so this file is what actually enforces the "one figure" rule. If the
 * article and the module disagree, this fails.
 *
 * The other tests here guard the two ways this calculation goes wrong, both of which
 * have live history on this site: double counting an expense type that sits inside a
 * budget segment, and dividing a system total by a population it does not describe.
 */

const finding = readFileSync(
  join(process.cwd(), "src/content/findings/true-cost-of-asylum.md"),
  "utf8"
);

describe("the finding agrees with the derived constant", () => {
  it("keeps the headline, summary and SEO fields on the shared figure", () => {
    for (const field of ["headline", "summary", "seo_title", "seo_description"]) {
      const line = finding.split("\n").find((line) => line.startsWith(`${field}:`));
      expect(line, field).toContain(`£${PER_TAXPAYER_GBP.central}`);
      if (field !== "summary") {
        expect(line, field).toContain(`£${PER_TAXPAYER_GBP.conservative} to £${PER_TAXPAYER_GBP.upper}`);
      }
    }
    expect(finding).toContain(`stat_value: "£${(TOTAL_GBP_M.central / 1000).toFixed(1)}B"`);
    expect(finding).toContain('stat_label: "Annual cost (central estimate)"');
  });

  it("feeds the OG cards from the checked finding fields", () => {
    const og = readFileSync(join(process.cwd(), "src/lib/og/endpoint.ts"), "utf8");
    for (const field of ["headline", "stat_value", "stat_label"]) {
      expect(og).toContain(`f.data.${field}`);
    }
  });

  it("derives the homepage denominator and keeps the old figure out of navigation", () => {
    const home = readFileSync(join(process.cwd(), "src/pages/index.astro"), "utf8");
    expect(home).toContain("UK_TAXPAYERS / 1_000_000");
    expect(home).toContain("PER_TAXPAYER_GBP.central");
    expect(home).not.toMatch(/34\.1(?:M| million)/);
    const nav = readFileSync(join(process.cwd(), "src/components/SiteHeader.astro"), "utf8");
    expect(nav).not.toMatch(/£229|34\.1(?:M| million)/);
  });

  it("records the denominator correction for the corrections page", () => {
    const correction = parseCorrections(finding).find((row) => row.date === "2026-10-24");
    expect(correction?.text).toContain("denominator is corrected");
    expect(correction?.text).toContain("£229");
    expect(correction?.text).toContain("Table 2.1");
    expect(correction?.text).toContain("every other figure are unchanged");
  });

  it("states the central per-taxpayer figure in its headline and summary", () => {
    expect(finding).toContain(`£${PER_TAXPAYER_GBP.central} per income taxpayer`);
    expect(finding).toMatch(
      new RegExp(`headline:.*£${PER_TAXPAYER_GBP.central} per income taxpayer`)
    );
  });

  it("states the full per-taxpayer range", () => {
    expect(finding).toContain(
      `£${PER_TAXPAYER_GBP.conservative} | £${PER_TAXPAYER_GBP.central} | £${PER_TAXPAYER_GBP.upper}`
    );
    expect(finding).toContain(
      `on a range of £${PER_TAXPAYER_GBP.conservative} to £${PER_TAXPAYER_GBP.upper}`
    );
  });

  it("states the totals row exactly as the module computes it", () => {
    expect(finding).toContain(
      `**£${TOTAL_GBP_M.conservative.toLocaleString()}M** | ` +
        `**£${TOTAL_GBP_M.central.toLocaleString()}M** | ` +
        `**£${TOTAL_GBP_M.upper.toLocaleString()}M**`
    );
  });

  it("lists every category with the module's three columns", () => {
    for (const category of COST_CATEGORIES) {
      const row =
        `£${category.conservative.toLocaleString()}M | ` +
        `£${category.central.toLocaleString()}M | ` +
        `£${category.upper.toLocaleString()}M`;
      expect(finding, `no row in the finding matching ${category.id} (${row})`).toContain(row);
    }
  });

  it("carries the per-supported-person figure the place pages use", () => {
    expect(finding).toContain(
      `£${ACCOMMODATION_AND_SUPPORT_PER_PERSON_PER_DAY} per supported person per day`
    );
  });

  it("states no superseded figure as a current claim", () => {
    // These are the figures that contradicted each other. £8,050M and £236 were the v2
    // central; £155/£169/£5.3B-£6.3B were v1, stranded on the homepage for four months.
    //
    // They are allowed to appear where the article explicitly says they are superseded:
    // the edition note and the paragraph comparing v2's estimate against the audited
    // rebuild. Saying what changed is the point of a third edition. So the check runs
    // over the prose with those lines removed, rather than banning the strings outright.
    const supersessionMarker =
      /third edition|second edition|previous edition|moves from|the accounts win|Correction, 12 October 2026|^> /i;
    const currentClaims = finding
      .split("\n")
      .filter((line) => !supersessionMarker.test(line))
      .join("\n");

    for (const stale of ["£207", "£230", "£236", "£266", "£8.1 billion", "£9,075M", "£8,050M", "£234", "£8.0 billion", "£7,973M", "£212", "£257", "£229", "£208", "£251", "34.1 million", "£7,821M", "£7.8 billion", "£197", "£178", "£215", "£2,626M"]) {
      expect(
        currentClaims,
        `the finding states the superseded figure ${stale} outside an edition note`
      ).not.toContain(stale);
    }
  });
});

describe("the double-count guard", () => {
  it("passes on the current category list", () => {
    expect(() => assertNoDoubleCount()).not.toThrow();
  });

  it("knows the expense types are not categories", () => {
    // "Asylum costs excluding grants" (£2,962m) sits inside ASRA (£4,181m); detention
    // (£159m) sits inside Immigration Enforcement (£770m). Neither may be a category.
    const categoryValues = COST_CATEGORIES.map((category) => category.central);
    expect(categoryValues).not.toContain(2962);
    expect(categoryValues).not.toContain(159);
  });

  it("keeps ASRA larger than the asylum costs sitting inside it", () => {
    // A sanity check on the containment claim itself. If the accounts ever reported
    // asylum costs above the ASRA segment, the note in the module would be wrong.
    expect(araCosts.directorates.asylumSupportResettlementAccommodation.resourceOutturn)
      .toBeGreaterThan(araCosts.expenseTypes.asylumCostsExcludingGrants.value);
    expect(araCosts.directorates.immigrationEnforcement.resourceOutturn).toBeGreaterThan(
      araCosts.expenseTypes.detentionCosts.value
    );
  });
});

describe("the per-person basis", () => {
  it("derives the national support average from ASRA", () => {
    const asraMillions = Math.round(
      araCosts.directorates.asylumSupportResettlementAccommodation.resourceOutturn / 1000
    );
    expect(ACCOMMODATION_AND_SUPPORT_PER_PERSON_PER_DAY).toBe(
      Math.round((asraMillions * 1_000_000) / SUPPORTED_ASYLUM_MEAN_OVER_ASRA_YEAR / 365)
    );
  });

  it("averages the population over the cost's own year, not the latest quarter", () => {
    // The check that has to exist. Restating the module's own formula proves nothing:
    // it passed happily while the denominator was a single quarter-end, which is the
    // £276-a-night error in miniature. This asserts the BASIS instead.
    //
    // Supported numbers fell through 2025-26, so the closing stock is below the mean.
    // If someone swaps the denominator back to the latest quarter, the rate rises and
    // this fails.
    expect(SUPPORTED_ASYLUM_MEAN_OVER_ASRA_YEAR).toBeGreaterThan(SUPPORTED_ASYLUM_POPULATION);

    const onLatestQuarter = Math.round(
      (Math.round(
        araCosts.directorates.asylumSupportResettlementAccommodation.resourceOutturn / 1000
      ) *
        1_000_000) /
        SUPPORTED_ASYLUM_POPULATION /
        365
    );
    expect(ACCOMMODATION_AND_SUPPORT_PER_PERSON_PER_DAY).toBeLessThan(onLatestQuarter);
  });

  it("holds the cost rate steady when a new quarter lands", () => {
    // The refresh guard. A quarterly release adds a point after the accounts year, and
    // the window is pinned to the accounts, so the mean must not move. Simulating the
    // next release here is cheaper than discovering the drift on 362 live place pages.
    const closingYear = Number(ASRA_FY_CLOSES.slice(0, 4));
    expect(ASRA_FY_OPENS < ASRA_FY_CLOSES).toBe(true);

    const nextRelease = { periodEnd: `${closingYear}-06-30`, value: 80_000 };
    const inWindow =
      nextRelease.periodEnd >= ASRA_FY_OPENS && nextRelease.periodEnd <= ASRA_FY_CLOSES;
    expect(inWindow, "a post-year-end quarter must fall outside the averaging window").toBe(
      false
    );
  });

  it("is materially below the system-total figure, which is the whole point", () => {
    // £150/day on the old site was £5.3bn / 97,519 / 365: a total-system numerator over
    // a supported-population denominator. The gap below is that error, quantified.
    expect(ACCOMMODATION_AND_SUPPORT_PER_PERSON_PER_DAY).toBeLessThan(
      SYSTEM_TOTAL_PER_SUPPORTED_PERSON_PER_DAY_DO_NOT_USE_PER_AREA
    );
    const overstatement =
      SYSTEM_TOTAL_PER_SUPPORTED_PERSON_PER_DAY_DO_NOT_USE_PER_AREA /
      ACCOMMODATION_AND_SUPPORT_PER_PERSON_PER_DAY;
    expect(overstatement).toBeGreaterThan(1.5);
  });

  it("sits in the same range as the published hotel nightly rate", () => {
    // The Home Office publishes £119 a night for hotels. An accommodation and support
    // figure far from that would mean the numerator and denominator had drifted apart.
    expect(ACCOMMODATION_AND_SUPPORT_PER_PERSON_PER_DAY).toBeGreaterThan(80);
    expect(ACCOMMODATION_AND_SUPPORT_PER_PERSON_PER_DAY).toBeLessThan(160);
  });
});

describe("arithmetic", () => {
  it("totals the categories rather than carrying a written-down total", () => {
    for (const column of ["conservative", "central", "upper"] as const) {
      expect(TOTAL_GBP_M[column]).toBe(
        COST_CATEGORIES.reduce((total, category) => total + category[column], 0)
      );
    }
  });

  it("orders the three columns", () => {
    expect(TOTAL_GBP_M.conservative).toBeLessThan(TOTAL_GBP_M.central);
    expect(TOTAL_GBP_M.central).toBeLessThan(TOTAL_GBP_M.upper);
  });

  it("divides by the stated taxpayer count", () => {
    expect(PER_TAXPAYER_GBP.central).toBe(
      Math.round((TOTAL_GBP_M.central * 1_000_000) / UK_TAXPAYERS)
    );
  });

  it("uses the same year's all-taxpayer column in the banked HMRC edition", () => {
    const bytes = readFileSync(join(process.cwd(), UK_TAXPAYERS_SOURCE.file));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(UK_TAXPAYERS_SOURCE.sha256);
    const workbook = XLSX.read(bytes);
    const sheet = workbook.Sheets[UK_TAXPAYERS_SOURCE.sheet];
    expect(sheet.B3.v).toBe("All Income Tax payers");
    expect(sheet.A2.v).toBe("Numbers are in thousands.");
    const [start, end] = araCosts._provenance.financialYear.split("-");
    const yearLabel = `${start} to ${start.slice(0, 2)}${end}`;
    const rows = XLSX.utils.sheet_to_json<Array<string | number>>(sheet, { header: 1 });
    const row = rows.find((row) => String(row[0]).startsWith(yearLabel));
    expect(row).toBeDefined();
    expect(Number(row?.[1]) * 1000).toBe(UK_TAXPAYERS);
    expect(sheet[UK_TAXPAYERS_SOURCE.cell].v * 1000).toBe(UK_TAXPAYERS);
    expect(UK_TAXPAYERS_SOURCE.financialYear).toBe(araCosts._provenance.financialYear);
    expect(String(row?.[0])).toContain("[note 10]");
    expect(UK_TAXPAYERS_SOURCE.status).toBe("projection");
    expect(JSON.stringify(workbook.Sheets["2_1_Footnotes"])).toContain("March 2026");
  });

  it("ties the ARA figures to the exact banked file", () => {
    // Provenance is the site's whole proposition. These figures were transcribed by hand
    // from a 370-page PDF, so the hash is what makes that transcription checkable.
    expect(araCosts._provenance.sourceSha256).toBe(
      "c8cda7ee5f28700b4a2174b3889cb203c410503c60222e6a03102d92642c1350"
    );
    expect(araCosts._provenance.financialYear).toBe("2025-26");
  });
});

/**
 * The audited share went out as "about 60%" in two places while the article's own
 * basis table put £4,363M of £7,973M on an audited basis. That is 55%, and 60% was
 * not the audited-plus-attributed figure either, which is 63%. A reader checking the
 * headline against the table below it could not reproduce the claim on either
 * reading, which is the specific failure this describes.
 */
describe("the basis shares in the prose reproduce from the categories", () => {
  it("splits the central total across exactly the four bases", () => {
    const summed =
      BY_BASIS.audited.gbpM +
      BY_BASIS.attributed.gbpM +
      BY_BASIS.published.gbpM +
      BY_BASIS.estimated.gbpM;
    expect(summed).toBe(TOTAL_GBP_M.central);
  });

  it("derives the audited and traceable shares from the categories", () => {
    // 55% and 63% until 12 October 2026, 56% and 64% until 13 December 2026. The
    // shares move whenever a line is added or removed, so this checks the derivation
    // rather than pinning a percentage that a correct edit would break.
    const audited = COST_CATEGORIES.filter((c) => c.basis === "audited").reduce((t, c) => t + c.central, 0);
    expect(BY_BASIS.audited.sharePct).toBeCloseTo((audited / TOTAL_GBP_M.central) * 100, 9);
    expect(TRACEABLE_TO_ACCOUNTS_PCT).toBeGreaterThan(BY_BASIS.audited.sharePct);
    expect(Math.round(BY_BASIS.audited.sharePct)).not.toBe(60);
  });

  it("states those shares in the article and nowhere states a 60% audited share", () => {
    expect(finding).toContain(`${Math.round(BY_BASIS.audited.sharePct)}% of the total is an audited outturn`);
    expect(finding).toContain(`${Math.round(TRACEABLE_TO_ACCOUNTS_PCT)}% is either audited or attributed`);
    expect(finding).not.toMatch(/(about|around) 60% of (the total|that) is now audited/i);
  });

  it("prints each basis share in the table beside its money", () => {
    for (const [basis, { gbpM, sharePct }] of Object.entries(BY_BASIS)) {
      expect(finding, basis).toContain(`£${gbpM.toLocaleString("en-GB")}M | ${Math.round(sharePct)}%`);
    }
  });
});

/**
 * The audit's sharpest point, and the one that was not a wording problem.
 *
 * Multiplying a population by average public-service spend attributes costs that
 * would not fall away in proportion if the population did, because an average
 * carries fixed capacity: hospital estate, school buildings, the prison estate.
 * The article headlined "the true cost" and gave no way to tell which of its
 * categories were of that kind, so a reader could not separate "spending
 * associated with this system" from "spending that would stop".
 *
 * `kind` is a second dimension alongside `basis` and independent of it: an
 * audited line can still be an average attribution. These pin the split and the
 * disclosure, so a new category cannot be added without declaring which it is.
 */
describe("the total distinguishes attribution from counterfactual", () => {
  it("classifies every category", () => {
    for (const category of COST_CATEGORIES) {
      expect(["direct", "transfer", "average_attribution"], category.id).toContain(category.kind);
    }
  });

  it("splits the central total across exactly the three kinds", () => {
    const summed =
      BY_KIND.direct.gbpM + BY_KIND.transfer.gbpM + BY_KIND.average_attribution.gbpM;
    expect(summed).toBe(TOTAL_GBP_M.central);
  });

  it("sums the average-attributed share from the per-head categories", () => {
    // £1,014M and 13% until 12 October 2026, when the criminal justice line was removed.
    const perHead = COST_CATEGORIES.filter((c) => c.kind === "average_attribution").reduce((t, c) => t + c.central, 0);
    expect(BY_KIND.average_attribution.gbpM).toBe(perHead);
    expect(BY_KIND.average_attribution.sharePct).toBeCloseTo((perHead / TOTAL_GBP_M.central) * 100, 9);
  });

  it("classes the three per-head multiplications as average attributions", () => {
    const byId = new Map(COST_CATEGORIES.map((c) => [c.id, c.kind]));
    for (const id of ["healthcare", "education", "family_reunion"]) {
      expect(byId.get(id), id).toBe("average_attribution");
    }
    // A transfer is not an average attribution: a pound of Universal Credit paid
    // is a pound that stops being paid, with no fixed capacity behind it.
    expect(byId.get("post_decision_welfare")).toBe("transfer");
  });

  it("states the distinction and the amount in the article", () => {
    expect(finding).toMatch(/Attribution, not counterfactual/i);
    expect(finding).toContain("what would the exchequer save");
    for (const { gbpM, sharePct } of Object.values(BY_KIND)) {
      expect(finding).toContain(`£${gbpM.toLocaleString("en-GB")}M | ${Math.round(sharePct)}%`);
    }
  });
});

describe("no whole national programme is counted as asylum", () => {
  // Modern slavery support, ESOL and interpreting were removed on 13 December 2026:
  // each counted a programme whose users are mostly not asylum seekers, with no
  // primary source for the asylum share. See the comment above COST_CATEGORIES.
  it("carries none of the three removed lines", () => {
    for (const c of COST_CATEGORIES) {
      expect(c.id, c.id).not.toMatch(/slavery|integration|esol|translation|interpret/i);
      expect(c.label, c.id).not.toMatch(/slavery|ESOL|integration|translation|interpret/i);
    }
  });

  it("states the category count the module has", () => {
    expect(finding).toContain(`covers ${COST_CATEGORIES.length} cost categories`);
  });

  it("records the removal for the corrections page", () => {
    const removal = parseCorrections(finding).find(
      (row) => row.date === "2026-12-13" && row.text.includes("Three estimated lines are removed")
    );
    expect(removal?.text).toContain(`£${TOTAL_GBP_M.central.toLocaleString("en-GB")}M`);
    expect(removal?.text).toContain(`£${PER_TAXPAYER_GBP.central}`);
  });
});

describe("no cost is attributed by nationality", () => {
  // The criminal justice line, a share of foreign national offender prison costs
  // judged from nationality overlap, was removed on 12 October 2026.
  it("has no criminal justice, offender or nationality-attributed category", () => {
    for (const c of COST_CATEGORIES) {
      expect(c.id, c.id).not.toMatch(/criminal|offender|prison/i);
      expect(`${c.label} ${c.note}`, c.id).not.toMatch(/offender|prison|nationalit/i);
    }
  });
});

/**
 * The answer block under the H1 (src/components/TrueCostAnswer.astro) states the total
 * per day. It must be the annual total over the days of the same financial year, and
 * the correction notes it points to must sit below the body, not above it.
 */
describe("the answer block and the correction notes", () => {
  it("derives the per-day total from the annual total over the financial year", () => {
    expect(araCosts._provenance.coverage).toBe("1 April 2025 to 31 March 2026");
    expect(DAYS_IN_COST_YEAR).toBe(365);
    for (const column of ["conservative", "central", "upper"] as const) {
      expect(TOTAL_GBP_M_PER_DAY[column] * DAYS_IN_COST_YEAR).toBeCloseTo(TOTAL_GBP_M[column], 6);
    }
  });

  it("keeps every correction note, under a heading after the body", () => {
    const body = finding.split("\n---\n").slice(1).join("\n---\n");
    const heading = body.indexOf("## Corrections and earlier editions");
    expect(heading).toBeGreaterThan(body.indexOf("## Sources"));
    expect(body.indexOf("**£4,181 million.**")).toBeLessThan(heading);
    const corrections = parseCorrections(body);
    expect(corrections.map((row) => row.date)).toEqual(["2026-12-15", "2026-12-13", "2026-12-13", "2026-10-24", "2026-10-12", "2026-10-12", "2026-09-27"]);
    for (const lead of ["**Correction, ", "**Third edition, 13 August 2026.**"]) {
      expect(body.indexOf(lead)).toBeGreaterThan(heading);
    }
  });

  it("is rendered under the H1 of the finding, from the module", () => {
    const template = readFileSync(join(process.cwd(), "src/pages/findings/[...slug].astro"), "utf8");
    const h1 = template.indexOf('<h1 class="finding-detail-headline">');
    const answer = template.indexOf("<TrueCostAnswer");
    expect(answer).toBeGreaterThan(h1);
    expect(answer).toBeLessThan(template.indexOf('class="finding-detail-stat"'));
    const component = readFileSync(join(process.cwd(), "src/components/TrueCostAnswer.astro"), "utf8");
    expect(component).toContain("TOTAL_GBP_M_PER_DAY.central");
    expect(component).not.toMatch(/£\d/);
  });
});

describe("what people search for on the finding", () => {
  const component = readFileSync(join(process.cwd(), "src/components/TrueCostAnswer.astro"), "utf8");
  const seoTitle = finding.split("\n").find((line) => line.startsWith("seo_title:"))!;

  it("carries the annual total, UK and a year in the search title, inside the pixel budget", async () => {
    const { titleWidth, TITLE_LIMIT_PX } = await import("../src/lib/serp");
    expect(seoTitle).toContain(`£${(TOTAL_GBP_M.central / 1000).toFixed(1)}bn a year`);
    expect(seoTitle).toContain("UK");
    const title = seoTitle.replace(/^seo_title: "|"$/g, "");
    expect(titleWidth(title)).toBeLessThanOrEqual(TITLE_LIMIT_PX);
  });

  it("asks the total and per-taxpayer questions as headings, and keeps the old anchors", () => {
    for (const heading of [
      "## How much does asylum cost the UK a year?",
      "## How much per taxpayer?",
      "### How much is that per day?"
    ]) {
      expect(finding).toContain(heading);
    }
    expect(finding).toContain('<span id="the-total"></span>');
    expect(finding).toContain('<span id="your-bill"></span>');
  });

  it("answers the immigration and illegal immigration questions from the module, with no typed figure", () => {
    expect(component).toContain("Is this the cost of immigration?");
    expect(component).toContain("Is this the cost of illegal immigration?");
    expect(component).toMatch(/migrationobservatory\.ox\.ac\.uk/);
    expect(component).not.toMatch(/£\d/);
  });

  it("lists three to five key points, each built from the module", () => {
    const list = component.slice(component.indexOf('id="key-points"'), component.indexOf("</ul>"));
    const items = list.match(/<li>[\s\S]*?<\/li>/g) ?? [];
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(items.length).toBeLessThanOrEqual(5);
    for (const item of items) {
      expect(item).toMatch(/\{[^}]+\}/);
      expect(item).not.toMatch(/£\d|\b\d{2,}%/);
    }
  });
});
