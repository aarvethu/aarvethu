// website-url.test.ts — unit tests for the single website-URL shape rule.
// Run with: node --test src/lib/website-url.test.ts   (Node ≥ 22 strips TS types).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeWebsiteInput,
  isWebsiteShape,
  websiteError,
  WEBSITE_REQUIRED_MESSAGE,
  INVALID_WEBSITE_MESSAGE,
} from './website-url.ts';

test('normalizeWebsiteInput trims and prepends https://', () => {
  assert.equal(normalizeWebsiteInput('example.com'), 'https://example.com');
  assert.equal(normalizeWebsiteInput('  scoutedge.in  '), 'https://scoutedge.in');
  assert.equal(normalizeWebsiteInput('https://example.com/'), 'https://example.com/');
  assert.equal(normalizeWebsiteInput('HTTP://EXAMPLE.COM'), 'HTTP://EXAMPLE.COM');
  assert.equal(normalizeWebsiteInput(''), '');
  assert.equal(normalizeWebsiteInput('   '), '');
});

test('accepts well-formed http(s) URLs', () => {
  for (const ok of [
    'example.com',
    'https://example.com',
    'https://example.com/',
    'http://www.hicoretech.in/path?q=1',
    '  scoutedge.in  ',
    'https://example', // single-label host — server parity (option A)
  ]) {
    assert.equal(isWebsiteShape(ok), true, ok);
    assert.equal(websiteError(ok), '', ok);
  }
});

test('rejects unparseable, schmeless-scheme and whitespace hosts', () => {
  for (const bad of [
    'https://',
    'https:///',
    'javascript:alert(1)',
    'ftp://x.com',
    'https://exa mple.com',
    'exa mple.com',
    'http://a b.com',
  ]) {
    assert.equal(isWebsiteShape(bad), false, bad);
  }
});

test('rejects non-strings', () => {
  assert.equal(isWebsiteShape(undefined), false);
  assert.equal(isWebsiteShape(null), false);
  assert.equal(isWebsiteShape(42), false);
});

test('websiteError distinguishes empty, required and invalid', () => {
  assert.equal(websiteError(''), '');
  assert.equal(websiteError('   '), '');
  assert.equal(websiteError('', true), WEBSITE_REQUIRED_MESSAGE);
  assert.equal(websiteError('ftp://x.com', true), INVALID_WEBSITE_MESSAGE);
  assert.equal(websiteError('  example.com  '), '');
});