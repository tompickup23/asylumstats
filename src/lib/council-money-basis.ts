/**
 * The bases a council money figure can carry, in one place for the grants register
 * (src/lib/council-grants.ts), the council returns (src/lib/council-returns.ts) and the Home
 * Office grant lines (src/lib/home-office-grants.ts).
 *
 * Figures on two different bases may sit side by side, each named. They are never added,
 * subtracted or drawn as one series (CLAUDE.md, "Home Office asylum spend" and "Council
 * returns"). combinable() is the guard: call it before any sum.
 */

export const COUNCIL_MONEY_BASES = {
  awarded:
    "An amount central government awarded a council under a named scheme, as per the funding agreement, from the Cabinet Office grants register. Not an amount paid or received.",
  council_outturn:
    "What a council reported to MHCLG after the year ended, on its Revenue Outturn return: spending on a service line, or a grant it recorded on a grant line.",
  council_budget:
    "What a council planned before the year began, on its Revenue Account budget return to MHCLG.",
  published_count:
    "A count of people published by a government department, with the publisher's own rounding and suppression kept.",
  published_transaction:
    "A payment line the Home Office published in its spending over £25,000 files: what it paid on one date, with payments under £25,000 left out."
} as const;

export type CouncilMoneyBasis = keyof typeof COUNCIL_MONEY_BASES;

export function isCouncilMoneyBasis(value: unknown): value is CouncilMoneyBasis {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(COUNCIL_MONEY_BASES, value);
}

interface Combinable {
  basis: string;
  /** The series a figure belongs to, where it has one (spending lines and grant lines share a basis but never a sum). */
  series?: string;
}

/**
 * Returns the one basis a list of figures shares, and throws if they carry more than one
 * basis or more than one series, or a basis not listed above. Use it before adding figures
 * together: a sum across bases is the error the basis rule exists to stop.
 */
export function combinable(figures: readonly Combinable[]): CouncilMoneyBasis {
  if (!figures.length) throw new Error("combinable: no figures given");
  const bases = new Set(figures.map((figure) => figure.basis));
  const series = new Set(figures.map((figure) => figure.series).filter((value) => value !== undefined));
  for (const basis of bases) {
    if (!isCouncilMoneyBasis(basis)) throw new Error(`combinable: unknown basis "${basis}"`);
  }
  if (bases.size > 1) throw new Error(`combinable: refusing to combine figures on different bases (${[...bases].join(", ")})`);
  if (series.size > 1) throw new Error(`combinable: refusing to combine figures from different series (${[...series].join(", ")})`);
  return [...bases][0] as CouncilMoneyBasis;
}
