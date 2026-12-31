import { expect, test } from "@playwright/test";
import { loadWithHeldIndex, loadWithIndex } from "./helpers/load-with-index";

/**
 * The three council lookups, driven faster than their data arrives.
 *
 * Each one read /search-index.json on load and filtered it on each keystroke. Anything typed
 * before the index had been read was matched against an empty list, and nothing ran again when
 * the list came in, so a reader on a slow connection typed a council's whole name and saw
 * nothing until they pressed another key. It also made homepage-search.spec.ts fail now and
 * then: a response seen by the test is not yet a list set by the page.
 */
const LOOKUPS = [
  { name: "area lookup", path: "/", input: "#area-search", results: "#area-results" },
  { name: "council lookup", path: "/", input: "#future-search", results: "#future-results" },
  { name: "places finder", path: "/places/", input: "#place-search-input", results: "#place-search-results" }
] as const;

test.describe("council lookups and a slow index", () => {
  for (const lookup of LOOKUPS) {
    test(`${lookup.name} answers what was typed before the index arrived`, async ({ page }) => {
      const release = await loadWithHeldIndex(page, lookup.path);
      const rows = page.locator(lookup.results).locator("a, button");

      await page.fill(lookup.input, "Burnley");
      await expect(rows).toHaveCount(0);

      release();
      await expect(rows.first()).toContainText("Burnley");
    });

    test(`${lookup.name} stays closed when the text was cleared before the index arrived`, async ({ page }) => {
      const release = await loadWithHeldIndex(page, lookup.path);
      await page.fill(lookup.input, "Burnley");
      await page.fill(lookup.input, "");

      const arrived = page.waitForResponse((response) => response.url().includes("/search-index.json"));
      release();
      await (await arrived).finished();
      await expect(page.locator(lookup.results).locator("a, button")).toHaveCount(0);
    });
  }

  test("a late postcode reply does not replace a newer search", async ({ page }) => {
    let reply: () => void = () => {};
    const held = new Promise<void>((resolve) => { reply = resolve; });
    let asked: () => void = () => {};
    const requested = new Promise<void>((resolve) => { asked = resolve; });
    await page.route("https://api.postcodes.io/**", async (route) => {
      asked();
      await held;
      await route.fulfill({
        json: { status: 200, result: { admin_district: "Burnley", codes: { admin_district: "E07000117" } } }
      });
    });

    await loadWithIndex(page);
    await page.fill("#area-search", "BB11 2ED");
    await requested;
    await page.fill("#area-search", "Leeds");
    const first = page.locator("#area-results a").first();
    await expect(first).toContainText("Leeds");

    const answered = page.waitForResponse((response) => response.url().includes("api.postcodes.io"));
    reply();
    await (await answered).finished();
    // Give a wrong handler the chance to draw the old answer before looking.
    await page.waitForTimeout(250);
    await expect(first).toContainText("Leeds");
  });
});
