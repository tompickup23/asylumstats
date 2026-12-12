// A host that answers 403 or 429 is alive and is turning this client away. That is not
// the same as a host that has gone dark, and a GitHub runner meets it often: on
// 11 December 2026 northwestrsmp.org.uk answered 403 to one refresh run and 200 to the
// run before it. A fetch that treats the two alike makes the refresh red on days when
// nothing is wrong, which is how a real failure gets ignored.
//
// So a refusal is a skip, for a while. The fetch exits with REFUSED_EXIT_CODE, the
// workflow keeps the marts already committed and carries on, and nothing is written.
// It stops being a skip once the last successful fetch is older than
// REFUSAL_MAX_AGE_DAYS: a host that has refused every run for three weeks has to be
// repointed or retired by a person, and the run goes red to say so.

export const REFUSED_EXIT_CODE = 75;
export const REFUSAL_MAX_AGE_DAYS = 21;

const REFUSAL_STATUSES = new Set([403, 429]);

/**
 * The HTTP status when a failed `curl -f` was turned away by a live host, else null.
 * curl -f reports "The requested URL returned error: 403" on stderr.
 */
export function refusalStatus(error) {
  const text = `${error?.stderr ?? ""}\n${error?.message ?? ""}`;
  const match = /returned error: (\d{3})/.exec(text);
  if (!match) {
    return null;
  }
  const status = Number(match[1]);
  return REFUSAL_STATUSES.has(status) ? status : null;
}

/**
 * Decide what a refused fetch means, from the date of the last fetch that worked.
 * Returns { skip, ageDays }. No last fetch on record is never a skip: there is
 * nothing held to fall back on.
 */
export function refusalVerdict({ lastFetchedAt, now, maxAgeDays = REFUSAL_MAX_AGE_DAYS }) {
  const last = Date.parse(lastFetchedAt ?? "");
  if (Number.isNaN(last)) {
    return { skip: false, ageDays: null };
  }
  const ageDays = Math.floor((now.getTime() - last) / 86_400_000);
  return { skip: ageDays <= maxAgeDays, ageDays };
}
