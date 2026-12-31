# Vendored code

## Estate Kit (`estate-kit/`)

Tom's private design kit, copied in at one tag because CI cannot reach a private repository.
`estate-kit/VERSION` names the tag, the commit and a sha256 for every file.

- **Tag:** v0.10.1 (commit 914a335, 19 December 2026), parts `charts,tokens,family,league,site-header`, site key `asylumstats`. The `base`
  layer is left out on purpose: its type and motion rules risk the layout shift fixed in
  November 2026.
- **Guard:** `npm run verify:vendor` runs `estate-kit/verify-vendor.mjs`. It also runs in the
  `pretest` and `prebuild` hooks and as its own step in `deploy.yml`, so a hand edit to the copy
  fails tests, the build and the deploy. Never edit the copy: change the kit and vendor again.
- **Refresh:** the local kit checkout may sit on a branch, and the command refuses an untagged
  commit, so vendor from a clean clone at the tag:

  ```bash
  git clone ~/estate-kit /tmp/ek && cd /tmp/ek && git checkout v0.10.1 && npm ci
  npm run vendor -- <this repo>/src/vendor/estate-kit --parts charts,tokens,family,league,site-header --site asylumstats
  ```

  Then match the runtime packages in `package.json` (`@observablehq/plot`, `d3-geo`, `jsdom`,
  `@resvg/resvg-js`) to the kit's own `package.json` at that tag, and run `npm test`.
- **Rule:** new charts use kit forms (`estate-kit/src/components/*.astro`, or the functions in
  `estate-kit/dist/src/index.js`). Do not write a new chart component of the site's own. The
  existing ones stay until each is replaced on purpose; "Where the kit is used" below says which
  are left and why.
- **Styles:** no kit component imports `estate-kit/src/components/kit.css`, so a page that uses
  one must import it itself. Without it each chart keeps its drawn width (600px) and overflows a
  narrow column; with it the charts scale to their container. `src/styles/kit-forms.css` does
  this for the main pages, as `boat-nationalities.css`, `illegal-working.css` and
  `convictions.css` do for their sections. `global.css` defines the `--space-*` names and
  `--text-xs`, `--text-sm` and `--text-md` (added with the 0.9.0 header); `--text-base` and
  `--text-2xl`, which only the stat tile reads, are set on each section's own container.
- **Not yet applied:** the colour block in `src/styles/global.css` is the August 2026 block: the
  kit's four series colours differ from the site's, so a kit chart is checked against the kit's
  palette and painted with the site's. The map ramp (`--map-1` to `--map-7`, `--map-na`) is
  copied in below that block, and `tests/estate-kit-forms.test.ts` holds it to the vendored
  file, so copy it again if a new tag changes it. The kit's figure check
  (`scripts/check-figures.mjs`) is not in the build.
- **Proof:** `tests/estate-kit-forms.test.ts` (string functions) and
  `tests/astro/estate-kit-components.test.ts` (the Astro wrappers, in the `astro` vitest project).
- **In use:** the site header (`SiteHeader.astro`), the family footer (`FamilyFooter.astro`, in
  `BaseLayout.astro`), `LeagueTable`, `ChartFigure`, `Line`, `ZeroBar`, `RankedBars`, `StatTile`,
  `AreaMap` and, from 31 December 2026, `PositionStrip`.
- **Not used here yet:** `LocatorMap`, `HexMap`, `Waffle`, `SummaryRow`, `ScoreCard`,
  `DatedTimeline`, `ChartActions`, class paint (`paint.css`, for pages served with
  `style-src 'self'`), the sister links generator (`dist/src/links/`), the kit's share cards and
  `scripts/snapshot.mjs`. The kit's link rules treat Asylum Stats as an isolated tier: neither
  linked to nor linked from other sites' page content, with the family footer as the one exception.

### Where the kit is used on the main pages (31 December 2026)

- **Place pages:** the quarterly support series is a kit `Line` (`src/components/kit/LineCard.astro`,
  a card that draws nothing itself) and the three national strips are kit `PositionStrip`, each
  drawn once (`drawing="phone"`): a strip's card is never wide enough for the desk drawing and
  the pair would add about 14 KB a page. Figure records: `src/lib/place-kit.ts`.
- **`/compare/`:** the compare places' series are one `Line` of up to four series.
- **`/routes/`:** nine national series are `Line`, with the sheet each is read from in its source
  line (`src/lib/routes-kit.ts`). A series with one point is never drawn as a chart.
- **Kept, and why** (each is a line for the kit's issue list):
  - `TrendChart` on `/routes/` (three Border Security Command charts, two annual route charts) and
    on `/explained/`: the sources are web pages with no table or page number, which a figure
    record requires; annual periods ("Year ending September 2026") need a category axis, which
    prints every label; and the small boats explainer draws a dashed comparison with a last
    point marker.
  - Event markers: `Line` has none, so the four national events the old place chart drew on the
    line are named in a sentence beside it.
  - `BenchmarkStrip` on `/compare/`: twelve `PositionStrip` there cost 58 KB as single drawings
    (115 KB as pairs) against 14 KB, because every strip carries its own method lines, source
    line and table. A row of strips for one class sharing those would fix it.
  - `CostTopChart`: `RankedBars` draws the same ten rows at 19.5 KB against 5.6 KB.
  - `TrueCostCategoryChart`: bars coloured by basis with a key, a range line on each bar and a
    five column table. `RankedBars` has one colour, one value and no range, and four bases in
    one colour would read as one series, which the basis rule forbids.
  - `NationalGrantRates` and `RegionAuthorityList`: rows that link, and two or three values a
    row. `RankedBars` rows carry one figure and no link, and its title check refuses "highest".
  - `ProportionGrid`: the share is a ratio of two sources on two bases, and a figure record
    holds one source; `Waffle` also refuses a number in the key for the empty squares.
  - The `.stat-tile` rows and the `HousingPressure` tiles: `StatTile` prints a full source line
    under every tile and takes no attributes for the value (place tiles carry the figure
    manifest's); `SummaryRow` and `StatTile` refuse a date or a unit line in the perspective
    clause, print "Unknown" where the publisher gives a reason, and several tiles are the
    site's own counts or ranks with no single table.
  - `LocatorMap` on place pages: 10 to 26 KB a page from the May 2026 BSC boundaries (Birmingham
    25.7 KB), six island councils have no neighbour, and no published list of neighbours is held.
  - `ProjectionChart` waits for `observedUntil` in 0.10.2; `ScenarioSelector`,
    `EthnicityTimeline`, `ShiftShareChart` and `RegionTileMap` have no kit form.

### Adopting 0.10.1 (23 December 2026)

- The rate map on `/illegal-working/` draws on the British National Grid and the page surface.
  `IwRateMap.astro` uses `ChartFigure`, so it loads `map.css` and `map.client.ts` itself: the map
  is one tab stop with arrow keys, and a click pins a council and shows a link to its page.
- Not used here yet: the `boundaries` part, HexMap, the London `inset`, natural breaks and plain
  locator maps on place pages (tried on 31 December 2026 and left out: see above).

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
