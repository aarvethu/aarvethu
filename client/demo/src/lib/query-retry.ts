// query-retry.ts — per-read retry policy for the Super-Admin Course Catalog
// (catalog.course_definitions, migration 086).
//
// Why this read is different from every other query
// ---------------------------------------------------
// The taxonomy list is the one admin endpoint whose most likely 5xx cause is
// DETERMINISTIC rather than transient: the binary is ahead of the database and
// its SELECT names a table the database does not have yet. Nothing about waiting
// will fix that, and the global policy (retry a 5xx three times) turned one
// missing migration into four identical 500s per mount — and a remount doubled
// it again. The console showed a storm of failures instead of the one line that
// actually diagnoses the outage.
//
// So this read is attempted ONCE and then handed to the user, which renders the
// server's incident reference and offers an explicit Retry. Self-healing is not
// lost: the panel's Retry button is a deliberate second attempt, and a transient
// 5xx that recovers within seconds simply succeeds on that click.
//
// The single exception is 429, which is transient by definition — the server
// sent Retry-After, so a short window is worth one more attempt.
// 401/403 are deliberately NOT retried either: api() already recovers a 401 with
// a single-flight refresh and latches a definitively-dead session, so a retry at
// this layer cannot succeed and would only re-fire a request we know will fail.
//
// The function is pure and takes a plain status rather than an ApiError so it
// can be unit-tested without the request layer (see query-retry.test.ts).

/** Server rate-limit window that is short enough to be worth waiting out. */
const MAX_WAITED_RATE_LIMIT_MS = 5_000;

/**
 * @param failureCount how many attempts have already failed (0 = first failure)
 * @param status       HTTP status; 0 for a transport error (timeout/network)
 * @param retryAfterMs the server's Retry-After window, when it sent one
 */
export function shouldRetryTaxonomyRead(
  failureCount: number,
  status: number,
  retryAfterMs?: number,
): boolean {
  if (status === 429) {
    return (
      retryAfterMs !== undefined &&
      retryAfterMs > 0 &&
      retryAfterMs <= MAX_WAITED_RATE_LIMIT_MS &&
      failureCount < 1
    );
  }
  // Every other outcome — 5xx drift, 401/403, 404, transport — is terminal for
  // this read. The panel renders the reason and the user decides.
  return false;
}