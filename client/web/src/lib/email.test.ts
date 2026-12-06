// email.test.ts — unit tests for the single email-shape rule.
// Run with: node --test src/lib/email.test.ts   (Node ≥ 22 strips TS types).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEmailShape, emailError, normalizeEmail, INVALID_EMAIL_MESSAGE } from './email.ts';
import { qaTestAccountsEnabled, qaTestAccountsServerEnabled } from './otp/dev-mode.ts';
import { smtpEnv, appPassword } from './otp/config.ts';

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

// Regression (2026-12-06): an allowlisted QA login on a deployed build fell
// through to Gmail SMTP and 502'd, because the QA skip read only the
// build-time-inlined NEXT_PUBLIC_* flag. The server routes must also honour the
// runtime QA_TEST_ACCOUNTS_ENABLED (the same name the Go API reads), so the flag
// can be switched on in the dashboard without a rebuild.
function withEnv(vars: Record<string, string | undefined>, fn: () => void): void {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    saved[key] = process.env[key];
    if (vars[key] === undefined) delete process.env[key];
    else process.env[key] = vars[key];
  }
  try {
    fn();
  } finally {
    for (const key of Object.keys(vars)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

test('server QA flag honours the runtime env var, not only the inlined public one', () => {
  withEnv({ QA_TEST_ACCOUNTS_ENABLED: undefined, NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED: undefined }, () => {
    assert.equal(qaTestAccountsEnabled(), false);
    assert.equal(qaTestAccountsServerEnabled(), false);
  });
  withEnv({ NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED: 'true', QA_TEST_ACCOUNTS_ENABLED: undefined }, () => {
    assert.equal(qaTestAccountsEnabled(), true);
    assert.equal(qaTestAccountsServerEnabled(), true);
  });
  withEnv({ NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED: undefined, QA_TEST_ACCOUNTS_ENABLED: 'true' }, () => {
    // Browser-safe check stays false: a client component never sees this var.
    assert.equal(qaTestAccountsEnabled(), false);
    assert.equal(qaTestAccountsServerEnabled(), true);
  });
  withEnv({ NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED: 'false', QA_TEST_ACCOUNTS_ENABLED: 'false' }, () => {
    assert.equal(qaTestAccountsServerEnabled(), false);
  });
});

test('SMTP values are read as pasted into a dashboard', () => {
  assert.equal(smtpEnv('  smtp.gmail.com\n'), 'smtp.gmail.com');
  assert.equal(smtpEnv('"smtp.gmail.com"'), 'smtp.gmail.com');
  assert.equal(smtpEnv("'user@gmail.com'"), 'user@gmail.com');
  assert.equal(smtpEnv(undefined), '');
  // Google shows app passwords grouped as "abcd efgh ijkl mnop"; the spaces are
  // display only and a 16-letter app password is compacted.
  assert.equal(appPassword('abcd efgh ijkl mnop'), 'abcdefghijklmnop');
  assert.equal(appPassword(' abcdefghijklmnop '), 'abcdefghijklmnop');
  // Any other password shape is passed through untouched (spaces may be real).
  assert.equal(appPassword('correct horse battery staple'), 'correct horse battery staple');
  assert.equal(appPassword(undefined), '');
});