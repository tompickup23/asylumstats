/**
 * The datasets whose file under src/data/live/ is a build artefact: generated from a
 * committed mart by scripts/build/sync-live.mjs and gitignored. Shared with
 * scripts/audit/figure-changes.mjs, which has to read these from the mart because the
 * live copy is not in git to compare against.
 */

/** mart path (relative to data/marts) -> live filename. */
export const SYNCED = {
  "uk_routes/local-route-latest.json": "local-route-latest.json",
  "uk_routes/local-route-releases.json": "local-route-releases.json",
  "uk_routes/regional-support-history.json": "regional-support-history.json",
  "uk_routes/regional-la-notes.json": "regional-la-notes.json",
  // Renamed on the way through: the mart is national-route-dashboard, the site has
  // always imported it as route-dashboard.
  "uk_routes/national-route-dashboard.json": "route-dashboard.json",
  // Small boat arrivals by recorded nationality and quarter (IER_D01), from the same transform.
  "uk_routes/small-boat-nationalities.json": "small-boat-nationalities.json",
  // The asylum system by nationality, built by transform-nationalities.mjs after routes. Its own
  // directory, because transform-routes empties data/marts/uk_routes/ on every run.
  "nationalities/asylum-nationalities.json": "asylum-nationalities.json",
  "moj_tribunals/tribunal-appeals.json": "tribunal-appeals.json",
  "money_ledger/money-ledger.json": "money-ledger.json",
  "hotel_entities/hotel-entity-ledger.json": "hotel-entity-ledger.json",
  "hotel_entities/hotel-area-sightings.json": "hotel-area-sightings.json",
  "hotel_entities/hotel-archive-queue.json": "hotel-archive-queue.json",
  "small_boats/small-boats.json": "small-boats.json",
  "border_security/border-security.json": "border-security.json",
  "mhclg_homelessness/housing-pressure.json": "housing-pressure.json",
  "ho_spend/ho-asylum-entities.json": "ho-asylum-entities.json",
  "ho_spend/ho-asylum-by-year.json": "ho-asylum-by-year.json",
  "ho_spend/asylum-cost-reconciliation.json": "asylum-cost-reconciliation.json",
  // Home Office grant lines by scheme reference, built by the same transform (ingest:hospend).
  "ho_spend/ho-grant-lines.json": "ho-grant-lines.json",
  // Built by transform-area-comparisons.mjs after routes. Its own directory, because
  // transform-routes empties data/marts/uk_routes/ on every run.
  "area_comparisons/area-comparisons.json": "area-comparisons.json",
  "home_office_rio/rio-employment.json": "rio-employment.json",
  "home_office_enforcement/illegal-working-enforcement.json": "illegal-working-enforcement.json",
  // Foreign national offenders living in the community (FNO_08a, FNO_08): one chart on /routes/.
  "home_office_enforcement/fno-community.json": "fno-community.json",
  // Built by hand from the Cabinet Office grants registers (npm run ingest:grantsregister).
  "grants_register/council-grants.json": "council-grants.json",
  // Built by hand from MHCLG and Department for Education returns (npm run ingest:councilreturns).
  "council_returns/council-returns.json": "council-returns.json"
};
