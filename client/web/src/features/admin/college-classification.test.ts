// college-classification.test.ts — pure rules for the Super-Admin identity card.
// Run with: node --test src/features/admin/college-classification.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_COLLEGE_CATEGORIES,
  classificationInvalid,
  setPrimaryCategoryId,
  toggleCategoryId,
} from './college-classification.ts';
import { PARTNER_OWNERSHIP_TYPES } from '../../lib/india.ts';

test('toggling adds at the end and removes an existing id', () => {
  assert.deepEqual(toggleCategoryId([], 'a'), ['a']);
  assert.deepEqual(toggleCategoryId(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(toggleCategoryId(['a', 'b'], 'a'), ['b']);
});

test('the first selected category remains the primary/type mirror', () => {
  const selected = ['engineering', 'management'];
  assert.deepEqual(toggleCategoryId(selected, 'engineering'), ['management']);
  assert.deepEqual(toggleCategoryId(['management'], 'engineering'), ['management', 'engineering']);
});

test('selection never exceeds the server 1–8 limit', () => {
  const eight = Array.from({ length: MAX_COLLEGE_CATEGORIES }, (_, index) => `c${index}`);
  assert.equal(toggleCategoryId(eight, 'ninth'), eight);
  assert.equal(toggleCategoryId(eight.slice(0, 7), 'eighth').length, MAX_COLLEGE_CATEGORIES);
});

test('setting the primary moves it to the front and dedupes', () => {
  assert.deepEqual(setPrimaryCategoryId(['a', 'b', 'c'], 'c'), ['c', 'a', 'b']);
  assert.deepEqual(setPrimaryCategoryId(['a', 'b'], 'a'), ['a', 'b']);
  assert.deepEqual(setPrimaryCategoryId([], 'x'), ['x']);
  assert.deepEqual(setPrimaryCategoryId(['a'], ''), ['a']);
});

test('setting the primary when full keeps the primary plus seven extras', () => {
  const eight = Array.from({ length: MAX_COLLEGE_CATEGORIES }, (_, index) => `c${index}`);
  const next = setPrimaryCategoryId(eight, 'new');
  assert.equal(next.length, MAX_COLLEGE_CATEGORIES);
  assert.equal(next[0], 'new');
  assert.equal(next.filter((id) => id === 'new').length, 1);
});

test('the card is invalid with no category, over eight, or no ownership', () => {
  assert.equal(classificationInvalid([], 'Private'), true);
  assert.equal(classificationInvalid(Array.from({ length: 9 }, (_, index) => `c${index}`), 'Private'), true);
  assert.equal(classificationInvalid(['a'], ''), true);
  assert.equal(classificationInvalid(['a'], '   '), true);
  assert.equal(classificationInvalid(['a'], 'Private'), false);
});

test('every stored ownership choice is a non-empty label', () => {
  assert.ok(PARTNER_OWNERSHIP_TYPES.length > 0);
  for (const ownership of PARTNER_OWNERSHIP_TYPES) {
    assert.equal(typeof ownership, 'string');
    assert.ok(ownership.trim().length > 0, ownership);
    assert.equal(classificationInvalid(['a'], ownership), false, ownership);
  }
});
