/**
 * The site header part's one entry (@tompickup23/estate-kit/site-header). Experimental, opt in
 * when vendoring (--parts site-header). It imports nothing that names the publisher.
 */
export { bare, crumbsHtml, currentSection, doorDialogHtml, headerCrumbs, headerHtml, headerMark, headerProblems, HeaderConfigError, validateHeader, type HeaderOptions } from "./header.ts";
export type { Crumb, DoorPostcode, HeaderConfig, HeaderDoor, MenuLink, MenuSection } from "./types.ts";
export { entriesOf, fold, isPage, placeCode, placeFor, postcode, quality, rank, type DoorEntry, type DoorIndex } from "./door.ts";
