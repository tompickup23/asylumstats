/**
 * Date ranges built from quarter labels. "January to March 2025" split on spaces once put
 * "January March to September 2026" in a key figure label, because the destructuring picked
 * the second month where it wanted the year. No label, title or note an explainer renders
 * may hold two month names in a row.
 */
import { describe, expect, it } from "vitest";
import { getExplainers } from "../src/lib/explainers";

const MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
const TWO_MONTHS = new RegExp(`\\b${MONTH}\\s+${MONTH}\\b`);

describe("explainer date labels", () => {
  it("never print two month names in a row", () => {
    const bad: string[] = [];
    for (const e of getExplainers()) {
      const charts = [e.answerChart, e.chart, ...(e.moreCharts ?? [])].filter((c) => c !== undefined);
      const strings = [
        e.question,
        e.seoTitle,
        e.seoDescription,
        e.figureLabel,
        e.answer,
        e.asAtLabel ?? "",
        e.nextUpdate?.label ?? "",
        ...(e.keyFigures ?? []).flatMap((k) => [k.label, k.value, k.note ?? ""]),
        ...charts.flatMap((c) => [c.title, c.description ?? ""]),
        e.table?.title ?? "",
        e.table?.caption ?? "",
        ...(e.table?.columns ?? []),
        ...(e.table?.rows ?? []).flat().map(String)
      ];
      for (const text of strings) if (TWO_MONTHS.test(text)) bad.push(`${e.slug}: ${text}`);
    }
    expect(bad).toEqual([]);
  });

  it("catches the broken form", () => {
    expect(TWO_MONTHS.test("Gross value issued, January March to September 2026")).toBe(true);
    expect(TWO_MONTHS.test("Gross value issued, January 2025 to September 2026")).toBe(false);
  });
});
