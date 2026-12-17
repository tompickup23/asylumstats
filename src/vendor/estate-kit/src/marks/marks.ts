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

const W = `fill="#ffffff"`;
const W2 = `fill="#ffffff" fill-opacity="0.62"`;
const house = `<path d="M14 50V28L32 16l18 12v22H38V36H26v14z" ${W}/>`;

/** Keyed by the family register's site keys; the family test holds the two key lists together. */
export const SITE_MARKS = {
  ukplaces: {
    deep: "#17201d",
    glyph: `<rect x="13" y="13" width="16" height="16" rx="3" fill="#f8ece1"/><rect x="35" y="13" width="16" height="16" rx="3" fill="#9b4f25"/><rect x="13" y="35" width="16" height="16" rx="3" fill="#9b4f25"/><rect x="35" y="35" width="16" height="16" rx="3" fill="#f8ece1"/><circle cx="32" cy="32" r="5.5" fill="#e8af7e"/>`
  },
  ukdemographics: {
    deep: "#4338ca",
    glyph: ([[24.5, 11, 6, W], [33.5, 11, 5, W2], [20.5, 20, 10, W], [33.5, 20, 9, W2], [16.5, 29, 14, W], [33.5, 29, 13, W2], [12.5, 38, 18, W], [33.5, 38, 17, W2], [9.5, 47, 21, W], [33.5, 47, 20, W2]] as const)
      .map(([x, y, w, f]) => `<rect x="${x}" y="${y}" width="${w}" height="6.5" rx="1.2" ${f}/>`).join("")
  },
  ukelections: {
    deep: "#6b5334",
    glyph: `<rect x="14" y="10" width="36" height="44" rx="5" ${W}/><path d="M24 25l16 16M40 25L24 41" stroke="#6b5334" stroke-width="6.5" stroke-linecap="round" fill="none"/>`
  },
  ukcouncils: {
    deep: "#245b87", glyph: house
  },
  ukcounciltax: {
    deep: "#0d6648",
    glyph: house
  },
  aidoge: {
    deep: "#1c6e8a",
    glyph: `<rect x="12" y="34" width="8" height="18" rx="2" ${W}/><rect x="26" y="24" width="8" height="28" rx="2" ${W}/><rect x="40" y="14" width="8" height="38" rx="2" ${W}/>`
  },
  asylumstats: {
    deep: "#2f5773",
    glyph: `<rect x="17" y="14" width="13" height="36" rx="2" ${W}/><rect x="34" y="27" width="13" height="23" rx="2" ${W2}/>`
  },
  ukfoodhygiene: {
    deep: "#1f5c4a",
    glyph: `<path d="M12 48V40h8v-6h8v-6h8v-6h8v-6h8v32z" ${W}/>`
  },
  ukschoolholidaydates: {
    deep: "#8a5a10",
    glyph: `<rect x="10" y="12" width="44" height="42" rx="6" ${W}/><path d="M10 18a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v6H10z" ${W2}/>` +
      ([[16, 30], [27.5, 30], [39, 30], [16, 41], [39, 41]] as const).map(([x, y]) => `<rect x="${x}" y="${y}" width="9" height="8" rx="1.5" fill="#8a5a10"/>`).join("") +
      `<rect x="27.5" y="41" width="9" height="8" rx="1.5" fill="#8a5a10" fill-opacity="0.45"/>`
  }
} as const satisfies Record<string, SiteMark>;
