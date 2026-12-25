import rawProjections from "../data/live/ethnic-projections.json";
import validation from "../data/live/out-of-sample-validation.json";
import censusManifest from "../../data/raw/manifests/census_ethnic_groups.json";
import { crossingDecade, type CrossingDecade } from "./crossing";
import { plausibleThrough } from "./projection-plausibility";
import { AREA_CODE_ALIASES, publisherAreaCode } from "./area-codes";

export interface EthnicGroup {
  white_british: number;
  white_other: number;
  asian: number;
  black: number;
  mixed: number;
  other: number;
}

export interface EthnicSnapshot {
  /**
   * Census 2021 TS021 shares as published. Model v8.1 writes `groups` from its own
   * base (the ONS custom dataset, with 16 bases fitted to other tables), which differs
   * from TS021 by up to 0.09 points; a Census 2021 figure on a page reads TS021, through
   * census2021Shares(), which rounds nothing.
   */
  census_groups?: EthnicGroup;
  year: number;
  total_population: number;
  groups: EthnicGroup;
  groups_absolute?: Record<string, number>;
}

export interface EthnicThreshold {
  label: string;
  year: number;
  confidence: "high" | "medium" | "low";
}

export interface ReligionData {
  [key: string]: number;
}

export interface NativityData {
  ukBornPct: number;
  foreignBornPct: number;
}

export interface StochasticBand {
  wbi: { p2_5: number; p10: number; median: number; p90: number; p97_5: number };
}

export interface ShiftShareData {
  totalChangePp: number;
  nationalEffectPp: number;
  structuralEffectPp: number;
  localEffectPp: number;
  dominantDriver: string;
}

export interface EthGroupMetric {
  [ethnicity: string]: Record<string, number>;
}

export interface AreaEthnicProjection {
  areaName: string;
  baseline: EthnicSnapshot;
  current: EthnicSnapshot;
  annualChangePp: EthnicGroup;
  projections: Record<string, EthnicGroup>;
  thresholds: EthnicThreshold[];
  headlineStat: { value: string; trend: string } | null;
  // v6 additions
  religion?: Record<string, ReligionData>;
  nativity?: Record<string, NativityData>;
  stochastic?: Record<string, StochasticBand>;
  confidenceBand2051?: { median: number; ci80: [number, number]; ci95: [number, number] };
  shiftShare?: ShiftShareData;
  diversityIndex?: { entropy: number; diversityLevel: string; dissimilarity: number };
  englishProficiency?: { mainLanguageEnglishPct: number; notEnglishPct: number; cannotSpeakEnglishPct: number };
  migrationProfile?: { foreignBornPct: number; maturityLevel: string; implication: string };
  economicActivity?: EthGroupMetric;
  housingTenure?: EthGroupMetric;
  qualifications?: EthGroupMetric;
  health?: EthGroupMetric;
  smoothedProjections?: Record<string, EthnicGroup>;
  schoolEthnicity?: {
    year: string;
    totalPupils: number;
    groups: Record<string, number>;
    wbiGap: number;
    insight: string;
  };
  impactProjections?: {
    schoolDiversity: { currentMinorityPupilsPct: number; projectedMinorityPupils2041Pct: number; ealDemandGrowthPp: number; implication: string };
    housingDemand: { foreignBornGrowthPp: number; implication: string };
    interpreterDemand: { currentNonEnglishPct: number; implication: string };
  };
}

interface EthnicProjectionsData {
  source: string;
  methodology: string;
  lastUpdated: string;
  modelVersion?: string;
  areas: Record<string, AreaEthnicProjection>;
}

const data = rawProjections as unknown as EthnicProjectionsData;

/**
 * The model version of the synced projection file ("8.1"), as UK Demographics wrote it.
 * Pages print this rather than typing a version, so the next sync moves every label.
 */
export const PROJECTION_MODEL_VERSION: string = data.modelVersion ?? "unknown";

export function getEthnicProjection(areaCode: string): AreaEthnicProjection | null {
  return areaRecord(areaCode) ?? null;
}

export function getEthnicProjectionSource(): string {
  return data.source;
}

export function getEthnicProjectionMethodology(): string {
  return data.methodology;
}

/**
 * Religion (TS030) and country of birth (TS004) as Census 2021 counted them. The file also
 * holds both for 2031 to 2051. Those are not from the ethnic group model: they carry each
 * council's 2011 to 2021 change forward three times, with no ages, births or deaths, and in
 * 226 of 307 councils the 2051 share born abroad plus the projected White British share is
 * more than 100%. UK Demographics stopped showing them on 14 December 2026 and this site on
 * 25 December 2026, so these two return the Census year alone and no page can read the rest.
 */
export function getCensusReligion(areaCode: string): Record<string, number> | null {
  return (areaRecord(areaCode)?.religion?.["2021"] as Record<string, number> | undefined) ?? null;
}

export function getCensusBirthplace(areaCode: string): NativityData | null {
  return areaRecord(areaCode)?.nativity?.["2021"] ?? null;
}

export function getStochasticData(areaCode: string) {
  return areaRecord(areaCode)?.stochastic ?? null;
}

export function getShiftShareData(areaCode: string) {
  return areaRecord(areaCode)?.shiftShare ?? null;
}

export function getDiversityIndex(areaCode: string) {
  return areaRecord(areaCode)?.diversityIndex ?? null;
}

export function getEnglishProficiency(areaCode: string) {
  return areaRecord(areaCode)?.englishProficiency ?? null;
}

export function getSocioeconomicData(areaCode: string) {
  const area = areaRecord(areaCode);
  if (!area) return null;
  return {
    economicActivity: area.economicActivity ?? null,
    housingTenure: area.housingTenure ?? null,
    qualifications: area.qualifications ?? null,
    health: area.health ?? null
  };
}

/**
 * Areas with a White British majority at the 2021 Census whose published projection falls
 * below half by the cutoff year: the earliest decade first, then the lowest 2021 share.
 * Until 25 December 2026 this ordered them by the file's thresholds[], a single year read
 * off a straight line between projection years.
 */
export function getSignificantDemographicShifts(cutoffYear = 2061): Array<{
  areaCode: string;
  areaName: string;
  crossing: CrossingDecade;
  wb2021Pct: number;
  annualChangePp: number;
}> {
  return Object.entries(data.areas)
    .map(([areaCode, area]) => {
      const crossing = crossingDecade(area as unknown as Parameters<typeof crossingDecade>[0]);
      if (!crossing || crossing === "already" || crossing.to > cutoffYear) return null;
      return {
        areaCode,
        areaName: area.areaName,
        crossing,
        wb2021Pct: census2021Shares(area)!.white_british,
        annualChangePp: area.annualChangePp.white_british
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.crossing.to - b.crossing.to || a.wb2021Pct - b.wb2021Pct);
}

const SIX_GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"] as const;

/**
 * A council's six-group shares at Census 2021, in per cent and not rounded, worked from the
 * TS021 counts. The file also holds shares, already rounded to two places: rounding those a
 * second time prints 16 councils 0.1 points away from the published table, and rounding the
 * model base's shares does it to 41. Until 25 December 2026 place pages printed the latter.
 */
export function census2021Shares(area: { current?: EthnicSnapshot } | null | undefined): EthnicGroup | null {
  const now = area?.current;
  if (!now) return null;
  const counts = now.groups_absolute;
  const total = counts ? SIX_GROUPS.reduce((sum, group) => sum + (counts[group] ?? 0), 0) : 0;
  if (!counts || total <= 0) return now.census_groups ?? now.groups;
  return Object.fromEntries(SIX_GROUPS.map((group) => [group, (100 * (counts[group] ?? 0)) / total])) as unknown as EthnicGroup;
}

/**
 * Format projection data for a simple bar chart display.
 */
export function getEthnicCompositionTimeline(areaCode: string): Array<{
  year: string;
  groups: EthnicGroup;
  isProjection: boolean;
}> | null {
  const area = areaRecord(areaCode);
  if (!area) return null;

  const timeline = [
    { year: String(area.baseline.year), groups: area.baseline.groups, isProjection: false },
    // The Census 2021 point is TS021 as published, not the model base.
    { year: String(area.current.year), groups: census2021Shares(area)!, isProjection: false }
  ];

  for (const [year, groups] of Object.entries(area.projections)) {
    timeline.push({ year, groups, isProjection: true });
  }

  return timeline.sort((a, b) => Number(a.year) - Number(b.year));
}

/**
 * Home Office codes for authorities the projection file keys under another code.
 *
 * Barnsley and Sheffield are E08000016 and E08000019 in the projection file, as in
 * the ONS lookup and on ukdemographics.co.uk, but the Home Office published them as
 * E08000038 and E08000039 in the year ending June 2026 release, and this site's
 * place pages are built from that release. county-directory.ts translates the same
 * pair for county totals. Every per-area lookup below goes through projectionCode,
 * so a page keyed on either code finds the one record.
 */
export const PROJECTION_CODE_ALIASES: Readonly<Record<string, string>> = AREA_CODE_ALIASES;

/** The code the projection file holds for an authority given under either code. */
export function projectionCode(areaCode: string): string {
  return publisherAreaCode(areaCode);
}

function areaRecord(areaCode: string): AreaEthnicProjection | undefined {
  return data.areas[projectionCode(areaCode)];
}

/**
 * Codes that must never count as an authority of their own: the aliases above.
 *
 * Until October 2026 this site's copy of the projection file held Barnsley and
 * Sheffield twice, under both codes, so the raw key count was 320 where the model
 * covers 318 distinct authorities. Counting the raw keys double-counted about
 * 801,000 people and, on the 2051 threshold, counted Sheffield twice: the whole of
 * the difference between the 87 an undeduplicated count returned and the 86 this
 * site publishes. The file is now copied from UKD, which folds the aliases into one
 * record (scripts/sync/sync-from-ukd.mjs), so neither alias is a key; the filter
 * stays so that a copy that brings them back cannot double-count.
 */
export const RETIRED_AREA_CODES: ReadonlySet<string> = new Set(Object.keys(PROJECTION_CODE_ALIASES));

/** The distinct authorities the model covers, alias codes removed. */
export function distinctAreaCodes(): string[] {
  return Object.keys(data.areas).filter((code) => !RETIRED_AREA_CODES.has(code));
}

/**
 * White British share across the distinct authorities, weighted by their 2021
 * populations. 2021 reads the Census observation; earlier and later years read
 * the modelled series. Returns null when no area can supply the year.
 *
 * This reads the modelled series WITHOUT the plausibility guard, which is the
 * opposite of areasBelowFiftyBy below and is deliberate. The areas the guard
 * withholds are the fastest-diversifying ones, so dropping them from a national
 * aggregate biases it upward (under model v8.0, 55.06% became 56.21% at 2051). A count of areas
 * must not name an area on a withheld projection; a national total needs full
 * coverage. Say which is which wherever both appear.
 *
 * Note the denominator. Under model v8.0, 49 areas had no 2061 projection and they
 * were not a random 49, so a 2061 figure was not comparable with the earlier years.
 * Model v8.1 projects all 318 to 2061; `areas` still says how many were summed, and
 * a page printing two years side by side compares them before calling them a series.
 */
export function nationalGroupShare(
  group: keyof EthnicGroup,
  year: number
): { pct: number; areas: number } | null {
  // 2011 is England and Wales as a whole, from Census 2011 KS201EW: every local
  // authority on 2011 boundaries, as recorded from the extract the Census fields
  // were rebased on (data/raw/manifests/census_ethnic_groups.json). Summing the
  // area records instead would either leave out the eleven authorities created
  // after 2011, which have no 2011 record here, or, as this did until October
  // 2026, count their 2021 Census inside the 2011 figure.
  if (year === 2011) {
    const ew = (censusManifest as unknown as {
      englandAndWales?: Record<string, { areas: number; total: number; groups: Record<string, number> }>;
    }).englandAndWales?.["2011"];
    if (!ew || !(ew.total > 0) || ew.groups[group] == null) return null;
    return { pct: (ew.groups[group] / ew.total) * 100, areas: ew.areas };
  }

  let weighted = 0;
  let population = 0;
  let areas = 0;

  for (const code of distinctAreaCodes()) {
    const area = data.areas[code];
    const pop = area?.current?.total_population ?? 0;
    if (!pop) continue;

    // An observed year is weighted by its OWN population, not by 2021's. 2011 is
    // handled above; 2021 sums the areas' Census counts. A projected year has no
    // population of its own, so it uses 2021 weights, which is the method the findings state.
    if (year === 2021) {
      const absolute = area.current?.groups_absolute;
      if (!absolute) continue;
      const total = Object.values(absolute).reduce((sum, n) => sum + n, 0);
      if (!total) continue;
      weighted += absolute[group];
      population += total;
      areas += 1;
      continue;
    }

    const share = area.projections?.[String(year)]?.[group];
    if (share == null) continue;

    weighted += share * pop;
    population += pop;
    areas += 1;
  }

  if (!population) return null;
  // Observed years accumulate people over people and need the percentage conversion;
  // projected years accumulate percent-points over people and are already scaled.
  const isObserved = year === 2011 || year === 2021;
  return { pct: isObserved ? (weighted / population) * 100 : weighted / population, areas };
}

/**
 * The White British case, which is the one most pages print.
 *
 * Kept as its own name because it is the figure the findings and the teaser are
 * written around, and because a caller passing the wrong group string would
 * otherwise fail silently at a percentage that looks plausible.
 */
export function nationalWhiteBritishShare(
  year: number
): { pct: number; areas: number } | null {
  return nationalGroupShare("white_british", year);
}

/**
 * Authorities the model puts below a 50% White British share at `year`, read off
 * the decadal projection and with the plausibility guard applied.
 *
 * The guard is not optional here. Under model v8.1 four London boroughs (Barnet,
 * Enfield, Hackney and Haringey) have a 2051 projection that plausibleThrough
 * withholds, and their place pages do not show it. Counting them anyway gives 91
 * where this site publishes 87, and would put a number on the homepage that no
 * place page will confirm. (Under v8.0 it was six boroughs, 92 against 86.)
 *
 * Two things about `total` that a caller must not print without.
 *
 * It is a LOWER BOUND, not the model's answer. The guard withholds exactly the
 * fastest-diversifying areas, and every area it withholds is below 50%, so it can
 * only ever push the count down: 87 published against 91 the model produces at
 * 2051 under v8.1. That is the same bias this file refuses to accept in
 * nationalWhiteBritishShare, tolerated here for a different and narrower reason,
 * which is that a count names areas and no count should name an area whose place
 * page declines to show the projection behind it. `withheld` carries the size of
 * the gap so a page can say so rather than implying the count is all the model found.
 *
 * And `areasScored` need not be the same at every year. Under model v8.0, 49
 * authorities had no 2061 projection and they were not a random 49, so a 2061
 * count was taken over 269 authorities where 2051 was taken over 318, and printing
 * the two side by side compared different denominators. Model v8.1 scores all 318
 * at both years; a page compares `areasScored` before printing two years together,
 * which is the failure this field exists to make visible.
 *
 * This also deliberately does not read `thresholds[]`. That array carries an
 * interpolated crossing year which can name a decade at which the decadal
 * projection is still above 50%: under v8.0 West Northamptonshire was listed as crossing in
 * 2051 and projected at 50.28% in 2051, and Bedford and Welwyn Hatfield did the
 * same at 2041. Counting off the thresholds made the homepage say 60 where the
 * finding said 59, for one area that has not actually crossed.
 */
export function areasBelowFiftyBy(year: number): {
  total: number;
  majorityToday: number;
  /** Authorities that have a projection for `year` at all. See below. */
  areasScored: number;
  /** The count before the plausibility guard. See withheld, below. */
  beforeGuard: number;
  /** Authorities the guard removed from `total`, all of them below 50%. */
  withheld: number;
} {
  let total = 0;
  let majorityToday = 0;
  let areasScored = 0;
  let beforeGuard = 0;

  for (const code of distinctAreaCodes()) {
    const area = data.areas[code];
    const share = area.projections?.[String(year)]?.white_british;
    if (share == null) continue;
    areasScored += 1;
    if (share >= 50) continue;
    beforeGuard += 1;

    const through = plausibleThrough(area as unknown as Parameters<typeof plausibleThrough>[0]);
    if (through === null || through < year) continue;

    total += 1;
    if ((area.current?.groups?.white_british ?? 0) >= 50) majorityToday += 1;
  }

  return { total, majorityToday, areasScored, beforeGuard, withheld: beforeGuard - total };
}


/**
 * The range of years within which an area's White British share crosses 50%.
 *
 * A crossing year is not measured. It is interpolated between two decadal
 * projections, so it inherits their error and then divides by a slope, which
 * makes it more fragile than either endpoint. The site published bare years
 * ("approximately 2027", "around 2050") while the methodology told readers to
 * carry the model's error with every figure, and a year with no interval reads
 * as a date rather than a projection.
 *
 * The band re-runs the same interpolation with the model's measured out-of-sample
 * error applied to the projected endpoint, widened by sqrt(decades), the rule the
 * model v8.0 Monte Carlo run used (model v8.1 withdraws that run). It is a sensitivity band and not a confidence
 * interval: it propagates the one-decade error that was actually measured and
 * nothing else, so it understates the true uncertainty at long horizons rather
 * than bounding it. That is why a further-out crossing comes back wider, and why
 * a crossing beyond the tested horizon should be read as a scenario.
 */
export const WHITE_BRITISH_MAE_PP = validation.summary.white_british.mae;

export interface CrossingYearRange {
  central: number;
  earliest: number;
  latest: number;
}

export function whiteBritishCrossingRange(code: string): CrossingYearRange | null {
  const area = areaRecord(code);
  if (!area) return null;

  const observedYear = area.current?.year ?? 2021;
  const observed = area.current?.groups?.white_british;
  if (observed == null || observed < 50) return null;

  const years = Object.keys(area.projections ?? {})
    .map(Number)
    .filter((y) => Number.isFinite(y))
    .sort((a, b) => a - b);

  // `shift` moves the projected endpoint by that many MAEs. A positive shift
  // holds the share up and pushes the crossing later.
  const crossing = (shift: number): number | null => {
    let priorYear = observedYear;
    let priorShare = observed;
    for (const year of years) {
      const projected = area.projections?.[String(year)]?.white_british;
      if (projected == null) continue;
      const decades = (year - observedYear) / 10;
      const share = projected + shift * WHITE_BRITISH_MAE_PP * Math.sqrt(Math.max(decades, 0));
      if (share < 50) {
        return priorYear + ((priorShare - 50) / (priorShare - share)) * (year - priorYear);
      }
      priorYear = year;
      priorShare = share;
    }
    return null;
  };

  const central = crossing(0);
  if (central == null) return null;
  const latest = crossing(1);
  const earliest = crossing(-1);
  if (latest == null || earliest == null) return null;

  return {
    central: Math.round(central),
    earliest: Math.round(earliest),
    latest: Math.round(latest),
  };
}

/**
 * Every area's absolute annual White British percentage-point change.
 *
 * The pressure index compares one area's rate of demographic change against the others,
 * and it used a hand-transcribed list of 25 values to do it. This derives the same
 * comparison from the projection file, over every area the file holds rather than the
 * subset that happened to be typed out.
 */
export function allWhiteBritishChangeRates(): number[] {
  return Object.values(data.areas)
    .map((a) => Math.abs(a.annualChangePp?.white_british ?? NaN))
    .filter((v) => Number.isFinite(v));
}

/**
 * Mean White British share across a named set of authorities, 2021 and a projected year.
 *
 * Both regional surfaces computed this with their own inline loop over the raw projection
 * file: /regional/ grouped every area by `regionName`, and each /places/regions/<region>/
 * page looped its own area list. Two implementations of one quantity, and they agreed only
 * for as long as nobody edited either. That is the shape of the defect the site has
 * already published twice — /national/ kept an inline filter through the v8.0 merge and
 * printed 93 authorities where every other surface said 86 — so the fix is one
 * implementation rather than a test that the two copies still match.
 *
 * It is an unweighted mean of area shares, not a population-weighted regional share, which
 * is what both callers were already computing and what the label on the page says. For a
 * population-weighted figure use `nationalGroupShare`, and do not present the two as the
 * same measure.
 *
 * Areas with no White British record are skipped; an area with no projection for `year`
 * falls back to its current share, so a region is never dragged down by a missing series.
 * Returns nulls when the set contains no scored area at all.
 */
export function meanWhiteBritishShare(
  areaCodes: Iterable<string>,
  year: number
): { current: number | null; projected: number | null; areasScored: number } {
  let currentSum = 0;
  let projectedSum = 0;
  let areasScored = 0;

  // Resolve each code to its record and count each record once, so a set that
  // names an authority under both of its codes still scores it once.
  const seen = new Set<string>();
  for (const given of areaCodes) {
    const code = projectionCode(given);
    if (seen.has(code)) continue;
    seen.add(code);
    const area = data.areas[code];
    const current = area?.current?.groups?.white_british;
    if (!current) continue;
    currentSum += current;
    projectedSum += area.projections?.[String(year)]?.white_british ?? current;
    areasScored += 1;
  }

  return areasScored === 0
    ? { current: null, projected: null, areasScored: 0 }
    : { current: currentSum / areasScored, projected: projectedSum / areasScored, areasScored };
}

export interface ShareRange {
  central: number;
  low: number;
  high: number;
}

/**
 * A projected share with the model's measured out-of-sample error carried on it.
 *
 * Crossing years have published a sensitivity band since August; the share point estimates
 * they are derived FROM did not, so a page could say Blackburn crosses 50% between 2026 and
 * 2028 and then print its 2051 share as 24.6%, a bare figure to one decimal place at a
 * thirty-year horizon. The audit is right that the second reads as a measurement.
 *
 * Same rule as `whiteBritishCrossingRange`, deliberately: one measured error, the
 * white_british mean absolute error from the out-of-sample test, widened by sqrt(decades)
 * on the basis the model v8.0 Monte Carlo run used. It is a sensitivity band, not a confidence
 * interval. It propagates the one-decade error that was actually measured and nothing else,
 * so at a thirty-year horizon it understates the true uncertainty rather than bounding it.
 *
 * This is NOT for areas that publish a stochastic 80% interval (none do under model v8.1). Two intervals of
 * different kinds on one figure is the "same unit, different meaning" trap this site has
 * been caught by before. Use `consistentBand` first and fall back to this only where it
 * withholds, so every area carries exactly one and no area carries two.
 */
export function whiteBritishShareRange(code: string, year: number): ShareRange | null {
  const area = areaRecord(code);
  const projected = area?.projections?.[String(year)]?.white_british;
  if (!area || projected == null || !Number.isFinite(projected)) return null;

  const observedYear = area.current?.year ?? 2021;
  const decades = Math.max((year - observedYear) / 10, 0);
  const spread = WHITE_BRITISH_MAE_PP * Math.sqrt(decades);

  return {
    central: projected,
    low: Math.max(0, projected - spread),
    high: Math.min(100, projected + spread),
  };
}
