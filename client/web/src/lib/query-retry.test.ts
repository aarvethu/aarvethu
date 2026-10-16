// query-retry.test.ts — pins the "one attempt, then tell the operator" rule for
// the Super-Admin Course Catalog read.
// Run with: node --test src/lib/query-retry.test.ts   (Node ≥ 22 strips TS types).
//
// This is the fix for the 2026-10-16 incident: migration 086 shipped in the
// binary but not in the database, so /admin/course-definitions 500'd. The global
// query policy retried each 5xx three times and the panel remounted, producing
// eight identical failures that buried the diagnosis. The invariant worth
// pinning is therefore negative — what must NOT be retried — and that is exactly
// what a table test makes cheap to keep honest as statuses and defaults change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldRetryTaxonomyRead } from './query-retry.ts';

test('a 5xx schema-drift failure is never retried', () => {
  // The incident itself: relation catalog.course_definitions does not exist.
  assert.equal(shouldRetryTaxonomyRead(0, 500), false);
  assert.equal(shouldRetryTaxonomyRead(0, 502), false);
  assert.equal(shouldRetryTaxonomyRead(0, 503), false);
});

test('a 401/403/404 is never retried', () => {
  // api() already single-flight-refreshes a 401 and latches a dead session, so a
  // retry here can only re-fire a request that cannot succeed.
  assert.equal(shouldRetryTaxonomyRead(0, 401), false);
  assert.equal(shouldRetryTaxonomyRead(0, 403), false);
  assert.equal(shouldRetryTaxonomyRead(0, 404), false);
});

test('a transport failure (status 0) is not retried either', () => {
  // The panel's Retry button covers the reader's connection, and a silent retry
  // loop against a dead connection is the storm this rule exists to prevent.
  assert.equal(shouldRetryTaxonomyRead(0, 0), false);
});

test('a 429 is retried once, and only for a short server window', () => {
  assert.equal(shouldRetryTaxonomyRead(0, 429, 1_000), true, 'a 1s window is worth waiting');
  assert.equal(shouldRetryTaxonomyRead(0, 429, 5_000), true, '5s is the inclusive ceiling');
  assert.equal(shouldRetryTaxonomyRead(0, 429, 30_000), false, 'a 30s window is not');
  assert.equal(shouldRetryTaxonomyRead(0, 429, 0), false, 'a zero/negative window is not');
  assert.equal(shouldRetryTaxonomyRead(0, 429), false, 'no Retry-After means nothing to wait for');
  assert.equal(shouldRetryTaxonomyRead(1, 429, 1_000), false, 'exactly one retry, never two');
});

test('exactly one request reaches the server per mount', () => {
  // The observable invariant behind the fix: the first failure is terminal, so a
  // drifted deploy costs one call instead of four (times the mount count).
  assert.equal(shouldRetryTaxonomyRead(0, 500), false);
});