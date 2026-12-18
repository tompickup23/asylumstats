/**
 * The site marks: each family site's tile (its deep accent) and white glyph on the 64 unit grid.
 * Moved out of the family register in 0.8.0 so a part that draws a mark (the league lockup, and the
 * site header in 0.9.0) does not import the register, which names the publisher. The register
 * takes its `deep` and `glyph` from here; the drawings and their sources are unchanged
 * (src/family/registry.ts lists where each was read).
 */
export interface SiteMark {
    /** The tile: the site's deep accent. */
    deep: string;
    /** The glyph, on the 64 unit grid, drawn over the tile. */
    glyph: string;
}
/** Keyed by the family register's site keys; the family test holds the two key lists together. */
export declare const SITE_MARKS: {
    readonly ukplaces: {
        readonly deep: "#17201d";
        readonly glyph: "<rect x=\"13\" y=\"13\" width=\"16\" height=\"16\" rx=\"3\" fill=\"#f8ece1\"/><rect x=\"35\" y=\"13\" width=\"16\" height=\"16\" rx=\"3\" fill=\"#9b4f25\"/><rect x=\"13\" y=\"35\" width=\"16\" height=\"16\" rx=\"3\" fill=\"#9b4f25\"/><rect x=\"35\" y=\"35\" width=\"16\" height=\"16\" rx=\"3\" fill=\"#f8ece1\"/><circle cx=\"32\" cy=\"32\" r=\"5.5\" fill=\"#e8af7e\"/>";
    };
    readonly ukdemographics: {
        readonly deep: "#4338ca";
        readonly glyph: string;
    };
    readonly ukelections: {
        readonly deep: "#6b5334";
        readonly glyph: "<rect x=\"14\" y=\"10\" width=\"36\" height=\"44\" rx=\"5\" fill=\"#ffffff\"/><path d=\"M24 25l16 16M40 25L24 41\" stroke=\"#6b5334\" stroke-width=\"6.5\" stroke-linecap=\"round\" fill=\"none\"/>";
    };
    readonly ukcouncils: {
        readonly deep: "#245b87";
        readonly glyph: "<path d=\"M14 50V28L32 16l18 12v22H38V36H26v14z\" fill=\"#ffffff\"/>";
    };
    readonly ukcounciltax: {
        readonly deep: "#0d6648";
        readonly glyph: "<path d=\"M14 50V28L32 16l18 12v22H38V36H26v14z\" fill=\"#ffffff\"/>";
    };
    readonly aidoge: {
        readonly deep: "#1c6e8a";
        readonly glyph: "<rect x=\"12\" y=\"34\" width=\"8\" height=\"18\" rx=\"2\" fill=\"#ffffff\"/><rect x=\"26\" y=\"24\" width=\"8\" height=\"28\" rx=\"2\" fill=\"#ffffff\"/><rect x=\"40\" y=\"14\" width=\"8\" height=\"38\" rx=\"2\" fill=\"#ffffff\"/>";
    };
    readonly asylumstats: {
        readonly deep: "#2f5773";
        readonly glyph: "<rect x=\"17\" y=\"14\" width=\"13\" height=\"36\" rx=\"2\" fill=\"#ffffff\"/><rect x=\"34\" y=\"27\" width=\"13\" height=\"23\" rx=\"2\" fill=\"#ffffff\" fill-opacity=\"0.62\"/>";
    };
    readonly ukfoodhygiene: {
        readonly deep: "#1f5c4a";
        readonly glyph: "<path d=\"M12 48V40h8v-6h8v-6h8v-6h8v-6h8v32z\" fill=\"#ffffff\"/>";
    };
    readonly ukschoolholidaydates: {
        readonly deep: "#8a5a10";
        readonly glyph: string;
    };
};
