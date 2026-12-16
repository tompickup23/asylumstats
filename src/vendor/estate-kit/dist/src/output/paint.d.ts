/** The properties a chart paints from a token. "color" feeds currentColor in Line's axes. */
export declare const PAINT_PROPS: readonly ["fill", "stroke", "color"];
/** Every token any palette holds: sites, skins and desks, in both themes. */
export declare function paintTokens(): string[];
/** The sheet's text, one rule a line. */
export declare function paintCss(): string;
