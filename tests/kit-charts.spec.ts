import { expect, test } from "@playwright/test";
import { measureKitFigures } from "./kit-charts-measure";

/**
 * Estate Kit 0.9.1 draws each chart twice (a 343 unit phone drawing and a 640 unit desk
 * drawing) and the page shows one by a container query (the kit's
 * docs/CHARTS-TWO-DRAWINGS.md). These checks run on every page with a kit chart, at the
 * phone width and the desk width: exactly one drawing of each chart is shown, every
 * printed figure in it is at least 13 px on the screen, nothing in it runs past its edge,
 * and a CSV link follows every chart that has a table, except on the pages in NO_CSV: /routes/
 * (owner's decision, 24 December 2026; see tests/routes-kit-charts.test.ts) and the charts that
 * replaced the site's own TrendChart, which never had a download.
 * Only the shown drawing's rendered text is measured (tests/kit-charts-measure.ts);
 * tests/kit-charts-fixture.spec.ts proves the measure ignores hidden drawings and pattern text
 * and still fails a 3 px overflow.
 */
const PAGES = [
  "/routes/",
  // The compare places' quarterly series, one kit Line of up to four places.
  "/compare/",
  "/illegal-working/",
  "/findings/illegal-working-penalties-2008-2026/",
  "/findings/illegal-working-penalties-issued-and-collected/",
  // The convictions by nationality section: the faults block's two ZeroBar charts, on the hub and
  // in the finding that places it (still a draft, built with noindex).
  "/convictions-by-nationality/",
  "/findings/convictions-release-withheld-and-wrong/",
  "/convictions-by-nationality/romania/",
  "/foreign-prisoners-by-nationality/"
];
const MIN_PX = 13;
// Pages whose kit charts are drawn with csv={false}: a table and a source line, no download.
const NO_CSV = new Set(["/routes/", "/compare/", "/convictions-by-nationality/romania/", "/foreign-prisoners-by-nationality/"]);

for (const width of [375, 1440]) {
  test.describe(`kit charts at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });
    for (const path of PAGES) {
      const csvRule = NO_CSV.has(path) ? "no CSV link" : "a CSV link";
      test(`${path}: one drawing shown, text at ${MIN_PX} px or more, ${csvRule}`, async ({ page }) => {
        await page.goto(path);
        // Measure the settled page: the kit wraps chart text to the site's web font (Source Sans 3),
        // and a wider fallback font measured before it loads would read as text past the edge.
        await page.evaluate(() => document.fonts.ready);
        const report = await page.evaluate(measureKitFigures, MIN_PX);
        expect(report.length, "no kit chart on the page").toBeGreaterThan(0);
        for (const f of report) {
          // Every chart is the pair since kit 0.9.1, which wraps long labels in the phone drawing:
          // the sector chart was drawn once (desk alone) under 0.9.0.
          expect(f.drawings, `${f.id}: drawn as the phone and desk pair`).toBe(2);
          expect(f.shown, `${f.id}: drawings shown (${f.shownDrawings.join(", ")})`).toBe(1);
          expect(f.small, `${f.id}: text under ${MIN_PX} px`).toEqual([]);
          expect(f.overflow, `${f.id}: text past the drawing's edge`).toEqual([]);
          if (NO_CSV.has(path)) expect(f.csv, `${f.id}: a CSV link on a page that offers none`).toBe(false);
          else if (f.table) expect(f.csv, `${f.id}: no CSV link`).toBe(true);
        }
      });
    }
  });
}

// The site's base style strips a link's underline and gives it its paragraph's colour, so a link in
// running words shows only if its section underlines it. The two kit sections on /routes/ link their
// Home Office sources in a lede, a note and the year by year table's note.
test("/routes/: source links in the kit sections are underlined", async ({ page }) => {
  await page.goto("/routes/");
  const links = await page.evaluate(() =>
    [...document.querySelectorAll("#small-boat-nationalities p a[href], #offenders-in-the-community p a[href], #small-boat-nationalities-table p a[href]")].map((a) => ({
      text: (a.textContent ?? "").trim(),
      underlined: getComputedStyle(a).textDecorationLine.includes("underline")
    }))
  );
  expect(links.length, "source links found").toBeGreaterThanOrEqual(3);
  expect(links.filter((link) => !link.underlined).map((link) => link.text), "links with no underline").toEqual([]);
});

