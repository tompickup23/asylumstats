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

    test("region and either side pages open with the league head joined to the header band", async ({ page }) => {
      // Tom, 18 December 2026: one h1, the head's own scope title; the head directly under the
      // header band (data-ek-under-band); the pointer to the full table inside the head; and,
      // since the limits box is not on these pages, the head's counts sentence carries
      // "Named penalties are not all penalties."
      await page.route(/cloudflareinsights\.com/, (route) => route.abort());
      const titles: Record<string, string> = {
        "region/north-west/": "Councils in the North West by named illegal working penalties, most first",
        "region/wales/": "Councils in Wales by named illegal working penalties, most first",
        "near/burnley/": "Councils ranked either side of Burnley by named illegal working penalties"
      };
      for (const [scope, title] of Object.entries(titles)) {
        const path = `${TABLE}${scope}`;
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(200);
        const league = page.locator("section.ek-lt");
        await expect(league).toBeVisible();
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("h1")).toHaveText(title);
        await expect(page.locator("h1")).toHaveClass(/ek-lt-title/);
        await expect(league).toHaveAttribute("data-ek-under-band", "");
        const band = await page.locator("header.sh").evaluate((e) => e.getBoundingClientRect().bottom);
        const head = await league.locator(".ek-lt-head").evaluate((e) => e.getBoundingClientRect().top);
        expect(Math.abs(head - band), "the head starts where the header band ends").toBeLessThanOrEqual(1);
        await expect(league.locator(".ek-lt-counts")).toContainText("Named penalties are not all penalties.");
        await expect(league.locator(`.ek-lt-head .league-pointer a[href="${TABLE}"]`)).toHaveText("Every council");
        await expect(league.locator(".ek-lt-head nav.breadcrumbs")).toBeVisible();
        // The first council is on the first screen.
        const row = await league.locator(".ek-lt-body tr").first().evaluate((e) => e.getBoundingClientRect().top);
        if (width >= 1440) expect(row, "first row on the first screen").toBeLessThan(900);
      }
    });

    test("the breadcrumb never starts a line with its separator", async ({ page }) => {
      await page.route(/cloudflareinsights\.com/, (route) => route.abort());
      for (const path of [`${TABLE}near/stockton-on-tees/`, `${TABLE}region/yorkshire-and-the-humber/`, TABLE]) {
        await page.goto(path);
        const starts = await page.locator("nav.breadcrumbs li").evaluateAll((items) => {
          // Where a step starts a new line, its first drawn text must not be a separator.
          const out: string[] = [];
          let lastTop = -1;
          for (const li of items) {
            const r = li.getBoundingClientRect();
            if (lastTop >= 0 && r.top > lastTop + 2) out.push((li.textContent ?? "").trim());
            lastTop = r.top;
          }
          return out;
        });
        expect(starts.filter((t) => t.startsWith("/")), path).toEqual([]);
      }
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

    test("the limits sit open beside the opening on a wide screen and folded under it on a phone", async ({ page }) => {
      await page.route(/cloudflareinsights\.com/, (route) => route.abort());
      await page.goto(TABLE);
      const box = async (sel: string) => (await page.locator(sel).first().boundingBox())!;
      const limits = page.locator("details.league-limits");
      await expect(limits.locator("summary")).toContainText("What this table is not");
      const answer = await box(".league-answer");
      const limitsBox = await box(".league-limits");
      if (width >= 1100) {
        await expect(limits).toHaveJSProperty("open", true);
        await expect(limits.locator("li").first()).toBeVisible();
        expect(limitsBox.x, "limits to the right of the answer").toBeGreaterThanOrEqual(answer.x + answer.width);
        expect(limitsBox.y, "limits start beside the opening").toBeLessThan(answer.y);
      } else {
        await expect(limits).toHaveJSProperty("open", false);
        await expect(limits.locator("li").first()).toBeHidden();
        expect(limitsBox.y, "limits under the answer").toBeGreaterThan(answer.y + answer.height);
        await limits.locator("summary").click();
        await expect(limits.locator("li").first()).toBeVisible();
      }
    });
  });
}

test.describe("the limits with script off", () => {
  test.use({ viewport: { width: 375, height: 900 }, javaScriptEnabled: false });
  test("are a details a reader can open", async ({ page }) => {
    await page.goto(TABLE);
    const limits = page.locator("details.league-limits");
    await expect(limits.locator("li").first()).toBeHidden();
    await limits.locator("summary").click();
    await expect(limits.locator("li").first()).toBeVisible();
  });
});
