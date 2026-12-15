// Renders .astro components in vitest through Astro's own Vite pipeline, for tests that
// use the container API. Only tests/astro/ runs here; everything else stays in the plain
// "unit" project in vitest.config.ts, which this file does not change.
import { getViteConfig } from "astro/config";

export default getViteConfig({
  test: {
    name: "astro",
    include: ["tests/astro/**/*.test.ts"]
  }
});
