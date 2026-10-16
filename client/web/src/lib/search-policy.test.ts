// search-policy.test.ts — unit tests for the account-only noindex policy.
// Run with: node --test src/lib/search-policy.test.ts   (Node ≥ 22 strips TS types).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountSearchMeta } from './search-policy.ts';

test('keeps the private student profile out of search results', () => {
  assert.deepEqual(accountSearchMeta('/profile'), [{ name: 'robots', content: 'noindex, follow' }]);
});

test('keeps the admin workspace out of search results', () => {
  assert.deepEqual(accountSearchMeta('/admin/dashboard'), [
    { name: 'robots', content: 'noindex, follow' },
  ]);
});

test('does not hide the public brand homepage', () => {
  assert.deepEqual(accountSearchMeta('/'), []);
});

test('does not hide public college profiles', () => {
  assert.deepEqual(accountSearchMeta('/colleges/example'), []);
});