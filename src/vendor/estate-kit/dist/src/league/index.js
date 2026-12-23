/**
 * The league part: one ranked table per dataset, its scopes, the words around it and its
 * share images. Pure: no file or network access. PNG rendering lives in the CLI
 * (estate-kit-league) and @tompickup23/estate-kit/output/png.
 */
export * from "./types.js";
export { num, column, measures, nullText, byName, placings, rankedCount, inOrder, movement, firstPlaces, assertLeague, leagueWarnings } from "./rank.js";
export { show, spoken, placesFor, fitPlaces, withUnit, rankText, ordinal, countWord, count, longDate, slug, fold, MINUS, roundStep, rangeOf, withRanges, scaleEnd } from "./format.js";
export { scopesFor, scopePlacings, withArticle } from "./scopes.js";
export { extreme, orderWords, unitIn, leagueTitle, firstTitle, firstLine, standing, standingSentence, movementWords, leagueDescription, DESCRIPTION_MAX, sourceLine, valueWords } from "./words.js";
export { hasSiteMark, siteMark, siteMarkGroup } from "./mark.js";
export { leagueHtml, standingFor } from "./html.js";
export { leagueCard, leagueCardErrors, fitLine, cardName, FORMATS, LEAGUE_FORMATS, LEAGUE_TEMPLATES } from "./cards.js";
export { leaguePages, leaguePageHtml, imageWords, imageLinks, DEFAULT_IMAGES } from "./pages.js";
