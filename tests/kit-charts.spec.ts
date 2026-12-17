import { expect, test } from "@playwright/test";

/**
 * Estate Kit 0.9.0 draws each chart twice (a 343 unit phone drawing and a 640 unit desk
 * drawing) and the page shows one by a container query (the kit's
 * docs/CHARTS-TWO-DRAWINGS.md). These checks run on every page with a kit chart, at the
 * phone width and the desk width: exactly one drawing of each chart is shown, every
 * printed figure in it is at least 13 px on the screen, nothing in it runs past its edge,
 * and a CSV link follows every chart that has a table.
 */
const PAGES = [
  "/illegal-working/",
  "/findings/illegal-working-penalties-2008-2026/",
  "/findings/illegal-working-penalties-issued-and-collected/"
];
const MIN_PX = 13;

for (const width of [375, 1440]) {
  test.describe(`kit charts at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });
    for (const path of PAGES) {
      test(`${path}: one drawing shown, text at ${MIN_PX} px or more, a CSV link`, async ({ page }) => {
        await page.goto(path);
        // Measure the settled page: the kit wraps chart text to the site's web font (Source Sans 3),
        // and a wider fallback font measured before it loads would read as text past the edge.
        await page.evaluate(() => document.fonts.ready);
        const report = await page.evaluate((min) => {
          const shown = (el: Element) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
          };
          const figures = [...document.querySelectorAll("figure.ek-figure")];
          return figures.map((figure) => {
            const svgs = [...figure.querySelectorAll("svg.ek-chart")].filter((svg) => !svg.closest("svg.ek-chart svg"));
            const visible = svgs.filter(shown);
            const small: string[] = [];
            const overflow: string[] = [];
            for (const svg of visible) {
              const box = svg.getBoundingClientRect();
              for (const t of svg.querySelectorAll("text")) {
                if (!shown(t)) continue;
                const r = t.getBoundingClientRect();
                // The glyph box of one line, measured as drawn: font size times scale.
                const scale = box.width / (svg as SVGSVGElement).viewBox.baseVal.width;
                const px = parseFloat(getComputedStyle(t).fontSize) * scale;
                if (px < min - 0.01) small.push(`${t.textContent} ${px.toFixed(1)}px`);
                if (r.left < box.left - 1 || r.right > box.right + 1) overflow.push(`${t.textContent} (${Math.max(box.left - r.left, r.right - box.right).toFixed(1)} px past)`);
              }
            }
            return {
              id: figure.id || figure.querySelector("[id]")?.id || "figure",
              drawings: svgs.length,
              shown: visible.length,
              small,
              overflow,
              table: Boolean(figure.querySelector("table")),
              csv: Boolean(figure.querySelector("a.ek-csv[href]"))
            };
          });
        }, MIN_PX);
        expect(report.length, "no kit chart on the page").toBeGreaterThan(0);
        for (const f of report) {
          expect(f.shown, `${f.id}: drawings shown`).toBe(1);
          expect(f.small, `${f.id}: text under ${MIN_PX} px`).toEqual([]);
          expect(f.overflow, `${f.id}: text past the drawing's edge`).toEqual([]);
          if (f.table) expect(f.csv, `${f.id}: no CSV link`).toBe(true);
        }
      });
    }
  });
}
