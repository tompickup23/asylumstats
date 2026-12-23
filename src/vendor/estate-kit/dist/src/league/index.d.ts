/**
 * The league part: one ranked table per dataset, its scopes, the words around it and its
 * share images. Pure: no file or network access. PNG rendering lives in the CLI
 * (estate-kit-league) and @tompickup23/estate-kit/output/png.
 */
export * from "./types.js";
export { num, column, measures, nullText, byName, placings, rankedCount, inOrder, movement, firstPlaces, assertLeague, leagueWarnings } from "./rank.js";
export { show, spoken, placesFor, fitPlaces, withUnit, rankText, ordinal, countWord, count, longDate, slug, fold, MINUS, roundStep, rangeOf, withRanges, scaleEnd } from "./format.js";
export { scopesFor, scopePlacings, withArticle, type Scope, type ScopeDecl } from "./scopes.js";
export { extreme, orderWords, unitIn, leagueTitle, firstTitle, firstLine, standing, standingSentence, movementWords, leagueDescription, DESCRIPTION_MAX, sourceLine, valueWords } from "./words.js";
export { hasSiteMark, siteMark, siteMarkGroup } from "./mark.js";
export { leagueHtml, standingFor, type LeagueHtmlOptions, type ScopeLink } from "./html.js";
export { leagueCard, leagueCardErrors, fitLine, cardName, FORMATS, LEAGUE_FORMATS, LEAGUE_TEMPLATES, type LeagueCard, type CardRequest, type LeagueFormat, type LeagueTemplate, type CardTheme } from "./cards.js";
export { leaguePages, leaguePageHtml, imageWords, imageLinks, DEFAULT_IMAGES, type LeaguePage, type LeagueImage, type LeagueImageRule, type LeaguePagesOptions, type SkippedImage } from "./pages.js";
