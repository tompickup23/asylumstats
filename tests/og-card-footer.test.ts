import { describe, expect, it } from "vitest";
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";

/**
 * Every share card ends with a footer: an accent rule, the site address and a tagline.
 *
 * Written on 12 December 2026. Satori 0.63 sizes boxes content-box by default, so the
 * card's padding was added to its canvas size, the layout grew to 1340 by 750 and the
 * footer was placed below the visible edge. Every card on the live site lost its footer
 * from the 3 November 2026 dependency update until this was noticed by eye. Nothing
 * failed, because no test looked at the picture.
 *
 * This reads the built PNGs and looks for the footer rule: a row in the lower part of
 * the card where the accent colour runs most of the width.
 */
const OG = resolve(import.meta.dirname ?? __dirname, "../dist/og");
const ACCENT = [0x82, 0xab, 0xcb];
const TOLERANCE = 10;

function firstPng(dir: string): string | undefined {
  if (!existsSync(dir)) return undefined;
  const name = readdirSync(dir).filter((entry) => entry.endsWith(".png")).sort()[0];
  return name ? join(dir, name) : undefined;
}

/** The longest run of accent-coloured pixels on any row in the lower 30% of the card. */
async function widestAccentRow(file: string) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let widest = 0;
  for (let y = Math.floor(info.height * 0.7); y < info.height; y += 1) {
    let count = 0;
    for (let x = 0; x < info.width; x += 1) {
      const i = (y * info.width + x) * info.channels;
      if (ACCENT.every((channel, c) => Math.abs(data[i + c] - channel) <= TOLERANCE)) count += 1;
    }
    widest = Math.max(widest, count);
  }
  return { widest, width: info.width, height: info.height };
}

const cards = [
  { name: "Open Graph", file: firstPng(OG), width: 1200, height: 630 },
  { name: "Open Graph, place", file: firstPng(join(OG, "places")), width: 1200, height: 630 },
  { name: "square", file: firstPng(join(OG, "square", "findings")), width: 1080, height: 1080 },
  { name: "story", file: firstPng(join(OG, "story", "findings")), width: 1080, height: 1920 }
];

describe.skipIf(!cards.every((card) => card.file))("Share card footer in the built site", () => {
  for (const card of cards) {
    it(`${card.name} card is the stated size and shows its footer rule`, async () => {
      const found = await widestAccentRow(card.file!);
      expect(found.width).toBe(card.width);
      expect(found.height).toBe(card.height);
      expect(
        found.widest,
        `${card.file}: no accent rule across the lower part of the card, so the footer is not drawn`
      ).toBeGreaterThan(card.width * 0.6);
    });
  }
});
