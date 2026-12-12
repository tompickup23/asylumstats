/**
 * Rank statistics for the comparisons findings: Spearman's rank correlation with a
 * two-sided significance test, and groups of equal council count ("fifths").
 *
 * Pure functions, no I/O. Used by scripts/findings/comparison-findings.mjs and tested in
 * tests/rank-stats.test.ts against textbook values, never against a release figure.
 */

/** Average (fractional) ranks, 1 = smallest. Tied values share the mean of the ranks they span. */
export function averageRanks(values) {
  const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const ranks = new Array(values.length);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const mean = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[order[k][1]] = mean;
    i = j + 1;
  }
  return ranks;
}

function pearson(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  return sxy / Math.sqrt(sxx * syy);
}

// log Gamma by Stirling's series, after shifting the argument to at least 15 with
// Gamma(z + 1) = z Gamma(z). Accurate to about 1e-14 for positive arguments.
function logGamma(z) {
  let shift = 0;
  while (z < 15) { shift += Math.log(z); z += 1; }
  const z2 = z * z;
  const series = 1 / (12 * z) - 1 / (360 * z * z2) + 1 / (1260 * z * z2 * z2) - 1 / (1680 * z * z2 * z2 * z2);
  return (z - 0.5) * Math.log(z) - z + 0.5 * Math.log(2 * Math.PI) + series - shift;
}

// Continued fraction for the incomplete beta function (modified Lentz).
function betaContinuedFraction(a, b, x) {
  const TINY = 1e-300;
  let c = 1, d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return h;
}

/** Regularised incomplete beta function I_x(a, b). */
export function incompleteBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2)
    ? (front * betaContinuedFraction(a, b, x)) / a
    : 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

/** Two-sided p-value of Student's t with df degrees of freedom. */
export function tTwoSidedP(t, df) {
  return incompleteBeta(df / (df + t * t), df / 2, 0.5);
}

/**
 * Spearman's rank correlation of paired values, leaving out any pair with a null.
 * rho is Pearson's correlation of average ranks. The p-value uses the usual t
 * approximation, t = rho * sqrt((n - 2) / (1 - rho^2)) on n - 2 degrees of freedom,
 * which is what scipy.stats.spearmanr reports.
 */
export function spearman(pairs) {
  const kept = pairs.filter(([x, y]) => x !== null && x !== undefined && y !== null && y !== undefined);
  const n = kept.length;
  if (n < 3) throw new Error(`Spearman needs at least 3 pairs, got ${n}`);
  const rho = pearson(averageRanks(kept.map(([x]) => x)), averageRanks(kept.map(([, y]) => y)));
  const df = n - 2;
  const t = Math.abs(rho) >= 1 ? Infinity : rho * Math.sqrt(df / (1 - rho * rho));
  const p = Number.isFinite(t) ? tTwoSidedP(t, df) : 0;
  return { rho, n, t, df, p };
}

/**
 * Split items, already sorted, into five groups of equal count. When the count does not
 * divide by five, the first groups take one extra item each, in order.
 */
export function intoFifths(sorted) {
  const base = Math.floor(sorted.length / 5);
  const extra = sorted.length % 5;
  const groups = [];
  let start = 0;
  for (let f = 0; f < 5; f++) {
    const size = base + (f < extra ? 1 : 0);
    groups.push(sorted.slice(start, start + size));
    start += size;
  }
  return groups;
}

/** Round half away from zero to `dp` places, on a value built from integers where possible. */
export function roundHalfUp(value, dp) {
  const f = 10 ** dp;
  const shifted = Math.abs(value) * f;
  // Guard against binary noise just under a half (for example 0.125 stored as 0.12499999).
  const r = Math.floor(shifted + 0.5 + 1e-9);
  return (Math.sign(value) * r) / f;
}
