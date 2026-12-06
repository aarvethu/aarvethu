// course-taxonomy.test.ts — unit tests for the taxonomy derivations the
// whole course-shape change rests on.
// Run with: node --test src/lib/course-taxonomy.test.ts   (Node ≥ 22 strips TS types).
//
// The hook itself needs React/TanStack, but everything it derives is pure — and
// that purity is the property worth pinning: every surface (college console,
// apply wizard, student preferences, search filters) derives these labels
// independently, so a change in the derivation formula would otherwise show up as
// "B.Tech CSE" in one place and "B.TechCSE" in another.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  branchesForDegree, courseDisplayName, coursesByDegree, degreesIn,
  isTaxonomyValue,
} from './course-taxonomy.ts';
import type { CourseDefinition, CourseLevel } from './course-taxonomy.ts';

const def = (
  degree: string, branch: string, shortform: string,
  level: CourseLevel = 'ug', active = true,
  discipline = 'Engineering & Technology',
): CourseDefinition => ({
  id: `${degree}|${shortform}`, degree, branch, shortform, level,
  discipline, duration: '4 years', active, sort_order: 0,
});

const SAMPLE = [
  def('B.Tech', 'Computer Science', 'CSE'),
  def('B.Tech', 'Electronics & Communication', 'ECE'),
  def('M.Tech', 'Computer Science', 'CSE'),
  def('BA', 'Media Studies', 'JRN', 'ug', true, 'Arts, Humanities & Social Sciences'),
  def('B.Tech', 'Retired Branch', 'OLD', 'ug', false),
];

test('derives the display name from degree + shortform, never from a stored name', () => {
  assert.equal(courseDisplayName({ degree: 'B.Tech', shortform: 'CSE' }), 'B.Tech CSE');
  // Same shortform, different degree — a different course, and a different name.
  assert.equal(courseDisplayName({ degree: 'M.Tech', shortform: 'CSE' }), 'M.Tech CSE');
  // Degenerate shapes must not render a dangling separator.
  assert.equal(courseDisplayName({ degree: 'B.Tech', shortform: '' }), 'B.Tech');
  assert.equal(courseDisplayName({ degree: '', shortform: 'CSE' }), 'CSE');
});

test('lists only distinct degrees, sorted', () => {
  assert.deepEqual(degreesIn(SAMPLE), ['B.Tech', 'BA', 'M.Tech']);
});

test('scopes branches to their degree — "Computer Science" under B.Tech is not under BA', () => {
  assert.deepEqual(branchesForDegree(SAMPLE, 'B.Tech'), [
    'Computer Science', 'Electronics & Communication',
  ]);
  assert.deepEqual(branchesForDegree(SAMPLE, 'BA'), ['Media Studies']);
  assert.deepEqual(branchesForDegree(SAMPLE, 'M.Tech'), ['Computer Science']);
});

test('a retired definition disappears from every picker', () => {
  // This is the whole "deactivate instead of delete" promise: retiring a course
  // closes the door to new offerings without touching existing ones, so it must
  // not linger in any degree/branch list.
  assert.ok(!branchesForDegree(SAMPLE, 'B.Tech').includes('Retired Branch'));
  assert.equal(degreesIn(SAMPLE).includes('Retired Degree'), false);
});

test('an unknown degree yields no branches rather than all of them', () => {
  assert.deepEqual(branchesForDegree(SAMPLE, 'B.Tech2'), []);
  assert.deepEqual(branchesForDegree(SAMPLE, ''), []);
});

test('groups the taxonomy degree-first for a cascade', () => {
  const grouped = coursesByDegree(SAMPLE);
  assert.deepEqual(grouped.map((g) => g.degree), ['B.Tech', 'BA', 'M.Tech']);
  assert.deepEqual(
    grouped.find((g) => g.degree === 'B.Tech')?.courses.map((c) => c.shortform),
    ['CSE', 'ECE'],
  );
});

test('recognises a stored preference that still names a live course', () => {
  assert.equal(isTaxonomyValue(SAMPLE, 'B.Tech', 'Computer Science'), true);
  // The exact failure this migration fixes: a free-text preference that no longer
  // matches the taxonomy must be reported as stale so the profile re-asks instead
  // of leaving an option selected that is not in the list.
  assert.equal(isTaxonomyValue(SAMPLE, 'Btech', 'Computer Science'), false);
  assert.equal(isTaxonomyValue(SAMPLE, 'B.Tech', 'Computer Science Engg'), false);
  assert.equal(isTaxonomyValue(SAMPLE, 'B.Tech', 'Retired Branch'), false);
});