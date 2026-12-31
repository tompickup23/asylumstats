/**
 * The estate ground, mark and fonts every Open Graph and share card draws with. Shared by
 * the link-preview cards (endpoint.ts) and the share cards (share-card.ts) so the two
 * cannot drift apart. Values from briefings/uk-network-brand/BRAND-SYSTEM-2026-08-23.md
 * and the dark token block in src/styles/global.css.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const COLORS = {
  ground: "#0f1317",
  accent: "#82abcb",
  /** The mark's second column: bars that are not the leader. */
  accentDeep: "#5b86a6",
  text: "#f4f6f7",
  muted: "#98a3ac",
  /** --border in the dark theme. */
  rule: "#2a3138",
  alert: "#e8b661",
  critical: "#e8897c",
  resolved: "#7fc9a8"
};

// The mark, as a data URI because Satori takes SVG through an img rather than as elements.
// Same two columns as the site header and the favicon, drawn on the same 64 unit grid.
const MARK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">' +
  '<rect x="17" y="14" width="13" height="36" rx="2" fill="#82abcb"/>' +
  '<rect x="34" y="27" width="13" height="23" rx="2" fill="#5b86a6"/></svg>';
export const MARK_URI = `data:image/svg+xml;base64,${Buffer.from(MARK_SVG).toString("base64")}`;

// Source Serif 4 for display, Source Sans 3 for everything else, matching the site.
// woff rather than woff2: Satori reads ttf, otf and woff, and silently falls back on
// woff2, which would render these cards in a font nobody chose.
let fonts: { name: string; data: ArrayBuffer; weight: 400 | 600; style: "normal" }[] | null = null;

function loadFont(fontFile: string): ArrayBuffer {
  return readFileSync(join(process.cwd(), "src", "assets", "fonts", fontFile)).buffer as ArrayBuffer;
}

export function cardFonts() {
  fonts ??= [
    { name: "Source Sans 3", data: loadFont("SourceSans3-Regular.woff"), weight: 400, style: "normal" },
    { name: "Source Sans 3", data: loadFont("SourceSans3-SemiBold.woff"), weight: 600, style: "normal" },
    { name: "Source Serif 4", data: loadFont("SourceSerif4-SemiBold.woff"), weight: 600, style: "normal" }
  ];
  return fonts;
}
