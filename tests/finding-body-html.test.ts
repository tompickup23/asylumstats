import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { enhanceArticleTables, isNumericCell, splitAtAnchor } from "../src/lib/finding-body-html";

describe("finding body tables", () => {
  it("reads figures as numeric and words as not", () => {
    for (const text of ["£7,098M", "38%", "+21.3%", "£19.4M", "1,234", "£7.1 billion", "~31,000 (29%)", "£55-65 million"]) {
      expect(isNumericCell(text), text).toBe(true);
    }
    for (const text of ["Audited", "Hotels", "Table 2.1", "2025-26 outturn"]) {
      expect(isNumericCell(text), text).toBe(false);
    }
  });

  it("wraps each table in a labelled scroll region and marks only all-numeric columns", () => {
    const html =
      "<table><thead><tr><th>Component</th><th>Basis</th><th>Central</th></tr></thead>" +
      "<tbody><tr><td>ASRA</td><td>Audited</td><td>£4,181M</td></tr>" +
      "<tr><td><strong>Total</strong></td><td></td><td><strong>£7,821M</strong></td></tr></tbody></table>";
    const out = enhanceArticleTables(html);
    expect(out).toMatch(/^<div class="article-table-scroll" role="region" tabindex="0" aria-label="[^"]+">/);
    expect(out).toContain('<th class="num">Central</th>');
    expect(out).toContain('<td class="num"><strong>£7,821M</strong></td>');
    expect(out).not.toContain('<th class="num">Basis</th>');
    expect(out).not.toContain('<td class="num">ASRA</td>');
  });
});

describe("chart placement in the true-cost finding", () => {
  it("lands after the heading and opening paragraph that follow the anchor", () => {
    const html = '<p>a</p><p><span id="the-total"></span></p><h2 id="x">Total</h2><p>Intro.</p><table></table>';
    const parts = splitAtAnchor(html, "the-total");
    expect(parts).not.toBeNull();
    expect(parts![0].endsWith("<p>Intro.</p>")).toBe(true);
    expect(parts![1]).toBe("<table></table>");
  });

  it("returns null without the anchor", () => {
    expect(splitAtAnchor("<p>none</p>", "the-total")).toBeNull();
  });

  it("the article still carries the anchor the chart is placed at", () => {
    const md = readFileSync(join(process.cwd(), "src/content/findings/true-cost-of-asylum.md"), "utf8");
    expect(md).toContain('<span id="the-total"></span>');
  });

  it("the chart reads every figure from the module and types none", () => {
    const chart = readFileSync(join(process.cwd(), "src/components/TrueCostCategoryChart.astro"), "utf8");
    const template = chart.split("---")[2];
    expect(template).not.toMatch(/£\s?\d/);
    for (const basis of ["Audited", "Attributed", "Published", "Estimated"]) expect(chart).toContain(`label: "${basis}"`);
  });
});
