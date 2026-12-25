/**
 * When the projection takes an area's White British share below half: the decade between
 * two projection years, never a single year.
 *
 * Until 25 December 2026 place pages, the national page and the Blackburn finding printed a
 * year read off a straight line between projection years ("White British minority by ~2027",
 * "below 50% by 2023"). The model projects 2031, 2041, 2051 and 2061 only, so any year
 * between them is an assumption, not model output. UK Demographics, which runs the model,
 * has given decades since October 2026. The start is the 2021 Census as TS021 publishes it.
 */
import { PROJECTION_YEARS, publishableValue } from "./projection-plausibility";

export interface CrossingDecade {
  /** Last year at or above half: the 2021 Census or a projection year. */
  from: number;
  /** First projection year below half. */
  to: number;
}

type Area = Parameters<typeof publishableValue>[0] & {
  current?: { groups?: Record<string, number>; census_groups?: Record<string, number> };
};

/**
 * "already" for an area below half at the 2021 Census; the decade in which the published
 * projection first falls below half; or null where it does not, or the years are withheld.
 */
export function crossingDecade(area: Area | null | undefined): CrossingDecade | "already" | null {
  const now = (area?.current?.census_groups ?? area?.current?.groups)?.white_british;
  if (now == null) return null;
  if (now < 50) return "already";
  let from = 2021;
  for (const to of PROJECTION_YEARS) {
    const share = publishableValue(area, to, area?.projections?.[String(to)]?.white_british);
    if (share == null) return null;
    if (share < 50) return { from, to };
    from = to;
  }
  return null;
}

/** "between 2031 and 2041". */
export const decadePhrase = ({ from, to }: CrossingDecade): string => `between ${from} and ${to}`;
