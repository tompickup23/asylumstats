/**
 * Superseded on 31 December 2026.
 *
 * This script opened data/raw/uk_routes/immigration-detention-datasets-mar-2026.xlsx by name, so
 * it could not move to a later edition, and it had no npm entry. src/data/live/detention.json is
 * now written by scripts/transform/transform-nationalities.mjs (scripts/lib/detention-summary.mjs)
 * from whichever detention workbook fetch-routes.mjs fetched, in the same shape.
 *
 * Kept as a signpost; nothing calls it.
 */
console.error('transform-detention.mjs is superseded. Run "npm run transform:nationalities": it writes src/data/live/detention.json.');
process.exit(1);
