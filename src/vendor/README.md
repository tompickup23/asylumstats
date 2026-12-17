# Vendored code

## Estate Kit (`estate-kit/`)

Tom's private design kit, copied in at one tag because CI cannot reach a private repository.
`estate-kit/VERSION` names the tag, the commit and a sha256 for every file.

- **Tag:** v0.9.0 (commit 329fd46, 17 December 2026), parts `charts,tokens,family,league,site-header`, site key `asylumstats`. The `base`
  layer is left out on purpose: its type and motion rules risk the layout shift fixed in
  November 2026.
- **Guard:** `npm run verify:vendor` runs `estate-kit/verify-vendor.mjs`. It also runs in the
  `pretest` and `prebuild` hooks and as its own step in `deploy.yml`, so a hand edit to the copy
  fails tests, the build and the deploy. Never edit the copy: change the kit and vendor again.
- **Refresh:** the local kit checkout may sit on a branch, and the command refuses an untagged
  commit, so vendor from a clean clone at the tag:

  ```bash
  git clone ~/estate-kit /tmp/ek && cd /tmp/ek && git checkout v0.9.0 && npm ci
  npm run vendor -- <this repo>/src/vendor/estate-kit --parts charts,tokens,family,league,site-header --site asylumstats
  ```

  Then match the runtime packages in `package.json` (`@observablehq/plot`, `d3-geo`, `jsdom`,
  `@resvg/resvg-js`) to the kit's own `package.json` at that tag, and run `npm test`.
- **Rule:** new charts use kit forms (`estate-kit/src/components/*.astro`, or the functions in
  `estate-kit/dist/src/index.js`). Do not write a new chart component of the site's own. The
  existing ones (`TrendChart`, `KpiCard`, `BenchmarkStrip`, `ProportionGrid` and the rest) stay
  until each is replaced on purpose.
- **Styles:** no kit component imports `estate-kit/src/components/kit.css`, so a page that uses
  one must import it itself. Without it each chart keeps its drawn width (600px) and overflows a
  narrow column; with it the charts scale to their container. It reads `--space-*` and `--text-*`,
  which this site does not yet define (next bullet), so tile padding and table type fall back
  until they are added.
- **Not yet applied:** the token block in `src/styles/global.css` is the August 2026 block, not
  v0.7.0's (the kit's four series colours differ, and its `--space-*` and `--text-*` names, which
  `kit.css` uses, are missing). The kit's figure check (`scripts/check-figures.mjs`) is not in the
  build. See the PR that added this folder for both.
- **Proof:** `tests/estate-kit-forms.test.ts` (string functions) and
  `tests/astro/estate-kit-components.test.ts` (the Astro wrappers, in the `astro` vitest project).
- **New in v0.7.0, not used here yet:** the dated timeline (`DatedTimeline.astro`), class paint
  (`paint.css`, for pages served with `style-src 'self'`), the sister links generator
  (`dist/src/links/`) and the family footer (`FamilyFooter.astro`, marked experimental in the kit).
  The kit's link rules treat Asylum Stats as an isolated tier: neither linked to nor linked from
  other sites' page content, with the family footer as the one exception.

### For kit 0.9.1 (found while adopting 0.9.0)

- **Chart text on Linux.** `wrap()` in `src/charts/canvas.ts` wraps to the full plot width by the
  font's advance widths. Chromium on Linux hints SVG text and rounds each glyph to a whole pixel,
  so a line can draw wider than measured: in CI the rate map's 14 px description line drew 641 px
  wide where the font gives 625, and ended 3 px past its 640 unit drawing; 13 px lines drew narrower. Minimal case: one
  `<text font-size="14">` of that line in a 640 unit SVG, Linux Chromium, default
  `text-rendering`. The site sets `text-rendering: geometricPrecision` on `svg.ek-chart text`
  (`src/styles/illegal-working.css`), which draws the font's own widths on every platform; the kit
  should carry that rule in `kit.css` or wrap short of the full width.
- Wrap long labels in the phone drawing of a horizontal ZeroBar (the sector chart is drawn once).
- Draw a map's geometry once across the two drawings (`/illegal-working/` carries it twice).
- Carry `src/marks` in the `site-header` part (`tsconfig.json` excludes `src/header` meanwhile).
- A supported way for a site to leave a sister out of the family block.
- League class names that cannot clash with a site's own (`.lt`, `.lt-controls`, `.lt-bar`).
