import type { Page } from "@playwright/test";

/** Arm the response wait before navigation so a fast index fetch cannot race it. */
export async function loadWithIndex(page: Page, path = "/") {
  const indexLoaded = page.waitForResponse((response) =>
    response.url().includes("/search-index.json"));
  await page.goto(path);
  await indexLoaded;
}

/**
 * Open the page with /search-index.json held back, as a slow connection holds it.
 * Call the returned function to let the index through.
 */
export async function loadWithHeldIndex(page: Page, path = "/") {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/search-index.json", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(path);
  return release;
}
