// college-email.test.ts — unit tests for the institutional-email policy.
// Run with: node --test src/lib/college-email.test.ts   (Node ≥ 22 strips TS types).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isFreeMailDomain,
  isInstitutionalEmail,
  isExemptCollegeEmail,
  emailDomain,
  FREE_MAIL_DOMAINS,
  EXEMPT_COLLEGE_EMAILS,
} from './college-email.ts';

test('blocks the known free-mail providers (exact host)', () => {
  for (const bad of [
    'student@gmail.com',
    'x@googlemail.com',
    'x@yahoo.com',
    'x@yahoo.in',
    'x@yahoo.co.in',
    'x@yahoo.co.uk',
    'x@outlook.com',
    'x@outlook.in',
    'x@hotmail.com',
    'x@live.com',
    'x@live.in',
    'x@msn.com',
    'x@icloud.com',
    'x@me.com',
    'x@mac.com',
    'x@rediffmail.com',
    'x@zoho.com',
    'x@zohomail.com',
    'x@protonmail.com',
    'x@proton.me',
    'x@tutanota.com',
    'x@tutanota.de',
    'x@yandex.com',
    'x@yandex.ru',
    'x@aol.com',
    'x@gmx.com',
    'x@gmx.de',
    'x@mail.com',
    'x@inbox.com',
    'x@yeah.net',
  ]) {
    assert.equal(isFreeMailDomain(bad), true, bad);
    assert.equal(isInstitutionalEmail(bad), false, bad);
  }
});

test('allows institution-hosted addresses (case-insensitive)', () => {
  for (const ok of [
    'Principal@SASC.EDU.IN',
    'admissions@college.edu',
    'office@mail.college.edu.in', // subdomain, not the provider itself
    'user@trust.org',
    'rep@hicoretech.in',
  ]) {
    assert.equal(isFreeMailDomain(ok), false, ok);
    assert.equal(isInstitutionalEmail(ok), true, ok);
  }
});

test('never suffix-matches a provider inside a larger domain', () => {
  // gmail.com.evil.com is a different host, so it is NOT blocked.
  assert.equal(isFreeMailDomain('user@gmail.com.evil.com'), false);
  assert.equal(isInstitutionalEmail('user@gmail.com.evil.com'), true);
  assert.equal(isFreeMailDomain('user@notgmail.com'), false);
});

test('rejects malformed / empty addresses as non-institutional', () => {
  for (const bad of ['', '   ', 'nope', 'a@b.c', 'a@.com', 'a@@gmail.com']) {
    assert.equal(isInstitutionalEmail(bad), false, JSON.stringify(bad));
  }
  assert.equal(isInstitutionalEmail(undefined), false);
  assert.equal(isInstitutionalEmail(null), false);
  assert.equal(isInstitutionalEmail(42), false);
});

test('emailDomain extracts and lower-cases the host', () => {
  assert.equal(emailDomain('  Faizal@Gmail.COM '), 'gmail.com');
  assert.equal(emailDomain('user@mail.college.edu.in'), 'mail.college.edu.in');
  assert.equal(emailDomain('no-at-sign'), '');
  assert.equal(emailDomain('trailing@'), '');
  assert.equal(emailDomain(undefined), '');
});

test('the blocklist is not accidentally a suffix set', () => {
  assert.ok(FREE_MAIL_DOMAINS.has('gmail.com'));
  assert.ok(!FREE_MAIL_DOMAINS.has('gmail.com.evil.com'));
  assert.ok(!FREE_MAIL_DOMAINS.has('notgmail.com'));
});

test('an explicitly exempt address bypasses the free-mail block', () => {
  assert.ok(EXEMPT_COLLEGE_EMAILS.has('ae989724@gmail.com'));
  assert.equal(isExemptCollegeEmail('ae989724@gmail.com'), true);
  assert.equal(isExemptCollegeEmail('  AE989724@Gmail.COM '), true);
  assert.equal(isFreeMailDomain('ae989724@gmail.com'), false);
  assert.equal(isInstitutionalEmail('ae989724@gmail.com'), true);
  // Every other Gmail address stays blocked — the exemption is per-address.
  assert.equal(isExemptCollegeEmail('someone-else@gmail.com'), false);
  assert.equal(isFreeMailDomain('someone-else@gmail.com'), true);
  assert.equal(isInstitutionalEmail('someone-else@gmail.com'), false);
  // The provider domain itself is still a blocked domain.
  assert.ok(FREE_MAIL_DOMAINS.has('gmail.com'));
});