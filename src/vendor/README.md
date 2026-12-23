# Vendored code

## Estate Kit (`estate-kit/`)

Tom's private design kit, copied in at one tag because CI cannot reach a private repository.
`estate-kit/VERSION` names the tag, the commit and a sha256 for every file.

- **Tag:** v0.9.2 (commit 58ed2fc, 18 December 2026), parts `charts,tokens,family,league,site-header`, site key `asylumstats`. The `base`
  layer is left out on purpose: its type and motion rules risk the layout shift fixed in
  November 2026.
- **Guard:** `npm run verify:vendor` runs `estate-kit/verify-vendor.mjs`. It also runs in the
  `pretest` and `prebuild` hooks and as its own step in `deploy.yml`, so a hand edit to the copy
  fails tests, the build and the deploy. Never edit the copy: change the kit and vendor again.
- **Refresh:** the local kit checkout may sit on a branch, and the command refuses an untagged
  commit, so vendor from a clean clone at the tag:

  ```bash
  git clone ~/estate-kit /tmp/ek && cd /tmp/ek && git checkout v0.9.2 && npm ci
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

### Found adopting 0.9.0, fixed in 0.9.1

- Chart text on Linux: the kit now sizes text by the font's advances x 1.03 + 0.2 em where a
  browser sets it, so the site's `text-rendering: geometricPrecision` rule is gone; `npm run
  test:kit` passes on the Linux CI runner without it.
- Long labels wrap in the phone drawing, so the sector chart on `/illegal-working/` is drawn as
  the pair again; `tests/kit-charts.spec.ts` holds every chart to the pair.
- A map writes each shape once (`<use data-ek-area>` inside `a.ek-area-link`): the rate map
  costs about 9 KB gzip over one drawing, not 150 KB.
- The `site-header` part carries `src/marks`, so `tsconfig.json` no longer excludes `src/header`.
- The family block takes `exclude`; the site uses it for the one sister it leaves out (`site-frame.json`, Critical Rule 3).
- League classes are `ek-lt-*`, so they no longer clash with the site's own `.lt`.
