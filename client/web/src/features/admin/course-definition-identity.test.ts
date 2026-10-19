// course-definition-identity.test.ts — unit tests for the client pre-flight
// dedup. Run with: node --test src/features/admin/course-definition-identity.test.ts
// (Node >= 22 strips TS types).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE_SHORTFORM_CONFLICT,
  COURSE_TRIPLE_CONFLICT,
  courseDefinitionConflict,
  degreeFingerprint,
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