// course-definition-identity.test.ts — unit tests for the client pre-flight
// dedup. Run with: node --test src/features/admin/course-definition-identity.test.ts
// (Node >= 22 strips TS types).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE_SHORTFORM_CONFLICT,
  COURSE_TRIPLE_CONFLICT,
  courseDefinitionConflict,
  courseDefinitionConflictMatch,
  degreeFingerprint,
  suggestedBranchesForDegree,
} from './course-definition-identity.ts';

test('degreeFingerprint collapses punctuation and case variants', () => {
  for (const variant of ['B.Tech', 'BTech', 'B-Tech', 'B Tech', 'b.tech', 'btech']) {
    assert.equal(degreeFingerprint(variant), 'btech', variant);
  }
  // Distinct degrees stay distinct.
  assert.notEqual(degreeFingerprint('B.Tech'), degreeFingerprint('M.Tech'));
  assert.notEqual(degreeFingerprint('B.Sc'), degreeFingerprint('M.Sc'));
});

test('an exact-triple look-alike reports the triple conflict', () => {
  const existing = [{ id: 'a', degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' }];
  const conflicts = [
    { degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' },
    { degree: 'b.tech', branch: 'computer science', shortform: 'cse' },
    { degree: 'BTech', branch: 'Computer Science', shortform: 'CSE' },
    { degree: 'B Tech', branch: ' Computer Science ', shortform: ' cse ' },
  ];
  for (const candidate of conflicts) {
    assert.equal(courseDefinitionConflict(candidate, existing), COURSE_TRIPLE_CONFLICT, JSON.stringify(candidate));
  }
});

test('same degree + shortform but a different branch reports the shortform conflict', () => {
  const existing = [{ id: 'a', degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' }];
  const candidate = { degree: 'B.Tech', branch: 'Information Technology', shortform: 'CSE' };
  assert.equal(courseDefinitionConflict(candidate, existing), COURSE_SHORTFORM_CONFLICT);
});

test('a different degree with the same shortform is allowed', () => {
  const existing = [{ id: 'a', degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' }];
  const candidate = { degree: 'M.Tech', branch: 'Computer Science', shortform: 'CSE' };
  assert.equal(courseDefinitionConflict(candidate, existing), null);
});

test('editing a definition does not conflict with itself', () => {
  const existing = [{ id: 'a', degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' }];
  const candidate = { id: 'a', degree: 'B.TECH', branch: 'computer science', shortform: 'cse' };
  assert.equal(courseDefinitionConflict(candidate, existing), null);
});

test('a genuinely new definition is allowed', () => {
  const existing = [{ id: 'a', degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' }];
  assert.equal(courseDefinitionConflict({ degree: 'B.Sc', branch: 'Physics', shortform: 'PHY' }, existing), null);
});

test('the conflict match returns the colliding row for "Edit existing instead"', () => {
  const existing = [
    { id: 'a', degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' },
    { id: 'b', degree: 'B.Tech', branch: 'Information Technology', shortform: 'IT' },
  ];
  const match = courseDefinitionConflictMatch(
    { degree: 'b.tech', branch: 'Computer Science', shortform: 'cse' },
    existing,
  );
  assert.equal(match?.message, COURSE_TRIPLE_CONFLICT);
  assert.equal(match?.definition.id, 'a');
});

test('branch suggestions follow the degree fingerprint, not an exact string', () => {
  const existing = [
    { id: 'a', degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' },
    { id: 'b', degree: 'B.Tech', branch: 'Information Technology', shortform: 'IT' },
    { id: 'c', degree: 'B.Sc', branch: 'Physics', shortform: 'PHY' },
  ];
  for (const variant of ['B.Tech', 'BTech', 'b tech', ' B.Tech ']) {
    assert.deepEqual(
      suggestedBranchesForDegree(variant, existing),
      ['Computer Science', 'Information Technology'],
      variant,
    );
  }
});

test('an empty degree suggests the whole deduped vocabulary', () => {
  const existing = [
    { degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' },
    { degree: 'B.Tech', branch: 'computer science', shortform: 'CS2' },
    { degree: 'B.Sc', branch: 'Physics', shortform: 'PHY' },
    { degree: 'B.Tech', branch: 'Information Technology', shortform: 'IT' },
  ];
  assert.deepEqual(
    suggestedBranchesForDegree('', existing),
    ['Computer Science', 'Information Technology', 'Physics'],
  );
});

test('a degree with no branch family yields no suggestions, and the input stays typable', () => {
  const existing = [
    { degree: 'B.Tech', branch: 'Computer Science', shortform: 'CSE' },
  ];
  assert.deepEqual(suggestedBranchesForDegree('M.Tech', existing), []);
  // The helper is a suggestion source; it never claims the typed value is invalid.
  assert.deepEqual(suggestedBranchesForDegree('M.Tech', []), []);
});