// The Estate Kit. Tokens, the figure record, the charts and the output templates.
export * from "./figures/figures.js";
export { tokens, palette, partyColour, partyKey, partyName, SITE_KEYS, VERSION } from "../generated/tokens.js";
export { printSheet, PRINT_KEYS } from "../generated/tokens.js";
export { skin, skinPalette, deskPalette, SKIN_KEYS, DESK_KEYS } from "../generated/tokens.js";
export { mapRamp, MAP_RAMPS } from "../generated/tokens.js";
export { gatePalettes, hexPalette } from "./charts/canvas.js";
export { zeroBar } from "./charts/zeroBar.js";
export { line } from "./charts/line.js";
export { waffle, squaresFor, squareClass, WAFFLE_PAINTS, WAFFLE_MAX_PARTS } from "./charts/waffle.js";
export { billAnatomy } from "./charts/billAnatomy.js";
export { positionStrip, percentile, stripStats, SCALE_LABELS, MIN_CLASS } from "./charts/positionStrip.js";
export { hemicycle } from "./charts/hemicycle.js";
export { locatorMap, rampFor, rampSite } from "./charts/locatorMap.js";
export { statTile, statTileParts, scoreCard } from "./charts/statTile.js";
export { fillSlots, paired, tableCsv, isInline } from "./charts/frame.js";
export { csvLinkHtml, csvDataUri, csvName, chartCsvFile, CSV_INLINE_LIMIT } from "./output/csv.js";
export { TEMPLATES, TEMPLATE_KEYS, CARD_KEYS, DRAWING_KEYS } from "./output/templates.js";
export { hasMark, markSvg } from "./output/marks.js";
export { chartActionsHtml, chartPngNames } from "./output/actions.js";
// The card package renders PNG through resvg, so it is its own entry: @tompickup23/estate-kit/card.
// The estate's place contract (0.8.0): one storage key and the estate:place and estate:view events (docs/PLACE.md).
export { PLACE_KEY, PLACE_EVENT, VIEW_EVENT, recallPlace, rememberPlace } from "./components/place.js";
export { assertGates, gateErrors, DASHES } from "./qa/gates.js";
export { contrast, seenDistance, VISIONS } from "./qa/colour.js";
export { linkedSource, shortSourceText, shortSourceHtml, sourceEntryHtml, sourceLinesHtml } from "./figures/sources.js";
export { checkSources, sourceErrors } from "./qa/sources.js";
export { checkNames, nameErrors } from "./qa/names.js";
export { summaryRowTiles, summaryRowHtml } from "./charts/summaryRow.js";
export { linear, zeroDomain, zeroScale, bands, barPath, openBar, polylineObstacles, overlaps, firstClear, stackRows, spread, annotate, measure, zeroLine } from "./charts/grammar/index.js";
// The maps grammar (0.10.0): British National Grid, TopoJSON from the boundary registry, natural breaks.
export { topoFeatures, isGrid, bbox, shift, fisherBreaks, readableBreaks, classify, rampSteps } from "./charts/grammar/geo.js";
export { rankedBars } from "./charts/rankedBars.js";
export { areaMap, SHETLAND } from "./charts/areaMap.js";
// The hex cartogram (0.10.0): Open Innovations layouts, values or a forecast with a too close to call class.
export { hexMap } from "./charts/hexMap.js";
export { hexCentres, relativePath } from "./charts/grammar/geo.js";
export { datedTimeline, timelineProblems, isoDay, longDate, TENSE_WORDS } from "./charts/datedTimeline.js";
export { defineMapIndicators, mapClass, colourFor } from "./charts/mapIndicators.js";
export { thumb } from "./charts/thumbs.js";
export { paintCss, paintTokens, PAINT_PROPS } from "./output/paint.js";
export { classPaint, paintClass, mergeClasses } from "./charts/canvas.js";
// The family footer and the sister links are not exported here. They name the publisher, so
// they are opt in vendor parts (--parts family, --parts links) and a site that does not ask
// for them must still load this index. Import them from @tompickup23/estate-kit/family and
// @tompickup23/estate-kit/links, which carry the same names.
