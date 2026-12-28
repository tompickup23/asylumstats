import { expect, test } from "@playwright/test";

/**
 * Tables that fit. A table inside a scroll box never makes the page overflow, so the page-level checks in
 * mobile-layout.spec.ts cannot see a column pushed off the edge or squeezed to one word wide. Both happened
 * on the convictions pages in December 2026: the hub's Result column sat off-screen at desktop width, and a
 * notes column one word wide made a row about 650px tall. This spec measures the tables themselves. Kit tables
 * (.ek-table) are left to the kit's own tests.
 */
const pages = ["/convictions-by-nationality/", "/tables/convictions-by-nationality/", "/convictions-by-nationality/india/", "/foreign-prisoners-by-nationality/", "/tables/"];

/** A matrix may scroll sideways on a phone, with its first column held in view; nothing else may. */
const MAY_SCROLL_ON_PHONE = ".cv-grid, .cv-table";
const TALLEST_CELL = 320;

for (const path of pages) {
  test(`tables fit their boxes on ${path}`, async ({ page }, info) => {
    await page.goto(path);
    // Open every drawer so closed tables are measured too.
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    const phone = info.project.name.startsWith("mobile");
    const problems = await page.evaluate(
      ({ phone, maySelector, tallest }) => {
        const out: string[] = [];
        for (const table of Array.from(document.querySelectorAll("main table:not(.ek-table)"))) {
          const box = table.parentElement as HTMLElement;
          const label = box.getAttribute("aria-label") ?? table.querySelector("th")?.textContent?.trim().slice(0, 50) ?? "table";
          const over = table.scrollWidth - box.clientWidth;
          if (over > 1 && !(phone && box.matches(maySelector))) out.push(`${label}: ${over}px wider than its box`);
          for (const cell of Array.from(table.querySelectorAll("td, th"))) {
            const h = cell.getBoundingClientRect().height;
            if (h > tallest) out.push(`${label}: a cell ${Math.round(h)}px tall ("${cell.textContent?.trim().slice(0, 40)}")`);
          }
        }
        return out;
      },
      { phone, maySelector: MAY_SCROLL_ON_PHONE, tallest: TALLEST_CELL }
    );
    expect(problems).toEqual([]);
  });
}
