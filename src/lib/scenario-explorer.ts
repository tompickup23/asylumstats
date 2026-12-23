/**
 * The projection scenario explorer on place pages is switched off.
 *
 * Its data, src/data/live/scenario-summaries.json, dates from April 2026 and the model that
 * preceded v8.1, while the projection shown beside it is v8.1. On 23 December 2026 the v8.1
 * 2051 White British figure lay outside the explorer's range in 208 of the 296 areas that
 * had one, so the page gave two answers that could not both hold.
 *
 * To bring it back: the scenario file must come from the same model version as
 * src/data/live/ethnic-projections.json, synced from UK Demographics and not run here, and
 * each area's range must contain that file's 2051 figure. tests/scenario-explorer.test.ts
 * fails if the flag is turned on before the second of those is true.
 */
export const SHOW_SCENARIO_EXPLORER: boolean = false;
