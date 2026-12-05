// email.test.ts — unit tests for the single email-shape rule.
// Run with: node --test src/lib/email.test.ts   (Node ≥ 22 strips TS types).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEmailShape, emailError, normalizeEmail, INVALID_EMAIL_MESSAGE } from './email.ts';

test('accepts well-formed addresses', () => {
  for (const ok of [
    'faizal@gmail.com',
    'a@b.co',
    'first.last+tag@sub.example.org',
    'user_name%x@my-school.edu.in',
    'A@EXAMPLE.COM',
  ]) {
    assert.equal(isEmailShape(ok), true, ok);
    assert.equal(emailError(ok), '', ok);
  }
});

test('rejects the shapes the old weak regex let through', () => {
  for (const bad of [
    'a@.com',
    'a@b.c',
    'test@gmail',
    'a@b..com',
    'a@b.com.',
    '.a@b.com',
    'a.@b.com',
    '-a@b.com',
    'a@-b.com',
    'a@b-.com',
    'a@@b.com',
    'a@b.c0m',
    'a b@c.com',
    'a@b_c.com',
    '',
  ]) {
    assert.equal(isEmailShape(bad), false, bad);
  }
});

test('rejects non-strings and oversized values', () => {
  assert.equal(isEmailShape(undefined), false);
  assert.equal(isEmailShape(null), false);
  assert.equal(isEmailShape(42), false);
  const long = `${'a'.repeat(65)}@b.com`;
  assert.equal(isEmailShape(long), false);
});

test('emailError distinguishes empty, required and invalid', () => {
  assert.equal(emailError(''), '');
  assert.equal(emailError('   '), '');
  assert.equal(emailError('', true), INVALID_EMAIL_MESSAGE);
  assert.equal(emailError('nope', true), INVALID_EMAIL_MESSAGE);
  assert.equal(emailError('  ok@example.com  '), '');
});

test('normalizeEmail trims and lower-cases', () => {
  assert.equal(normalizeEmail('  Faizal@Gmail.COM '), 'faizal@gmail.com');
});