/**
 * The league table's parts loaded on first use: your place's strip and standing, compare, copy
 * link, share, the CSV of the view and the forgiving search. league.client.ts fetches this file
 * when the reader reaches the controls, pins a place (or the address or storage holds one),
 * ticks compare (or the address holds a comparison) or a search matches nothing. The pin
 * itself, its estate:place event, the address and storage are the core's, and work at once.
 */
import { type Ctx, type Row } from "./league.client.js";
/** "Burnley is 250th of 331 councils on average food hygiene rating, level with one other." */
export declare function standing(c: Ctx, r: Row): string;
/** The pinned place with the places either side of it on the shown measure. */
export declare function pinPaint(c: Ctx): void;
/** One slip forgiven in a word of four letters or more, so "burnly" still finds Burnley. */
export declare const near: (w: string, s: string) => boolean;
export declare function cmpPaint(c: Ctx): void;
/** No row shown: say what was asked for, and offer the way back. */
export declare function empty(c: Ctx, clear: () => void): void;
export declare function link(c: Ctx): Promise<void>;
export declare function share(c: Ctx): void;
export declare function csv(c: Ctx): void;
