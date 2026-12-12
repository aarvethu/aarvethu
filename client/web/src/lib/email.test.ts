// email.test.ts — unit tests for the single email-shape rule.
// Run with: node --test src/lib/email.test.ts   (Node ≥ 22 strips TS types).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEmailShape, emailError, normalizeEmail, INVALID_EMAIL_MESSAGE } from './email.ts';
import { qaTestAccountsEnabled, qaTestAccountsServerEnabled } from './otp/dev-mode.ts';
import { isQaTestEmail, isUnmailableAddress } from './otp/qa-accounts.ts';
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

// The 502 came from the flag reading as false after a dashboard paste, so a
// value with a trailing newline or wrapping quotes must still count as on.
test('QA flag tolerates whitespace, quotes and other truthy spellings', () => {
  for (const on of ['true\n', ' TRUE ', '"true"', "'true'", '1', 'yes', 'on']) {
    withEnv({ QA_TEST_ACCOUNTS_ENABLED: on, NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED: undefined }, () => {
      assert.equal(qaTestAccountsServerEnabled(), true, JSON.stringify(on));
    });
  }
  for (const off of ['', ' ', 'false', '0', 'no', 'off', 'TRUE!']) {
    withEnv({ QA_TEST_ACCOUNTS_ENABLED: off, NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED: undefined }, () => {
      assert.equal(qaTestAccountsServerEnabled(), false, JSON.stringify(off));
    });
  }
});

// The five seeded QA accounts are the only addresses that may skip SMTP.
test('QA allowlist matches the seeded accounts only', () => {
  for (const email of [
    'student.test@aarvethu.local',
    'guide.test@aarvethu.local',
    'registrar@testcollege.edu.in',
    'support.test@aarvethu.local',
    'admin.test@aarvethu.local',
  ]) {
    assert.equal(isQaTestEmail(email), true, email);
  }
  assert.equal(isQaTestEmail('  Student.Test@AARVETHU.local '), true);
  assert.equal(isQaTestEmail('someone@gmail.com'), false);
  assert.equal(isQaTestEmail('admin@aarvethu.local'), false);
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

// SMTP_PASSWORD arrives from a dashboard paste, so it can carry a trailing
// newline or be wrapped over several lines. Neither may reach Gmail's AUTH.
test('a multi-line SMTP_PASSWORD is compacted, a single-line one is left alone', () => {
  assert.equal(appPassword('abcdefgh\r\nijkl mnop\n'), 'abcdefghijklmnop');
  assert.equal(appPassword('abcdefghijklmnop\n'), 'abcdefghijklmnop');
  assert.equal(appPassword('correct horse battery staple'), 'correct horse battery staple');
});

// RFC 6762 reserves .local: no public relay can deliver it, so such an address
// must never be handed to Nodemailer (user-directed 2026-12-08).
test('unmailable addresses never reach SMTP', () => {
  for (const email of [
    'student.test@aarvethu.local',
    'guide.test@aarvethu.local',
    'registrar@testcollege.edu.in',
    'support.test@aarvethu.local',
    'admin.test@aarvethu.local',
    'someone@aarvethu.local',
    '  REGISTRAR@testcollege.edu.in ',
  ]) {
    assert.equal(isUnmailableAddress(email), true, email);
  }
  for (const email of ['someone@gmail.com', 'dean@sasc.edu.in', 'local@aarvethu.com']) {
    assert.equal(isUnmailableAddress(email), false, email);
  }
});
