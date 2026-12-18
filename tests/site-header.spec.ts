import { expect, test } from "@playwright/test";

/**
 * The Estate Kit header (0.9.0) with this site's search behind its door
 * (src/components/SiteHeader.astro). The header must keep what the old one did: every menu
 * page, the search dialog and its index, "/" and Ctrl or Cmd K. It must not bring back the
 * old header's ARIA menu roles, and nothing on these pages may trip the content security
 * policy or log an error.
 */
const PAGES = ["/", "/places/burnley/", "/illegal-working/", "/compare/", "/no-such-page/"];

function watch(page: import("@playwright/test").Page) {
  const problems: string[] = [];
  // Resource failures are checked by address below: the analytics beacon is off site, and
  // the missing page answers 404 on purpose.
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) problems.push(m.text()); });
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("requestfailed", (r) => { if (!r.url().includes("cloudflareinsights") && new URL(r.url()).origin === new URL(page.url()).origin) problems.push(`failed ${r.url()}`); });
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().includes("/no-such-page/")) problems.push(`${r.status()} ${r.url()}`); });
  return problems;
}

for (const width of [375, 1440]) {
  test.describe(`site header at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("no menu roles, no CSP violation, no console error", async ({ page }) => {
      // The production build loads the analytics beacon: never let a test reach it.
      await page.route(/cloudflareinsights\.com/, (route) => route.abort());
      const problems = watch(page);
      await page.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`));
      });
      for (const path of PAGES) {
        await page.goto(path);
        await expect(page.locator("header.sh")).toHaveCount(1);
        await expect(page.locator('[role="menu"], [role="menuitem"]')).toHaveCount(0);
        await expect(page.locator(".sh-skip")).toHaveAttribute("href", "#main-content");
      }
      expect(problems).toEqual([]);
    });

    test("the door opens the site search, which finds a topic as well as a place", async ({ page }) => {
      await page.goto("/compare/");
      if (width < 1024) {
        // On a phone the door is in the bar as an icon, and in the open menu.
        await page.locator("[data-door]:visible").first().click();
      } else {
        await page.locator("[data-door]:visible").first().click();
      }
      const input = page.locator("[data-site-search-input]");
      await expect(input).toBeFocused();
      await input.fill("Burnley");
      await expect(page.locator("[data-site-search-results] a").first()).toContainText("Burnley");
      await input.fill("illegal working");
      await expect(page.locator("[data-site-search-results] a").first()).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("[data-site-search]")).toBeHidden();
    });

    test("slash and Ctrl K open the search; the theme control sets the theme", async ({ page }) => {
      await page.goto("/illegal-working/");
      await page.locator("body").click({ position: { x: 5, y: 400 } });
      await page.keyboard.press("/");
      await expect(page.locator("[data-site-search-input]")).toBeFocused();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Control+k");
      await expect(page.locator("[data-site-search-input]")).toBeFocused();
      await page.keyboard.press("Escape");
      // Only one dialog may answer the keys: the kit's door dialog is not on the page.
      await expect(page.locator("[data-door-dialog]")).toHaveCount(0);
      if (width >= 1024) {
        const cycle = page.locator("[data-theme-cycle]:visible").first();
        await cycle.click();
        await cycle.click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
        expect(await page.evaluate(() => localStorage.getItem("asylumstats-theme"))).toBe("dark");
      }
    });

    test("every menu page is a link in the header", async ({ page }) => {
      await page.goto("/");
      const hrefs = await page.locator("header.sh a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      for (const href of ["/", "/places/", "/tables/", "/national/", "/regional/", "/what-the-home-office-publishes/", "/cost/", "/spending/", "/entities/", "/routes/", "/compare/", "/explained/", "/findings/", "/illegal-working/", "/news/", "/releases/", "/methodology/", "/sources/", "/cited-by/", "/glossary/", "/about/"]) {
        expect(hrefs, href).toContain(href);
      }
    });

    test("the wordmark lines up with the page's left edge", async ({ page }) => {
      // header.sh sets the kit's --sh-max and --sh-pad to the site's .shell (global.css). On a
      // phone the page's own text sits 1rem in, where the wordmark is.
      await page.goto("/tables/illegal-working-penalties-by-council/");
      const mark = await page.locator(".sh-lockup").evaluate((e) => e.getBoundingClientRect().left);
      const edge = await page.locator(width >= 1024 ? "nav.breadcrumbs" : ".league-title").evaluate((e) => e.getBoundingClientRect().left);
      expect(Math.abs(mark - edge)).toBeLessThanOrEqual(1);
    });
  });
}
