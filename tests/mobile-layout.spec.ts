import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

const pages = [
  // home page excluded — redesigned with impact-first layout, no longer follows priority-section pattern
  { name: "places", path: "/places/", focus: "#place-search", hasPageContents: true },
  // north-west-region removed — page completely rewritten without priority-section pattern
  // hotels page disabled (renamed to _hotels.astro.disabled) — data pipeline intact
  // Both pages now lead with the Home Office payment ledger rather than the curated
  // findings block: it is the larger and more complete of the two datasets, so it is
  // the evidence a mobile reader should meet first.
  { name: "spending", path: "/spending/", focus: "#ho-spend-ledger", hasPageContents: true },
  { name: "entities", path: "/entities/", focus: "#supplier-index", hasPageContents: true },
  { name: "entity-serco", path: "/entities/supplier_serco/", focus: "#entity-findings", hasPageContents: true },
  { name: "compare", path: "/compare/", focus: "#compare-findings", hasPageContents: true },
  { name: "routes", path: "/routes/", focus: "#route-findings", hasPageContents: true },
  { name: "sources", path: "/sources/", focus: "#source-findings", hasPageContents: true },
  { name: "methodology", path: "/methodology/", focus: "#method-findings", hasPageContents: true }
] as const;

const placePages = [
  { name: "birmingham", path: "/places/birmingham/", focus: "#place-summary" },
  { name: "north-yorkshire", path: "/places/north-yorkshire/", focus: "#place-summary" }
] as const;

const filteredViews = [
  {
    name: "compare-filtered",
    path: "/compare/?compare_model=hotel-heavy&compare_focus=contingency&compare_limit=24#compare-explorer",
    root: "#compare-explorer",
    summary: "[data-compare-summary]",
    expectedSummary: /Showing \d+ of \d+ matching places/,
    expectedFocus: "contingency",
    expectedLocation: "compare_model=hotel-heavy"
  },
  // hotels- and spending-filtered views removed with their parked starter-ledger explorers
  // place-drilldown removed — section removed in place page trim
] as const;

test.describe("mobile evidence-first layout", () => {
  for (const pageConfig of pages) {
    test(`${pageConfig.name} keeps the priority section visible and stable`, async ({ page }, testInfo) => {
      await stabilizePage(page);

      await page.goto(pageConfig.path, { waitUntil: "networkidle" });
      await disableMotion(page);

      const prioritySection = page.locator(pageConfig.focus);
      const firstContentSection = page.locator("main > section.section").first();

      await expect(prioritySection).toBeVisible();
      await expect(prioritySection.locator("h1, h2").first()).toBeVisible();
      await expect(firstContentSection).toHaveAttribute("id", pageConfig.focus.slice(1));
      await expect(firstContentSection).toHaveClass(/priority-section/);

      if (pageConfig.hasPageContents) {
        const pageContents = page.locator(".page-contents").first();
        await expect(pageContents).toBeVisible();
        await expect(page.locator(".page-contents-links a").first()).toHaveAttribute("href", pageConfig.focus);

        const pageContentsPosition = await pageContents.evaluate((node) => getComputedStyle(node).position);
        expect(pageContentsPosition).toBe("static");
      }

      if ("hasRegionMapExplorer" in pageConfig && pageConfig.hasRegionMapExplorer) {
        await expect(page.locator("[data-region-map-explorer]")).toBeVisible();
        await expect(page.locator("[data-region-map-view-button]")).toHaveCount(3);
        await expect(page.locator("[data-region-map-legend]")).toBeVisible();

        if (!("hasRegionMapSummary" in pageConfig) || pageConfig.hasRegionMapSummary !== false) {
          await expect(page.locator(".region-map-summary-stats").first()).toBeVisible();
        }
      }

      if ("hasAuthorityStage" in pageConfig && pageConfig.hasAuthorityStage) {
        await expect(page.locator("[data-region-authority-stage]")).toBeVisible();
        await expect(page.locator("[data-region-authority-svg]")).toBeVisible();
        await expect(page.locator("[data-home-system]")).toBeVisible();
      }

      // home page tests removed — page redesigned with impact-first layout

      const overflowWidth = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowWidth).toBeLessThanOrEqual(2);

      const screenshot = await page.screenshot({ fullPage: false });
      await testInfo.attach(`${pageConfig.name}-mobile`, {
        body: screenshot,
        contentType: "image/png"
      });
    });
  }
});

test.describe("mobile place pages", () => {
  for (const pageConfig of placePages) {
    test(`${pageConfig.name} keeps place navigation and stock logic stable`, async ({ page }, testInfo) => {
      await stabilizePage(page);

      await page.goto(pageConfig.path, { waitUntil: "networkidle" });
      await disableMotion(page);

      const pageContents = page.locator(".page-contents").first();
      const firstContentSection = page.locator("main > section.section").first();
      const stockLogicSection = page.locator(pageConfig.focus);

      await expect(pageContents).toBeVisible();
      await expect(stockLogicSection).toBeVisible();
      // The questions people search for now lead the page, ahead of the cost block. What must
      // hold is that the contents list and the page agree on which section comes first.
      const firstSectionId = await firstContentSection.getAttribute("id");
      expect(firstSectionId).toBeTruthy();
      await expect(page.locator(".page-contents-links a").first()).toHaveAttribute("href", `#${firstSectionId}`);
      expect(await page.locator(`.page-contents-links a[href="${pageConfig.focus}"]`).count()).toBeGreaterThan(0);

      const pageContentsPosition = await pageContents.evaluate((node) => getComputedStyle(node).position);
      expect(pageContentsPosition).toBe("static");

      const overflowWidth = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowWidth).toBeLessThanOrEqual(2);

      await expect(page.locator(".cost-sum")).toBeVisible();
      await page.getByText("Full sources, exclusions and uncertainty", { exact: true }).click();
      await expect(page.locator("details.cost-data[open]")).toBeVisible();
      const expandedOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(expandedOverflow).toBeLessThanOrEqual(2);

      const screenshot = await page.screenshot({ fullPage: false });
      await testInfo.attach(`${pageConfig.name}-place-mobile`, {
        body: screenshot,
        contentType: "image/png"
      });
    });
  }
});

test.describe("mobile filtered views", () => {
  for (const view of filteredViews) {
    test(`${view.name} keeps query state and layout stable`, async ({ page }, testInfo) => {
      await stabilizePage(page);

      await page.goto(view.path, { waitUntil: "networkidle" });
      await disableMotion(page);

      const root = page.locator(view.root);
      const summary = page.locator(view.summary);

      await expect(root).toBeVisible();
      await expect(summary).toContainText(view.expectedSummary);
      await expect(page).toHaveURL(new RegExp(view.expectedLocation.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

      if (view.name === "compare-filtered") {
        await expect(page.locator('select[name="compare_focus"]')).toHaveValue(view.expectedFocus);
        const visibleModels = await page
          .locator("[data-compare-item]:not([hidden])")
          .evaluateAll((elements) => elements.map((element) => element.getAttribute("data-model") ?? ""));
        expect(visibleModels.length).toBeGreaterThan(0);
        expect(visibleModels.every((value) => value === "hotel-heavy")).toBe(true);
      }

      // hotels-filtered block removed — hotels page disabled

      const overflowWidth = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowWidth).toBeLessThanOrEqual(2);

      const screenshot = await page.screenshot({ fullPage: false });
      await testInfo.attach(`${view.name}-filtered-mobile`, {
        body: screenshot,
        contentType: "image/png"
      });
    });
  }
});

/**
 * Region names must be readable on a phone.
 *
 * The in-map SVG labels render at 6.2px on /compare/, because the map paints at scale
 * 0.567 and the viewBox is rewritten at runtime to zoom on the selected region. Two
 * fixes failed before this one: scaling the type overlapped 16 pairs of names, and
 * abbreviating measured fine but visibly swamped the geography.
 *
 * The measurement that matters is the rendered CSS pixel size of the name a reader
 * actually looks at, so that is what this asserts. It deliberately does NOT assert an
 * SVG font-size: that was the number that lied, because a per-element scale calculation
 * cannot see a transform or a viewBox change above it.
 */
test.describe("mobile region map legibility", () => {
  test("region names render at a readable size and cover every region", async ({ page }) => {
    await page.goto("/compare/", { waitUntil: "networkidle" });

    const key = page.locator(".region-map-key").first();
    await expect(key).toBeVisible();

    // In-map labels are hidden, so the same name is not printed twice, once illegibly.
    const inMapLabel = page.locator(".region-map-label").first();
    await expect(inMapLabel).toBeHidden();

    const names = key.locator(".region-map-key-name");
    const count = await names.count();
    expect(count).toBe(12);

    const smallest = await key.evaluate((element) =>
      Math.min(
        ...[...element.querySelectorAll(".region-map-key-name")].map((name) =>
          parseFloat(getComputedStyle(name).fontSize)
        )
      )
    );
    expect(smallest).toBeGreaterThanOrEqual(11);

    // The eight names that appear nowhere else on the page at mobile width.
    for (const region of [
      "Yorkshire and The Humber",
      "Wales",
      "West Midlands",
      "East Midlands",
      "South West",
      "South East",
      "East of England",
      "London"
    ]) {
      await expect(key.getByText(region, { exact: true }).first()).toBeVisible();
    }
  });
});
