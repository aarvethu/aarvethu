import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSENT_COPY,
  consentStatusLabel,
  formatConsentDuration,
} from './consent-copy.ts';

test('consent copy matches the flow wording verbatim', () => {
  assert.equal(CONSENT_COPY.grantHeading, 'Authorise specific assistance');
  assert.equal(CONSENT_COPY.revokeHeading, 'Revoke future sharing');
  assert.equal(CONSENT_COPY.sectionLabel, 'Consent centre');
  assert.equal(
    CONSENT_COPY.reviewLine,
    'Review recipient, purpose, fields, contact channel and duration and consent',
  );
  assert.equal(
    CONSENT_COPY.revokedNotice,
    'New contact and assisted access stop and the request records revocation.',
  );
});

test('consentStatusLabel derives active, revoked and expired', () => {
  assert.equal(consentStatusLabel({ active: true, granted: true, revoked_at: null }), 'Active');
  assert.equal(consentStatusLabel({ active: false, granted: false, revoked_at: '2026-01-01T00:00:00Z' }), 'Revoked');
  assert.equal(consentStatusLabel({ active: false, granted: true, revoked_at: null }), 'Expired');
});

test('formatConsentDuration handles singular and plural', () => {
  assert.equal(formatConsentDuration(7), '7 days');
  assert.equal(formatConsentDuration(1), '1 day');
});
