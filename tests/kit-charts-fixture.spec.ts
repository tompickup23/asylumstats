import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { measureKitFigures } from "./kit-charts-measure";

/**
 * Proof for the measure in tests/kit-charts.spec.ts, on a fixture page with the kit's own
 * drawing rules (kit.css): it measures the shown drawing only, ignores text in a hidden
 * drawing and in a <pattern>, and still fails a line 3 px past the edge, the size of the
 * overflow Linux CI found on 17 December 2026. textLength fixes each line's drawn width, so
 * the fixture barely depends on the platform's fonts: the 3 px line measures 3.0 on macOS
 * and 3.2 on Linux, so the message is matched to one decimal place.
 */
const KIT_CSS = readFileSync(new URL("../src/vendor/estate-kit/src/components/kit.css", import.meta.url), "utf8");

/** A two drawing figure. deskPast is how far past the desk drawing's right edge its last line runs. */
function fixture(deskPast: number) {
  const line = (x: number, len: number, text: string) =>
    `<text x="${x}" y="40" font-size="14" textLength="${len}" lengthAdjust="spacingAndGlyphs">${text}</text>`;
  return `<!doctype html><html><head><style>body{margin:0;font-family:sans-serif}${KIT_CSS}</style></head><body>
  <figure class="ek-figure" style="max-width:none;margin:0"><figcaption>Fixture chart</figcaption>
    <div class="ek-drawings">
      <svg class="ek-chart ek-chart-phone" viewBox="0 0 343 80" width="343" height="80">
        ${line(300, 200, "phone drawing line far past its edge")}
      </svg>
      <svg class="ek-chart ek-chart-desk" viewBox="0 0 640 80" width="640" height="80">
        <defs><pattern id="fixture-desk-pattern-7" width="8" height="8" patternUnits="userSpaceOnUse">
          <text x="600" y="6" font-size="14">pattern text past the edge</text></pattern></defs>
        <rect width="640" height="20" fill="url(#fixture-desk-pattern-7)"/>
        ${line(480, 160 + deskPast, "desk drawing line at the edge")}
      </svg>
    </div>
  </figure></body></html>`;
}

test.describe("kit chart measure on a fixture", () => {
  test("desk width: a line 0.5 px past passes, and hidden or pattern text is not measured", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.setContent(fixture(0.5));
    const [f] = await page.evaluate(measureKitFigures, 13);
    expect(f.id).toBe("Fixture chart");
    expect(f.shownDrawings).toEqual(["desk drawing"]);
    expect(f.overflow).toEqual([]);
  });

  test("desk width: a line 3 px past the desk drawing fails and names the drawing", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.setContent(fixture(3));
    const [f] = await page.evaluate(measureKitFigures, 13);
    expect(f.overflow).toHaveLength(1);
    expect(f.overflow[0]).toMatch(/^desk drawing: desk drawing line at the edge \(3\.\d px past\)$/);
  });

  test("phone width: the phone drawing is the one measured, and its overflow fails", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await page.setContent(fixture(0));
    const [f] = await page.evaluate(measureKitFigures, 13);
    expect(f.shownDrawings).toEqual(["phone drawing"]);
    expect(f.overflow).toHaveLength(1);
    expect(f.overflow[0]).toMatch(/^phone drawing: /);
  });
});
