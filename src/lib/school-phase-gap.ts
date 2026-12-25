/** White British share of primary and of secondary pupils in one school year, per cent. */
export interface SchoolPhaseShares {
  primaryWBIPct: number;
  secondaryWBIPct: number;
}

/**
 * Compares two school phases in the same year. That is a difference, not a change over time.
 * Until 25 December 2026 place pages printed the data file's own label, and 36 of them said
 * diversification was accelerating or slowing, which one year's figures cannot show.
 */
export function schoolPhaseGapSentence({ primaryWBIPct, secondaryWBIPct }: SchoolPhaseShares): string {
  const points = primaryWBIPct - secondaryWBIPct;
  if (Math.abs(points) < 3) return "White British children are a similar share of primary and secondary pupils.";
  return `White British children are a ${points < 0 ? "smaller" : "larger"} share of primary pupils than of secondary pupils.`;
}
