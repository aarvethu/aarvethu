import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canEscalate,
  canReopen,
  reopenReasonError,
  triageNoteError,
  escalationPreviewPath,
  nilaHumanReferenceLabel,
} from './grievance-flow.ts';

test('canEscalate is false only for closed grievances', () => {
  for (const status of ['open', 'under_review', 'escalated', 'resolved']) {
    assert.equal(canEscalate(status), true, status);
  }
  assert.equal(canEscalate('closed'), false);
});

test('canReopen allows only resolved or closed grievances', () => {
  assert.equal(canReopen('resolved'), true);
  assert.equal(canReopen('closed'), true);
  for (const status of ['open', 'under_review', 'escalated']) {
    assert.equal(canReopen(status), false, status);
  }
});

test('reopenReasonError enforces the 10..2000 rune bounds', () => {
  assert.notEqual(reopenReasonError('short'), '');
  assert.equal(reopenReasonError('1234567890'), '');
  assert.equal(reopenReasonError('a'.repeat(2000)), '');
  assert.notEqual(reopenReasonError('a'.repeat(2001)), '');
});

test('triageNoteError enforces the 3..2000 rune bounds', () => {
  assert.notEqual(triageNoteError('  '), '');
  assert.equal(triageNoteError('ok!'), '');
  assert.notEqual(triageNoteError('a'.repeat(2001)), '');
});

test('escalationPreviewPath and NILA reference label', () => {
  assert.equal(
    escalationPreviewPath('abc', 'government'),
    '/student/academic-grievances/abc/escalation-preview?destination=government',
  );
  assert.match(nilaHumanReferenceLabel('NILA-HR-7'), /NILA-HR-7/);
  assert.equal(nilaHumanReferenceLabel(undefined), 'No human review requested yet.');
});
