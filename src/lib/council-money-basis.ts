/**
 * The bases a council money or count figure can carry, in one place for the council grants
 * mart (src/lib/council-grants.ts) and the council returns mart (src/lib/council-returns.ts).
 *
 * Figures on two different bases may sit side by side, each named. They are never summed,
 * subtracted, turned into a ratio of one another, or drawn as one series: that is the basis
 * rule in CLAUDE.md. `assertSameBasis` is the guard to call before any arithmetic.
 */

export const COUNCIL_MONEY_BASES = {
  awarded: "What central government awarded a council under a scheme, as per the funding agreement, from the Cabinet Office grants register. Not an amount paid or received.",
  council_outturn: "What a council reported in its Revenue Outturn return to MHCLG for a finished year: spending on a service line, or a grant it says it received.",
  council_budget: "What a council planned to spend in the year ahead, from its Revenue Account budget return to MHCLG. A plan, not outturn.",
  published_count: "A count of people published by a government department, such as the children a council looked after on 31 March, with the publisher's rounding and suppression kept."
} as const;

export type CouncilMoneyBasis = keyof typeof COUNCIL_MONEY_BASES;

export const COUNCIL_MONEY_BASIS_VALUES = Object.keys(COUNCIL_MONEY_BASES) as CouncilMoneyBasis[];

export function isCouncilMoneyBasis(value: unknown): value is CouncilMoneyBasis {
  return typeof value === "string" && value in COUNCIL_MONEY_BASES;
}

export class BasisMixError extends Error {
  constructor(bases: string[]) {
    super(`Refusing to combine figures on different bases (${bases.join(", ")}): show them side by side, each named.`);
    this.name = "BasisMixError";
  }
}

/**
 * The one basis shared by every figure given, or a BasisMixError. Call it before adding,
 * subtracting or charting figures together. An empty list, or an unknown basis, also throws.
 */
export function assertSameBasis(figures: ReadonlyArray<{ basis: string }>): CouncilMoneyBasis {
  const bases = [...new Set(figures.map((f) => f.basis))];
  if (bases.length !== 1) throw new BasisMixError(bases.length ? bases : ["none"]);
  const [basis] = bases;
  if (!isCouncilMoneyBasis(basis)) throw new BasisMixError([basis]);
  return basis;
}
