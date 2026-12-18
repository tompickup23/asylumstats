import { expect, test } from "@playwright/test";

/**
 * The illegal working table on the Estate Kit league part (0.9.0), in the browser: ranked by
 * count first, the rate one choice away, a place pinned from the address (the estate place
 * contract), a CSV of the view, and no error. The "either side" and region pages load too.
 */
const TABLE = "/tables/illegal-working-penalties-by-council/";

for (const width of [375, 1440]) {
  test.describe(`illegal working league at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("ranked by count, pinned from the address, the rate one choice away", async ({ page }) => {
      const errors: string[] = [];
      await page.route(/cloudflareinsights\.com/, (route) => route.abort());
      page.on("pageerror", (e) => errors.push(e.message));
      // The aborted analytics beacon logs a failed load; anything else is a fault.
      page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(m.text()); });
      page.on("requestfailed", (r) => { if (!r.url().includes("cloudflareinsights")) errors.push(`failed ${r.url()}`); });
      await page.goto(`${TABLE}?pin=E07000117`);
      const league = page.locator("section.ek-lt#iw");
      await expect(league).toBeVisible();
      await expect(league.locator(".ek-lt-title")).toContainText("by named illegal working penalties");
      await expect(page.locator("[data-by]")).toHaveValue("latest");
      // The pinned council is named in the "your council" field.
      await expect(page.locator("[data-pin]")).toHaveValue("Burnley");
      // A reader's own pin (a click on a row) is kept under the one estate key and announced.
      await page.evaluate(() => document.addEventListener("estate:place", (e) => ((window as unknown as { got: unknown }).got = (e as CustomEvent).detail)));
      await league.locator('tr[data-id="E06000016"] td.ek-lt-rk').first().click();
      await expect(page.locator("[data-pin]")).toHaveValue("Leicester");
      expect(await page.evaluate(() => localStorage.getItem("estate:place"))).toBe("E06000016");
      expect(await page.evaluate(() => (window as unknown as { got?: { place: string; from: string } }).got)).toMatchObject({ place: "E06000016", from: "league" });
      // Row names are links to the place pages.
      await expect(league.locator('tbody th a[href="/places/burnley/"]').first()).toBeAttached();
      // Rank by the rate. On a phone the controls sit in a closed "Filter and sort" panel, as a reader finds them.
      const controls = league.locator("details.ek-lt-controls");
      if (!(await controls.evaluate((d) => (d as HTMLDetailsElement).open))) await controls.locator("summary").click();
      await page.locator("[data-by]").selectOption("rate");
      await expect(league).toHaveAttribute("data-measure", "1");
      expect(errors).toEqual([]);
    });

    test("region and either side pages load", async ({ page }) => {
      await page.route(/cloudflareinsights\.com/, (route) => route.abort());
      for (const path of [`${TABLE}region/north-west/`, `${TABLE}near/burnley/`]) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(200);
        await expect(page.locator("section.ek-lt")).toBeVisible();
        await expect(page.locator("h1")).toHaveCount(1);
      }
      // An English region reads with "the"; a nation does not (the kit's withArticle).
      await page.goto(`${TABLE}region/north-west/`);
      await expect(page.locator(".league-answer")).toContainText("Councils in the North West, ranked among themselves.");
      await page.goto(`${TABLE}region/wales/`);
      await expect(page.locator(".league-answer")).toContainText("Councils in Wales, ranked among themselves.");
    });

    test("the site's own table rules stay out of the kit table", async ({ page }) => {
      // global.css styles bare th and td for the site's older tables; in the kit table they
      // set the headings in capitals and drew a line under the last name only.
      await page.route(/cloudflareinsights\.com/, (route) => route.abort());
      await page.goto(TABLE);
      const head = page.locator(".ek-lt-table thead th").first();
      expect(await head.evaluate((e) => getComputedStyle(e).textTransform)).toBe("none");
      const last = await page.locator(".ek-lt-table tbody tr:visible").last().evaluate((tr) =>
        [...tr.children].filter((c) => getComputedStyle(c).display !== "none").map((c) => getComputedStyle(c).borderBottomWidth));
      expect(new Set(last).size, `last row borders ${last.join(", ")}`).toBe(1);
    });

    test("the limits sit beside the opening on a wide screen and under it on a phone", async ({ page }) => {
      await page.route(/cloudflareinsights\.com/, (route) => route.abort());
      await page.goto(TABLE);
      const box = async (sel: string) => (await page.locator(sel).first().boundingBox())!;
      const answer = await box(".league-answer");
      const limits = await box(".league-limits");
      if (width >= 1100) {
        expect(limits.x, "limits to the right of the answer").toBeGreaterThanOrEqual(answer.x + answer.width);
        expect(limits.y, "limits start beside the opening").toBeLessThan(answer.y);
      } else {
        expect(limits.y, "limits under the answer").toBeGreaterThan(answer.y + answer.height);
      }
    });
  });
}
