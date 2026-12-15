import { describe, expect, it } from "vitest";
import { averageRanks, incompleteBeta, intoFifths, roundHalfUp, spearman, tTwoSidedP } from "../scripts/lib/rank-stats.mjs";

/**
 * The rank statistics behind the comparisons findings, checked against textbook values
 * (critical values of Student's t, closed-form Spearman results), never a release figure.
 */
describe("rank statistics", () => {
  it("gives tied values the mean of the ranks they span", () => {
    expect(averageRanks([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
    expect(averageRanks([3, 1, 2])).toEqual([3, 1, 2]);
  });

  it("returns +1 and -1 for perfectly monotone pairs", () => {
    const xs = [1, 2, 3, 4, 5, 6];
    expect(spearman(xs.map((x) => [x, x * x])).rho).toBeCloseTo(1, 12);
    expect(spearman(xs.map((x) => [x, -x])).rho).toBeCloseTo(-1, 12);
  });

  it("matches the closed form 1 - 6 sum d^2 / n(n^2 - 1) when there are no ties", () => {
    const pairs = [2, 1, 4, 3, 6, 5, 8, 7, 10, 9].map((y, i) => [i + 1, y] as [number, number]);
    expect(spearman(pairs).rho).toBeCloseTo(1 - (6 * 10) / (10 * 99), 12);
  });

  it("leaves out any pair with a null", () => {
    const s = spearman([[1, 1], [2, null], [3, 2], [null, 4], [4, 3]]);
    expect(s.n).toBe(3);
  });

  it("reproduces two-sided 5% critical values of Student's t", () => {
    expect(tTwoSidedP(12.706, 1)).toBeCloseTo(0.05, 4);
    expect(tTwoSidedP(2.306, 8)).toBeCloseTo(0.05, 3);
    expect(tTwoSidedP(1.984, 100)).toBeCloseTo(0.05, 3);
    expect(tTwoSidedP(0, 30)).toBeCloseTo(1, 12);
  });

  it("has I_x(a, a) = 0.5 at x = 0.5", () => {
    expect(incompleteBeta(0.5, 3, 3)).toBeCloseTo(0.5, 12);
    expect(incompleteBeta(0.5, 0.5, 0.5)).toBeCloseTo(0.5, 12);
  });

  it("splits into five groups, the first taking any remainder", () => {
    const sizes = (n: number) => intoFifths(Array.from({ length: n }, (_, i) => i)).map((g) => g.length);
    expect(sizes(296)).toEqual([60, 59, 59, 59, 59]);
    expect(sizes(10)).toEqual([2, 2, 2, 2, 2]);
    expect(sizes(7)).toEqual([2, 2, 1, 1, 1]);
  });

  it("rounds half away from zero", () => {
    expect(roundHalfUp(2.45, 1)).toBe(2.5);
    expect(roundHalfUp(0.125, 2)).toBe(0.13);
    expect(roundHalfUp(-0.535, 2)).toBe(-0.54);
    expect(roundHalfUp(13.6111, 1)).toBe(13.6);
  });
});
